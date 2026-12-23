import type { Character } from '../state/character';
import { DISH, MAX_ACTIVE_DISHES, type ActiveDishBuff, type DishDef } from '../content/cooking';
import { materialCount, spendMaterial } from './inventory';
import { rankOf } from './tree';

export interface CookResult {
  ok: boolean;
  reason?: string;
  dish?: DishDef;
  buff?: ActiveDishBuff;
}

/** Checks whether the character currently holds all ingredients needed for a dish. */
export function canCookDish(char: Character, dishId: string): boolean {
  const dish = DISH[dishId];
  if (!dish) return false;
  return dish.ingredients.every(([id, need]) => materialCount(char, id) >= need);
}

/** Computes effective dish duration, scaled by Chef passive Iron Stomach (ch_p_gourmet: +25% per rank). */
export function effectiveDishDuration(char: Character, dish: DishDef): number {
  const gourmet = rankOf(char.tree, 'ch_p_gourmet');
  return Math.round(dish.duration * (1 + gourmet * 0.25));
}

/**
 * Spends required ingredients and applies the cooked dish buff to the character.
 * Up to MAX_ACTIVE_DISHES (3) dishes can be active simultaneously; re-cooking the same dish refreshes it,
 * and cooking a 4th dish replaces the one with the least remaining time.
 */
export function cookDish(char: Character, dishId: string): CookResult {
  const dish = DISH[dishId];
  if (!dish) return { ok: false, reason: 'Unknown recipe.' };
  if (!canCookDish(char, dishId)) return { ok: false, reason: 'Not enough ingredients.' };

  for (const [id, need] of dish.ingredients) {
    spendMaterial(char, id, need);
  }

  const dur = effectiveDishDuration(char, dish);
  const buff: ActiveDishBuff = { id: dish.id, left: dur, dur };
  if (!char.cookedBuffs) char.cookedBuffs = [];

  const idx = char.cookedBuffs.findIndex((b) => b.id === dish.id);
  if (idx >= 0) {
    char.cookedBuffs[idx] = buff;
  } else if (char.cookedBuffs.length < MAX_ACTIVE_DISHES) {
    char.cookedBuffs.push(buff);
  } else {
    let minIdx = 0;
    for (let i = 1; i < char.cookedBuffs.length; i++) {
      if (char.cookedBuffs[i].left < char.cookedBuffs[minIdx].left) minIdx = i;
    }
    char.cookedBuffs[minIdx] = buff;
  }

  return { ok: true, dish, buff };
}
