const COMPACT_SUFFIXES = ['', 'k', 'M', 'B', 'T', 'P', 'E'] as const;

/**
 * Formats a number into at most 4 digits with compact SI-style suffixes:
 *   0..9,999        -> "0".."9999"
 *   10,000          -> "10k"
 *   1,000,000       -> "1000k"
 *   10,000,000      -> "10M"
 *   10,000,000,000  -> "10B"
 *   10^13           -> "10T"
 *   10^16           -> "10P"
 *   10^19           -> "10E"
 */
export function formatCompactNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const sign = n < 0 ? '-' : '';
  let v = Math.round(Math.abs(n));
  let idx = 0;
  while (v >= 10000 && idx < COMPACT_SUFFIXES.length - 1) {
    v = Math.round(v / 1000);
    idx++;
  }
  return `${sign}${v}${COMPACT_SUFFIXES[idx]}`;
}

export type CompassDir = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';

const COMPASS_DIRS: readonly { key: CompassDir; zh: string; en: string }[] = [
  { key: 'N', zh: '北', en: 'N' },
  { key: 'NE', zh: '東北', en: 'NE' },
  { key: 'E', zh: '東', en: 'E' },
  { key: 'SE', zh: '東南', en: 'SE' },
  { key: 'S', zh: '南', en: 'S' },
  { key: 'SW', zh: '西南', en: 'SW' },
  { key: 'W', zh: '西', en: 'W' },
  { key: 'NW', zh: '西北', en: 'NW' },
];

/**
 * Computes the 8-way cardinal/intercardinal direction from world XZ delta (dx, dz),
 * matching the minimap coordinate system where North = (0, -1) and East = (+1, 0).
 */
export function relativeCompassDir(dx: number, dz: number): { key: CompassDir; zh: string; en: string } {
  const deg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
  const idx = Math.floor(((deg + 22.5) % 360) / 45);
  return COMPASS_DIRS[idx] ?? COMPASS_DIRS[0];
}
