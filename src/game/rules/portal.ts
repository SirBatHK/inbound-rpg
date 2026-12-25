import type { ZoneRef } from '../state/character';

export interface TownReturnPortal {
  /** Center of the town where the return portal stands */
  townX: number;
  townZ: number;
  townName: string;
  /** World coordinates of the return portal inside the town plaza */
  portalX: number;
  portalZ: number;
  /** Exact departure location the player returns to */
  destKind: 'overworld' | 'dungeon';
  destX: number;
  destZ: number;
  destName: string;
  /** Preserved dungeon metadata when portaling back to town from a regular dungeon */
  dungeonRef?: Extract<ZoneRef, { kind: 'dungeon' }>;
  dungeonBiomeId?: string;
}

export const TOWN_SPIRE_OFFSET = { x: 0, z: 0 } as const;
export const TOWN_WAYSTONE_OFFSET = { x: 6.0, z: 2.0 } as const;
export const TOWN_PORTAL_OFFSET = { x: -5.5, z: 2.0 } as const;

export function townPortalPosition(townX: number, townZ: number): { x: number; z: number } {
  return {
    x: townX + TOWN_PORTAL_OFFSET.x,
    z: townZ + TOWN_PORTAL_OFFSET.z,
  };
}

export function shouldCreateReturnPortal(opts: {
  destIsTown: boolean;
  destTownX: number;
  destTownZ: number;
  destTownSafeRadius: number;
  fromInOverworld: boolean;
  fromInTower: boolean;
  fromX: number;
  fromZ: number;
}): boolean {
  if (!opts.destIsTown) return false;
  if (opts.fromInTower) return false;
  if (!opts.fromInOverworld) return true;
  const dist = Math.hypot(opts.fromX - opts.destTownX, opts.fromZ - opts.destTownZ);
  return dist > Math.max(16, opts.destTownSafeRadius || 30);
}

export function pickHomeTownWaypoint<T extends { x: number; z: number; name: string }>(
  ways: readonly T[],
  attuned: T,
  isTownAt: (x: number, z: number) => boolean,
  playerX: number,
  playerZ: number,
): T {
  if (isTownAt(attuned.x, attuned.z)) return attuned;
  const towns = ways.filter((w) => isTownAt(w.x, w.z));
  if (towns.length) {
    return towns.reduce((best, w) =>
      Math.hypot(w.x - playerX, w.z - playerZ) < Math.hypot(best.x - playerX, best.z - playerZ) ? w : best,
    );
  }
  return { x: 0, z: 0, name: 'Hearthmere' } as T;
}
