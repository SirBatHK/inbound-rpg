import type { Effect } from './effects';
import type { Element } from '../types';
import { stat } from './classes/helpers';

export interface ActiveDishBuff {
  id: string;
  left: number;
  dur: number;
}

export interface DishAuraSpec {
  radius: number;
  interval: number;
  healPct: number;
  allyDmgPct: number;
  allyDrPct: number;
  color: [number, number, number];
}

export interface DishElemMagicSpec {
  interval: number;
  radius: number;
  coef: number;
  elements: Element[];
}

export interface DishDef {
  id: string;
  name: string;
  nameZh: string;
  icon: string;
  tier: 'burst' | 'feast';
  /** Duration in seconds (burst: 45–90s, feast: 1200–2100s / 20–35 min). */
  duration: number;
  ingredients: [id: string, count: number][];
  desc: string;
  descZh: string;
  effects: Effect[];
  aura?: DishAuraSpec;
  elemMagic?: DishElemMagicSpec;
}

export const MAX_ACTIVE_DISHES = 3;

export const INGREDIENT_IDS = [
  'ing_greens',
  'ing_shroom',
  'ing_pork',
  'ing_crab',
  'ing_spice',
  'ing_salt',
  'ing_dragon_chili',
] as const;

export type IngredientId = typeof INGREDIENT_IDS[number];

/** Maps monster defId to its primary culinary ingredient drop. */
export const MONSTER_INGREDIENT: Record<string, IngredientId> = {
  sproutling: 'ing_greens',
  puffcap: 'ing_shroom',
  bristlehog: 'ing_pork',
  shellsnap: 'ing_crab',
  wisp: 'ing_spice',
  cragling: 'ing_salt',
};

export const DISHES: DishDef[] = [
  {
    id: 'pepper_skewer',
    name: 'Blazing Boar Skewer',
    nameZh: '爆炒辣肉串',
    icon: '🍢',
    tier: 'burst',
    duration: 45,
    ingredients: [['ing_pork', 1], ['ing_spice', 1]],
    desc: '45s burst: +32% Damage, +14% Crit Chance, +25% Fire Damage.',
    descZh: '45 秒爆發：全傷害 +32%、暴擊率 +14%、火焰傷害 +25%。',
    effects: [stat('damage', 0.32), stat('critChance', 0.14), stat('dmgFire', 0.25)],
  },
  {
    id: 'breeze_salad',
    name: 'Gale Greens Salad',
    nameZh: '疾風嫩芽沙拉',
    icon: '🥗',
    tier: 'burst',
    duration: 60,
    ingredients: [['ing_greens', 2], ['ing_shroom', 1]],
    desc: '60s burst: +30% Move Speed, +25% Attack Speed, +12% Cooldown Reduction.',
    descZh: '60 秒爆發：移動速度 +30%、攻擊速度 +25%、冷卻縮減 +12%。',
    effects: [stat('moveSpeed', 0.30), stat('attackSpeed', 0.25), stat('cdr', 0.12)],
  },
  {
    id: 'dragon_hotpot',
    name: 'Dragonflame Hotpot',
    nameZh: '龍焰椒麻鍋',
    icon: '🌋',
    tier: 'burst',
    duration: 90,
    ingredients: [['ing_pork', 2], ['ing_spice', 2], ['ing_dragon_chili', 1]],
    desc: '90s elemental storm: +20% Damage and automatically erupts fiery magic blasts around you every 1.4s.',
    descZh: '90 秒元素爆發：全傷害 +20%，並每 1.4 秒於身邊自動產生烈焰爆彈轟擊並燃燒周圍敵人！',
    effects: [stat('damage', 0.20), stat('dmgFire', 0.22)],
    elemMagic: { interval: 1.4, radius: 7.5, coef: 0.95, elements: ['fire'] },
  },
  {
    id: 'searing_steak',
    name: 'Rock-Salt Steak',
    nameZh: '岩鹽炙烤排',
    icon: '🥩',
    tier: 'feast',
    duration: 25 * 60,
    ingredients: [['ing_pork', 2], ['ing_salt', 1], ['ing_greens', 1]],
    desc: '25 min feast: +18% Damage, +20% Crit Damage, +12% Max Health.',
    descZh: '25 分鐘主菜：全傷害 +18%、暴擊傷害 +20%、最大生命 +12%。',
    effects: [stat('damage', 0.18), stat('critDamage', 0.20), stat('lifePct', 0.12)],
  },
  {
    id: 'iron_crab_pot',
    name: 'Iron Crab Hotpot',
    nameZh: '鐵甲蟹肉煲',
    icon: '🦀',
    tier: 'feast',
    duration: 30 * 60,
    ingredients: [['ing_crab', 2], ['ing_salt', 1], ['ing_shroom', 1]],
    desc: '30 min feast: +38% Armor, -16% Damage Taken, +15% All Resistances.',
    descZh: '30 分鐘主菜：護甲 +38%、所受傷害 -16%、全元素抗性 +15%。',
    effects: [stat('armorPct', 0.38), stat('damageTaken', -0.16, true), stat('resistAll', 0.15)],
  },
  {
    id: 'swift_ramen',
    name: 'Mushroom Swift Ramen',
    nameZh: '鮮菇疾行拉麵',
    icon: '🍜',
    tier: 'feast',
    duration: 20 * 60,
    ingredients: [['ing_shroom', 2], ['ing_greens', 2], ['ing_crab', 1]],
    desc: '20 min feast: +16% Move Speed, +15% Attack Speed, +25% Resource Gain.',
    descZh: '20 分鐘主菜：移動速度 +16%、攻擊速度 +15%、能量獲取 +25%。',
    effects: [stat('moveSpeed', 0.16), stat('attackSpeed', 0.15), stat('resourceGen', 0.25)],
  },
  {
    id: 'golden_soup',
    name: 'Golden Hearth Soup',
    nameZh: '黃金暖胃濃湯',
    icon: '🍲',
    tier: 'feast',
    duration: 30 * 60,
    ingredients: [['ing_greens', 2], ['ing_shroom', 2], ['ing_salt', 1]],
    desc: '30 min Aura: Golden aura heals you & nearby allies/summons every 2.5s (+14% Damage, -10% Damage Taken).',
    descZh: '30 分鐘光環料理：散發暖胃金光環，每 2.5 秒治療自己與周圍隊友／召喚物，並賦予全傷害 +14% 與減傷 10%！',
    effects: [stat('damage', 0.14), stat('damageTaken', -0.10, true), stat('lifeRegen', 3)],
    aura: { radius: 8.5, interval: 2.5, healPct: 0.04, allyDmgPct: 0.15, allyDrPct: 0.10, color: [0.96, 0.78, 0.28] },
  },
  {
    id: 'five_elem_feast',
    name: 'Five-Element Grand Feast',
    nameZh: '五味元素滿漢宴',
    icon: '🍱',
    tier: 'feast',
    duration: 35 * 60,
    ingredients: [['ing_pork', 2], ['ing_crab', 2], ['ing_spice', 2], ['ing_salt', 1], ['ing_dragon_chili', 2]],
    desc: '35 min Grand Feast: +15% Damage, +20% Armor, +12% Speed, Prismatic Aura, and unleashes Fire, Frost & Storm magic around you every 2.2s!',
    descZh: '35 分鐘滿漢盛宴：全傷害 +15%、護甲 +20%、攻速移速 +12%、星彩治療光環，且每 2.2 秒在身邊自動輪流施放火焰／寒霜／雷電元素魔法轟擊周圍敵人！',
    effects: [
      stat('damage', 0.15),
      stat('armorPct', 0.20),
      stat('moveSpeed', 0.12),
      stat('attackSpeed', 0.12),
      stat('resistAll', 0.12),
    ],
    aura: { radius: 9.0, interval: 3.0, healPct: 0.035, allyDmgPct: 0.15, allyDrPct: 0.10, color: [0.46, 0.85, 0.96] },
    elemMagic: { interval: 2.2, radius: 8.5, coef: 0.85, elements: ['fire', 'frost', 'storm'] },
  },
];

export const DISH: Record<string, DishDef> = Object.fromEntries(DISHES.map((d) => [d.id, d]));

export function formatDishDuration(seconds: number, zh: boolean): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s >= 60) {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    if (rem === 0) return zh ? `${m} 分鐘` : `${m}m`;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }
  return zh ? `${s} 秒` : `${s}s`;
}
