import type { Rarity } from '../types';
import { RARITIES } from '../types';
import type { Character, PetConfig } from '../state/character';
import { salvageYield, type ItemInstance } from './items';
import { addMaterial, addToBag } from './inventory';

export interface AutoSalvageResult {
  action: 'salvaged' | 'bagged' | 'full';
  materials?: { id: string; n: number }[];
}

export function shouldAutoSalvage(pet: PetConfig | undefined, item: ItemInstance): boolean {
  return !!pet && pet.enabled && !!pet.autoSalvage[item.rarity];
}

export function applyAutoSalvagePreset(pet: PetConfig, maxRarity: Rarity | 'none'): void {
  const limit = maxRarity === 'none' ? -1 : RARITIES.indexOf(maxRarity);
  for (let i = 0; i < RARITIES.length; i++) {
    pet.autoSalvage[RARITIES[i]] = i <= limit;
  }
}

export function activeAutoSalvageRarities(pet: PetConfig): Rarity[] {
  return RARITIES.filter((r) => !!pet.autoSalvage[r]);
}

export function processItemPickup(char: Character, item: ItemInstance, allowAutoSalvage = true): AutoSalvageResult {
  if (allowAutoSalvage && shouldAutoSalvage(char.pet, item)) {
    const yielded = salvageYield(item);
    for (const m of yielded) addMaterial(char, m.id, m.n);
    return { action: 'salvaged', materials: yielded };
  }
  if (addToBag(char, item) < 0) return { action: 'full' };
  if (item.rarity === 'legendary' || item.rarity === 'unique') char.tally.legendaries++;
  return { action: 'bagged' };
}

export function salvageBagByPetRules(char: Character): { count: number; materials: Record<string, number> } {
  const totals: Record<string, number> = {};
  let count = 0;
  for (let i = 0; i < char.bag.length; i++) {
    const it = char.bag[i];
    if (!it || !char.pet.autoSalvage[it.rarity]) continue;
    char.bag[i] = null;
    count++;
    for (const m of salvageYield(it)) {
      addMaterial(char, m.id, m.n);
      totals[m.id] = (totals[m.id] ?? 0) + m.n;
    }
  }
  return { count, materials: totals };
}
