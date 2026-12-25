import type { EquipSlot } from '../types';
import type { Character } from '../state/character';
import { BASE, slotsFor } from '../content/items';
import { CLASSES } from '../content/classes';
import { canEquip, grantedSkillsOfEquipment, itemPower, rarityRank, uniqueGrantedSkill, type ItemInstance } from './items';
import { t } from '../../i18n';

function syncUniqueBar(char: Character, addedItem?: ItemInstance | null): void {
  const granted = grantedSkillsOfEquipment(char.equipment);
  for (let i = 0; i < char.bar.length; i++) {
    const id = char.bar[i];
    if (id && !char.tree[id] && !granted.has(id)) char.bar[i] = null;
  }
  const sk = uniqueGrantedSkill(addedItem);
  if (sk && !char.bar.includes(sk)) {
    const free = char.bar.indexOf(null);
    if (free >= 0) char.bar[free] = sk;
  }
}

export interface Outcome { ok: boolean; reason?: string }
const fail = (reason: string): Outcome => ({ ok: false, reason });
const OK: Outcome = { ok: true };

export const freeSlots = (bag: (ItemInstance | null)[]): number => bag.reduce((n, s) => n + (s ? 0 : 1), 0);
export const firstFree = (bag: (ItemInstance | null)[]): number => bag.findIndex((s) => !s);

export function addToBag(char: Character, item: ItemInstance): number {
  const i = firstFree(char.bag);
  if (i >= 0) char.bag[i] = item;
  return i;
}

export function defaultSlot(char: Character, item: ItemInstance): EquipSlot {
  const slots = slotsFor(BASE[item.base]);
  return slots.find((s) => !char.equipment[s]) ?? slots[0];
}

const twoHanded = (it: ItemInstance | undefined) => !!it && BASE[it.base]?.hands === 2;

export function equipFromBag(char: Character, index: number, slot?: EquipSlot): Outcome {
  const item = char.bag[index];
  if (!item) return fail(t('該欄位沒有物品。', 'Nothing there.'));
  const cls = CLASSES[char.classId];
  const can = canEquip(cls, item, char.level);
  if (!can.ok) return can;
  const target = slot ?? defaultSlot(char, item);
  if (!slotsFor(BASE[item.base]).includes(target)) return fail(t('這件裝備不能放在該欄位。', 'It does not go there.'));

  const prev = char.equipment[target];
  let evict: EquipSlot | null = null;
  if (target === 'mainhand' && twoHanded(item) && char.equipment.offhand) evict = 'offhand';
  if (target === 'offhand' && twoHanded(char.equipment.mainhand)) evict = 'mainhand';
  if (evict) {
    const room = freeSlots(char.bag) + (prev ? 0 : 1);
    if (room < 1) return fail(t('背包空間不足，無法卸下另一手的裝備。', 'Your bag is too full to take off the other hand.'));
  }
  char.bag[index] = prev ?? null;
  char.equipment[target] = item;
  item.fresh = false;
  if (evict) {
    const other = char.equipment[evict]!;
    delete char.equipment[evict];
    addToBag(char, other);
  }
  syncUniqueBar(char, item);
  return OK;
}

export function unequip(char: Character, slot: EquipSlot, toIndex?: number): Outcome {
  const item = char.equipment[slot];
  if (!item) return fail(t('該欄位沒有裝備。', 'Nothing worn there.'));
  const i = toIndex !== undefined && !char.bag[toIndex] ? toIndex : firstFree(char.bag);
  if (i < 0) return fail(t('背包已滿。', 'Your bag is full.'));
  char.bag[i] = item;
  delete char.equipment[slot];
  syncUniqueBar(char);
  return OK;
}

const SLOT_ORDER: string[] = ['weapon', 'offhand', 'helm', 'chest', 'gloves', 'legs', 'boots', 'amulet', 'ring'];
export function compareItemsByPower(a: ItemInstance, b: ItemInstance): number {
  return itemPower(b) - itemPower(a)
    || rarityRank(b.rarity) - rarityRank(a.rarity)
    || b.ilvl - a.ilvl
    || SLOT_ORDER.indexOf(BASE[a.base].slot) - SLOT_ORDER.indexOf(BASE[b.base].slot)
    || a.uid.localeCompare(b.uid);
}

export function sortBag(char: Character): void {
  const items = char.bag.filter((x): x is ItemInstance => !!x);
  items.sort(compareItemsByPower);
  for (let i = 0; i < char.bag.length; i++) char.bag[i] = items[i] ?? null;
}

export function toStash(char: Character, stash: (ItemInstance | null)[], index: number): Outcome {
  const it = char.bag[index];
  if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
  const j = firstFree(stash);
  if (j < 0) return fail(t('此倉庫分頁已滿。', 'This stash tab is full.'));
  stash[j] = it;
  char.bag[index] = null;
  return OK;
}

export function fromStash(char: Character, stash: (ItemInstance | null)[], index: number): Outcome {
  const it = stash[index];
  if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
  const j = firstFree(char.bag);
  if (j < 0) return fail(t('背包已滿。', 'Your bag is full.'));
  char.bag[j] = it;
  stash[index] = null;
  return OK;
}

export const materialCount = (char: Character, id: string): number => char.materials[id] ?? 0;
export function addMaterial(char: Character, id: string, n: number): void {
  char.materials[id] = (char.materials[id] ?? 0) + n;
}
export function spendMaterial(char: Character, id: string, n: number): boolean {
  if (materialCount(char, id) < n) return false;
  char.materials[id] -= n;
  if (char.materials[id] <= 0) delete char.materials[id];
  return true;
}

export function compareTarget(char: Character, item: ItemInstance): ItemInstance | null {
  const slots = slotsFor(BASE[item.base]);
  if (slots.length > 1) {
    const worn = slots.map((s) => char.equipment[s]).filter((x): x is ItemInstance => !!x);
    if (worn.length < slots.length) return null;
    return worn.sort((a, b) => itemPower(a) - itemPower(b))[0];
  }
  return char.equipment[slots[0]] ?? null;
}

