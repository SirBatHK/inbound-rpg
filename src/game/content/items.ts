import type { ClassId, EquipSlot, Rarity, SkillCategory } from '../types';
import type { StatId } from '../rules/stats';
import type { Effect } from './effects';
import { param, onCast, selfStatus, stat } from './classes/helpers';

export type ItemKind = 'weapon' | 'offhand' | 'armor' | 'jewelry';
export type BaseSlot = 'helm' | 'chest' | 'gloves' | 'legs' | 'boots' | 'amulet' | 'ring' | 'weapon' | 'offhand';

export interface ItemBase {
  id: string;
  name: string;
  kind: ItemKind;
  slot: BaseSlot;
  type?: string;
  hands?: 1 | 2;
  dmg?: [number, number];
  speed?: number;
  armor?: number;
  implicit?: { stat: StatId; value: number }[];
  shape: number;
  special?: boolean;
}

export const BASES: ItemBase[] = [
  { id: 'sword', name: 'Sword', kind: 'weapon', slot: 'weapon', type: 'sword', hands: 1, dmg: [10, 14], speed: 1.25, shape: 4 },
  { id: 'axe', name: 'Axe', kind: 'weapon', slot: 'weapon', type: 'axe', hands: 1, dmg: [11, 16], speed: 1.15, shape: 4, implicit: [{ stat: 'critDamage', value: 0.08 }] },
  { id: 'mace', name: 'Mace', kind: 'weapon', slot: 'weapon', type: 'mace', hands: 1, dmg: [12, 17], speed: 1.05, shape: 4, implicit: [{ stat: 'dmgVsCC', value: 0.1 }] },
  { id: 'greatsword', name: 'Greatsword', kind: 'weapon', slot: 'weapon', type: 'greatsword', hands: 2, dmg: [18, 26], speed: 0.95, shape: 4 },
  { id: 'greataxe', name: 'Greataxe', kind: 'weapon', slot: 'weapon', type: 'greataxe', hands: 2, dmg: [20, 28], speed: 0.9, shape: 4, implicit: [{ stat: 'critDamage', value: 0.12 }] },
  { id: 'staff', name: 'Staff', kind: 'weapon', slot: 'weapon', type: 'staff', hands: 2, dmg: [15, 21], speed: 1.0, shape: 5, implicit: [{ stat: 'resourceMax', value: 10 }] },
  { id: 'wand', name: 'Wand', kind: 'weapon', slot: 'weapon', type: 'wand', hands: 1, dmg: [9, 13], speed: 1.3, shape: 5, implicit: [{ stat: 'critChance', value: 0.03 }] },
  { id: 'shortbow', name: 'Bow', kind: 'weapon', slot: 'weapon', type: 'bow', hands: 2, dmg: [13, 19], speed: 1.1, shape: 5 },
  { id: 'armcannon', name: 'Arm Cannon', kind: 'weapon', slot: 'weapon', type: 'cannon', hands: 2, dmg: [120, 160], speed: 1.5, shape: 5, special: true, implicit: [{ stat: 'critChance', value: 0.15 }, { stat: 'attackSpeed', value: 0.25 }] },
  { id: 'dagger', name: 'Dagger', kind: 'weapon', slot: 'weapon', type: 'dagger', hands: 1, dmg: [8, 12], speed: 1.45, shape: 4, implicit: [{ stat: 'critChance', value: 0.04 }] },
  { id: 'cleaver', name: 'Chef Cleaver', kind: 'weapon', slot: 'weapon', type: 'cleaver', hands: 1, dmg: [10, 14], speed: 1.38, shape: 4, implicit: [{ stat: 'attackSpeed', value: 0.06 }, { stat: 'critChance', value: 0.03 }] },
  { id: 'shield', name: 'Shield', kind: 'offhand', slot: 'offhand', type: 'shield', armor: 10, shape: 8, implicit: [{ stat: 'block', value: 0.15 }] },
  { id: 'focus', name: 'Focus', kind: 'offhand', slot: 'offhand', type: 'focus', shape: 7, implicit: [{ stat: 'resourceRegen', value: 0.1 }, { stat: 'critChance', value: 0.02 }] },
  { id: 'quiver', name: 'Quiver', kind: 'offhand', slot: 'offhand', type: 'quiver', shape: 6, implicit: [{ stat: 'dmgRanged', value: 0.08 }, { stat: 'attackSpeed', value: 0.03 }] },
  { id: 'hood', name: 'Hood', kind: 'armor', slot: 'helm', armor: 6, shape: 6 },
  { id: 'jerkin', name: 'Jerkin', kind: 'armor', slot: 'chest', armor: 12, shape: 6 },
  { id: 'plating', name: 'Cyber Plating', kind: 'armor', slot: 'chest', armor: 160, shape: 6, special: true, implicit: [{ stat: 'resistAll', value: 0.25 }, { stat: 'lifePct', value: 0.5 }] },
  { id: 'robe', name: 'Robe', kind: 'armor', slot: 'chest', armor: 9, shape: 6, implicit: [{ stat: 'resistAll', value: 0.03 }] },
  { id: 'gloves', name: 'Gloves', kind: 'armor', slot: 'gloves', armor: 5, shape: 6 },
  { id: 'breeches', name: 'Breeches', kind: 'armor', slot: 'legs', armor: 8, shape: 6 },
  { id: 'boots', name: 'Boots', kind: 'armor', slot: 'boots', armor: 5, shape: 6, implicit: [{ stat: 'moveSpeed', value: 0.04 }] },
  { id: 'amulet', name: 'Amulet', kind: 'jewelry', slot: 'amulet', shape: 7, implicit: [{ stat: 'resistAll', value: 0.04 }] },
  { id: 'ring', name: 'Ring', kind: 'jewelry', slot: 'ring', shape: 7, implicit: [{ stat: 'critChance', value: 0.02 }] },
];
export const BASE: Record<string, ItemBase> = Object.fromEntries(BASES.map((b) => [b.id, b]));

export const TIERS: [minIlvl: number, name: string][] = [[1, 'Rough'], [10, 'Fine'], [22, 'Masterwork'], [36, 'Starforged'], [55, 'Inkbound']];
export const tierName = (ilvl: number): string => {
  let name = TIERS[0][1];
  for (const [min, n] of TIERS) if (ilvl >= min) name = n;
  return name;
};

export function slotsFor(base: ItemBase): EquipSlot[] {
  if (base.slot === 'ring') return ['ring1', 'ring2'];
  if (base.slot === 'weapon') return ['mainhand'];
  return [base.slot];
}

export type AffixScale = 'flat' | 'attr' | 'pct' | 'none';
export type SlotGroup = BaseSlot | 'armor' | 'jewelry' | 'any';

export interface AffixDef {
  id: string;
  stat: StatId | 'ranks';
  range: [number, number];
  scale: AffixScale;
  slots: SlotGroup[];
  weight: number;
  text: string;
  adj: string;
  group?: string;
  minIlvl?: number;
  whole?: boolean;
  classes?: ClassId[];
  category?: SkillCategory;
}

const ARMOR: SlotGroup[] = ['helm', 'chest', 'gloves', 'legs', 'boots'];
const affix = (d: AffixDef) => d;

export const AFFIXES: AffixDef[] = [
  affix({ id: 'might', stat: 'might', range: [3, 6], scale: 'attr', slots: ['any'], weight: 10, text: '+{v} Might', adj: 'Mighty', whole: true }),
  affix({ id: 'grace', stat: 'grace', range: [3, 6], scale: 'attr', slots: ['any'], weight: 10, text: '+{v} Grace', adj: 'Graceful', whole: true }),
  affix({ id: 'vigor', stat: 'vigor', range: [3, 6], scale: 'attr', slots: ['any'], weight: 10, text: '+{v} Vigor', adj: 'Hale', whole: true }),
  affix({ id: 'mind', stat: 'mind', range: [3, 6], scale: 'attr', slots: ['any'], weight: 10, text: '+{v} Mind', adj: 'Thoughtful', whole: true }),
  affix({ id: 'allAttrs', stat: 'allAttrs', range: [2, 3], scale: 'attr', slots: ['amulet'], weight: 3, text: '+{v} to all attributes', adj: 'Gifted', whole: true }),
  affix({ id: 'life', stat: 'life', range: [10, 20], scale: 'flat', slots: ['armor', 'jewelry', 'offhand'], weight: 10, text: '+{v} maximum health', adj: 'Stout', whole: true }),
  affix({ id: 'lifePct', stat: 'lifePct', range: [0.04, 0.08], scale: 'pct', slots: ['helm', 'chest', 'amulet'], weight: 5, text: '+{v} maximum health', adj: 'Hearty' }),
  affix({ id: 'lifeRegen', stat: 'lifeRegen', range: [0.6, 1.2], scale: 'flat', slots: ['armor', 'amulet'], weight: 5, text: '+{v} health per second', adj: 'Mending' }),
  affix({ id: 'lifeOnHit', stat: 'lifeOnHit', range: [1, 3], scale: 'flat', slots: ['weapon', 'gloves', 'ring'], weight: 5, text: '+{v} health per hit', adj: 'Thirsting', whole: true }),
  affix({ id: 'lifeOnKill', stat: 'lifeOnKill', range: [3, 6], scale: 'flat', slots: ['weapon', 'ring'], weight: 4, text: '+{v} health per kill', adj: 'Feasting', whole: true }),
  affix({ id: 'armor', stat: 'armor', range: [6, 12], scale: 'flat', slots: ['armor', 'offhand'], weight: 8, text: '+{v} armor', adj: 'Studded', whole: true }),
  affix({ id: 'armorPct', stat: 'armorPct', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'offhand'], weight: 5, text: '+{v} armor', adj: 'Plated' }),
  affix({ id: 'resistAll', stat: 'resistAll', range: [0.03, 0.06], scale: 'pct', slots: ['jewelry', 'chest', 'helm', 'legs'], weight: 4, text: '+{v} resistance to all elements', adj: 'Warded', group: 'resist' }),
  affix({ id: 'resistFire', stat: 'resistFire', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 4, text: '+{v} fire resistance', adj: 'Fireproof', group: 'resist' }),
  affix({ id: 'resistFrost', stat: 'resistFrost', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 4, text: '+{v} frost resistance', adj: 'Fur-lined', group: 'resist' }),
  affix({ id: 'resistStorm', stat: 'resistStorm', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 4, text: '+{v} storm resistance', adj: 'Grounded', group: 'resist' }),
  affix({ id: 'resistPoison', stat: 'resistPoison', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 4, text: '+{v} poison resistance', adj: 'Antidotal', group: 'resist' }),
  affix({ id: 'resistShadow', stat: 'resistShadow', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 3, text: '+{v} shadow resistance', adj: 'Lantern-lit', group: 'resist' }),
  affix({ id: 'resistHoly', stat: 'resistHoly', range: [0.06, 0.12], scale: 'pct', slots: ['armor', 'jewelry'], weight: 3, text: '+{v} holy resistance', adj: 'Consecrated', group: 'resist' }),
  affix({ id: 'dodge', stat: 'dodge', range: [0.02, 0.04], scale: 'pct', slots: ['boots', 'legs', 'amulet'], weight: 3, text: '+{v} chance to dodge', adj: 'Nimble' }),
  affix({ id: 'block', stat: 'block', range: [0.05, 0.1], scale: 'pct', slots: ['offhand'], weight: 3, text: '+{v} chance to block', adj: 'Bracing', classes: ['swordsman', 'cleric', 'starknight'] }),
  affix({ id: 'thorns', stat: 'thorns', range: [4, 8], scale: 'flat', slots: ['chest', 'legs', 'offhand'], weight: 3, text: '+{v} thorns', adj: 'Bramble', whole: true }),
  affix({ id: 'damage', stat: 'damage', range: [0.05, 0.1], scale: 'pct', slots: ['weapon', 'amulet', 'ring'], weight: 6, text: '+{v} damage', adj: 'Fierce' }),
  affix({ id: 'dmgPhysical', stat: 'dmgPhysical', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 4, text: '+{v} physical damage', adj: 'Honed', classes: ['swordsman', 'chef', 'merchant', 'starknight'] }),
  affix({ id: 'dmgFire', stat: 'dmgFire', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 4, text: '+{v} fire damage', adj: 'Smouldering', classes: ['elementalist', 'swordsman', 'chef'] }),
  affix({ id: 'dmgFrost', stat: 'dmgFrost', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 4, text: '+{v} frost damage', adj: 'Rimed', classes: ['elementalist', 'swordsman'] }),
  affix({ id: 'dmgStorm', stat: 'dmgStorm', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 4, text: '+{v} storm damage', adj: 'Crackling', classes: ['elementalist', 'swordsman'] }),
  affix({ id: 'dmgHoly', stat: 'dmgHoly', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 5, text: '+{v} holy damage', adj: 'Radiant', classes: ['cleric', 'starknight'] }),
  affix({ id: 'dmgShadow', stat: 'dmgShadow', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'], weight: 4, text: '+{v} shadow damage', adj: 'Dusky', classes: ['necromancer'] }),
  affix({ id: 'dmgSummon', stat: 'dmgSummon', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring', 'helm'], weight: 6, text: '+{v} summon damage', adj: 'Commanding', classes: ['necromancer', 'merchant'] }),
  affix({ id: 'summonHp', stat: 'summonHp', range: [0.1, 0.2], scale: 'pct', slots: ['chest', 'helm', 'offhand', 'amulet'], weight: 4, text: '+{v} summon health', adj: 'Undying', classes: ['necromancer', 'merchant'] }),
  affix({ id: 'healing', stat: 'healing', range: [0.08, 0.16], scale: 'pct', slots: ['chest', 'helm', 'amulet', 'offhand'], weight: 5, text: '+{v} healing power', adj: 'Blessed', classes: ['cleric', 'starknight'] }),
  affix({ id: 'dmgBasic', stat: 'dmgBasic', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'gloves'], weight: 3, text: '+{v} Basic skill damage', adj: 'Practised' }),
  affix({ id: 'dmgCore', stat: 'dmgCore', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'amulet', 'gloves'], weight: 3, text: '+{v} Core skill damage', adj: 'Devoted' }),
  affix({ id: 'dmgMastery', stat: 'dmgMastery', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'amulet', 'helm'], weight: 3, text: '+{v} Mastery skill damage', adj: 'Masterful' }),
  affix({ id: 'dmgDot', stat: 'dmgDot', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'amulet', 'legs'], weight: 3, text: '+{v} damage over time', adj: 'Festering' }),
  affix({ id: 'dmgVsElite', stat: 'dmgVsElite', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'ring'], weight: 4, text: '+{v} damage to elites', adj: 'Elderbane' }),
  affix({ id: 'dmgVsVulnerable', stat: 'dmgVsVulnerable', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'gloves', 'ring'], weight: 3, text: '+{v} damage to Vulnerable enemies', adj: 'Cruel' }),
  affix({ id: 'dmgVsCC', stat: 'dmgVsCC', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'gloves'], weight: 3, text: '+{v} damage to Stunned or Frozen enemies', adj: 'Merciless' }),
  affix({ id: 'dmgVsClose', stat: 'dmgVsClose', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'legs'], weight: 3, text: '+{v} damage to close enemies', adj: 'Brawling' }),
  affix({ id: 'dmgVsDistant', stat: 'dmgVsDistant', range: [0.08, 0.15], scale: 'pct', slots: ['weapon', 'amulet', 'legs'], weight: 3, text: '+{v} damage to distant enemies', adj: 'Far-seeing' }),
  affix({ id: 'dmgVsInjured', stat: 'dmgVsInjured', range: [0.1, 0.18], scale: 'pct', slots: ['weapon', 'ring'], weight: 3, text: '+{v} damage to injured enemies', adj: 'Finishing' }),
  affix({ id: 'critChance', stat: 'critChance', range: [0.02, 0.05], scale: 'pct', slots: ['gloves', 'ring', 'amulet', 'weapon'], weight: 6, text: '+{v} critical strike chance', adj: 'Keen' }),
  affix({ id: 'critDamage', stat: 'critDamage', range: [0.08, 0.18], scale: 'pct', slots: ['weapon', 'gloves', 'ring'], weight: 6, text: '+{v} critical strike damage', adj: 'Vicious' }),
  affix({ id: 'attackSpeed', stat: 'attackSpeed', range: [0.03, 0.07], scale: 'pct', slots: ['gloves', 'ring', 'weapon', 'amulet'], weight: 6, text: '+{v} attack speed', adj: 'Quick' }),
  affix({ id: 'moveSpeed', stat: 'moveSpeed', range: [0.04, 0.09], scale: 'pct', slots: ['boots', 'amulet'], weight: 6, text: '+{v} movement speed', adj: 'Swift' }),
  affix({ id: 'cdr', stat: 'cdr', range: [0.03, 0.06], scale: 'pct', slots: ['helm', 'amulet', 'ring'], weight: 5, text: '{v} shorter cooldowns', adj: 'Ready' }),
  affix({ id: 'costReduction', stat: 'costReduction', range: [0.04, 0.08], scale: 'pct', slots: ['amulet', 'helm', 'offhand'], weight: 4, text: 'Skills cost {v} less', adj: 'Thrifty' }),
  affix({ id: 'resourceGen', stat: 'resourceGen', range: [0.05, 0.1], scale: 'pct', slots: ['ring', 'amulet', 'weapon'], weight: 4, text: '+{v} resource generation', adj: 'Rousing' }),
  affix({ id: 'resourceMax', stat: 'resourceMax', range: [5, 12], scale: 'none', slots: ['helm', 'amulet', 'offhand'], weight: 3, text: '+{v} maximum resource', adj: 'Deep', whole: true }),
  affix({ id: 'resourceOnKill', stat: 'resourceOnKill', range: [2, 4], scale: 'none', slots: ['weapon', 'ring'], weight: 3, text: '+{v} resource per kill', adj: 'Reaping', whole: true }),
  affix({ id: 'potionHeal', stat: 'potionHeal', range: [0.08, 0.15], scale: 'pct', slots: ['chest', 'legs', 'amulet'], weight: 3, text: 'Tonics heal {v} more', adj: 'Brewer’s' }),
  affix({ id: 'potionCharges', stat: 'potionCharges', range: [1, 1], scale: 'none', slots: ['legs'], weight: 1, text: '+{v} tonic carried', adj: 'Pocketed', whole: true, minIlvl: 15 }),
  affix({ id: 'goldFind', stat: 'goldFind', range: [0.1, 0.2], scale: 'pct', slots: ['helm', 'ring', 'amulet'], weight: 3, text: '+{v} glint found', adj: 'Magpie’s' }),
  affix({ id: 'magicFind', stat: 'magicFind', range: [0.08, 0.15], scale: 'pct', slots: ['helm', 'ring', 'amulet'], weight: 3, text: '+{v} chance of finer finds', adj: 'Lucky' }),
  affix({ id: 'xpPct', stat: 'xpPct', range: [0.04, 0.08], scale: 'pct', slots: ['helm', 'amulet'], weight: 2, text: '+{v} experience', adj: 'Studious' }),
  affix({ id: 'statusDuration', stat: 'statusDuration', range: [0.06, 0.12], scale: 'pct', slots: ['weapon', 'gloves', 'amulet'], weight: 2, text: 'Effects you cause last {v} longer', adj: 'Lingering' }),
  affix({ id: 'rank', stat: 'ranks', range: [1, 2], scale: 'none', slots: ['helm', 'amulet', 'gloves', 'weapon'], weight: 5, text: '+{v} to {skill}', adj: 'Learned', whole: true }),
  affix({ id: 'rankCore', stat: 'ranks', range: [1, 1], scale: 'none', slots: ['amulet'], weight: 2, text: '+{v} to Core skills', adj: 'Scholar’s', whole: true, category: 'core', minIlvl: 20 }),
  affix({ id: 'rankBasic', stat: 'ranks', range: [1, 1], scale: 'none', slots: ['amulet', 'gloves'], weight: 2, text: '+{v} to Basic skills', adj: 'Drilled', whole: true, category: 'basic', minIlvl: 10 }),
];
export const AFFIX: Record<string, AffixDef> = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));

const CAPPED_PCT_STATS = new Set<StatId>([
  'critChance', 'dodge', 'block', 'cdr', 'costReduction', 'moveSpeed', 'attackSpeed',
  'resistAll', 'resistFire', 'resistFrost', 'resistStorm', 'resistPoison', 'resistShadow', 'resistHoly',
]);

export function highIlvlStep(ilvl: number): number {
  return Math.max(0, ilvl - 20);
}

/** Progressive high-ilvl scaling for weapon damage. */
export function weaponIlvlScale(ilvl: number): number {
  const k = Math.max(0, ilvl - 1);
  const high = highIlvlStep(ilvl);
  return (1 + 0.28 * k) * Math.pow(1 + high / 32, 1.35);
}

/** Progressive high-ilvl scaling for base armor. */
export function armorIlvlScale(ilvl: number): number {
  const k = Math.max(0, ilvl - 1);
  const high = highIlvlStep(ilvl);
  return (1 + 0.22 * k) * Math.pow(1 + high / 36, 1.25);
}

/** Progressive high-ilvl scaling for uncapped offensive / bonus percentage stats. */
export function powerPctIlvlScale(ilvl: number): number {
  const k = Math.max(0, ilvl - 1);
  const high = highIlvlStep(ilvl);
  return 1 + 0.016 * k + 0.024 * high * Math.pow(1 + high / 60, 0.35);
}

/** Gentle bounded scaling for capped utility / defensive chance stats. */
export function cappedPctIlvlScale(ilvl: number): number {
  const k = Math.max(0, ilvl - 1);
  return 1 + 0.008 * Math.min(k, 180);
}

export function isCappedPctStat(statId: StatId): boolean {
  return CAPPED_PCT_STATS.has(statId);
}

export function affixValue(a: AffixDef, roll: number, ilvl: number): number {
  const [lo, hi] = a.range;
  let v = lo + (hi - lo) * roll;
  const k = Math.max(0, ilvl - 1);
  const high = highIlvlStep(ilvl);
  if (a.scale === 'flat') {
    v *= (1 + 0.2 * k) * Math.pow(1 + high / 32, 1.3);
  } else if (a.scale === 'attr') {
    v *= (1 + 0.12 * k) * Math.pow(1 + high / 38, 1.2);
  } else if (a.scale === 'pct') {
    const capped = a.stat !== 'ranks' && CAPPED_PCT_STATS.has(a.stat);
    v *= capped ? cappedPctIlvlScale(ilvl) : powerPctIlvlScale(ilvl);
  } else if (a.scale === 'none') {
    if (a.stat === 'resourceMax' || a.stat === 'resourceOnKill') {
      v *= 1 + 0.02 * k;
    } else if (a.stat === 'ranks') {
      v += Math.floor(high / (a.id === 'rank' ? 35 : 50));
    }
  }
  if (a.whole) v = Math.max(1, Math.round(v));
  return v;
}

export interface AspectDef {
  id: string;
  name: string;
  desc: string;
  range: [number, number];
  format: 'pct' | 'int' | 'sec' | 'num';
  classes?: ClassId[];
  slots: SlotGroup[];
  passiveAuto?: boolean;
  effects: (v: number) => Effect[];
}

const GEAR: SlotGroup[] = ['any'];
export const ASPECTS: AspectDef[] = [
  { id: 'bulwark', name: 'Bulwark', desc: 'While you hold a barrier, you deal {v} more damage (×).', range: [0.1, 0.2], format: 'pct', slots: ['chest', 'offhand', 'amulet', 'helm'],
    effects: (v) => [{ kind: 'stat', stat: 'damage', value: v, more: true, when: 'barrier' }] },
  { id: 'wayfarer', name: 'Wayfarer’s', desc: '+{v} movement speed.', range: [0.1, 0.18], format: 'pct', slots: ['boots', 'amulet', 'legs'], effects: (v) => [stat('moveSpeed', v)] },
  { id: 'hearthward', name: 'Hearthward', desc: 'A blow that leaves you below 35% health gives a barrier of {v} of your health. Once every 30 seconds.', range: [0.2, 0.35], format: 'pct', slots: ARMOR,
    effects: (v) => [{ kind: 'trigger', on: 'hurt', when: 'injured', icd: 30, actions: [{ do: 'barrier', pct: v, duration: 6 }] }] },
  { id: 'thirsting', name: 'Thirsting', desc: 'Critical strikes mend {v} of your health.', range: [0.01, 0.02], format: 'pct', slots: ['weapon', 'gloves', 'ring'],
    effects: (v) => [{ kind: 'trigger', on: 'crit', icd: 0.3, actions: [{ do: 'heal', pct: v }] }] },
  { id: 'elderbane', name: 'Elderbane', desc: 'You deal {v} more damage (×) to elites.', range: [0.15, 0.3], format: 'pct', slots: ['weapon', 'amulet', 'ring', 'gloves'], effects: (v) => [stat('dmgVsElite', v, true)] },
  { id: 'magpie', name: 'Magpie’s', desc: '+{v} glint found and chance of finer finds.', range: [0.2, 0.4], format: 'pct', slots: ['helm', 'ring', 'amulet'], effects: (v) => [stat('goldFind', v), stat('magicFind', v * 0.6)] },
  { id: 'stormcall', name: 'Stormcaller’s', desc: 'Critical strikes call down lightning on the target for {v} weapon damage.', range: [0.6, 1.2], format: 'pct', slots: ['weapon', 'gloves', 'amulet'],
    effects: (v) => [{ kind: 'trigger', on: 'crit', icd: 0.5, actions: [{ do: 'explode', radius: 1.6, coef: v, element: 'storm' }] }] },
  { id: 'frostbitten', name: 'Frostbitten', desc: 'Your hits Chill enemies by {v}.', range: [0.08, 0.15], format: 'pct', slots: ['weapon', 'gloves', 'ring', 'boots'],
    effects: (v) => [{ kind: 'onHit', status: 'chill', duration: 3, potency: v }] },
  { id: 'kindled', name: 'Kindled', desc: 'Your hits have a 20% chance to set enemies Burning for {v} of the blow over 3 seconds.', range: [0.5, 1.0], format: 'pct', slots: ['weapon', 'gloves', 'ring'],
    effects: (v) => [{ kind: 'onHit', status: 'burn', chance: 0.2, duration: 3, potency: v }] },
  { id: 'twinblade', name: 'Twinblade', classes: ['swordsman'], desc: 'Heavy Cleave strikes a second time, for {v} of the damage.', range: [0.4, 0.7], format: 'pct', slots: ['weapon', 'gloves', 'amulet'],
    effects: (v) => [param('sw_cleave', 'echo', 'set', v)] },
  { id: 'flamewake', name: 'Flamewake', classes: ['swordsman'], desc: 'Flame Arc sends {v} additional wave(s).', range: [1, 2], format: 'int', slots: ['weapon', 'amulet', 'gloves'],
    effects: (v) => [param('sw_flame_arc', 'count', 'add', Math.round(v))] },
  { id: 'ironbound', name: 'Ironbound', classes: ['swordsman'], desc: 'Iron Guard’s barrier is {v} stronger, and it Rallies you.', range: [0.2, 0.4], format: 'pct', slots: ARMOR,
    effects: (v) => [param('sw_iron_guard', 'pct', 'mul', 1 + v), onCast('sw_iron_guard', selfStatus('rally', 5, 0.2))] },
  { id: 'trefoil', name: 'Trefoil', classes: ['elementalist'], desc: 'Ember Bolt throws {v} more bolts.', range: [1, 2], format: 'int', slots: ['weapon', 'amulet', 'gloves'],
    effects: (v) => [param('el_ember_bolt', 'count', 'add', Math.round(v))] },
  { id: 'tempest', name: 'Tempest', classes: ['elementalist'], desc: 'Chain Lightning leaps {v} more times.', range: [2, 4], format: 'int', slots: ['weapon', 'gloves', 'ring'],
    effects: (v) => [param('el_chain_lightning', 'jumps', 'add', Math.round(v))] },
  { id: 'cataclysm_a', name: 'Starfall', classes: ['elementalist'], desc: 'Meteor Strike drops {v} more meteor(s) nearby.', range: [1, 2], format: 'int', slots: ['weapon', 'amulet', 'chest'],
    effects: (v) => [param('el_meteor', 'count', 'add', Math.round(v)), param('el_meteor', 'scatter', 'set', 3.0)] },
  { id: 'seraphic', name: 'Seraphic', classes: ['cleric', 'starknight'], desc: 'Holy skills deal {v} more damage (×).', range: [0.18, 0.35], format: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'],
    effects: (v) => [stat('dmgHoly', v, true)] },
  { id: 'star_thorns', name: 'Star-Thorned', classes: ['starknight'], desc: '+{v} Thorns and +22% Armor.', range: [24, 52], format: 'int', slots: ['chest', 'legs', 'offhand', 'amulet'],
    effects: (v) => [stat('thorns', Math.round(v)), stat('armorPct', 0.22)] },
  { id: 'sanctified', name: 'Sanctified', classes: ['cleric'], desc: 'Healing Prayer heals {v} more and grants Sacred Blessing.', range: [0.15, 0.3], format: 'pct', slots: ARMOR,
    effects: (v) => [param('cl_heal', 'pct', 'add', v), onCast('cl_heal', selfStatus('blessing', 6, 0.2))] },
  { id: 'necrolord', name: 'Necrolord’s', classes: ['necromancer'], desc: '+{v} maximum active Summon(s) and +20% Summon damage.', range: [1, 2], format: 'int', slots: ['helm', 'amulet', 'offhand', 'weapon'],
    effects: (v) => [stat('summonCap', Math.round(v)), stat('dmgSummon', 0.2)] },
  { id: 'legion_a', name: 'Legion-Bearer’s', desc: '+{v} maximum active Summon(s), and Summons gain +15% health and +15% damage.', range: [1, 2], format: 'int', slots: ['chest', 'legs', 'boots', 'ring', 'amulet', 'offhand'],
    effects: (v) => [stat('summonCap', Math.round(v)), stat('summonHp', 0.15), stat('dmgSummon', 0.15)] },
  { id: 'bonecall', name: 'Bonecaller’s', classes: ['necromancer'], desc: 'Summons deal {v} more damage (×).', range: [0.2, 0.38], format: 'pct', slots: ['weapon', 'gloves', 'ring', 'amulet'],
    effects: (v) => [stat('dmgSummon', v, true)] },
  { id: 'auto_chain', name: 'Arc-Conductor’s', passiveAuto: true, desc: 'Critical strikes have a {v} chance to passively auto-cast Chain Lightning (2.5s cooldown).', range: [0.35, 0.65], format: 'pct', slots: ['weapon', 'ring', 'amulet', 'gloves'],
    effects: (v) => [{ kind: 'trigger', on: 'crit', chance: Math.min(1, v), icd: 2.5, actions: [{ do: 'autoCast', skill: 'el_chain_lightning', scale: 0.85 }] }] },
  { id: 'auto_frost_nova', name: 'Frostweave', passiveAuto: true, desc: 'Taking damage passively auto-casts Frost Nova around you at {v} power (5s cooldown).', range: [0.8, 1.3], format: 'pct', slots: ['chest', 'legs', 'boots', 'offhand'],
    effects: (v) => [{ kind: 'trigger', on: 'hurt', icd: 5, actions: [{ do: 'autoCast', skill: 'el_frost_nova', scale: v }] }] },
  { id: 'auto_flame_arc', name: 'Flame-Echoing', passiveAuto: true, desc: 'Basic skill hits have a {v} chance to passively auto-cast Flame Arc (2.2s cooldown).', range: [0.25, 0.5], format: 'pct', slots: ['weapon', 'gloves', 'amulet'],
    effects: (v) => [{ kind: 'trigger', on: 'hit', tag: 'basic', chance: Math.min(1, v), icd: 2.2, actions: [{ do: 'autoCast', skill: 'sw_flame_arc', scale: 0.85 }] }] },
  { id: 'auto_judgment', name: 'Judgment-Calling', passiveAuto: true, desc: 'Your hits have a {v} chance to passively call down Pillar of Light on the target (4s cooldown).', range: [0.2, 0.4], format: 'pct', slots: ['weapon', 'helm', 'amulet', 'ring'],
    effects: (v) => [{ kind: 'trigger', on: 'hit', chance: Math.min(1, v), icd: 4, actions: [{ do: 'autoCast', skill: 'cl_judgment', scale: 0.9 }] }] },
  { id: 'auto_skeleton', name: 'Grave-Calling', passiveAuto: true, desc: 'Killing an enemy has a {v} chance to passively auto-cast Raise Skeleton (4s cooldown).', range: [0.35, 0.7], format: 'pct', slots: ['helm', 'chest', 'offhand', 'amulet'],
    effects: (v) => [{ kind: 'trigger', on: 'kill', chance: Math.min(1, v), icd: 4, actions: [{ do: 'autoCast', skill: 'ne_raise_skeleton' }] }] },
  { id: 'auto_meteor', name: 'Meteor-Caller’s', passiveAuto: true, desc: 'Casting a Core skill has a {v} chance to passively drop Meteor Strike on your target (5s cooldown).', range: [0.25, 0.45], format: 'pct', slots: ['weapon', 'amulet', 'gloves', 'ring'],
    effects: (v) => [{ kind: 'trigger', on: 'cast', tag: 'core', chance: Math.min(1, v), icd: 5, actions: [{ do: 'autoCast', skill: 'el_meteor', scale: 0.85 }] }] },
];
export const ASPECT: Record<string, AspectDef> = Object.fromEntries(ASPECTS.map((a) => [a.id, a]));

export interface UniqueDef {
  id: string;
  name: string;
  base: string;
  classes?: ClassId[];
  flavor: string;
  affixes: string[];
  grantSkill?: string;
  power: AspectDef;
  minIlvl: number;
}

export const UNIQUES: UniqueDef[] = [
  { id: 'hearthkeeper', name: 'Hearthkeeper’s Ward', base: 'shield', classes: ['swordsman', 'cleric', 'starknight'], minIlvl: 8, affixes: ['might', 'life', 'armorPct'],
    grantSkill: 'u_hearth_slam',
    flavor: 'Hung over a door in Hearthmere for a hundred winters.',
    power: { id: 'u_hearthkeeper', name: '', desc: 'Steel Slash strikes twice and grants {v} damage reduction. Unlocks Unique Skill: Hearthquake Slam.', range: [0.1, 0.2], format: 'pct', slots: GEAR,
      effects: (v) => [param('sw_slash', 'hits', 'set', 2), stat('damageTaken', -v, true), { kind: 'grantSkill', skill: 'u_hearth_slam' }] } },
  { id: 'ashenstaff', name: 'The Ashen Staff', base: 'staff', classes: ['elementalist'], minIlvl: 8, affixes: ['mind', 'dmgFire', 'critChance'],
    grantSkill: 'u_cinder_nova',
    flavor: 'It is warm to hold, even in the snow.',
    power: { id: 'u_ashenstaff', name: '', desc: 'Enemies you kill burst into embers for {v} weapon damage. Unlocks Unique Skill: Cinder Detonation.', range: [0.8, 1.4], format: 'pct', slots: GEAR,
      effects: (v) => [{ kind: 'trigger', on: 'kill', actions: [{ do: 'explode', radius: 2.6, coef: v, element: 'fire' }] }, { kind: 'grantSkill', skill: 'u_cinder_nova' }] } },
  { id: 'sunmace', name: 'Dawnbreaker Mace', base: 'mace', classes: ['cleric', 'starknight'], minIlvl: 8, affixes: ['mind', 'dmgHoly', 'healing'],
    grantSkill: 'u_dawn_sanctuary',
    flavor: 'Its light never dims, even in the deepest crypt.',
    power: { id: 'u_sunmace', name: '', desc: 'Your hits apply Sunder (DEF down) and Holy damage deals {v} more (×). Unlocks Unique Skill: Dawn Consecration.', range: [0.22, 0.4], format: 'pct', slots: GEAR,
      effects: (v) => [{ kind: 'onHit', status: 'sunder', duration: 6, potency: 0.2 }, stat('dmgHoly', v, true), { kind: 'grantSkill', skill: 'u_dawn_sanctuary' }] } },
  { id: 'bonecrown', name: 'Crown of the Bone King', base: 'hood', classes: ['necromancer'], minIlvl: 8, affixes: ['mind', 'dmgSummon', 'summonHp'],
    grantSkill: 'u_bone_nova',
    flavor: 'Whispering bones kneel before its wearer.',
    power: { id: 'u_bonecrown', name: '', desc: '+{v} max Summons and Unholy Frenzy lasts 5s longer. Unlocks Unique Skill: Bone Resonance.', range: [1, 2], format: 'int', slots: GEAR,
      effects: (v) => [stat('summonCap', Math.round(v)), param('ne_frenzy', 'duration', 'add', 5), { kind: 'grantSkill', skill: 'u_bone_nova' }] } },
  { id: 'wayboots', name: 'Boots of the Long Road', base: 'boots', minIlvl: 5, affixes: ['vigor', 'moveSpeed', 'dodge'],
    grantSkill: 'u_mirage_blink',
    flavor: 'Resoled more times than anyone can count.',
    power: { id: 'u_wayboots', name: '', desc: 'After you Evade, your next attack deals {v} more damage (×). Unlocks Unique Skill: Mirage Blink.', range: [0.4, 0.7], format: 'pct', slots: GEAR,
      effects: (v) => [onCast('evade', selfStatus('ambush', 3, v, 1)), { kind: 'grantSkill', skill: 'u_mirage_blink' }] } },
  { id: 'starglass', name: 'Starglass Ring', base: 'ring', minIlvl: 12, affixes: ['critChance', 'critDamage', 'grace'],
    grantSkill: 'u_starfall_barrage',
    flavor: 'A sliver of night sky, set in brass.',
    power: { id: 'u_starglass', name: '', desc: 'Critical strikes take {v} off your cooldowns. Unlocks Unique Skill: Starfall Barrage.', range: [0.2, 0.4], format: 'sec', slots: GEAR,
      effects: (v) => [{ kind: 'trigger', on: 'crit', icd: 0.4, actions: [{ do: 'cooldowns', seconds: v }] }, { kind: 'grantSkill', skill: 'u_starfall_barrage' }] } },
  { id: 'longwalk', name: 'Crown of the Long Walk', base: 'hood', minIlvl: 20, affixes: ['allAttrs', 'xpPct', 'lifePct'],
    grantSkill: 'u_prism_burst',
    flavor: 'Woven from a thread of every country.',
    power: { id: 'u_longwalk', name: '', desc: '+{v} to every skill you know. Unlocks Unique Skill: Prismatic Convergence.', range: [1, 1], format: 'int', slots: GEAR,
      effects: (v) => [{ kind: 'ranks', value: Math.round(v) }, { kind: 'grantSkill', skill: 'u_prism_burst' }] } },
  { id: 'dragoncleaver', name: 'Dragonflame Cleaver', base: 'cleaver', classes: ['chef'], minIlvl: 8, affixes: ['grace', 'attackSpeed', 'dmgFire'],
    grantSkill: 'u_cinder_nova',
    flavor: 'Tempered over dragon-fire embers; every slice sears on contact.',
    power: { id: 'u_dragoncleaver', name: '', desc: 'Julienne Flurry strikes with blazing heat, increasing Fire & Physical damage by {v} (×) and igniting foes. Unlocks Unique Skill: Cinder Detonation.', range: [0.22, 0.38], format: 'pct', slots: GEAR,
      effects: (v) => [stat('dmgFire', v, true), stat('dmgPhysical', v * 0.75, true), { kind: 'onHit', status: 'burn', duration: 3.5, potency: 0.45 }, { kind: 'grantSkill', skill: 'u_cinder_nova' }] } },
  { id: 'midaspouch', name: 'Midas Coin Pouch', base: 'focus', classes: ['merchant'], minIlvl: 8, affixes: ['mind', 'goldFind', 'dmgSummon'],
    grantSkill: 'u_starfall_barrage',
    flavor: 'The heavier it gets, the louder the monsters scramble to serve its owner.',
    power: { id: 'u_midaspouch', name: '', desc: '+{v} max hired monster(s), +100% Glint found, and Gilded Volley hurls 2 extra gold coins. Unlocks Unique Skill: Starfall Barrage.', range: [1, 2], format: 'int', slots: GEAR,
      effects: (v) => [stat('summonCap', Math.round(v)), stat('goldFind', 1.0), param('me_coin_toss', 'count', 'add', 2), { kind: 'grantSkill', skill: 'u_starfall_barrage' }] } },
  { id: 'starwall', name: 'Aegis of the Starwall', base: 'shield', classes: ['starknight'], minIlvl: 8, affixes: ['vigor', 'armorPct', 'thorns'],
    grantSkill: 'u_star_aegis',
    flavor: 'Hammered from fallen starlight; every blow struck against it answers in blinding radiance.',
    power: { id: 'u_starwall', name: '', desc: '+45% Armor, +{v} Thorns, and taking damage triggers a passive Holy counter-burst (2s CD). Unlocks Unique Skill: Starwall Retribution.', range: [45, 90], format: 'int', slots: GEAR,
      effects: (v) => [stat('armorPct', 0.45), stat('thorns', Math.round(v)), { kind: 'trigger', on: 'hurt', icd: 2.0, actions: [{ do: 'explode', radius: 3.0, coef: 1.1, element: 'holy' }] }, { kind: 'grantSkill', skill: 'u_star_aegis' }] } },
];
export const UNIQUE: Record<string, UniqueDef> = Object.fromEntries(UNIQUES.map((u) => [u.id, u]));

export const RARITY_INFO: Record<Rarity, { name: string; affixes: [number, number]; sell: number }> = {
  common: { name: 'Common', affixes: [0, 0], sell: 1 },
  magic: { name: 'Magic', affixes: [1, 2], sell: 2 },
  rare: { name: 'Rare', affixes: [3, 4], sell: 4 },
  legendary: { name: 'Legendary', affixes: [3, 3], sell: 8 },
  unique: { name: 'Unique', affixes: [3, 3], sell: 10 },
};

export interface MaterialDef { id: string; name: string; desc: string; value: number; color: [number, number, number] }

export const MATERIALS: MaterialDef[] = [
  { id: 'sprout_leaf', name: 'Sprout Leaf', desc: 'Still a little wriggly.', value: 4, color: [116, 168, 90] },
  { id: 'puff_spore', name: 'Puff Spore', desc: 'Do not sneeze near it.', value: 6, color: [224, 92, 70] },
  { id: 'hog_bristle', name: 'Hog Bristle', desc: 'Stiff as a nail.', value: 9, color: [176, 128, 84] },
  { id: 'wisp_ember', name: 'Wisp Ember', desc: 'Cool to the touch.', value: 12, color: [136, 180, 216] },
  { id: 'crag_shard', name: 'Crag Shard', desc: 'Hums when struck.', value: 18, color: [150, 142, 132] },
  { id: 'snap_claw', name: 'Snap Claw', desc: 'Mind your fingers.', value: 8, color: [226, 176, 52] },
  { id: 'scrap', name: 'Iron Scrap', desc: 'What is left of plain and magic gear. The smith wants it.', value: 2, color: [150, 142, 132] },
  { id: 'thread', name: 'Gilded Thread', desc: 'Picked out of rare gear. Used to enchant.', value: 6, color: [226, 176, 52] },
  { id: 'inkstone', name: 'Inkstone', desc: 'A drop of the dark, set hard. Left by legendary gear.', value: 20, color: [74, 77, 94] },
  { id: 'nullink', name: 'Nullink Crystal', desc: 'Salvaged from legendary & unique gear. Used at the smith to revoke an unwanted affix line and concentrate remaining stats.', value: 35, color: [164, 108, 224] },
  { id: 'ing_greens', name: 'Wild Greens', desc: 'Crisp wild greens harvested from sproutlings. Great for speed salads and soups.', value: 4, color: [108, 186, 88] },
  { id: 'ing_shroom', name: 'Forest Mushroom', desc: 'Aromatic mushrooms from puffcaps. Adds umami depth to ramen and broths.', value: 6, color: [212, 124, 86] },
  { id: 'ing_pork', name: 'Marbled Boar Meat', desc: 'Prime cut from bristlehogs. Essential for sizzling skewers and steaks.', value: 9, color: [214, 84, 72] },
  { id: 'ing_crab', name: 'Sea Crab Roe', desc: 'Rich golden crab roe from shellsnaps. Prized for hearty defensive hotpots.', value: 10, color: [236, 168, 56] },
  { id: 'ing_spice', name: 'Ember Spice', desc: 'Sparkling elemental spice from wisps. Ignites fiery dishes.', value: 12, color: [242, 114, 46] },
  { id: 'ing_salt', name: 'Crag Rock Salt', desc: 'Mineral-rich salt from craglings. Locks flavor into long-lasting feasts.', value: 14, color: [198, 206, 218] },
  { id: 'ing_dragon_chili', name: 'Dragonflame Chili', desc: 'Rare fiery pepper from elites & bosses. Unleashes ambient elemental magic in gourmet feasts!', value: 28, color: [228, 44, 34] },
];
export const MATERIAL: Record<string, MaterialDef> = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

export const RARE_FIRST = ['Bramble', 'Gloom', 'Hearth', 'Ash', 'Thorn', 'Dusk', 'Ember', 'Rime', 'Storm', 'Moss', 'Iron', 'Hollow', 'Wren', 'Briar', 'Ink', 'Lantern', 'Cinder', 'Tallow', 'Raven', 'Fern', 'Quill', 'Saltmarsh', 'Larch', 'Kestrel'];
export const RARE_SECOND: Record<BaseSlot, string[]> = {
  weapon: ['Bite', 'Edge', 'Fang', 'Song', 'Reaver', 'Whisper', 'Brand', 'Spite', 'Thorn'],
  offhand: ['Ward', 'Bulwark', 'Wall', 'Eye', 'Lamp', 'Keeper'],
  helm: ['Crown', 'Cowl', 'Brow', 'Visage', 'Hood'],
  chest: ['Coat', 'Mantle', 'Shell', 'Hide', 'Carapace'],
  gloves: ['Grip', 'Grasp', 'Touch', 'Knuckles', 'Fist'],
  legs: ['Stride', 'Legguards', 'Wraps', 'Greaves'],
  boots: ['Tread', 'Step', 'Road', 'Trail', 'Heels'],
  amulet: ['Charm', 'Locket', 'Heart', 'Token', 'Talisman'],
  ring: ['Loop', 'Band', 'Coil', 'Circle', 'Seal'],
};
