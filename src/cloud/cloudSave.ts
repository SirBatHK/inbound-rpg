import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  cloudSyncState,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import type { Account, SaveStore } from '../game/save/store';
import { STASH_TABS } from '../game/save/store';
import { STASH_TAB_SIZE, type Character } from '../game/state/character';
import { sanitizeCharacter } from '../game/save/migrate';
import type { ItemInstance } from '../game/rules/items';

export interface CloudAccountDoc {
  ownerId: string;
  displayName: string;
  seed: number;
  stashJson: string;
  heroIds: string[];
  updatedAt: number;
}

export interface CloudHeroDoc {
  ownerId: string;
  heroId: string;
  name: string;
  classId: Character['classId'];
  level: number;
  played: number;
  payloadJson: string;
  updatedAt: number;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,64}$/;

export function normalizeHeroId(id: string): string {
  const clean = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return clean || `hero_${Date.now()}`;
}

export function buildCloudAccountDoc(uid: string, displayName: string, account: Account): CloudAccountDoc {
  const safeName = (displayName || 'Traveler').trim().slice(0, 64) || 'Traveler';
  const heroIds = account.heroes
    .map(normalizeHeroId)
    .filter((id, i, arr) => VALID_ID.test(id) && arr.indexOf(id) === i)
    .slice(0, 16);
  const stashJson = JSON.stringify(account.stash);
  return {
    ownerId: uid,
    displayName: safeName,
    seed: Math.trunc(account.seed || 1),
    stashJson: stashJson.length <= 120000 ? stashJson : '[]',
    heroIds,
    updatedAt: Date.now(),
  };
}

export function buildCloudHeroDoc(uid: string, char: Character): CloudHeroDoc {
  const heroId = normalizeHeroId(char.id);
  const payloadJson = JSON.stringify({ ...char, id: heroId });
  return {
    ownerId: uid,
    heroId,
    name: (char.name || 'Hero').trim().slice(0, 32) || 'Hero',
    classId: char.classId,
    level: Math.max(1, Math.min(99, Math.trunc(char.level || 1))),
    played: Math.max(0, Number(char.played || 0)),
    payloadJson: payloadJson.slice(0, 150000),
    updatedAt: Date.now(),
  };
}

export async function pushCloudAccount(account: Account): Promise<void> {
  const u = auth?.currentUser;
  if (!db || !u) return;
  const path = `accounts/${u.uid}`;
  cloudSyncState.value = 'syncing';
  try {
    const payload = buildCloudAccountDoc(u.uid, u.displayName || u.email?.split('@')[0] || 'Traveler', account);
    await setDoc(doc(db, 'accounts', u.uid), payload);
    cloudSyncState.value = 'synced';
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pushCloudHero(char: Character, account?: Account): Promise<void> {
  const u = auth?.currentUser;
  if (!db || !u) return;
  const heroId = normalizeHeroId(char.id);
  const path = `accounts/${u.uid}/heroes/${heroId}`;
  cloudSyncState.value = 'syncing';
  try {
    const heroDoc = buildCloudHeroDoc(u.uid, char);
    await setDoc(doc(db, 'accounts', u.uid, 'heroes', heroId), heroDoc);
    if (account) {
      await pushCloudAccount(account);
    } else {
      cloudSyncState.value = 'synced';
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudHero(heroId: string, account: Account): Promise<void> {
  const u = auth?.currentUser;
  if (!db || !u) return;
  const safeId = normalizeHeroId(heroId);
  const path = `accounts/${u.uid}/heroes/${safeId}`;
  cloudSyncState.value = 'syncing';
  try {
    await deleteDoc(doc(db, 'accounts', u.uid, 'heroes', safeId));
    await pushCloudAccount(account);
    cloudSyncState.value = 'synced';
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncCloudWithLocal(store: SaveStore, account: Account): Promise<{ merged: number; uploaded: number }> {
  const u = auth?.currentUser;
  if (!db || !u) return { merged: 0, uploaded: 0 };

  const accPath = `accounts/${u.uid}`;
  const heroesPath = `accounts/${u.uid}/heroes`;
  cloudSyncState.value = 'syncing';

  let cloudAcc: CloudAccountDoc | null = null;
  try {
    const snap = await getDoc(doc(db, 'accounts', u.uid));
    if (snap.exists()) cloudAcc = snap.data() as CloudAccountDoc;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, accPath);
  }

  let cloudHeroes: CloudHeroDoc[] = [];
  try {
    const snaps = await getDocs(collection(db, 'accounts', u.uid, 'heroes'));
    cloudHeroes = snaps.docs.map((d) => d.data() as CloudHeroDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, heroesPath);
  }

  let merged = 0;
  let uploaded = 0;

  // Merge cloud stash if local stash is empty and cloud has items
  if (cloudAcc?.stashJson) {
    try {
      const parsed = JSON.parse(cloudAcc.stashJson) as (ItemInstance | null)[][];
      if (Array.isArray(parsed)) {
        const localHasAny = account.stash.some((tab) => tab.some(Boolean));
        if (!localHasAny) {
          for (let t = 0; t < STASH_TABS; t++) {
            for (let i = 0; i < STASH_TAB_SIZE; i++) {
              account.stash[t][i] = parsed[t]?.[i] ?? null;
            }
          }
        }
      }
    } catch {}
    if (cloudAcc.seed && account.heroes.length === 0) account.seed = cloudAcc.seed;
  }

  // Merge cloud heroes into local store (keep higher played/level version when same ID exists)
  const cloudMap = new Map<string, Character>();
  for (const ch of cloudHeroes) {
    try {
      const raw = JSON.parse(ch.payloadJson);
      const clean = sanitizeCharacter(raw);
      if (clean) cloudMap.set(clean.id, clean);
    } catch {}
  }

  for (const [id, cHero] of cloudMap) {
    const local = store.loadCharacter(id);
    if (!local || cHero.played > local.played || cHero.level > local.level) {
      store.saveCharacter(cHero, account);
      merged++;
    }
  }

  // Upload any local heroes newer than or missing from cloud
  for (const id of [...account.heroes]) {
    const local = store.loadCharacter(id);
    if (!local) continue;
    const remote = cloudMap.get(id);
    if (!remote || local.played > remote.played || local.level > remote.level) {
      await pushCloudHero(local);
      uploaded++;
    }
  }

  // Reorder account.heroes to put cloud's most recent hero first if local was empty
  if (cloudAcc?.heroIds?.length) {
    const valid = cloudAcc.heroIds.filter((id) => store.loadCharacter(id));
    const extras = account.heroes.filter((id) => !valid.includes(id));
    account.heroes = [...extras, ...valid];
  }
  store.saveAccount(account);
  await pushCloudAccount(account);
  cloudSyncState.value = 'synced';
  return { merged, uploaded };
}
