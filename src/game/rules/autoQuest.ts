export type AutoQuestPhase =
  | 'idle'
  | 'travel'
  | 'combat'
  | 'collect'
  | 'dungeon_enter'
  | 'dungeon_clear'
  | 'dungeon_exit'
  | 'return_town'
  | 'turn_in';

export interface Point2D {
  x: number;
  z: number;
}

export interface SteerResult {
  x: number;
  z: number;
  detourSign: number;
  blocked: boolean;
}

const STEER_OFFSETS_DEG = [25, 50, 75, 105, 135, 165];

/**
 * Picks a short-range walkable steering point from (px, pz) toward (tx, tz),
 * smoothly angling around water, steep cliffs, and solid props when the direct path is blocked.
 */
export function pickSteerPoint(
  px: number,
  pz: number,
  tx: number,
  tz: number,
  isWalkable: (x: number, z: number) => boolean,
  preferSign = 1,
  stepDist = 3.2,
): SteerResult {
  const dx = tx - px;
  const dz = tz - pz;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.25) return { x: tx, z: tz, detourSign: preferSign, blocked: false };

  const step = Math.min(stepDist, dist);
  const baseAng = Math.atan2(dz, dx);

  const clearAlong = (ang: number, d: number): boolean => {
    const cx = Math.cos(ang), cz = Math.sin(ang);
    const probes = d > 1.8 ? [0.45, 0.85, 1.0] : [0.6, 1.0];
    for (const f of probes) {
      if (!isWalkable(px + cx * d * f, pz + cz * d * f)) return false;
    }
    return true;
  };

  if (clearAlong(baseAng, step)) {
    return { x: px + Math.cos(baseAng) * step, z: pz + Math.sin(baseAng) * step, detourSign: preferSign, blocked: false };
  }

  const sign = preferSign >= 0 ? 1 : -1;
  for (const deg of STEER_OFFSETS_DEG) {
    const rad = (deg * Math.PI) / 180;
    for (const s of [sign, -sign]) {
      const ang = baseAng + rad * s;
      if (clearAlong(ang, step)) {
        return {
          x: px + Math.cos(ang) * step,
          z: pz + Math.sin(ang) * step,
          detourSign: s,
          blocked: false,
        };
      }
    }
  }

  // Fallback: try shorter step in any open direction
  const shortStep = Math.min(1.5, step);
  for (let i = 0; i < 8; i++) {
    const ang = baseAng + (i / 8) * Math.PI * 2;
    if (isWalkable(px + Math.cos(ang) * shortStep, pz + Math.sin(ang) * shortStep)) {
      return {
        x: px + Math.cos(ang) * shortStep,
        z: pz + Math.sin(ang) * shortStep,
        detourSign: sign,
        blocked: false,
      };
    }
  }

  return { x: tx, z: tz, detourSign: -sign, blocked: true };
}

/**
 * Lightweight bounded A* pathfinder on a coarse XZ grid for navigating dungeon rooms/corridors
 * or detours around large overworld obstacles.
 */
export function findGridPath(
  sx: number,
  sz: number,
  tx: number,
  tz: number,
  isOpen: (x: number, z: number) => boolean,
  cellSize = 2.4,
  maxExpanded = 480,
): Point2D[] {
  const toGrid = (x: number, z: number): [number, number] => [Math.round(x / cellSize), Math.round(z / cellSize)];
  const toWorld = (gx: number, gz: number): Point2D => ({ x: gx * cellSize, z: gz * cellSize });
  const keyOf = (gx: number, gz: number) => `${gx},${gz}`;

  const [sgx, sgz] = toGrid(sx, sz);
  const [tgx, tgz] = toGrid(tx, tz);
  if (sgx === tgx && sgz === tgz) return [{ x: tx, z: tz }];

  const startKey = keyOf(sgx, sgz);
  const goalKey = keyOf(tgx, tgz);
  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, string>();
  const coords = new Map<string, [number, number]>([[startKey, [sgx, sgz]]]);
  const closed = new Set<string>();
  const open: { key: string; gx: number; gz: number; f: number }[] = [
    { key: startKey, gx: sgx, gz: sgz, f: Math.hypot(tgx - sgx, tgz - sgz) },
  ];

  const dirs: [number, number, number][] = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
  ];

  let bestKey = startKey;
  let bestH = Math.hypot(tgx - sgx, tgz - sgz);
  let expanded = 0;

  while (open.length > 0 && expanded < maxExpanded) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    if (closed.has(cur.key)) continue;
    closed.add(cur.key);
    expanded++;

    if (cur.key === goalKey) {
      bestKey = goalKey;
      break;
    }

    const curG = gScore.get(cur.key) ?? 0;
    for (const [ox, oz, cost] of dirs) {
      const ngx = cur.gx + ox;
      const ngz = cur.gz + oz;
      const nk = keyOf(ngx, ngz);
      if (closed.has(nk)) continue;

      const wp = toWorld(ngx, ngz);
      if (nk !== goalKey && !isOpen(wp.x, wp.z)) continue;
      // Avoid diagonal corner-cutting through walls
      if (ox !== 0 && oz !== 0) {
        const a = toWorld(cur.gx + ox, cur.gz);
        const b = toWorld(cur.gx, cur.gz + oz);
        if (!isOpen(a.x, a.z) || !isOpen(b.x, b.z)) continue;
      }

      const nextG = curG + cost;
      const prevG = gScore.get(nk);
      if (prevG === undefined || nextG < prevG) {
        gScore.set(nk, nextG);
        cameFrom.set(nk, cur.key);
        coords.set(nk, [ngx, ngz]);
        const h = Math.hypot(tgx - ngx, tgz - ngz);
        if (h < bestH) {
          bestH = h;
          bestKey = nk;
        }
        open.push({ key: nk, gx: ngx, gz: ngz, f: nextG + h * 1.15 });
      }
    }
  }

  if (bestKey === startKey) return [];
  const rev: Point2D[] = [];
  let k: string | undefined = bestKey;
  while (k && k !== startKey) {
    const c = coords.get(k);
    if (c) rev.push(k === goalKey ? { x: tx, z: tz } : toWorld(c[0], c[1]));
    k = cameFrom.get(k);
  }
  rev.reverse();
  return rev;
}

export interface AutoQuestDecisionInput {
  hasBounty: boolean;
  bountyKind?: 'cull' | 'gather' | 'elder' | 'scout' | 'delve';
  readyToTurnIn: boolean;
  inDungeon: boolean;
  inTower: boolean;
  inTownSafe: boolean;
  wardenDist: number | null;
  hasNearbyDrop: boolean;
  hasObjectiveMonster: boolean;
  hasSelfDefenseThreat: boolean;
  atDungeonDoor: boolean;
  canEnterDungeon: boolean;
}

/**
 * Pure state-transition decision for Full-Auto Quest mode.
 */
export function decideAutoQuestPhase(i: AutoQuestDecisionInput): AutoQuestPhase {
  if (!i.hasBounty || i.inTower) return 'idle';

  if (i.readyToTurnIn) {
    if (i.inDungeon) return 'dungeon_exit';
    if (i.wardenDist !== null && i.wardenDist <= 3.0) return 'turn_in';
    if (!i.inTownSafe && i.hasSelfDefenseThreat) return 'combat';
    return 'return_town';
  }

  if (i.inDungeon) {
    if (i.hasObjectiveMonster || i.hasSelfDefenseThreat) return 'combat';
    return 'dungeon_clear';
  }

  if (i.bountyKind === 'delve' && i.atDungeonDoor) {
    if (!i.canEnterDungeon && i.hasSelfDefenseThreat) return 'combat';
    return 'dungeon_enter';
  }

  if (i.hasNearbyDrop) return 'collect';
  if (i.hasObjectiveMonster || i.hasSelfDefenseThreat) return 'combat';
  return 'travel';
}
