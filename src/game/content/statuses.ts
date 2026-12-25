import type { Element, SkillTag, StatusId, Vec3 } from '../types';
import type { Mod } from '../rules/stats';

export interface StatusDef {
  id: StatusId;
  name: string;
  nameZh?: string;
  kind: 'debuff' | 'buff';
  stacking: 'refresh' | 'stack';
  maxStacks?: number;
  dot?: Element;
  cc?: 'stop' | 'slow';
  mods?: (potency: number, stacks: number) => Mod[];
  castBonus?: { tag?: SkillTag; more?: number; crit?: number; consume: boolean };
  tint?: Vec3;
  desc: string;
  descZh?: string;
}

const C = (r: number, g: number, b: number): Vec3 => [r / 255, g / 255, b / 255];
export const STATUS_TINT = {
  frost: C(150, 196, 226), fire: C(240, 158, 74), poison: C(116, 168, 90), shadow: C(74, 77, 94), stun: C(244, 190, 62), holy: C(250, 224, 130),
};

const defs: StatusDef[] = [
  { id: 'burn', name: 'Burning', nameZh: '燃燒', kind: 'debuff', stacking: 'refresh', dot: 'fire', tint: STATUS_TINT.fire, desc: 'Takes fire damage over time.', descZh: '持續受到火焰傷害。' },
  { id: 'bleed', name: 'Bleeding', nameZh: '流血', kind: 'debuff', stacking: 'refresh', dot: 'physical', desc: 'Takes physical damage over time.', descZh: '持續受到物理流血傷害。' },
  { id: 'poison', name: 'Poisoned', nameZh: '中毒', kind: 'debuff', stacking: 'stack', maxStacks: 5, dot: 'poison', tint: STATUS_TINT.poison, desc: 'Takes poison damage over time. Stacks.', descZh: '持續受到劇毒傷害，可疊加。' },
  { id: 'chill', name: 'Chilled', nameZh: '冰緩', kind: 'debuff', stacking: 'stack', maxStacks: 99, cc: 'slow', tint: STATUS_TINT.frost,
    mods: (p) => [{ stat: 'moveSpeed', value: -Math.min(0.6, p), more: true }, { stat: 'attackSpeed', value: -Math.min(0.3, p / 2), more: true }],
    desc: 'Slowed by cold. Enough cold freezes.', descZh: '因寒氣減速，累積後會凍結。' },
  { id: 'freeze', name: 'Frozen', nameZh: '凍結', kind: 'debuff', stacking: 'refresh', cc: 'stop', tint: STATUS_TINT.frost, desc: 'Cannot move or act.', descZh: '無法移動或行動。' },
  { id: 'stun', name: 'Stunned', nameZh: '暈眩', kind: 'debuff', stacking: 'refresh', cc: 'stop', desc: 'Cannot move or act.', descZh: '無法移動或行動。' },
  { id: 'slow', name: 'Slowed', nameZh: '減速', kind: 'debuff', stacking: 'refresh', cc: 'slow', mods: (p) => [{ stat: 'moveSpeed', value: -Math.min(0.7, p), more: true }], desc: 'Moves slower.', descZh: '移動速度降低。' },
  { id: 'vulnerable', name: 'Vulnerable', nameZh: '易傷', kind: 'debuff', stacking: 'refresh', desc: 'Takes 20% more damage.', descZh: '受到的傷害提高 20%。' },
  { id: 'marked', name: 'Marked', nameZh: '標記', kind: 'debuff', stacking: 'refresh', tint: STATUS_TINT.shadow, desc: 'Takes more damage from the hero who marked it.', descZh: '受到標記者的額外傷害。' },
  { id: 'sunder', name: 'Sundered', nameZh: '破甲減防', kind: 'debuff', stacking: 'stack', maxStacks: 3, tint: STATUS_TINT.holy,
    desc: 'Armor shredded and takes more damage from all attacks. Stacks up to 3.', descZh: '護甲與防禦大幅降低，承受所有攻擊傷害提升（最多 3 層）。' },
  { id: 'taunt', name: 'Taunted', nameZh: '嘲諷', kind: 'debuff', stacking: 'refresh', tint: STATUS_TINT.stun,
    desc: 'Forced to attack the hero and deals reduced damage while provoked.', descZh: '被強制吸引仇恨轉火主角，且攻擊傷害降低。' },
  { id: 'rally', name: 'Rallied', nameZh: '戰意鼓舞', kind: 'buff', stacking: 'refresh',
    mods: (p) => [{ stat: 'damageTaken', value: -p, more: true }, { stat: 'resourceGen', value: 0.4 }], desc: 'Takes less damage and gains more resource.', descZh: '減免受到的傷害並提升能量回復。' },
  { id: 'haste', name: 'Haste', nameZh: '疾速', kind: 'buff', stacking: 'refresh',
    mods: (p) => [{ stat: 'moveSpeed', value: p }, { stat: 'attackSpeed', value: p / 2 }], desc: 'Moves and attacks faster.', descZh: '移動與攻擊速度提升。' },
  { id: 'unstoppable', name: 'Unstoppable', nameZh: '不可阻擋', kind: 'buff', stacking: 'refresh', desc: 'Cannot be stunned, frozen, chilled or slowed.', descZh: '免疫暈眩、凍結、冰緩與減速。' },
  { id: 'thorns', name: 'Iron Barbs', nameZh: '反傷荊棘', kind: 'buff', stacking: 'refresh', mods: (p) => [{ stat: 'thorns', value: Math.round(12 + p * 24) }], desc: 'Attackers suffer heavy reflected damage.', descZh: '大幅反彈傷害給攻擊者。' },
  { id: 'bastion', name: 'Starlight Bastion', nameZh: '星輝壁壘', kind: 'buff', stacking: 'refresh', tint: STATUS_TINT.holy,
    mods: (p) => [
      { stat: 'armorPct', value: 0.35 + p * 0.6 },
      { stat: 'block', value: 0.15 },
      { stat: 'damageTaken', value: -Math.min(0.45, p || 0.25), more: true },
      { stat: 'thorns', value: Math.round(20 + (p || 0.25) * 65) },
    ],
    desc: 'Greatly boosts Armor, Block, Damage Reduction, and Thorns reflection.', descZh: '大幅提高護甲、格擋率、減傷與反傷威力。' },
  { id: 'brand', name: 'Flame Brand', nameZh: '烈焰烙印', kind: 'buff', stacking: 'refresh', mods: (p) => [{ stat: 'attackSpeed', value: p }], desc: 'Attacks ignite foes and come faster.', descZh: '攻擊附加燃燒並提升攻速。' },
  { id: 'elem_blade', name: 'Elemental Blade', nameZh: '元素附魔', kind: 'buff', stacking: 'refresh',
    mods: (p) => [{ stat: 'damage', value: p, more: true }, { stat: 'attackSpeed', value: 0.15 }],
    desc: 'Melee strikes unleash bonus fire, frost & storm damage.', descZh: '近戰斬擊附帶元素爆發與額外攻速。' },
  { id: 'blessing', name: 'Sacred Blessing', nameZh: '神聖加攻', kind: 'buff', stacking: 'refresh', tint: STATUS_TINT.holy,
    mods: (p) => [{ stat: 'damage', value: p, more: true }, { stat: 'dmgSummon', value: p, more: true }, { stat: 'critChance', value: 0.08 }],
    desc: 'Greatly increases attack power for you and your summons.', descZh: '大幅提升自身與召喚物的攻擊力及暴擊率。' },
  { id: 'sanctuary', name: 'Sanctuary Aura', nameZh: '聖域光環', kind: 'buff', stacking: 'refresh', tint: STATUS_TINT.holy,
    mods: (p) => [{ stat: 'damageTaken', value: -Math.min(0.4, p), more: true }, { stat: 'healing', value: 0.25 }],
    desc: 'Reduces damage taken and enhances healing.', descZh: '降低所受傷害並強化治療效果。' },
  { id: 'frenzy', name: 'Unholy Frenzy', nameZh: '亡靈狂熱', kind: 'buff', stacking: 'refresh', tint: STATUS_TINT.shadow,
    mods: (p) => [{ stat: 'dmgSummon', value: p, more: true }, { stat: 'attackSpeed', value: 0.2 }, { stat: 'moveSpeed', value: 0.15 }],
    desc: 'Empowers all summons with massive damage and attack speed.', descZh: '大幅強化所有召喚物的攻擊力與攻速。' },
  { id: 'laststand', name: 'Last Stand', nameZh: '背水一戰', kind: 'buff', stacking: 'refresh',
    mods: () => [{ stat: 'damage', value: 0.5, more: true }, { stat: 'damageTaken', value: -0.3, more: true }], desc: 'Deals more damage and takes less.', descZh: '造成更高傷害並減免受傷。' },
  { id: 'bloodrage', name: 'Battle Fervor', nameZh: '劍氣狂熱', kind: 'buff', stacking: 'stack', maxStacks: 5,
    mods: (_p, s) => [{ stat: 'damage', value: 0.05 * s, more: true }], desc: 'Each stack: 5% more damage.', descZh: '每層提高 5% 傷害。' },
  { id: 'hawkeye', name: 'Arcane Sight', nameZh: '魔力洞察', kind: 'buff', stacking: 'refresh', mods: (p) => [{ stat: 'critChance', value: p }], desc: 'Far more critical strikes.', descZh: '大幅提升暴擊率。' },
  { id: 'mending', name: 'Mending', nameZh: '聖光再生', kind: 'buff', stacking: 'refresh', desc: 'Recovering health over time.', descZh: '持續回復生命值。' },
  { id: 'warded', name: 'Barrier', nameZh: '護盾', kind: 'buff', stacking: 'refresh', desc: 'A barrier soaks damage before health.', descZh: '護盾會優先吸收傷害。' },
  { id: 'overflow', name: 'Elemental Surge', nameZh: '元素湧動', kind: 'buff', stacking: 'refresh', castBonus: { tag: 'core', more: 0.35, consume: true }, desc: 'Your next Core skill deals 35% more damage.', descZh: '下一個核心技能傷害提高 35%。' },
  { id: 'ambush', name: 'Shadow Pact', nameZh: '暗影契約', kind: 'buff', stacking: 'stack', maxStacks: 3, castBonus: { more: 0.5, consume: true }, desc: 'Your next attacks deal 50% more damage.', descZh: '接下來的攻擊傷害提高 50%。' },
  { id: 'poised', name: 'Sword Intent', nameZh: '劍意凝聚', kind: 'buff', stacking: 'refresh', castBonus: { tag: 'basic', crit: 1, consume: true }, desc: 'Your next Basic skill is a critical strike.', descZh: '下一個基礎技能必定暴擊。' },
];

export const STATUSES: Record<StatusId, StatusDef> = Object.fromEntries(defs.map((d) => [d.id, d])) as Record<StatusId, StatusDef>;

export const FREEZE_AT = 1;
export const VULNERABLE_MORE = 0.2;
