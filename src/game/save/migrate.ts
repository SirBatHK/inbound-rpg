import type { Attr, ClassId, Difficulty, PetKind } from '../types';
import { ATTRS, EQUIP_SLOTS, RARITIES } from '../types';
import { BAG_SIZE, BAR_SIZE, defaultPet, newCharacter, newJourney, type Character, type Bounty } from '../state/character';
import { CLASS_LIST, CLASSES } from '../content/classes';
import { DIFFICULTY, sanitizeHellLevel } from '../content/monsters';
import { buildTree } from '../rules/tree';
import { LEVEL_CAP } from '../rules/stats';
import { Rng } from '../../engine/rng';
import { grantedSkillsOfEquipment, type ItemInstance } from '../rules/items';
import { DISH, MAX_ACTIVE_DISHES } from '../content/cooking';
import { sanitizeTowerHellLevel, TOWER_MIN_HELL } from '../rules/tower';

interface V1 {
  seed?: number; hour?: number; x?: number; z?: number; hp?: number; view?: [number, number];
  sheet?: {
    level?: number; xp?: number; glint?: number; found?: Record<string, 1>; known?: Record<string, [number, number, string]>;
    ways?: { x: number; z: number; name: string }[]; waystone?: { x: number; z: number; name: string };
    lands?: Record<string, 1>; boon?: { id: string; left: number } | null; satchel?: { x: number; z: number; n: number } | null;
    guide?: 'done'; tips?: Record<string, 1>; bounty?: Partial<Bounty> | null; bountiesDone?: number;
    charms?: string[]; bag?: { id: string; n: number }[];
  };
}

const CHARM_AFFIX: Record<string, string> = { charm_might: 'might', charm_grace: 'grace', charm_vigor: 'vigor', charm_mind: 'mind' };
const MATS = new Set(['sprout_leaf', 'puff_spore', 'hog_bristle', 'wisp_ember', 'crag_shard', 'snap_claw']);

export function migrateV1(old: V1): Character {
  const s = old.sheet ?? {};
  const c = newCharacter('swordsman', 'Wayfarer', (old.seed ?? 1) ^ 0x2f);
  const rng = new Rng((old.seed ?? 1) ^ 0x51);
  c.level = Math.max(1, Math.min(LEVEL_CAP, s.level ?? 1));
  c.xp = Math.max(0, s.xp ?? 0);
  c.gold = Math.max(0, s.glint ?? 0);
  const j = c.journey;
  Object.assign(j, {
    found: s.found ?? {}, known: s.known ?? {}, lands: s.lands ?? {}, tips: s.tips ?? {},
    ways: s.ways?.length ? s.ways : j.ways, waystone: s.waystone ?? j.waystone,
    boon: s.boon && ['kindled', 'fleet', 'hale'].includes(s.boon.id) ? s.boon : null,
    satchel: s.satchel ?? null, guide: s.guide, bountiesDone: s.bountiesDone ?? 0,
    bounty: s.bounty && s.bounty.need ? { kind: 'cull', have: 0, xp: 0, glint: 0, need: 1, ...s.bounty } as Bounty : null,
  });
  for (const b of s.bag ?? []) {
    if (MATS.has(b.id)) c.materials[b.id] = (c.materials[b.id] ?? 0) + b.n;
    else if (b.id === 'tonic' || b.id === 'draught') c.potions = Math.min(6, c.potions + b.n);
  }
  const charms = [...(s.charms ?? []), ...(s.bag ?? []).filter((b) => CHARM_AFFIX[b.id]).flatMap((b) => Array(b.n).fill(b.id))];
  const rings: ItemInstance[] = charms.filter((id) => CHARM_AFFIX[id]).map((id) => ({
    uid: rng.uid('i'), base: 'ring', rarity: 'magic', ilvl: Math.max(1, c.level - 2), classId: 'swordsman',
    affixes: [{ id: CHARM_AFFIX[id], roll: 1 }],
  }));
  if (rings[0]) c.equipment.ring1 = rings[0];
  if (rings[1]) c.equipment.ring2 = rings[1];
  for (const r of rings.slice(2)) { const i = c.bag.findIndex((x) => !x); if (i >= 0) c.bag[i] = r; }
  c.pos = { x: Number.isFinite(old.x) ? old.x! : 3.5, z: Number.isFinite(old.z) ? old.z! : 6.5 };
  c.hour = old.hour ?? 9.5;
  c.view = old.view ?? null;
  c.hp = old.hp ?? 1e9;
  return c;
}

export function sanitizeCharacter(raw: unknown): Character | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<Character>;
  const classId = (r.classId && CLASSES[r.classId as ClassId] ? r.classId : 'swordsman') as ClassId;
  const base = newCharacter(classId, r.name ?? 'Wayfarer', 1);
  const c: Character = { ...base, ...r, classId, version: 2 } as Character;
  c.journey = { ...newJourney(), ...(r.journey ?? {}) };
  c.tally = { ...base.tally, ...(r.tally ?? {}) };
  c.materials = { ...(r.materials ?? {}) };
  c.quests = { ...(r.quests ?? {}) };
  const dp = defaultPet();
  const rp = r.pet;
  const kind: PetKind = rp?.kind === 'fox' || rp?.kind === 'owl' || rp?.kind === 'slime' ? rp.kind : dp.kind;
  const autoSalvage = { ...dp.autoSalvage };
  for (const rar of RARITIES) autoSalvage[rar] = !!rp?.autoSalvage?.[rar];
  c.pet = {
    enabled: rp?.enabled !== undefined ? !!rp.enabled : dp.enabled,
    kind,
    name: typeof rp?.name === 'string' ? rp.name.slice(0, 16) : '',
    pickupGold: rp?.pickupGold !== undefined ? !!rp.pickupGold : dp.pickupGold,
    pickupMaterials: rp?.pickupMaterials !== undefined ? !!rp.pickupMaterials : dp.pickupMaterials,
    pickupItems: rp?.pickupItems !== undefined ? !!rp.pickupItems : dp.pickupItems,
    autoSalvage,
  };
  c.cookedBuffs = Array.isArray(r.cookedBuffs)
    ? r.cookedBuffs
        .filter((b): b is { id: string; left: number; dur: number } =>
          !!b && typeof b.id === 'string' && !!DISH[b.id] && Number.isFinite(b.left) && b.left > 0)
        .slice(0, MAX_ACTIVE_DISHES)
        .map((b) => ({ id: b.id, left: Math.min(b.left, 7200), dur: Math.max(1, Math.min(Number(b.dur) || b.left, 7200)) }))
    : [];
  c.attrs = { might: 0, grace: 0, vigor: 0, mind: 0 };
  for (const a of ATTRS) c.attrs[a as Attr] = Math.max(0, Math.round(r.attrs?.[a] ?? 0));
  c.bag = Array.from({ length: BAG_SIZE }, (_, i) => r.bag?.[i] ?? null);
  c.bar = Array.from({ length: BAR_SIZE }, (_, i) => r.bar?.[i] ?? null);
  c.equipment = {};
  for (const slot of EQUIP_SLOTS) if (r.equipment?.[slot]) c.equipment[slot] = r.equipment[slot];
  const allTrees = CLASS_LIST.map((cl) => buildTree(cl));
  c.tree = {};
  for (const [id, n] of Object.entries(r.tree ?? base.tree)) {
    const node = allTrees.map((t) => t.nodes.get(id)).find(Boolean);
    if (node && n > 0) c.tree[id] = Math.min(n, node.max);
  }
  if (!Object.keys(c.tree).length) c.tree = base.tree;
  const granted = grantedSkillsOfEquipment(c.equipment);
  c.bar = c.bar.map((id) => (id && (c.tree[id] || granted.has(id)) ? id : null));
  if (!c.bar.some(Boolean)) c.bar = base.bar;
  if (!c.pos || !Number.isFinite(c.pos.x) || !Number.isFinite(c.pos.z)) c.pos = base.pos;
  if (!c.zone || (c.zone.kind !== 'overworld' && c.zone.kind !== 'dungeon')) c.zone = { kind: 'overworld' };
  c.difficulty = (r.difficulty && r.difficulty in DIFFICULTY ? r.difficulty : 'normal') as Difficulty;
  c.hellLevel = sanitizeHellLevel(r.hellLevel);
  if (typeof r.towerClearedHell === 'number' && Number.isFinite(r.towerClearedHell) && r.towerClearedHell >= TOWER_MIN_HELL) {
    c.towerClearedHell = sanitizeTowerHellLevel(r.towerClearedHell);
  } else {
    delete c.towerClearedHell;
  }
  c.level = Math.max(1, Math.min(LEVEL_CAP, Math.round(c.level || 1)));
  c.gold = Math.max(0, Math.round(c.gold || 0));
  return c;
}
