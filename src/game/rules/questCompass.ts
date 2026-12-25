import type { Game } from '../game';
import { MONSTERS } from '../content/monsters';

export const QUEST_COMPASS_MIN_DIST = 10;
export const QUEST_COMPASS_MAX_DIST = 220;

export interface QuestCompassInfo {
  x: number;
  z: number;
  dist: number;
  /** Clockwise angle in degrees where 0 = top of minimap (camera forward), 90 = right. */
  angleDeg: number;
  /** Arc fraction of full circle in [0.10, 0.80]. */
  arcPct: number;
  readyToTurnIn: boolean;
}

/**
 * Computes the outer minimap red arc fraction based on distance using linear interpolation + clamp:
 *   Ratio = 1 - Clamp((CurrentDistance - MinDist) / (MaxDist - MinDist), 0, 1)
 *   ArcPercentage = 0.10 + (Ratio * 0.70)
 * At dist <= MinDist -> 0.80 (80%); at dist >= MaxDist -> 0.10 (10%).
 */
export function questArcPercentage(
  currentDistance: number,
  minDist = QUEST_COMPASS_MIN_DIST,
  maxDist = QUEST_COMPASS_MAX_DIST,
): number {
  const span = Math.max(1e-6, maxDist - minDist);
  const clamped = Math.max(0, Math.min(1, (currentDistance - minDist) / span));
  const ratio = 1 - clamped;
  return 0.10 + ratio * 0.70;
}

/** Returns monster def IDs that can satisfy a cull or gather bounty. */
export function bountyMonsterIds(kind: string | undefined, monster?: string, item?: string): Set<string> {
  const out = new Set<string>();
  if ((kind ?? 'cull') === 'cull' && monster) {
    out.add(monster);
  } else if (kind === 'gather' && item) {
    for (const def of Object.values(MONSTERS)) {
      if (def.mats.some(([matId]) => matId === item)) out.add(def.id);
    }
  }
  return out;
}

interface HabitatCache {
  key: string;
  px: number;
  pz: number;
  at: number;
  pos: { x: number; z: number } | null;
}

let habitatCache: HabitatCache | null = null;

function findNearestHabitat(g: Game, targetIds: Set<string>, px: number, pz: number): { x: number; z: number } | null {
  const key = [...targetIds].sort().join(',');
  if (
    habitatCache &&
    habitatCache.key === key &&
    g.time - habitatCache.at < 0.8 &&
    Math.hypot(px - habitatCache.px, pz - habitatCache.pz) < 12
  ) {
    return habitatCache.pos;
  }

  let best: { x: number; z: number; d: number } | null = null;
  const rings = [28, 56, 95, 145, 210];
  const spokes = 12;
  for (const rad of rings) {
    for (let i = 0; i < spokes; i++) {
      const ang = (i / spokes) * Math.PI * 2;
      const sx = px + Math.cos(ang) * rad;
      const sz = pz + Math.sin(ang) * rad;
      if (!g.overworld.walkable(sx, sz)) continue;
      const bio = g.overworld.biome(sx, sz);
      if (bio.monsters.some(([id]: [string, number]) => targetIds.has(id))) {
        best = { x: sx, z: sz, d: rad };
        break;
      }
    }
    if (best) break;
  }

  const pos = best ? { x: best.x, z: best.z } : null;
  habitatCache = { key, px, pz, at: g.time, pos };
  return pos;
}

/** Converts a world XZ offset into a minimap angle in degrees (0 = top / camera forward, 90 = right). */
export function minimapAngleDeg(dx: number, dz: number, camRight: ArrayLike<number>, camFwd: ArrayLike<number>): number {
  const rl = Math.hypot(camRight[0], camRight[2]) || 1;
  const fl = Math.hypot(camFwd[0], camFwd[2]) || 1;
  const rx = camRight[0] / rl, rz = camRight[2] / rl;
  const fx = camFwd[0] / fl, fz = camFwd[2] / fl;
  const projRight = dx * rx + dz * rz;
  const projUp = dx * fx + dz * fz;
  return (Math.atan2(projRight, projUp) * 180) / Math.PI;
}

/**
 * Resolves the nearest completable objective for the player's currently accepted bounty.
 * Returns null if the player has no active bounty.
 */
export function resolveQuestCompass(g: Game): QuestCompassInfo | null {
  const p = g.player;
  const tower = g.zones.tower;
  if (tower) {
    let tx: number | null = null;
    let tz: number | null = null;
    let readyToTurnIn = false;
    const prog = g.zones.progress;
    if (prog?.cleared) {
      const goal = g.zones.goal();
      if (goal) { tx = goal.x; tz = goal.z; readyToTurnIn = true; }
    } else if (prog?.bossAlive) {
      const goal = g.zones.goal();
      if (goal) { tx = goal.x; tz = goal.z; }
    } else {
      // Point to nearest alive elite (prefer elites) or nearest monster in the Tower
      let bestEliteD = Infinity, bestMobD = Infinity;
      let ex = 0, ez = 0, mx = 0, mz = 0;
      for (const m of g.monsters) {
        if (m.dead || m.gone) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (m.elite && d < bestEliteD) { bestEliteD = d; ex = m.x; ez = m.z; }
        if (d < bestMobD) { bestMobD = d; mx = m.x; mz = m.z; }
      }
      if (bestEliteD < Infinity) { tx = ex; tz = ez; }
      else if (bestMobD < Infinity) { tx = mx; tz = mz; }
    }
    if (tx !== null && tz !== null) {
      const dx = tx - p.x, dz = tz - p.z;
      const dist = Math.hypot(dx, dz);
      return {
        x: tx,
        z: tz,
        dist,
        angleDeg: minimapAngleDeg(dx, dz, g.camera.right, g.camera.fwd),
        arcPct: questArcPercentage(dist, 8, 95),
        readyToTurnIn,
      };
    }
    return null;
  }

  const b = p.char.journey.bounty;
  if (!b) return null;

  const readyToTurnIn = b.have >= b.need;
  let tx: number | null = null;
  let tz: number | null = null;

  if (readyToTurnIn) {
    if (g.world !== g.overworld) {
      const goal = g.zones.goal();
      if (goal) { tx = goal.x; tz = goal.z; }
    } else {
      let bestD = Infinity;
      for (const e of g.entities.list) {
        if (e.kind === 'npc' && e.role === 'warden') {
          const d = Math.hypot(e.x - p.x, e.z - p.z);
          if (d < bestD) { bestD = d; tx = e.x; tz = e.z; }
        }
      }
      if (tx === null) {
        for (const site of g.overworld.sites.inRange(p.x, p.z, 1800)) {
          if (site.kind !== 'town') continue;
          const d = Math.hypot(site.x - p.x, site.z - p.z);
          if (d < bestD) { bestD = d; tx = site.x; tz = site.z; }
        }
      }
      if (tx === null) { tx = 0; tz = 0; }
    }
  } else if (b.kind === 'delve' && g.world !== g.overworld) {
    const goal = g.zones.goal();
    if (goal) { tx = goal.x; tz = goal.z; }
  } else if (b.x !== undefined && b.z !== undefined) {
    tx = b.x;
    tz = b.z;
    if (b.kind === 'elder') {
      let bestD = Infinity;
      for (const m of g.monsters) {
        if (m.dead || m.gone || !m.elite) continue;
        if (Math.hypot(m.x - b.x, m.z - b.z) > 52) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bestD) { bestD = d; tx = m.x; tz = m.z; }
      }
    }
  } else {
    const targetIds = bountyMonsterIds(b.kind, b.monster, b.item);
    if (targetIds.size > 0) {
      let bestD = Infinity;
      for (const m of g.monsters) {
        if (m.dead || m.gone || !targetIds.has(m.defId)) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bestD) { bestD = d; tx = m.x; tz = m.z; }
      }
      if (tx === null && g.world === g.overworld) {
        const hab = findNearestHabitat(g, targetIds, p.x, p.z);
        if (hab) { tx = hab.x; tz = hab.z; }
      }
    }
  }

  if (tx === null || tz === null) return null;
  const dx = tx - p.x;
  const dz = tz - p.z;
  const dist = Math.hypot(dx, dz);
  const angleDeg = minimapAngleDeg(dx, dz, g.camera.right, g.camera.fwd);
  const arcPct = questArcPercentage(dist);
  return { x: tx, z: tz, dist, angleDeg, arcPct, readyToTurnIn };
}
