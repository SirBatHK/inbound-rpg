import { signal } from '@preact/signals';
import { collection, doc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore';
import { cloudUser, db } from './firebase';
import { sanitizeTowerHellLevel, sortTowerRecords, type TowerRecord } from '../game/rules/tower';
import type { ClassId } from '../game/types';

const LOCAL_KEY = 'inkbound.tower.records.v1';
const VALID_CLASSES = new Set<ClassId>(['swordsman', 'elementalist', 'cleric', 'necromancer', 'chef', 'merchant', 'starknight']);

export interface TowerBoardUiState {
  records: TowerRecord[];
  loading: boolean;
  lastUpdated: number;
}

function readLocalRecords(): TowerRecord[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isValidClientRecord) : [];
  } catch {
    return [];
  }
}

function writeLocalRecords(list: TowerRecord[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 120)));
  } catch {}
}

function isValidClientRecord(r: unknown): r is TowerRecord {
  if (!r || typeof r !== 'object') return false;
  const x = r as Partial<TowerRecord>;
  return (
    typeof x.id === 'string' && x.id.length > 0 && x.id.length <= 80 &&
    typeof x.heroName === 'string' && x.heroName.length > 0 &&
    typeof x.classId === 'string' && VALID_CLASSES.has(x.classId as ClassId) &&
    typeof x.heroLevel === 'number' && Number.isFinite(x.heroLevel) && x.heroLevel >= 1 &&
    typeof x.hellLevel === 'number' && Number.isFinite(x.hellLevel) && x.hellLevel >= 10 &&
    typeof x.clearMs === 'number' && Number.isFinite(x.clearMs) && x.clearMs >= 500 &&
    typeof x.partySize === 'number' && Number.isFinite(x.partySize) && x.partySize >= 1 &&
    typeof x.clearedAt === 'number' && Number.isFinite(x.clearedAt) && x.clearedAt > 0
  );
}

function mergeRecords(...groups: TowerRecord[][]): TowerRecord[] {
  const byId = new Map<string, TowerRecord>();
  for (const list of groups) {
    for (const rec of list) {
      if (!isValidClientRecord(rec)) continue;
      const existing = byId.get(rec.id);
      if (!existing || rec.clearMs < existing.clearMs) {
        byId.set(rec.id, rec);
      }
    }
  }
  return sortTowerRecords([...byId.values()]).slice(0, 150);
}

export const towerBoardState = signal<TowerBoardUiState>({
  records: readLocalRecords(),
  loading: false,
  lastUpdated: 0,
});

export async function refreshTowerBoard(): Promise<TowerRecord[]> {
  towerBoardState.value = { ...towerBoardState.value, loading: true };
  const sources: TowerRecord[][] = [readLocalRecords()];

  // 1. Live server leaderboard (includes both Google-signed and Guest players)
  if (typeof fetch !== 'undefined') {
    try {
      const resp = await fetch('/api/tower-records', { cache: 'no-store' });
      if (resp.ok) {
        const body = (await resp.json()) as { records?: unknown[] };
        if (Array.isArray(body.records)) {
          sources.push(body.records.filter(isValidClientRecord));
        }
      }
    } catch {}
  }

  // 2. Persistent Firestore public leaderboard
  if (db) {
    try {
      const q = query(collection(db, 'towerRecords'), orderBy('hellLevel', 'desc'), limit(100));
      const snap = await getDocs(q);
      const fsRows: TowerRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const rec: TowerRecord = {
          id: docSnap.id,
          ownerId: typeof d.ownerId === 'string' ? d.ownerId : undefined,
          heroName: String(d.heroName ?? 'Hero').slice(0, 24),
          classId: (VALID_CLASSES.has(d.classId) ? d.classId : 'swordsman') as ClassId,
          heroLevel: Math.max(1, Math.round(Number(d.heroLevel) || 1)),
          hellLevel: sanitizeTowerHellLevel(Number(d.hellLevel)),
          clearMs: Math.max(1000, Math.round(Number(d.clearMs) || 1000)),
          partySize: Math.max(1, Math.min(20, Math.round(Number(d.partySize) || 1))),
          clearedAt: Math.max(1, Math.round(Number(d.clearedAt) || Date.now())),
        };
        if (isValidClientRecord(rec)) fsRows.push(rec);
      });
      sources.push(fsRows);
    } catch {}
  }

  const merged = mergeRecords(...sources);
  writeLocalRecords(merged);
  towerBoardState.value = {
    records: merged,
    loading: false,
    lastUpdated: Date.now(),
  };
  return merged;
}

export async function submitTowerRecord(input: {
  heroName: string;
  classId: ClassId;
  heroLevel: number;
  hellLevel: number;
  clearMs: number;
  partySize: number;
}): Promise<TowerRecord> {
  const now = Date.now();
  const user = cloudUser.value;
  const hellLevel = sanitizeTowerHellLevel(input.hellLevel);
  const clearMs = Math.max(1000, Math.min(86_400_000, Math.round(input.clearMs)));
  const heroName = (input.heroName || 'Hero').trim().slice(0, 24) || 'Hero';
  const heroLevel = Math.max(1, Math.min(1_000_000, Math.round(input.heroLevel || 1)));
  const partySize = Math.max(1, Math.min(20, Math.round(input.partySize || 1)));
  const rand = Math.random().toString(36).slice(2, 8);
  const id = `tw_${hellLevel}_${now.toString(36)}_${rand}`;

  const rec: TowerRecord = {
    id,
    ownerId: user?.uid,
    heroName,
    classId: VALID_CLASSES.has(input.classId) ? input.classId : 'swordsman',
    heroLevel,
    hellLevel,
    clearMs,
    partySize,
    clearedAt: now,
  };

  // Immediate local update
  const localMerged = mergeRecords([rec], towerBoardState.value.records);
  writeLocalRecords(localMerged);
  towerBoardState.value = { ...towerBoardState.value, records: localMerged, lastUpdated: now };

  // Push to live Cloud Run server so all connected players (including guests) see it immediately
  if (typeof fetch !== 'undefined') {
    fetch('/api/tower-records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rec),
    }).catch(() => {});
  }

  // Persist to public Firestore leaderboard for signed-in users
  if (db && user) {
    try {
      await setDoc(doc(db, 'towerRecords', id), {
        ownerId: user.uid,
        heroName: rec.heroName,
        classId: rec.classId,
        heroLevel: rec.heroLevel,
        hellLevel: rec.hellLevel,
        clearMs: rec.clearMs,
        partySize: rec.partySize,
        clearedAt: rec.clearedAt,
      });
    } catch {}
  }

  return rec;
}
