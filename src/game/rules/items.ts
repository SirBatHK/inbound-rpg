import type { ClassId, Rarity, SkillId } from '../types';
import { RARITIES } from '../types';
import type { Rng } from '../../engine/rng';
import type { Effect } from '../content/effects';
import type { ClassDef } from '../content/skills';
import { CLASSES, skillDef } from '../content/classes';
import {
  AFFIX, AFFIXES, ASPECT, ASPECTS, BASE, BASES, RARE_FIRST, RARE_SECOND, RARITY_INFO, UNIQUE, UNIQUES,
  affixValue, armorIlvlScale, highIlvlStep, isCappedPctStat, tierName, weaponIlvlScale,
  type AffixDef, type AspectDef, type ItemBase, type SlotGroup,
} from '../content/items';
import { LEVEL_CAP, type StatId, type Weapon } from './stats';
import { lang, t } from '../../i18n';
import { AFFIX_ZH, ASPECT_ZH, EXTRA_STAT_ZH, UNIQUE_ZH, trBase, trRareName, trTier } from '../../i18n/content';

export interface RolledAffix { id: string; roll: number; skill?: SkillId }

export interface ItemInstance {
  uid: string;
  base: string;
  rarity: Rarity;
  ilvl: number;
  reqLevel?: number;
  upgrade?: number;
  name?: string;
  affixes: RolledAffix[];
  aspect?: { id: string; roll: number };
  unique?: string;
  classId?: ClassId;
  revoked?: number;
  junk?: boolean;
  fresh?: boolean;
}

export const MAX_ITEM_UPGRADE = 10;
export const RARITY_BONUS: Record<Rarity, number> = { common: 0, magic: 5, rare: 10, legendary: 20, unique: 25 };
export const itemUpgradeLevel = (it: ItemInstance): number => Math.max(0, Math.min(MAX_ITEM_UPGRADE, Math.floor(it.upgrade ?? 0)));
export const effectiveIlvl = (it: ItemInstance): number => it.ilvl + itemUpgradeLevel(it) * 2;
export const itemPower = (it: ItemInstance): number => effectiveIlvl(it) * 10 + RARITY_BONUS[it.rarity] + itemUpgradeLevel(it) * 5;
export const requiredLevel = (it: ItemInstance): number =>
  it.reqLevel != null ? Math.max(1, Math.min(LEVEL_CAP, Math.round(it.reqLevel))) : Math.max(1, Math.min(LEVEL_CAP, it.ilvl - 2));

const ASPECT_CAPS: Partial<Record<string, number>> = {
  auto_chain: 0.95,
  auto_flame_arc: 0.95,
  auto_judgment: 0.95,
  auto_skeleton: 0.95,
  auto_meteor: 0.95,
  u_hearthkeeper: 0.55,
  frostbitten: 0.55,
  thirsting: 0.08,
  wayfarer: 0.45,
  hearthward: 0.85,
  u_starglass: 1.2,
};

export function weaponOf(it: ItemInstance | null | undefined): Weapon | null {
  if (!it) return null;
  const b = BASE[it.base];
  if (!b?.dmg) return null;
  const up = itemUpgradeLevel(it);
  const g = weaponIlvlScale(it.ilvl) * (1 + 0.1 * up);
  return { min: Math.round(b.dmg[0] * g), max: Math.round(b.dmg[1] * g), speed: b.speed ?? 1.2 };
}

export function armorOf(it: ItemInstance): number {
  const b = BASE[it.base];
  const up = itemUpgradeLevel(it);
  return b?.armor ? Math.round(b.armor * armorIlvlScale(it.ilvl) * (1 + 0.1 * up)) : 0;
}

export function aspectValue(a: AspectDef, roll: number, ilvl: number): number {
  const [lo, hi] = a.range;
  const v = lo + (hi - lo) * roll;
  const k = Math.max(0, ilvl - 1);
  const high = highIlvlStep(ilvl);
  if (a.format === 'int') {
    const base = Math.round(v);
    if (a.id === 'u_longwalk') return base + Math.floor(high / 45);
    if (a.id === 'necrolord' || a.id === 'legion_a' || a.id === 'u_bonecrown' || a.id === 'u_midaspouch') {
      return base + Math.min(4, Math.floor(high / 45));
    }
    return base + Math.min(3, Math.floor(high / 50));
  }
  const cap = ASPECT_CAPS[a.id];
  if (cap !== undefined) {
    return Math.min(cap, v * (1 + 0.006 * k));
  }
  const scale = 1 + 0.012 * k + 0.016 * high * Math.pow(1 + high / 60, 0.3);
  return v * scale;
}

export function implicitValue(statId: StatId, value: number, ilvl: number): number {
  const k = Math.max(0, ilvl - 1);
  if (statId === 'resourceMax') return Math.round(value * (1 + 0.02 * k));
  if (isCappedPctStat(statId)) return value * (1 + 0.006 * Math.min(k, 120));
  return value * (1 + 0.012 * k + 0.016 * highIlvlStep(ilvl) * Math.pow(1 + highIlvlStep(ilvl) / 60, 0.3));
}

export function powerOf(it: ItemInstance): { def: AspectDef; value: number } | null {
  const eff = effectiveIlvl(it);
  if (it.unique) {
    const u = UNIQUE[it.unique];
    return u ? { def: u.power, value: aspectValue(u.power, it.aspect?.roll ?? 0.5, eff) } : null;
  }
  if (it.aspect) {
    const a = ASPECT[it.aspect.id];
    return a ? { def: a, value: aspectValue(a, it.aspect.roll, eff) } : null;
  }
  return null;
}

export function itemEffects(it: ItemInstance): Effect[] {
  const out: Effect[] = [];
  const b = BASE[it.base];
  if (!b) return out;
  const eff = effectiveIlvl(it);
  for (const imp of b.implicit ?? []) out.push({ kind: 'stat', stat: imp.stat, value: implicitValue(imp.stat, imp.value, eff) });
  const armor = armorOf(it);
  if (armor) out.push({ kind: 'stat', stat: 'armor', value: armor });
  for (const r of it.affixes) {
    const a = AFFIX[r.id];
    if (!a) continue;
    const v = affixValue(a, r.roll, eff);
    if (a.stat === 'ranks') out.push({ kind: 'ranks', value: v, skill: r.skill, category: a.category });
    else out.push({ kind: 'stat', stat: a.stat, value: v });
  }
  const p = powerOf(it);
  if (p) out.push(...p.def.effects(p.value));
  return out;
}

const pctText = (v: number) => `${+(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`;
export function formatValue(v: number, format: 'pct' | 'int' | 'sec' | 'num' | 'whole'): string {
  if (format === 'pct') return pctText(v);
  if (format === 'int' || format === 'whole') return String(Math.round(v));
  if (format === 'sec') return t(`${+v.toFixed(1)} 秒`, `${+v.toFixed(1)} seconds`);
  return String(+v.toFixed(1));
}

export interface AffixLine { text: string; range?: string; implicit?: boolean; greater?: boolean }

export function affixText(a: AffixDef, v: number, skill?: SkillId): string {
  const shown = a.whole || a.scale === 'flat' || a.scale === 'attr' ? String(Math.round(v)) : a.stat === 'lifeRegen' ? v.toFixed(1) : pctText(v);
  const sDef = skill ? skillDef(skill) : null;
  const skillNm = sDef ? (lang.value === 'zh' ? (sDef.nameZh ?? sDef.name) : sDef.name) : (skill ?? t('某項技能', 'a skill'));
  const tpl = lang.value === 'zh' ? (AFFIX_ZH[a.id]?.text ?? a.text) : a.text;
  return tpl.replace('{v}', shown).replace('{skill}', skillNm);
}

export function affixLines(it: ItemInstance): AffixLine[] {
  const b = BASE[it.base];
  const out: AffixLine[] = [];
  const eff = effectiveIlvl(it);
  for (const imp of b?.implicit ?? []) {
    const iv = implicitValue(imp.stat, imp.value, eff);
    const a = AFFIXES.find((x) => x.stat === imp.stat);
    if (a) {
      out.push({ text: affixText(a, iv), implicit: true });
    } else if (EXTRA_STAT_ZH[imp.stat]) {
      const pair = EXTRA_STAT_ZH[imp.stat];
      out.push({ text: t(pair[0], pair[1]).replace('{v}', pctText(iv)), implicit: true });
    } else {
      out.push({ text: `${imp.stat} ${iv}`, implicit: true });
    }
  }
  for (const r of it.affixes) {
    const a = AFFIX[r.id];
    if (!a) continue;
    const v = affixValue(a, r.roll, eff);
    const lo = affixValue(a, 0, eff), hi = affixValue(a, 1, eff);
    const fmt = (x: number) => (a.whole || a.scale === 'flat' || a.scale === 'attr' ? String(Math.round(x)) : pctText(x));
    out.push({ text: affixText(a, v, r.skill), range: lo !== hi ? `${fmt(lo)}–${fmt(hi)}` : undefined, greater: r.roll >= 0.9 });
  }
  return out;
}

export function powerText(it: ItemInstance): string | null {
  const p = powerOf(it);
  if (!p) return null;
  const val = formatValue(p.value, p.def.format);
  if (lang.value === 'zh') {
    if (it.unique && UNIQUE_ZH[it.unique]) return UNIQUE_ZH[it.unique].desc.replace('{v}', val);
    if (it.aspect && ASPECT_ZH[it.aspect.id]) return ASPECT_ZH[it.aspect.id].desc.replace('{v}', val);
  }
  return p.def.desc.replace('{v}', val);
}

export function typeLine(it: ItemInstance): string {
  const b = BASE[it.base];
  const tier = trTier(tierName(it.ilvl));
  const baseName = b ? trBase(b.id, b.name) : it.base;
  return lang.value === 'zh' ? `${tier}${baseName}` : `${tier} ${baseName}`;
}

export function displayName(it: ItemInstance): string {
  const up = itemUpgradeLevel(it);
  const suffix = up > 0 ? ` +${up}` : '';
  if (it.unique && UNIQUE[it.unique]) {
    return `${lang.value === 'zh' ? (UNIQUE_ZH[it.unique]?.name ?? UNIQUE[it.unique].name) : UNIQUE[it.unique].name}${suffix}`;
  }
  if (it.name) return `${trRareName(it.name)}${suffix}`;
  const b = BASE[it.base];
  const baseName = b ? trBase(b.id, b.name) : it.base;
  if (it.rarity === 'magic' && it.affixes.length) {
    const aff = AFFIX[it.affixes[0].id];
    if (lang.value === 'zh') {
      const adj = AFFIX_ZH[it.affixes[0].id]?.adj ?? aff?.adj ?? '';
      return `${`${adj}${typeLine(it)}`.trim()}${suffix}`;
    }
    return `${`${aff?.adj ?? ''} ${typeLine(it)}`.trim()}${suffix}`;
  }
  if (it.rarity === 'legendary' && it.aspect) {
    const asp = ASPECT[it.aspect.id];
    if (lang.value === 'zh') {
      const aspZh = ASPECT_ZH[it.aspect.id]?.name ?? asp?.name ?? '';
      return `${`${aspZh}${baseName}`.trim()}${suffix}`;
    }
    return `${`${asp?.name ?? ''} ${baseName}`.trim()}${suffix}`;
  }
  return `${typeLine(it)}${suffix}`;
}

export function sellValue(it: ItemInstance): number {
  return Math.round((4 + effectiveIlvl(it) * 2.2) * RARITY_INFO[it.rarity].sell);
}

export function salvageYield(it: ItemInstance): { id: string; n: number }[] {
  const n = 1 + Math.floor(it.ilvl / 15);
  switch (it.rarity) {
    case 'common': return [{ id: 'scrap', n }];
    case 'magic': return [{ id: 'scrap', n: n + 1 }];
    case 'rare': return [{ id: 'scrap', n: n + 1 }, { id: 'thread', n }];
    case 'legendary': return [{ id: 'thread', n: n + 1 }, { id: 'inkstone', n: 1 }, { id: 'nullink', n: 1 }];
    case 'unique': return [{ id: 'thread', n: n + 2 }, { id: 'inkstone', n: 1 }, { id: 'nullink', n: 2 }];
  }
}

export function uniqueGrantedSkill(it: ItemInstance | null | undefined): SkillId | null {
  if (!it?.unique) return null;
  return UNIQUE[it.unique]?.grantSkill ?? null;
}

export function grantedSkillsOfEquipment(eq: Partial<Record<string, ItemInstance>>): Set<SkillId> {
  const out = new Set<SkillId>();
  for (const it of Object.values(eq)) {
    const sk = uniqueGrantedSkill(it);
    if (sk) out.add(sk);
  }
  return out;
}

export function maxAffixesFor(it: ItemInstance): number {
  return RARITY_INFO[it.rarity].affixes[1];
}

export function revokeItemAffix(it: ItemInstance, affixIndex: number): boolean {
  if (affixIndex < 0 || affixIndex >= it.affixes.length) return false;
  it.affixes.splice(affixIndex, 1);
  it.revoked = (it.revoked ?? 0) + 1;
  for (const a of it.affixes) a.roll = Math.min(1, a.roll + 0.15);
  return true;
}

export function itemUpgradeCost(it: ItemInstance): { glint: number; materials: Record<string, number> } | null {
  const cur = itemUpgradeLevel(it);
  if (cur >= MAX_ITEM_UPGRADE) return null;
  const next = cur + 1;
  const rarityMul = it.rarity === 'unique' ? 1.45 : it.rarity === 'legendary' ? 1.3 : it.rarity === 'rare' ? 1.1 : 1;
  const glint = Math.round((35 + it.ilvl * 8) * (1 + 0.45 * (next - 1)) * rarityMul);
  const materials: Record<string, number> = { scrap: 2 + next };
  if (next >= 4) materials.thread = (next - 3) + (it.rarity === 'unique' ? 1 : 0);
  if (next >= 7) materials.inkstone = next >= 9 ? 2 : 1;
  return { glint, materials };
}

export function upgradeItem(it: ItemInstance): boolean {
  const cur = itemUpgradeLevel(it);
  if (cur >= MAX_ITEM_UPGRADE) return false;
  it.upgrade = cur + 1;
  return true;
}

export function reforgeAffixCost(it: ItemInstance): { materials: Record<string, number> } {
  if (it.rarity === 'unique') return { materials: { thread: 2, inkstone: 1 } };
  if (it.rarity === 'legendary') return { materials: { scrap: 3, thread: 2 } };
  return { materials: { scrap: 2, thread: 1 } };
}

export function reforgeItemAffix(
  rng: Rng,
  it: ItemInstance,
  affixIndex: number,
  classId?: ClassId,
): { ok: boolean; oldText?: string; newText?: string } {
  if (affixIndex < 0 || affixIndex >= it.affixes.length) return { ok: false };
  const base = BASE[it.base];
  if (!base) return { ok: false };
  const eff = effectiveIlvl(it);
  const cur = it.affixes[affixIndex];
  const oldDef = AFFIX[cur.id];
  const oldText = oldDef ? affixText(oldDef, affixValue(oldDef, cur.roll, eff), cur.skill) : cur.id;
  const cls = (classId ?? it.classId) ? CLASSES[(classId ?? it.classId)!] : null;

  const otherIds = new Set(it.affixes.filter((_, i) => i !== affixIndex).map((a) => a.id));
  const otherGroups = new Set(it.affixes.filter((_, i) => i !== affixIndex).map((a) => AFFIX[a.id]?.group).filter(Boolean));
  const eligible = (allowSameId: boolean) => AFFIXES.filter((a) =>
    !otherIds.has(a.id)
    && (allowSameId || a.id !== cur.id)
    && (!a.group || !otherGroups.has(a.group))
    && fits(a.slots, base)
    && (a.minIlvl ?? 0) <= eff
    && (!a.classes || !cls || a.classes.includes(cls.id))
    && (a.id !== 'rank' || !!cls),
  );
  const pool = eligible(false).length ? eligible(false) : eligible(true);
  const chosen = pool.length ? rng.weighted(pool.map((x) => [x, x.weight] as const)) : AFFIXES[0];
  const fresh: RolledAffix = { id: chosen.id, roll: 0.25 + rng.next() * 0.75 };
  if (chosen.id === 'rank' && cls) fresh.skill = rng.pick(cls.skills.filter((s) => s.category !== 'ultimate')).id;
  it.affixes[affixIndex] = fresh;
  const newText = affixText(chosen, affixValue(chosen, fresh.roll, eff), fresh.skill);
  return { ok: true, oldText, newText };
}

export function canEquip(cls: ClassDef, it: ItemInstance, level: number): { ok: boolean; reason?: string } {
  const b = BASE[it.base];
  if (!b) return { ok: false, reason: t('未知物品。', 'Unknown item.') };
  const clsNm = lang.value === 'zh' ? (cls.nameZh ?? cls.name) : cls.name;
  const baseNm = trBase(b.id, b.name);
  if (b.kind === 'weapon' && !cls.weapons.includes(b.type!)) return { ok: false, reason: t(`${clsNm}無法裝備${baseNm}。`, `A ${cls.name} cannot wield a ${b.name.toLowerCase()}.`) };
  if (b.kind === 'offhand' && !cls.offhands.includes(b.type!)) return { ok: false, reason: t(`${clsNm}無法使用${baseNm}。`, `A ${cls.name} cannot use a ${b.name.toLowerCase()}.`) };
  const req = requiredLevel(it);
  if (level < req) return { ok: false, reason: t(`需要等級 ${req}。`, `Requires level ${req}.`) };
  return { ok: true };
}

export const usableBy = (cls: ClassDef, b: ItemBase): boolean =>
  (!b.special || cls.gear.includes(b.id)) && (b.kind === 'weapon' ? cls.weapons.includes(b.type!) : b.kind === 'offhand' ? cls.offhands.includes(b.type!) : true);

const fits = (groups: SlotGroup[], b: ItemBase): boolean => groups.some((g) =>
  g === 'any' || g === b.slot || (g === 'armor' && b.kind === 'armor') || (g === 'jewelry' && b.kind === 'jewelry') || (g === 'offhand' && b.kind === 'offhand'));

export interface RarityOdds { magicFind: number; rank: 'normal' | 'elite' | 'boss' | 'chest'; ilvl: number }

export function rollRarity(rng: Rng, o: RarityOdds): Rarity {
  const lift = o.magicFind * (o.rank === 'boss' ? 3 : o.rank === 'elite' ? 1.8 : o.rank === 'chest' ? 2 : 1);
  const w: [Rarity, number][] = [
    ['common', o.rank === 'normal' ? 50 : 18],
    ['magic', 34],
    ['rare', 13 * lift],
    ['legendary', (o.ilvl >= 5 ? 2.2 : 0.8) * lift],
    ['unique', o.ilvl >= 5 ? 0.35 * lift : 0],
  ];
  return rng.weighted(w);
}

export interface RollOptions {
  ilvl: number;
  reqLevel?: number;
  rarity?: Rarity;
  base?: string;
  classId?: ClassId;
  unique?: string;
}

export function generateItem(rng: Rng, o: RollOptions): ItemInstance {
  const ilvl = Math.max(1, Math.round(o.ilvl));
  const reqLevel = o.reqLevel != null ? Math.max(1, Math.round(o.reqLevel)) : undefined;
  const cls = o.classId ? CLASSES[o.classId] : null;

  let rarity: Rarity = o.rarity ?? 'magic';
  if (rarity === 'unique' || o.unique) {
    const pool = UNIQUES.filter((u) => (o.unique ? u.id === o.unique : u.minIlvl <= ilvl && (!cls || !u.classes || u.classes.includes(cls.id))));
    const u = pool.length ? rng.pick(pool) : null;
    if (u) {
      const it: ItemInstance = {
        uid: rng.uid('i'), base: u.base, rarity: 'unique', ilvl, name: u.name, unique: u.id, classId: cls?.id,
        affixes: u.affixes.map((id) => ({ id, roll: rng.range(0.25, 1) })), aspect: { id: u.power.id, roll: rng.next() }, fresh: true,
      };
      if (reqLevel != null) it.reqLevel = reqLevel;
      return it;
    }
    rarity = 'legendary';
  }

  let base: ItemBase;
  if (o.base && BASE[o.base]) base = BASE[o.base];
  else {
    const open = BASES.filter((b) => !b.special);
    const usable = cls ? open.filter((b) => usableBy(cls, b)) : open;
    const pool = cls && usable.length && rng.chance(0.75) ? usable : open;
    base = rng.weighted(pool.map((b) => [b, b.kind === 'weapon' ? 0.7 : b.kind === 'offhand' ? 0.6 : 1] as const));
  }

  const item: ItemInstance = { uid: rng.uid('i'), base: base.id, rarity, ilvl, affixes: [], classId: cls?.id, fresh: true };
  if (reqLevel != null) item.reqLevel = reqLevel;

  const [lo, hi] = RARITY_INFO[rarity].affixes;
  const count = rarity === 'rare' && ilvl >= 30 ? 4 : rng.int(lo, hi);
  const taken = new Set<string>(), groups = new Set<string>();
  for (let i = 0; i < count; i++) {
    const pool = AFFIXES.filter((a) => !taken.has(a.id) && (!a.group || !groups.has(a.group)) && fits(a.slots, base)
      && (a.minIlvl ?? 0) <= ilvl && (!a.classes || !cls || a.classes.includes(cls.id)) && (a.id !== 'rank' || !!cls));
    if (!pool.length) break;
    const a = rng.weighted(pool.map((x) => [x, x.weight] as const));
    taken.add(a.id);
    if (a.group) groups.add(a.group);
    const rolled: RolledAffix = { id: a.id, roll: rng.next() };
    if (a.id === 'rank' && cls) rolled.skill = rng.pick(cls.skills.filter((s) => s.category !== 'ultimate')).id;
    item.affixes.push(rolled);
  }

  if (rarity === 'legendary') {
    const pool = ASPECTS.filter((a) => fits(a.slots, base) && (!a.classes || !cls || a.classes.includes(cls.id)) && (!a.classes || !!cls));
    const pick = pool.length ? rng.pick(pool) : rng.pick(ASPECTS.filter((a) => !a.classes));
    item.aspect = { id: pick.id, roll: rng.next() };
  }

  if (rarity === 'rare') item.name = `${rng.pick(RARE_FIRST)} ${rng.pick(RARE_SECOND[base.slot])}`;
  return item;
}

export function starterItem(rng: Rng, base: string, classId: ClassId): ItemInstance {
  return { uid: rng.uid('i'), base, rarity: 'common', ilvl: 1, affixes: [], classId };
}

export const rarityRank = (r: Rarity): number => RARITIES.indexOf(r);
