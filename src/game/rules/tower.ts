import type { Rng } from '../../engine/rng';
import type { ClassId, LootPayload, MonsterRank } from '../types';
import { difficultyMultipliers, scaleMonster, type MonsterDef } from '../content/monsters';
import { generateItem, rollRarity } from './items';

export const TOWER_MIN_HELL = 10;
export const TOWER_STEP_HELL = 10;
export const TOWER_XP_MAX = 100;
export const TOWER_XP_NORMAL = 4;
export const TOWER_XP_ELITE = 15;

export interface TowerRecord {
  id: string;
  ownerId?: string;
  heroName: string;
  classId: ClassId;
  heroLevel: number;
  hellLevel: number;
  clearMs: number;
  partySize: number;
  clearedAt: number;
}

/** Ensures tower difficulty starts at Hell Lv.10 and steps in multiples of 10 with no upper cap. */
export function sanitizeTowerHellLevel(raw?: number | null): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < TOWER_MIN_HELL) return TOWER_MIN_HELL;
  return Math.max(TOWER_MIN_HELL, Math.round(raw / TOWER_STEP_HELL) * TOWER_STEP_HELL);
}

/**
 * Resolves the default Endless Tower difficulty for a hero:
 * 1. The hero's previously cleared difficulty (`towerClearedHell`), if recorded.
 * 2. Fallback to the hero's latest matching record on the leaderboard (for saves before tracking was added).
 * 3. Otherwise the starting floor (`TOWER_MIN_HELL`).
 */
export function defaultTowerTier(
  clearedHell?: number | null,
  fallbackRecords?: readonly TowerRecord[],
  heroName?: string,
  classId?: ClassId,
): number {
  if (typeof clearedHell === 'number' && Number.isFinite(clearedHell) && clearedHell >= TOWER_MIN_HELL) {
    return sanitizeTowerHellLevel(clearedHell);
  }
  if (fallbackRecords?.length && heroName) {
    const matches = fallbackRecords.filter((r) => r.heroName === heroName && (!classId || r.classId === classId));
    if (matches.length) {
      matches.sort((a, b) => (b.clearedAt - a.clearedAt) || (b.hellLevel - a.hellLevel));
      return sanitizeTowerHellLevel(matches[0].hellLevel);
    }
  }
  return TOWER_MIN_HELL;
}

/** Tower progress gained from defeating a tower monster (normal or elite). */
export function towerXpForKill(rank: MonsterRank): number {
  if (rank === 'elite') return TOWER_XP_ELITE;
  if (rank === 'normal') return TOWER_XP_NORMAL;
  return 0;
}

/**
 * Scales the Tower Floor Boss to match that floor's Elite monster at +10 Hell levels
 * (層主難度 = 該層精英怪 + 10 級地獄難度), with elevated boss XP.
 */
export function scaleTowerBoss(def: MonsterDef, level: number, towerHellLevel: number) {
  const tier = sanitizeTowerHellLevel(towerHellLevel);
  const bossHellLevel = tier + TOWER_STEP_HELL;
  const eliteAtPlus10 = scaleMonster(def, level, 'elite', 'hell', bossHellLevel);
  return {
    maxHp: eliteAtPlus10.maxHp,
    atk: eliteAtPlus10.atk,
    xp: Math.min(1e300, Math.round(eliteAtPlus10.xp * 4)),
    armor: eliteAtPlus10.armor,
    hellLevel: bossHellLevel,
  };
}

export interface TowerBossDropContext {
  level: number;
  classId: ClassId;
  magicFind: number;
  goldFind: number;
  towerHellLevel: number;
  def?: MonsterDef;
}

/** Generates abundant high-ilvl loot burst when defeating the Tower Floor Boss. */
export function rollTowerBossDrops(rng: Rng, c: TowerBossDropContext): LootPayload[] {
  const out: LootPayload[] = [];
  const bossHell = sanitizeTowerHellLevel(c.towerHellLevel) + TOWER_STEP_HELL;
  const dm = difficultyMultipliers('hell', bossHell);
  const mf = c.magicFind * dm.find;

  const goldBase = rng.int(35, 60) * (1 + (c.level - 1) * 0.35) * c.goldFind * dm.gold;
  if (goldBase >= 1) out.push({ type: 'gold', n: Math.round(goldBase) });

  const itemCount = rng.int(6, 8);
  const dropIlvl = c.level + dm.ilvlBonus;
  const reqLevel = Math.max(1, c.level - 2);
  for (let i = 0; i < itemCount; i++) {
    let rarity = rollRarity(rng, { magicFind: mf, rank: 'boss', ilvl: dropIlvl });
    if (i < 3) {
      rarity = rng.chance(0.3) ? 'unique' : 'legendary';
    } else if (rarity === 'common' || rarity === 'magic') {
      rarity = 'rare';
    }
    out.push({
      type: 'item',
      item: generateItem(rng, {
        ilvl: dropIlvl,
        reqLevel,
        rarity,
        classId: rng.chance(0.9) ? c.classId : undefined,
      }),
    });
  }

  out.push({ type: 'material', id: 'inkstone', n: rng.int(2, 4) });
  out.push({ type: 'material', id: 'nullink', n: rng.int(2, 4) });
  out.push({ type: 'material', id: 'thread', n: rng.int(4, 7) });
  out.push({ type: 'material', id: 'ing_dragon_chili', n: rng.int(2, 3) });
  out.push({ type: 'potion', n: 1 });
  return out;
}

export function formatClearTime(ms: number): string {
  const clamped = Math.max(0, Math.round(ms));
  const totalSec = clamped / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((clamped % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function sortTowerRecords(list: TowerRecord[], filterHell?: number | null): TowerRecord[] {
  const filtered = filterHell ? list.filter((r) => r.hellLevel === filterHell) : [...list];
  return filtered.sort((a, b) => {
    if (!filterHell && b.hellLevel !== a.hellLevel) return b.hellLevel - a.hellLevel;
    if (a.clearMs !== b.clearMs) return a.clearMs - b.clearMs;
    return a.clearedAt - b.clearedAt;
  });
}
