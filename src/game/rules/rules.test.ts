import { describe, expect, it } from 'vitest';
import { Rng } from '../../engine/rng';
import { newCharacter } from '../state/character';
import { CLASSES, CLASS_LIST } from '../content/classes';
import { AFFIX, AFFIXES, ASPECT, ASPECTS, UNIQUE, UNIQUES, affixValue } from '../content/items';
import { Totals, derive, damageBuckets, damageStats, xpToNext, attrPointsEarned, attrPointsSpent, ATTR_STEPS, clampAttrDelta } from './stats';
import { resolveHit, armorMitigation, type AttackerView, type DefenderView } from './damage';
import { generateItem, itemEffects, itemPower, canEquip, sellValue, salvageYield, displayName, affixLines, powerText, revokeItemAffix, uniqueGrantedSkill, type ItemInstance } from './items';
import { setLang } from '../../i18n';
import { buildTree, canAllocate, canRefund, lockedNodes, pointsEarned, pointsSpent } from './tree';
import { compileBuild } from './build';
import { addToBag, equipFromBag, sortBag, unequip } from './inventory';
import { applyAutoSalvagePreset, processItemPickup, salvageBagByPetRules, shouldAutoSalvage } from './pet';
import { pickAutoSkillSlot } from './autoSkill';
import { DEFAULT_SETTINGS, loadSettings } from '../../settings/settings';
import { rollDrops } from './loot';

const noCirc = { vsElite: false, vulnerable: false, cc: false, burning: false, chilled: false, poisoned: false, bleeding: false, marked: false, close: false, distant: false, injured: false, healthy: false, dot: false };

describe('stats', () => {
  it('sums adds and multiplies mores', () => {
    const t = new Totals();
    t.apply({ stat: 'dmgFire', value: 0.2 });
    t.apply({ stat: 'dmgFire', value: 0.2 });
    t.apply({ stat: 'dmgFire', value: 0.2, more: true });
    t.apply({ stat: 'dmgFire', value: 0.2, more: true });
    const b = damageBuckets(t, damageStats('fire', ['core'], noCirc));
    expect(b.inc).toBeCloseTo(0.4);
    expect(b.more).toBeCloseTo(1.44);
  });

  it('gives a level 1 hero balanced health and scales free attribute points', () => {
    const d = derive(new Totals(), CLASSES.swordsman, 1, null);
    expect(d.maxLife).toBeGreaterThan(120);
    expect(d.maxLife).toBeLessThan(150);
    expect(d.mainMult).toBeGreaterThan(1.1);
    const boosted = derive(new Totals(), CLASSES.swordsman, 1, null, { vigor: 5, might: 5 });
    expect(boosted.maxLife).toBeGreaterThan(d.maxLife);
    expect(boosted.attrs.might).toBe(d.attrs.might + 5);
    expect(attrPointsEarned(1)).toBe(3);
    expect(attrPointsSpent({ might: 2, mind: 1 })).toBe(3);
  });

  it('caps resistances and keeps the experience curve rising', () => {
    const t = new Totals();
    t.apply({ stat: 'resistAll', value: 2 });
    expect(derive(t, CLASSES.elementalist, 10, null).resist.fire).toBe(0.7);
    expect(derive(t, CLASSES.cleric, 10, null).resist.holy).toBe(0.7);
    for (let l = 1; l < 50; l++) expect(xpToNext(l + 1)).toBeGreaterThan(xpToNext(l));
  });

  it('clamps attribute point additions and removals for x1, x10, and x100 steps', () => {
    expect(ATTR_STEPS).toEqual([1, 10, 100]);
    // Full step additions
    expect(clampAttrDelta(0, 150, 1)).toBe(1);
    expect(clampAttrDelta(0, 150, 10)).toBe(10);
    expect(clampAttrDelta(0, 150, 100)).toBe(100);
    // Clamped additions when remaining points < step
    expect(clampAttrDelta(12, 37, 100)).toBe(37);
    expect(clampAttrDelta(12, 4, 10)).toBe(4);
    expect(clampAttrDelta(12, 0, 10)).toBe(0);
    // Full and clamped removals
    expect(clampAttrDelta(120, 0, -1)).toBe(-1);
    expect(clampAttrDelta(120, 0, -10)).toBe(-10);
    expect(clampAttrDelta(120, 0, -100)).toBe(-100);
    expect(clampAttrDelta(25, 10, -100)).toBe(-25);
    expect(clampAttrDelta(6, 10, -10)).toBe(-6);
    expect(clampAttrDelta(0, 10, -10)).toBe(0);
    expect(clampAttrDelta(5, 5, 0)).toBe(0);
  });
});

describe('damage', () => {
  const att: AttackerView = { level: 10, totals: null, mainMult: 1, critChance: 0, critMult: 1.5, hpFrac: 1, isPlayer: true };
  const def: DefenderView = { level: 10, armor: 0, resist: {}, taken: 1, dodge: 0, block: 0, statuses: [], hpFrac: 1, elite: false, isPlayer: false, distance: 2 };

  it('makes Vulnerable and Sundered enemies take more damage', () => {
    const rng = new Rng(1);
    const plain = resolveHit(att, def, { base: 100, element: 'physical', tags: [], canCrit: false }, rng).amount;
    const vuln = resolveHit(att, { ...def, statuses: [{ id: 'vulnerable', left: 2, dur: 2, potency: 0, stacks: 1, tick: 0 }] }, { base: 100, element: 'physical', tags: [], canCrit: false }, rng).amount;
    const armored = resolveHit(att, { ...def, armor: 150 }, { base: 100, element: 'physical', tags: [], canCrit: false }, rng).amount;
    const sundered = resolveHit(att, { ...def, armor: 150, statuses: [{ id: 'sunder', left: 6, dur: 6, potency: 0.25, stacks: 2, tick: 0 }] }, { base: 100, element: 'physical', tags: [], canCrit: false }, rng).amount;
    expect(plain).toBe(100);
    expect(vuln).toBe(120);
    expect(sundered).toBeGreaterThan(armored);
  });

  it('crits, mitigates by armor and resistance', () => {
    const rng = new Rng(2);
    const crit = resolveHit({ ...att, critChance: 1 }, def, { base: 100, element: 'holy', tags: [], canCrit: true }, rng);
    expect(crit.crit).toBe(true);
    expect(crit.amount).toBe(150);
    const resisted = resolveHit(att, { ...def, resist: { fire: 0.5 } }, { base: 100, element: 'fire', tags: [], canCrit: false }, rng);
    expect(resisted.amount).toBe(50);
    expect(armorMitigation(1e9, 1)).toBe(0.8);
  });

  it('never crits or dodges damage over time', () => {
    const rng = new Rng(3);
    const r = resolveHit({ ...att, critChance: 1 }, { ...def, isPlayer: true, dodge: 1 }, { base: 10, element: 'poison', tags: [], canCrit: true, dot: true }, rng);
    expect(r.crit).toBe(false);
    expect(r.dodged).toBe(false);
  });
});

describe('items', () => {
  it('rolls the same item from the same seed', () => {
    const a = generateItem(new Rng(42), { ilvl: 20, rarity: 'rare', classId: 'swordsman' });
    const b = generateItem(new Rng(42), { ilvl: 20, rarity: 'rare', classId: 'swordsman' });
    expect(a).toEqual(b);
  });

  it('gives each rarity its share of affixes and powers', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 200; i++) {
      const it = generateItem(rng, { ilvl: 1 + (i % 40), rarity: (['common', 'magic', 'rare', 'legendary'] as const)[i % 4], classId: CLASS_LIST[i % 4].id });
      const n = it.affixes.length;
      if (it.rarity === 'common') expect(n).toBe(0);
      if (it.rarity === 'magic') expect(n).toBeGreaterThanOrEqual(1);
      if (it.rarity === 'rare') { expect(n).toBeGreaterThanOrEqual(3); expect(it.name).toBeTruthy(); }
      if (it.rarity === 'legendary') expect(it.aspect).toBeTruthy();
      const groups = it.affixes.map((r) => AFFIX[r.id].group).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }
  });

  it('grows flat affixes with item level, not percentages much', () => {
    expect(affixValue(AFFIX.life, 1, 50)).toBeGreaterThan(affixValue(AFFIX.life, 1, 1) * 8);
    expect(affixValue(AFFIX.critChance, 1, 50)).toBeLessThan(affixValue(AFFIX.critChance, 1, 1) * 1.5);
  });

  it('has a known stat or rank for every affix, and effects for every aspect', () => {
    for (const a of AFFIXES) expect(a.range[0]).toBeLessThanOrEqual(a.range[1]);
    for (const a of ASPECTS) expect(a.effects((a.range[0] + a.range[1]) / 2).length).toBeGreaterThan(0);
  });

  it('keeps classes to their own weapons and checks level', () => {
    const staff: ItemInstance = { uid: 'x', base: 'staff', rarity: 'common', ilvl: 1, affixes: [] };
    expect(canEquip(CLASSES.swordsman, staff, 1).ok).toBe(false);
    expect(canEquip(CLASSES.elementalist, staff, 1).ok).toBe(true);
    expect(canEquip(CLASSES.necromancer, staff, 1).ok).toBe(true);
    expect(canEquip(CLASSES.cleric, staff, 1).ok).toBe(true);
    expect(canEquip(CLASSES.elementalist, { ...staff, ilvl: 30 }, 5).ok).toBe(false);
    expect(sellValue({ ...staff, rarity: 'legendary' })).toBeGreaterThan(sellValue(staff));
    expect(salvageYield({ ...staff, rarity: 'legendary' }).some((m) => m.id === 'inkstone')).toBe(true);
    expect(itemEffects(staff).some((e) => e.kind === 'stat' && e.stat === 'resourceMax')).toBe(true);
  });

  it('localizes item names, affixes, powers, uniques, and equip errors in ZH and EN', () => {
    const rare: ItemInstance = { uid: 'r1', base: 'sword', rarity: 'rare', ilvl: 12, name: 'Bramble Bite', affixes: [{ id: 'might', roll: 0.5 }] };
    const leg: ItemInstance = { uid: 'l1', base: 'staff', rarity: 'legendary', ilvl: 25, affixes: [{ id: 'rank', roll: 0, skill: 'el_meteor' }], aspect: { id: 'cataclysm_a', roll: 0.5 } };
    const uniq: ItemInstance = { uid: 'u1', base: 'mace', rarity: 'unique', ilvl: 15, name: 'Dawnbreaker Mace', unique: 'sunmace', affixes: [{ id: 'dmgHoly', roll: 0.5 }], aspect: { id: 'u_sunmace', roll: 0.5 } };

    setLang('zh');
    expect(displayName(rare)).toBe('荊棘之噬');
    expect(affixLines(rare).some((l) => l.text.includes('力量'))).toBe(true);
    expect(displayName(leg)).toBe('墜星之長法杖');
    expect(affixLines(leg).some((l) => l.text.includes('隕石墜擊'))).toBe(true);
    expect(powerText(leg)).toContain('隕石墜擊');
    expect(displayName(uniq)).toBe('破曉聖錘');
    expect(powerText(uniq)).toContain('破甲');
    expect(canEquip(CLASSES.swordsman, leg, 1).reason).toContain('劍士無法裝備');

    setLang('en');
    expect(displayName(rare)).toBe('Bramble Bite');
    expect(affixLines(rare).some((l) => l.text.includes('Might'))).toBe(true);
    expect(displayName(leg)).toBe('Starfall Staff');
    expect(displayName(uniq)).toBe('Dawnbreaker Mace');
    expect(canEquip(CLASSES.swordsman, leg, 1).reason).toContain('cannot wield');

    setLang('zh');
  });
});

describe('skill tree & cross-class', () => {
  const tree = buildTree(CLASSES.swordsman);

  it('opens branches by points spent above them', () => {
    expect(canAllocate(tree, { sw_slash: 1 }, 'sw_cleave', 1).ok).toBe(true);
    expect(canAllocate(tree, { sw_slash: 1 }, 'sw_battle_cry', 1).ok).toBe(false);
    expect(canAllocate(tree, { sw_slash: 3, sw_cleave: 1 }, 'sw_battle_cry', 1).ok).toBe(true);
    expect(canAllocate(tree, { sw_slash: 1 }, 'sw_cleave', 0).ok).toBe(false);
  });

  it('chains skill → enhancement → one of two upgrades', () => {
    expect(canAllocate(tree, { sw_slash: 1 }, 'sw_slash:a', 5).ok).toBe(false);
    expect(canAllocate(tree, { sw_slash: 1, 'sw_slash+': 1 }, 'sw_slash:a', 5).ok).toBe(true);
    expect(canAllocate(tree, { sw_slash: 1, 'sw_slash+': 1, 'sw_slash:a': 1 }, 'sw_slash:b', 5).ok).toBe(false);
  });

  it('allows cross-class sub-skill allocation while gating ultimates to primary class', () => {
    const necroTree = buildTree(CLASSES.necromancer);
    expect(canAllocate(necroTree, { sw_slash: 1 }, 'ne_raise_skeleton', 1, true).ok).toBe(true);
    expect(canAllocate(necroTree, { sw_slash: 1 }, 'ne_army_dead', 1, true).ok).toBe(false);
  });

  it('refuses refunds that would strand a node', () => {
    const a = { sw_slash: 3, sw_cleave: 1, sw_battle_cry: 1 };
    expect(canRefund(tree, a, 'sw_slash').ok).toBe(false);
    expect(canRefund(tree, { sw_slash: 1, 'sw_slash+': 1 }, 'sw_slash').ok).toBe(false);
    expect(canRefund(tree, { sw_slash: 2, sw_cleave: 1 }, 'sw_cleave').ok).toBe(true);
    expect(canRefund(tree, { sw_slash: 1, sw_cleave: 1 }, 'sw_slash', lockedNodes(tree, { sw_slash: 1, sw_cleave: 1 })).ok).toBe(false);
  });

  it('starts every class with valid starting skills on bar', () => {
    expect(CLASS_LIST.length).toBe(7);
    for (const cls of CLASS_LIST) {
      const c = newCharacter(cls.id, 'Test', 1);
      expect(c.level).toBe(1);
      expect(pointsSpent(c.tree)).toBe(pointsEarned(c.level, c.bonusPoints));
      for (const id of cls.start) expect(buildTree(cls).nodes.get(id)).toBeTruthy();
      for (const id of c.bar) if (id) expect(c.tree[id]).toBeGreaterThan(0);
    }
  });
});

describe('build compiler', () => {
  it('resolves skills with rank scaling and upgrades', () => {
    const c = newCharacter('elementalist', 'T', 1);
    let b = compileBuild({ char: c });
    expect(b.skills.get('el_ember_bolt')!.params.count).toBeUndefined();
    const coef1 = b.skills.get('el_ember_bolt')!.params.coef;
    c.tree.el_ember_bolt = 3; c.tree['el_ember_bolt+'] = 1; c.tree['el_ember_bolt:a'] = 1;
    b = compileBuild({ char: c });
    expect(b.skills.get('el_ember_bolt')!.params.count).toBe(3);
    expect(b.skills.get('el_ember_bolt')!.params.coef).toBeCloseTo(coef1 * 1.2);
  });

  it('compiles cross-class sub-skills and summon cap passives together', () => {
    const c = newCharacter('swordsman', 'Hybrid', 1);
    c.tree.ne_raise_skeleton = 1;
    c.tree.ne_p_cap = 2;
    c.tree.cl_heal = 1;
    const b = compileBuild({ char: c });
    expect(b.skills.has('sw_slash')).toBe(true);
    expect(b.skills.has('ne_raise_skeleton')).toBe(true);
    expect(b.skills.has('cl_heal')).toBe(true);
    expect(b.derived.summonCap).toBe(4);
  });

  it('adds ranks from gear and applies aspects after upgrades', () => {
    const c = newCharacter('elementalist', 'T', 1);
    c.tree['el_ember_bolt+'] = 1; c.tree['el_ember_bolt:a'] = 1;
    c.equipment.amulet = { uid: 'a', base: 'amulet', rarity: 'legendary', ilvl: 10, affixes: [{ id: 'rank', roll: 0, skill: 'el_ember_bolt' }], aspect: { id: 'trefoil', roll: 1 } };
    const b = compileBuild({ char: c });
    expect(b.skills.get('el_ember_bolt')!.rank).toBe(2);
    expect(b.skills.get('el_ember_bolt')!.params.count).toBe(5);
  });

  it('shortens cooldowns and costs from gear', () => {
    const c = newCharacter('swordsman', 'T', 1);
    c.equipment.helm = { uid: 'h', base: 'hood', rarity: 'magic', ilvl: 1, affixes: [{ id: 'cdr', roll: 1 }, { id: 'costReduction', roll: 1 }] };
    c.equipment.amulet = { uid: 'a', base: 'amulet', rarity: 'magic', ilvl: 1, affixes: [{ id: 'costReduction', roll: 1 }] };
    const b = compileBuild({ char: c });
    expect(b.skills.get('sw_cleave')!.params.cost).toBeLessThan(26);
  });
});

describe('inventory', () => {
  it('swaps worn and carried, and makes room for a two-handed weapon', () => {
    const c = newCharacter('swordsman', 'T', 1);
    const shield: ItemInstance = { uid: 's', base: 'shield', rarity: 'common', ilvl: 1, affixes: [] };
    const great: ItemInstance = { uid: 'g', base: 'greatsword', rarity: 'common', ilvl: 1, affixes: [] };
    addToBag(c, shield);
    expect(equipFromBag(c, 0).ok).toBe(true);
    expect(c.equipment.offhand?.uid).toBe('s');
    addToBag(c, great);
    expect(equipFromBag(c, 0).ok).toBe(true);
    expect(c.equipment.mainhand?.uid).toBe('g');
    expect(c.equipment.offhand).toBeUndefined();
    expect(c.bag.filter(Boolean).map((i) => i!.base).sort()).toEqual(['shield', 'sword']);
  });

  it('refuses when the bag is full and sorts by item power descending', () => {
    const c = newCharacter('cleric', 'T', 1);
    for (let i = 0; i < c.bag.length; i++) c.bag[i] = { uid: 'r' + i, base: i % 2 ? 'ring' : 'boots', rarity: i % 3 ? 'magic' : 'rare', ilvl: i + 1, affixes: [] };
    expect(unequip(c, 'chest').ok).toBe(false);
    sortBag(c);
    const items = c.bag.filter((x): x is ItemInstance => !!x);
    expect(items.length).toBe(c.bag.length);
    for (let i = 1; i < items.length; i++) {
      expect(itemPower(items[i - 1])).toBeGreaterThanOrEqual(itemPower(items[i]));
    }
    expect(items[0].ilvl).toBe(c.bag.length);
  });

  it('ranks upgraded and higher-power gear ahead of lower-power items regardless of slot, and defaults autoSortBag on', () => {
    const c = newCharacter('starknight', 'T', 1);
    const lowWeapon: ItemInstance = { uid: 'w1', base: 'sword', rarity: 'rare', ilvl: 10, affixes: [] };
    const midRing: ItemInstance = { uid: 'r1', base: 'ring', rarity: 'legendary', ilvl: 18, affixes: [] };
    const upgradedBoots: ItemInstance = { uid: 'b1', base: 'boots', rarity: 'rare', ilvl: 20, upgrade: 6, affixes: [] };
    const uniqueShield: ItemInstance = { uid: 's1', base: 'shield', rarity: 'unique', ilvl: 25, affixes: [] };
    c.bag[0] = lowWeapon;
    c.bag[4] = midRing;
    c.bag[9] = upgradedBoots;
    c.bag[12] = uniqueShield;

    sortBag(c);
    expect(c.bag.slice(0, 4).map((x) => x?.uid)).toEqual(['b1', 's1', 'r1', 'w1']);
    expect(c.bag[4]).toBeNull();
    expect(DEFAULT_SETTINGS.autoSortBag).toBe(true);
    expect(loadSettings({ getItem: () => JSON.stringify({ autoSortBag: false }) }).autoSortBag).toBe(false);
  });
});

describe('loot', () => {
  it('always gives a boss something special first', () => {
    const rng = new Rng(9);
    for (let i = 0; i < 30; i++) {
      const drops = rollDrops(rng, { rank: 'boss', level: 12, classId: 'necromancer', magicFind: 1, goldFind: 1, difficulty: 'normal', night: 0 });
      const first = drops.find((d) => d.type === 'item');
      expect(first && first.type === 'item' && ['legendary', 'unique'].includes(first.item.rarity)).toBe(true);
    }
  });
});

describe('pet auto-salvage', () => {
  it('applies rarity presets and auto-salvages matching drops even when the bag is full', () => {
    const c = newCharacter('swordsman', 'PetTester', 5);
    applyAutoSalvagePreset(c.pet, 'magic');
    expect(c.pet.autoSalvage.common).toBe(true);
    expect(c.pet.autoSalvage.magic).toBe(true);
    expect(c.pet.autoSalvage.rare).toBe(false);

    // Fill the entire bag with rare rings
    for (let i = 0; i < c.bag.length; i++) {
      c.bag[i] = { uid: 'f' + i, base: 'ring', rarity: 'rare', ilvl: 5, affixes: [] };
    }
    const magicSword: ItemInstance = { uid: 'm1', base: 'sword', rarity: 'magic', ilvl: 10, affixes: [] };
    const rareSword: ItemInstance = { uid: 'r1', base: 'sword', rarity: 'rare', ilvl: 10, affixes: [] };

    expect(shouldAutoSalvage(c.pet, magicSword)).toBe(true);
    const res = processItemPickup(c, magicSword, true);
    expect(res.action).toBe('salvaged');
    expect(c.materials.scrap).toBeGreaterThan(0);

    // Non-matching rarity when bag is full should return 'full'
    expect(processItemPickup(c, rareSword, true).action).toBe('full');

    // Manual discard re-pickup (allowAutoSalvage = false) should not salvage
    c.bag[0] = null;
    expect(processItemPickup(c, magicSword, false).action).toBe('bagged');
  });

  it('batch-salvages matching items in the bag and leaves higher rarities untouched', () => {
    const c = newCharacter('elementalist', 'BatchTester', 8);
    applyAutoSalvagePreset(c.pet, 'rare');
    c.bag[0] = { uid: 'a', base: 'hood', rarity: 'common', ilvl: 5, affixes: [] };
    c.bag[1] = { uid: 'b', base: 'staff', rarity: 'rare', ilvl: 15, affixes: [] };
    c.bag[2] = { uid: 'c', base: 'robe', rarity: 'legendary', ilvl: 20, affixes: [] };

    const out = salvageBagByPetRules(c);
    expect(out.count).toBe(2);
    expect(c.bag[0]).toBeNull();
    expect(c.bag[1]).toBeNull();
    expect(c.bag[2]?.rarity).toBe('legendary');
    expect(c.materials.scrap).toBeGreaterThan(0);
    expect(c.materials.thread).toBeGreaterThan(0);
  });
});

describe('legendary auto-cast, unique skills, and nullink revoke', () => {
  it('defines passive auto-cast Legendary Aspects emitting autoCast triggers', () => {
    const autoIds = ['auto_chain', 'auto_frost_nova', 'auto_flame_arc', 'auto_judgment', 'auto_skeleton', 'auto_meteor'];
    for (const id of autoIds) {
      const asp = ASPECT[id];
      expect(asp, `missing aspect ${id}`).toBeTruthy();
      expect(asp.passiveAuto).toBe(true);
      const effs = asp.effects(asp.range[0]);
      const trig = effs.find((e) => e.kind === 'trigger');
      expect(trig && trig.kind === 'trigger' && trig.actions.some((a) => a.do === 'autoCast')).toBe(true);
    }
  });

  it('grants Unique-exclusive active skills on equip, compiles them, and cleans bar on unequip', () => {
    for (const u of UNIQUES) {
      expect(u.grantSkill, `${u.id} missing grantSkill`).toBeTruthy();
      expect(u.power.effects(u.power.range[0]).some((e) => e.kind === 'grantSkill' && e.skill === u.grantSkill)).toBe(true);
    }

    const c = newCharacter('elementalist', 'Ash', 20);
    c.level = 20;
    const boots: ItemInstance = { uid: 'ub1', base: 'boots', rarity: 'unique', ilvl: 12, unique: 'wayboots', affixes: [] };
    expect(uniqueGrantedSkill(boots)).toBe('u_mirage_blink');
    addToBag(c, boots);
    expect(equipFromBag(c, 0).ok).toBe(true);
    expect(c.bar.includes('u_mirage_blink')).toBe(true);

    const b = compileBuild({ char: c });
    const granted = b.skills.get('u_mirage_blink');
    expect(granted).toBeTruthy();
    expect(granted?.granted).toBe(true);

    expect(unequip(c, 'boots').ok).toBe(true);
    expect(c.bar.includes('u_mirage_blink')).toBe(false);
    expect(compileBuild({ char: c }).skills.has('u_mirage_blink')).toBe(false);
  });

  it('yields Nullink Crystal on Legendary/Unique salvage and revokes chosen affixes while concentrating remaining rolls', () => {
    const leg: ItemInstance = { uid: 'l', base: 'sword', rarity: 'legendary', ilvl: 20, affixes: [{ id: 'might', roll: 0.4 }, { id: 'life', roll: 0.9 }, { id: 'armor', roll: 0.2 }], aspect: { id: 'auto_flame_arc', roll: 0.5 } };
    const uniq: ItemInstance = { uid: 'u', base: 'boots', rarity: 'unique', ilvl: 20, unique: 'wayboots', affixes: [{ id: 'moveSpeed', roll: 0.5 }, { id: 'dodge', roll: 0.5 }] };
    const rare: ItemInstance = { uid: 'r', base: 'sword', rarity: 'rare', ilvl: 20, affixes: [{ id: 'might', roll: 0.5 }] };

    expect(salvageYield(rare).find((m) => m.id === 'nullink')).toBeUndefined();
    expect(salvageYield(leg).find((m) => m.id === 'nullink')?.n).toBe(1);
    expect(salvageYield(uniq).find((m) => m.id === 'nullink')?.n).toBe(2);

    const removed = revokeItemAffix(leg, 0);
    expect(removed).toBe(true);
    expect(leg.affixes.length).toBe(2);
    expect(leg.affixes[0].id).toBe('life');
    expect(leg.revoked).toBe(1);
    expect(leg.affixes[0].roll).toBe(1); // 0.9 + 0.15 clamped to 1
    expect(leg.affixes[1].roll).toBeCloseTo(0.35); // 0.2 + 0.15

    // Verify UNIQUE lookup matches UNIQUES
    expect(UNIQUE.wayboots.grantSkill).toBe('u_mirage_blink');
  });

  it('increases summonCap with universal legion_a Legendary gear and stacks with necrolord', () => {
    const sw = newCharacter('swordsman', 'Knight', 3);
    const baseCap = compileBuild({ char: sw }).derived.summonCap;
    expect(baseCap).toBe(2);
    sw.equipment.chest = { uid: 'leg-chest', base: 'jerkin', rarity: 'legendary', ilvl: 15, affixes: [], aspect: { id: 'legion_a', roll: 1 } };
    const withLegion = compileBuild({ char: sw }).derived;
    expect(withLegion.summonCap).toBe(baseCap + 2);
    expect(withLegion.summonHpMul).toBeGreaterThan(compileBuild({ char: newCharacter('swordsman', 'Knight', 3) }).derived.summonHpMul);

    const nec = newCharacter('necromancer', 'Lich', 4);
    nec.equipment.chest = { uid: 'leg-c', base: 'robe', rarity: 'legendary', ilvl: 15, affixes: [], aspect: { id: 'legion_a', roll: 0 } };
    nec.equipment.amulet = { uid: 'leg-a', base: 'amulet', rarity: 'legendary', ilvl: 15, affixes: [], aspect: { id: 'necrolord', roll: 1 } };
    expect(compileBuild({ char: nec }).derived.summonCap).toBe(4 + 1 + 2);
  });
});

describe('auto-skill and one-handed settings', () => {
  it('prioritizes emergency heal, summon maintenance, offensive skills, skips dashes, and falls back to slot 0', () => {
    const c = newCharacter('necromancer', 'AutoTester', 9);
    c.tree.ne_raise_skeleton = 1;
    c.tree.el_chain_lightning = 1;
    c.tree.ne_shadow_step = 1;
    c.tree.cl_heal = 1;
    const b = compileBuild({ char: c });
    const slots = [
      b.skills.get('ne_soul_bolt')!,
      b.skills.get('ne_shadow_step')!, // dash — should be skipped
      b.skills.get('ne_raise_skeleton')!, // summon
      b.skills.get('el_chain_lightning')!, // offensive
      b.skills.get('cl_heal')!, // heal
      null,
    ];

    // Low HP → emergency heal (slot 4) first
    expect(pickAutoSkillSlot({
      slots, ready: () => true, hpFrac: 0.45, targetDist: 5, targetRadius: 0.6, activeSummons: 0, summonCap: 4,
    })).toBe(4);

    // Healthy & below summon cap → summon skill (slot 2)
    expect(pickAutoSkillSlot({
      slots, ready: () => true, hpFrac: 0.95, targetDist: 6, targetRadius: 0.6, activeSummons: 2, summonCap: 4,
    })).toBe(2);

    // Healthy & summons full → skips dash (slot 1) & heal (slot 4), casts offensive skill (slot 3)
    expect(pickAutoSkillSlot({
      slots, ready: () => true, hpFrac: 0.95, targetDist: 6, targetRadius: 0.6, activeSummons: 4, summonCap: 4,
    })).toBe(3);

    // Offensive on cooldown → falls back to slot 0 basic attack
    expect(pickAutoSkillSlot({
      slots, ready: (s) => s.def.id !== 'el_chain_lightning', hpFrac: 0.95, targetDist: 6, targetRadius: 0.6, activeSummons: 4, summonCap: 4,
    })).toBe(0);
  });

  it('defaults and loads autoSkill and oneHanded settings cleanly', () => {
    expect(DEFAULT_SETTINGS.autoSkill).toBe(false);
    expect(DEFAULT_SETTINGS.oneHanded).toBe('off');
    const loaded = loadSettings({ getItem: () => JSON.stringify({ autoSkill: true, oneHanded: 'right' }) });
    expect(loaded.autoSkill).toBe(true);
    expect(loaded.oneHanded).toBe('right');
  });

  it('provides ordered camera angle (high/mid/low) and distance (far/mid/near) presets and sanitizes saved values', async () => {
    const { CAMERA_ANGLE_PITCH, CAMERA_DISTANCE_VALUE, cameraViewFor } = await import('../../settings/settings');
    expect(DEFAULT_SETTINGS.cameraAngle).toBe('mid');
    expect(DEFAULT_SETTINGS.cameraDistance).toBe('mid');
    expect(CAMERA_ANGLE_PITCH.high).toBeGreaterThan(CAMERA_ANGLE_PITCH.mid);
    expect(CAMERA_ANGLE_PITCH.mid).toBeGreaterThan(CAMERA_ANGLE_PITCH.low);
    expect(CAMERA_ANGLE_PITCH.low).toBeGreaterThanOrEqual(0.2);
    expect(CAMERA_ANGLE_PITCH.high).toBeLessThanOrEqual(1.35);

    expect(CAMERA_DISTANCE_VALUE.far).toBeGreaterThan(CAMERA_DISTANCE_VALUE.mid);
    expect(CAMERA_DISTANCE_VALUE.mid).toBeGreaterThan(CAMERA_DISTANCE_VALUE.near);
    expect(CAMERA_DISTANCE_VALUE.near).toBeGreaterThanOrEqual(7);
    expect(CAMERA_DISTANCE_VALUE.far).toBeLessThanOrEqual(42);

    expect(cameraViewFor('high', 'far')).toEqual([CAMERA_ANGLE_PITCH.high, CAMERA_DISTANCE_VALUE.far]);
    expect(cameraViewFor('low', 'near')).toEqual([CAMERA_ANGLE_PITCH.low, CAMERA_DISTANCE_VALUE.near]);

    const loaded = loadSettings({ getItem: () => JSON.stringify({ cameraAngle: 'high', cameraDistance: 'far' }) });
    expect(loaded.cameraAngle).toBe('high');
    expect(loaded.cameraDistance).toBe('far');

    const sanitized = loadSettings({ getItem: () => JSON.stringify({ cameraAngle: 'invalid', cameraDistance: 'bogus' }) });
    expect(sanitized.cameraAngle).toBe('mid');
    expect(sanitized.cameraDistance).toBe('mid');
  });
});

describe('quest compass outer red arc formula', () => {
  it('computes ArcPercentage = 0.10 + (1 - Clamp((d - Min) / (Max - Min), 0, 1)) * 0.70 accurately', async () => {
    const { questArcPercentage, minimapAngleDeg, bountyMonsterIds, QUEST_COMPASS_MIN_DIST, QUEST_COMPASS_MAX_DIST } = await import('./questCompass');
    const minD = QUEST_COMPASS_MIN_DIST;
    const maxD = QUEST_COMPASS_MAX_DIST;
    const midD = (minD + maxD) / 2;

    // Distance <= MinDist -> 0.80 (80% of outer circumference)
    expect(questArcPercentage(0, minD, maxD)).toBeCloseTo(0.80, 6);
    expect(questArcPercentage(minD, minD, maxD)).toBeCloseTo(0.80, 6);

    // Distance >= MaxDist -> 0.10 (10% of outer circumference)
    expect(questArcPercentage(maxD, minD, maxD)).toBeCloseTo(0.10, 6);
    expect(questArcPercentage(maxD + 500, minD, maxD)).toBeCloseTo(0.10, 6);

    // Midpoint -> 0.45 (45%)
    expect(questArcPercentage(midD, minD, maxD)).toBeCloseTo(0.45, 6);

    // Camera-relative minimap angles: +fwd = 0 deg, +right = +90 deg, -fwd = 180 deg, -right = -90 deg
    const camR: [number, number, number] = [1, 0, 0];
    const camF: [number, number, number] = [0, 0, -1];
    expect(minimapAngleDeg(0, -10, camR, camF)).toBeCloseTo(0, 4);
    expect(minimapAngleDeg(10, 0, camR, camF)).toBeCloseTo(90, 4);
    expect(minimapAngleDeg(-10, 0, camR, camF)).toBeCloseTo(-90, 4);
    expect(Math.abs(minimapAngleDeg(0, 10, camR, camF))).toBeCloseTo(180, 4);

    // Gather & cull monster resolution
    expect([...bountyMonsterIds('cull', 'puffcap')]).toEqual(['puffcap']);
    expect([...bountyMonsterIds('gather', undefined, 'sprout_leaf')]).toEqual(['sproutling']);
    expect([...bountyMonsterIds('gather', undefined, 'crag_shard')]).toEqual(['cragling']);
  });
});

describe('Iron Chef class, monster ingredients, and cooking buffs', () => {
  it('initializes Chef with cleaver weapon, knife+fire starter skills, and starter ingredients', async () => {
    const { DISH } = await import('../content/cooking');
    const { canCookDish, cookDish } = await import('./cooking');
    const { rollDrops } = await import('./loot');
    const { MONSTERS } = await import('../content/monsters');

    const chef = newCharacter('chef', '阿當大廚', 77);
    expect(chef.classId).toBe('chef');
    expect(chef.equipment.mainhand?.base).toBe('cleaver');
    expect(chef.bar.slice(0, 3)).toEqual(['ch_dice', 'ch_julienne', 'ch_wok_flare']);
    expect(chef.materials.ing_pork).toBeGreaterThanOrEqual(2);
    expect(chef.materials.ing_spice).toBeGreaterThanOrEqual(2);

    // Can cook short 45s burst dish (pepper_skewer) immediately and compile stronger stats
    const baseDerived = compileBuild({ char: chef }).derived;
    expect(canCookDish(chef, 'pepper_skewer')).toBe(true);
    const res1 = cookDish(chef, 'pepper_skewer');
    expect(res1.ok).toBe(true);
    expect(res1.buff?.dur).toBe(45);
    const boostedDerived = compileBuild({ char: chef }).derived;
    expect(boostedDerived.critChance).toBeGreaterThan(baseDerived.critChance);

    // Iron Stomach passive extends dish duration (+25% per rank) and Iron Chef keystone boosts dish stats (+35%)
    chef.tree.ch_p_gourmet = 2; // +50% duration
    chef.tree.ch_k_iron_chef = 1;
    chef.materials.ing_crab = 4;
    chef.materials.ing_salt = 2;
    chef.materials.ing_shroom = 4;
    const res2 = cookDish(chef, 'iron_crab_pot'); // base 30 min -> 45 min
    expect(res2.ok).toBe(true);
    expect(res2.buff?.dur).toBe(Math.round(30 * 60 * 1.5));

    // Verify Aura & Ambient Elemental Magic dishes have valid specs
    expect(DISH.golden_soup.aura?.healPct).toBeGreaterThan(0);
    expect(DISH.dragon_hotpot.elemMagic?.elements).toEqual(['fire']);
    expect(DISH.five_elem_feast.elemMagic?.elements).toEqual(['fire', 'frost', 'storm']);
    expect(DISH.five_elem_feast.duration).toBe(35 * 60);

    // Monster boss drops guarantee ingredient + Dragonflame Chili
    const drops = rollDrops(new Rng(123), {
      rank: 'boss', level: 10, classId: 'chef', magicFind: 1, goldFind: 1, difficulty: 'normal', night: 0, def: MONSTERS.bristlehog,
    });
    expect(drops.some((d) => d.type === 'material' && d.id === 'ing_pork')).toBe(true);
    expect(drops.some((d) => d.type === 'material' && d.id === 'ing_dragon_chili')).toBe(true);
  });
});

describe('Gilded Merchant class (gold multipliers, ranged coin attacks, and monster hiring)', () => {
  it('initializes Merchant with 200 starter gold, 3x innate goldFind, base 4 hire cap, and gold/bribe skills', async () => {
    const { skillDef } = await import('../content/classes');
    const { rollDrops } = await import('./loot');
    const { MONSTERS } = await import('../content/monsters');

    const merc = newCharacter('merchant', '黃金商人', 88);
    expect(merc.classId).toBe('merchant');
    expect(merc.gold).toBe(200);
    expect(merc.bar.slice(0, 3)).toEqual(['me_strike', 'me_coin_toss', 'me_bribe']);

    const baseBuild = compileBuild({ char: merc });
    expect(baseBuild.derived.goldFind).toBeGreaterThanOrEqual(3);
    expect(baseBuild.derived.summonCap).toBe(4);

    // Check core skills: basic earns gold, coin volley & bribe spend gold
    expect(skillDef('me_strike')!.params.goldOnHit).toBeGreaterThan(0);
    expect(skillDef('me_coin_toss')!.params.goldCost).toBeGreaterThan(0);
    expect(skillDef('me_coin_toss')!.params.goldCoin).toBe(1);
    expect(skillDef('me_bribe')!.behavior).toBe('bribe');
    expect(skillDef('me_bribe')!.params.goldCost).toBeGreaterThan(0);
    expect(skillDef('me_mercenary_army')!.summonSquad?.length).toBe(4);

    // Passives + Keystones scale goldFind & hire cap substantially
    merc.tree.me_p_greed = 3; // +180% goldFind
    merc.tree.me_p_headcount = 3; // +3 hire cap
    merc.tree.me_k_syndicate = 1; // +2 hire cap
    const scaledBuild = compileBuild({ char: merc });
    expect(scaledBuild.derived.goldFind).toBeCloseTo(4.8, 1);
    expect(scaledBuild.derived.summonCap).toBe(9);

    // Multi-fold gold drops compared to a normal class
    const normalGold = rollDrops(new Rng(99), {
      rank: 'elite', level: 10, classId: 'swordsman', magicFind: 1, goldFind: 1, difficulty: 'normal', night: 0, def: MONSTERS.bristlehog,
    }).find((d) => d.type === 'gold');
    const mercGold = rollDrops(new Rng(99), {
      rank: 'elite', level: 10, classId: 'merchant', magicFind: 1.25, goldFind: baseBuild.derived.goldFind, difficulty: 'normal', night: 0, def: MONSTERS.bristlehog,
    }).find((d) => d.type === 'gold');
    expect(normalGold && normalGold.type === 'gold' ? normalGold.n : 0).toBeGreaterThan(0);
    expect(mercGold && mercGold.type === 'gold' ? mercGold.n : 0).toBeGreaterThan(
      (normalGold && normalGold.type === 'gold' ? normalGold.n : 0) * 2.5,
    );
  });
});

describe('Chinese region/site localization and Blacksmith Upgrade & Reforge', () => {
  it('translates all procedural towns, shrines, camps, ruins, farms, dungeons, and landmarks into Chinese', async () => {
    const { lang } = await import('../../i18n');
    const { trSiteName, trBiomeName } = await import('../../i18n/content');
    const prev = lang.value;
    lang.value = 'zh';
    try {
      const samples = [
        'Hearthmere', 'Aldwick', 'Oakford', 'Ashhollow', 'Bramstead',
        'Eldmere Shrine', 'Fenholt Camp', 'Ruins of Corcombe', 'Rosgarth Farm',
        'Caves of Ashhollow', 'Torby Hollow', 'Crypt of Dunlow',
        'Kelwell Stones', 'Wynreach Beacon', 'A cache', 'Cache',
      ];
      for (const s of samples) {
        const zh = trSiteName(s);
        expect(zh).not.toBe(s);
        expect(/[A-Za-z]/.test(zh)).toBe(false);
      }
      expect(trSiteName('Hearthmere')).toBe('爐湖鎮');
      expect(trSiteName('Oakford Shrine')).toBe('橡木渡神殿');
      expect(trSiteName('Ruins of Thornmoor')).toBe('棘刺原遺址');
      expect(trSiteName('Crypt of Aldwick')).toBe('奧德鎮古墓');
      expect(trBiomeName('cinder', 'Cinderfell')).toBe('餘燼荒嶺');
    } finally {
      lang.value = prev;
    }
  });

  it('upgrades gear (+1..+10) boosting weapon damage, armor, affixes, and item power without raising required level', async () => {
    const {
      MAX_ITEM_UPGRADE, armorOf, displayName, effectiveIlvl, itemPower, itemUpgradeCost,
      itemUpgradeLevel, requiredLevel, upgradeItem, weaponOf,
    } = await import('./items');

    const sword = generateItem(new Rng(11), { ilvl: 12, rarity: 'rare', base: 'sword', classId: 'swordsman' });
    const chest = generateItem(new Rng(12), { ilvl: 12, rarity: 'legendary', base: 'jerkin', classId: 'swordsman' });
    const reqBefore = requiredLevel(sword);
    const dmg0 = weaponOf(sword)!;
    const arm0 = armorOf(chest);
    const pwr0 = itemPower(sword);

    const c1 = itemUpgradeCost(sword)!;
    expect(c1.glint).toBeGreaterThan(0);
    expect(c1.materials.scrap).toBeGreaterThan(0);
    expect(c1.materials.thread).toBeUndefined();

    expect(upgradeItem(sword)).toBe(true);
    expect(itemUpgradeLevel(sword)).toBe(1);
    expect(effectiveIlvl(sword)).toBe(14);
    expect(weaponOf(sword)!.max).toBeGreaterThan(dmg0.max);
    expect(itemPower(sword)).toBeGreaterThan(pwr0);
    expect(requiredLevel(sword)).toBe(reqBefore);
    expect(displayName(sword)).toContain('+1');

    // Upgrade chest to +10 and verify mid/high tier material progression + cap
    for (let i = 0; i < 3; i++) upgradeItem(chest);
    const c4 = itemUpgradeCost(chest)!;
    expect(c4.materials.thread).toBeGreaterThan(0);
    for (let i = 3; i < 6; i++) upgradeItem(chest);
    const c7 = itemUpgradeCost(chest)!;
    expect(c7.materials.inkstone).toBeGreaterThan(0);
    for (let i = 6; i < MAX_ITEM_UPGRADE; i++) expect(upgradeItem(chest)).toBe(true);
    expect(itemUpgradeLevel(chest)).toBe(MAX_ITEM_UPGRADE);
    expect(armorOf(chest)).toBeGreaterThan(arm0);
    expect(upgradeItem(chest)).toBe(false);
    expect(itemUpgradeCost(chest)).toBeNull();
  });

  it('reforges (洗煉) a selected affix line with materials only on both rare and unique gear', async () => {
    const { reforgeAffixCost, reforgeItemAffix } = await import('./items');
    const rare = generateItem(new Rng(21), { ilvl: 16, rarity: 'rare', base: 'sword', classId: 'swordsman' });
    const uniq = generateItem(new Rng(22), { ilvl: 16, rarity: 'unique', unique: 'midaspouch', classId: 'merchant' });

    const rCost = reforgeAffixCost(rare);
    expect(rCost.materials.scrap).toBeGreaterThan(0);
    expect(rCost.materials.thread).toBeGreaterThan(0);
    expect('glint' in rCost).toBe(false);

    const oldId = rare.affixes[0].id;
    const res1 = reforgeItemAffix(new Rng(31), rare, 0, 'swordsman');
    expect(res1.ok).toBe(true);
    expect(rare.affixes[0].id).not.toBe(oldId);
    expect(rare.affixes[0].roll).toBeGreaterThanOrEqual(0.25);
    expect(new Set(rare.affixes.map((a) => a.id)).size).toBe(rare.affixes.length);

    // Unique items can also be reforged with thread + inkstone
    const uCost = reforgeAffixCost(uniq);
    expect(uCost.materials.inkstone).toBeGreaterThan(0);
    const oldUniqId = uniq.affixes[0].id;
    const res2 = reforgeItemAffix(new Rng(32), uniq, 0, 'merchant');
    expect(res2.ok).toBe(true);
    expect(uniq.affixes[0].id).not.toBe(oldUniqId);
  });
});

describe('Uncapped hero level and skill ranks', () => {
  it('supports hero levels above 99 and skill/passive ranks above 5 while keeping binary upgrades capped at 1', async () => {
    const { LEVEL_CAP, xpToNext } = await import('./stats');
    const { SKILL_MAX_RANK } = await import('../content/skills');

    expect(LEVEL_CAP).toBe(Number.POSITIVE_INFINITY);
    expect(SKILL_MAX_RANK).toBe(Number.POSITIVE_INFINITY);
    expect(xpToNext(150)).toBeGreaterThan(xpToNext(99));

    const tree = buildTree(CLASSES.swordsman);
    expect(canAllocate(tree, { sw_slash: 12 }, 'sw_slash', 1).ok).toBe(true);
    expect(canAllocate(tree, { sw_slash: 12, sw_p_steel: 8 }, 'sw_p_steel', 1).ok).toBe(true);
    // Binary enhance/upgrade/key nodes remain capped at 1
    expect(canAllocate(tree, { sw_slash: 12, 'sw_slash+': 1 }, 'sw_slash+', 1).ok).toBe(false);

    const c = newCharacter('swordsman', '無極劍客', 55);
    c.level = 150;
    c.tree.sw_slash = 20;
    const b = compileBuild({ char: c });
    expect(b.skills.get('sw_slash')!.rank).toBe(20);
    expect(b.skills.get('sw_slash')!.params.coef).toBeGreaterThan(2.5);
  });
});

describe('Uncapped Hell difficulty', () => {
  it('scales gold, gear ilvl, and XP linearly per level while doubling monster HP and ATK every 3 levels', async () => {
    const { MONSTERS, difficultyMultipliers, scaleMonster, sanitizeHellLevel } = await import('../content/monsters');
    const { requiredLevel } = await import('./items');
    const { sanitizeCharacter } = await import('../save/migrate');

    expect(sanitizeHellLevel(0)).toBe(1);
    expect(sanitizeHellLevel(-5)).toBe(1);
    expect(sanitizeHellLevel(1)).toBe(1);
    expect(sanitizeHellLevel(125)).toBe(125);

    const m1 = difficultyMultipliers('hell', 1);
    const m2 = difficultyMultipliers('hell', 2);
    const m3 = difficultyMultipliers('hell', 3);
    const m4 = difficultyMultipliers('hell', 4);
    const m7 = difficultyMultipliers('hell', 7);
    const m10 = difficultyMultipliers('hell', 10);

    // Linear gold, XP, and ilvlBonus steps per level
    expect(m2.gold - m1.gold).toBeCloseTo(m3.gold - m2.gold, 8);
    expect(m4.gold - m3.gold).toBeCloseTo(m2.gold - m1.gold, 8);
    expect(m2.xp - m1.xp).toBeCloseTo(m3.xp - m2.xp, 8);
    expect(m4.xp - m3.xp).toBeCloseTo(m2.xp - m1.xp, 8);
    expect(m2.ilvlBonus - m1.ilvlBonus).toBe(m3.ilvlBonus - m2.ilvlBonus);
    expect(m10.ilvlBonus).toBe(m1.ilvlBonus * 10);

    // Exact 2x monster HP & ATK every +3 levels
    expect(m4.hp / m1.hp).toBeCloseTo(2, 8);
    expect(m4.atk / m1.atk).toBeCloseTo(2, 8);
    expect(m7.hp / m4.hp).toBeCloseTo(2, 8);
    expect(m7.atk / m4.atk).toBeCloseTo(2, 8);
    expect(m10.hp / m1.hp).toBeCloseTo(8, 8);
    expect(m10.atk / m1.atk).toBeCloseTo(8, 8);

    // scaleMonster applies both 3-level doubling and linear XP
    const s1 = scaleMonster(MONSTERS.cragling, 20, 'normal', 'hell', 1);
    const s4 = scaleMonster(MONSTERS.cragling, 20, 'normal', 'hell', 4);
    const s7 = scaleMonster(MONSTERS.cragling, 20, 'normal', 'hell', 7);
    expect(s4.maxHp / s1.maxHp).toBeCloseTo(2, 2);
    expect(s4.atk / s1.atk).toBeCloseTo(2, 6);
    expect(s7.maxHp / s1.maxHp).toBeCloseTo(4, 2);
    expect(s7.xp - s4.xp).toBeCloseTo(s4.xp - s1.xp, -1);

    // Drops scale gold & gear ilvl linearly while staying equippable at hero level
    const d1 = rollDrops(new Rng(77), { rank: 'boss', level: 20, classId: 'swordsman', magicFind: 1, goldFind: 1, difficulty: 'hell', hellLevel: 1, night: 0, def: MONSTERS.cragling });
    const d10 = rollDrops(new Rng(77), { rank: 'boss', level: 20, classId: 'swordsman', magicFind: 1, goldFind: 1, difficulty: 'hell', hellLevel: 10, night: 0, def: MONSTERS.cragling });
    const g1 = d1.find((x) => x.type === 'gold') as { type: 'gold'; n: number };
    const g10 = d10.find((x) => x.type === 'gold') as { type: 'gold'; n: number };
    expect(g10.n).toBeGreaterThan(g1.n * 3.5);
    const it1 = d1.find((x) => x.type === 'item') as { type: 'item'; item: ItemInstance };
    const it10 = d10.find((x) => x.type === 'item') as { type: 'item'; item: ItemInstance };
    expect(it1.item.ilvl).toBe(20 + m1.ilvlBonus);
    expect(it10.item.ilvl).toBe(20 + m10.ilvlBonus);
    expect(requiredLevel(it10.item)).toBeLessThanOrEqual(20);

    // Save sanitization preserves Hell difficulty and uncapped custom hellLevel
    const raw = newCharacter('necromancer', 'Nicro', 99);
    raw.difficulty = 'hell';
    raw.hellLevel = 42;
    const loaded = sanitizeCharacter(raw)!;
    expect(loaded.difficulty).toBe('hell');
    expect(loaded.hellLevel).toBe(42);
  });
});

describe('Endless Tower (無盡高塔)', () => {
  it('enforces Hell Lv.10 minimum in +10 increments, scales Floor Boss as floor Elite +10 Hell, drops rich gear, and generates a larger tower map', async () => {
    const { MONSTERS, scaleMonster } = await import('../content/monsters');
    const {
      formatClearTime,
      rollTowerBossDrops,
      sanitizeTowerHellLevel,
      scaleTowerBoss,
      sortTowerRecords,
      towerXpForKill,
    } = await import('./tower');
    const { requiredLevel } = await import('./items');
    const { createDungeonGen } = await import('../../world/dungeon.js');

    // Minimum Hell Lv.10, steps of 10, uncapped
    expect(sanitizeTowerHellLevel(1)).toBe(10);
    expect(sanitizeTowerHellLevel(10)).toBe(10);
    expect(sanitizeTowerHellLevel(24)).toBe(20);
    expect(sanitizeTowerHellLevel(26)).toBe(30);
    expect(sanitizeTowerHellLevel(150)).toBe(150);

    // Elites grant much more Tower XP than normal mobs
    expect(towerXpForKill('normal')).toBeGreaterThan(0);
    expect(towerXpForKill('elite')).toBeGreaterThan(towerXpForKill('normal') * 2);

    // Floor Boss = that floor's Elite monster at +10 Hell levels
    const boss20 = scaleTowerBoss(MONSTERS.cragling, 40, 20);
    const eliteAt30 = scaleMonster(MONSTERS.cragling, 40, 'elite', 'hell', 30);
    expect(boss20.hellLevel).toBe(30);
    expect(boss20.maxHp).toBe(eliteAt30.maxHp);
    expect(boss20.atk).toBeCloseTo(eliteAt30.atk, 6);

    // Rich boss drops: 6-8 items, >=3 legendary/unique, boosted ilvl, equippable
    const drops = rollTowerBossDrops(new Rng(2026), {
      level: 40,
      classId: 'elementalist',
      magicFind: 1.2,
      goldFind: 1,
      towerHellLevel: 20,
      def: MONSTERS.cragling,
    });
    const items = drops.filter((d): d is { type: 'item'; item: ItemInstance } => d.type === 'item');
    expect(items.length).toBeGreaterThanOrEqual(6);
    const highRar = items.filter((d) => d.item.rarity === 'legendary' || d.item.rarity === 'unique');
    expect(highRar.length).toBeGreaterThanOrEqual(3);
    expect(items[0].item.ilvl).toBe(40 + 30 * 2);
    expect(requiredLevel(items[0].item)).toBeLessThanOrEqual(40);

    // Larger tower map with more rooms than standard dungeon
    const std = createDungeonGen({ seed: 1234, theme: 'crypt', size: 'standard' });
    const tw = createDungeonGen({ seed: 1234, theme: 'spire', size: 'tower' });
    expect(tw.size).toBeGreaterThan(std.size);
    expect(tw.rooms.length).toBeGreaterThan(std.rooms.length);

    // Clear time formatting & leaderboard sorting (higher tier first; fastest clear within tier)
    expect(formatClearTime(84600)).toBe('01:24.6');
    const sorted = sortTowerRecords([
      { id: '1', heroName: 'A', classId: 'swordsman', heroLevel: 50, hellLevel: 20, clearMs: 90000, partySize: 1, clearedAt: 10 },
      { id: '2', heroName: 'B', classId: 'chef', heroLevel: 60, hellLevel: 30, clearMs: 120000, partySize: 2, clearedAt: 11 },
      { id: '3', heroName: 'C', classId: 'merchant', heroLevel: 55, hellLevel: 20, clearMs: 65000, partySize: 1, clearedAt: 12 },
    ]);
    expect(sorted.map((r) => r.id)).toEqual(['2', '3', '1']);
    expect(sortTowerRecords(sorted, 20).map((r) => r.id)).toEqual(['3', '1']);
  });
});

describe('Town Return Portal and Town Center Endless Tower Spire', () => {
  it('determines when a town return portal should spawn and selects home town cleanly', async () => {
    const {
      pickHomeTownWaypoint,
      shouldCreateReturnPortal,
      townPortalPosition,
    } = await import('./portal');

    expect(shouldCreateReturnPortal({
      destIsTown: true,
      destTownX: 0,
      destTownZ: 0,
      destTownSafeRadius: 30,
      fromInOverworld: true,
      fromInTower: false,
      fromX: 120,
      fromZ: -45,
    })).toBe(true);

    expect(shouldCreateReturnPortal({
      destIsTown: true,
      destTownX: 0,
      destTownZ: 0,
      destTownSafeRadius: 30,
      fromInOverworld: true,
      fromInTower: false,
      fromX: 8,
      fromZ: 6,
    })).toBe(false);

    expect(shouldCreateReturnPortal({
      destIsTown: true,
      destTownX: 0,
      destTownZ: 0,
      destTownSafeRadius: 30,
      fromInOverworld: false,
      fromInTower: false,
      fromX: 14,
      fromZ: 18,
    })).toBe(true);
    expect(shouldCreateReturnPortal({
      destIsTown: true,
      destTownX: 0,
      destTownZ: 0,
      destTownSafeRadius: 30,
      fromInOverworld: false,
      fromInTower: true,
      fromX: 14,
      fromZ: 18,
    })).toBe(false);

    expect(shouldCreateReturnPortal({
      destIsTown: false,
      destTownX: 256,
      destTownZ: 0,
      destTownSafeRadius: 0,
      fromInOverworld: true,
      fromInTower: false,
      fromX: 0,
      fromZ: 0,
    })).toBe(false);

    const ways = [
      { x: 0, z: 0, name: 'Hearthmere' },
      { x: 256, z: 0, name: 'Oakford Shrine' },
      { x: 512, z: 0, name: 'Aldwick' },
    ];
    const isTown = (x: number, z: number) => (x === 0 && z === 0) || (x === 512 && z === 0);
    expect(pickHomeTownWaypoint(ways, ways[2], isTown, 100, 0).name).toBe('Aldwick');
    expect(pickHomeTownWaypoint(ways, ways[1], isTown, 400, 0).name).toBe('Aldwick');
    expect(pickHomeTownWaypoint(ways, ways[1], isTown, 100, 0).name).toBe('Hearthmere');

    const pPos = townPortalPosition(0, 0);
    expect(pPos.x).toBeLessThan(0);
    expect(Math.hypot(pPos.x, pPos.z)).toBeGreaterThan(3);
  });

  it('places the Endless Tower spire at town center with valid height and zero SDF cell overlaps', async () => {
    const { WORLD, GAME } = await import('../../config.js');
    const { propById } = await import('../../world/props.js');
    const { createWorldGen } = await import('../../world/worldgen.js');
    const { townPortalPosition } = await import('./portal');

    const spireDef = propById('spire');
    expect(spireDef).toBeTruthy();
    expect(spireDef.height).toBeLessThanOrEqual(WORLD.PROP_HMAX);
    expect(spireDef.reach).toBeLessThan(WORLD.CELL / 2);

    const gen = createWorldGen(GAME.SEED);
    const town = gen.sites.siteAt(0, 0);
    expect(town?.town).toBe(true);
    expect(town?.spire).toEqual({ x: 0, z: 0 });
    expect(town?.structures.some((s: { id: string; x: number; z: number }) => s.id === 'spire' && s.x === 0 && s.z === 0)).toBe(true);
    expect(town?.structures.some((s: { id: string }) => s.id === 'waystone')).toBe(true);

    const warnings: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => { warnings.push(args.map(String).join(' ')); };
    try {
      for (const cx of [-1, 0]) {
        for (const cz of [-1, 0]) {
          gen.generateChunk(cx, cz);
        }
      }
    } finally {
      console.warn = origWarn;
    }
    expect(warnings.filter((w) => w.includes('overlaps'))).toEqual([]);

    const rp = townPortalPosition(town.x, town.z);
    for (const s of town.structures as { id: string; x: number; z: number }[]) {
      const def = propById(s.id);
      const minClear = (def?.collide ?? 0) + 1.5;
      expect(Math.hypot(s.x - rp.x, s.z - rp.z)).toBeGreaterThan(minClear);
    }
  });
});

describe('High-level equipment proportional stat scaling', () => {
  it('scales high-ilvl weapons, armor, affixes, implicits, and aspects proportionally while keeping capped utility stats bounded', async () => {
    const { armorOf, aspectValue, implicitValue, weaponOf } = await import('./items');

    const mk = (base: string, ilvl: number): ItemInstance => ({
      uid: `t_${base}_${ilvl}`, base, rarity: 'legendary', ilvl, affixes: [],
    });

    // Early ilvl 1 stays anchored at base values
    const w1 = weaponOf(mk('sword', 1))!;
    const w20 = weaponOf(mk('sword', 20))!;
    const w60 = weaponOf(mk('sword', 60))!;
    const w100 = weaponOf(mk('sword', 100))!;
    expect(w1.min).toBe(10);
    expect(w1.max).toBe(14);
    expect(w60.max).toBeGreaterThan(w20.max * 4);
    expect(w100.max).toBeGreaterThan(w60.max * 2.5);

    // Armor scales progressively at high ilvl
    const a1 = armorOf(mk('jerkin', 1));
    const a60 = armorOf(mk('jerkin', 60));
    const a100 = armorOf(mk('jerkin', 100));
    expect(a1).toBe(12);
    expect(a60).toBeGreaterThan(a1 * 25);
    expect(a100).toBeGreaterThan(a60 * 2.5);

    // Flat, attribute, offensive %, and skill rank affixes scale up strongly at high ilvl
    expect(affixValue(AFFIX.life, 1, 100)).toBeGreaterThan(affixValue(AFFIX.life, 1, 20) * 15);
    expect(affixValue(AFFIX.might, 1, 100)).toBeGreaterThan(affixValue(AFFIX.might, 1, 20) * 10);
    expect(affixValue(AFFIX.damage, 1, 100)).toBeGreaterThan(affixValue(AFFIX.damage, 1, 1) * 4);
    expect(affixValue(AFFIX.critDamage, 1, 100)).toBeGreaterThan(affixValue(AFFIX.critDamage, 1, 1) * 4);
    expect(affixValue(AFFIX.rank, 1, 100)).toBeGreaterThan(affixValue(AFFIX.rank, 1, 1));

    // Capped utility stats remain bounded even at very high ilvl
    expect(affixValue(AFFIX.critChance, 1, 50)).toBeLessThan(affixValue(AFFIX.critChance, 1, 1) * 1.5);
    expect(affixValue(AFFIX.critChance, 1, 300)).toBeLessThan(0.15);

    // Offensive aspects scale meaningfully, while chance / defensive aspects stay safely capped
    expect(aspectValue(ASPECT.elderbane, 1, 100)).toBeGreaterThan(aspectValue(ASPECT.elderbane, 1, 1) * 3);
    expect(aspectValue(ASPECT.auto_chain, 1, 300)).toBeLessThanOrEqual(0.95);
    expect(aspectValue(UNIQUE.hearthkeeper.power, 1, 300)).toBeLessThanOrEqual(0.55);
    expect(aspectValue(UNIQUE.longwalk.power, 1, 110)).toBeGreaterThan(1);

    // Implicits scale smoothly with ilvl
    expect(implicitValue('critDamage', 0.12, 100)).toBeGreaterThan(0.35);
    expect(implicitValue('resourceMax', 10, 100)).toBeGreaterThan(25);
  });
});

describe('Paladin (聖騎士) class', () => {
  it('initializes with sword, shield, high HP/armor/block/thorns, and passive Holy attack', () => {
    const sk = newCharacter('starknight', '聖光騎士', 77);
    const sw = newCharacter('swordsman', '劍士', 77);
    expect(sk.classId).toBe('starknight');
    expect(CLASSES.starknight.name).toBe('Paladin');
    expect(CLASSES.starknight.nameZh).toBe('聖騎士');
    expect(sk.equipment.mainhand?.base).toBe('sword');
    expect(sk.equipment.offhand?.base).toBe('shield');
    expect(sk.equipment.chest?.base).toBe('jerkin');
    expect(CLASSES.starknight.passiveAttack?.element).toBe('holy');
    expect(CLASSES.starknight.passiveAttack?.orbs).toBeGreaterThanOrEqual(2);

    const skBuild = compileBuild({ char: sk });
    const swBuild = compileBuild({ char: sw });
    expect(skBuild.derived.maxLife).toBeGreaterThan(swBuild.derived.maxLife * 1.3);
    expect(skBuild.derived.armor).toBeGreaterThan(swBuild.derived.armor * 1.5);
    expect(skBuild.derived.block).toBeGreaterThanOrEqual(0.25);
    expect(skBuild.derived.taken).toBeLessThan(swBuild.derived.taken);
    expect(skBuild.derived.thorns).toBeGreaterThan(0);
  });

  it('compiles defensive passives, bastion/thorns active buffs, taunt skills, and Holy skills', () => {
    const sk = newCharacter('starknight', '星耀騎士', 78);
    sk.level = 30;
    const base = compileBuild({ char: sk });

    sk.tree = {
      sk_star_slash: 3,
      sk_aegis_slam: 3,
      sk_starfall_lance: 2,
      sk_iron_bastion: 2,
      sk_taunt_oath: 2,
      sk_consecrated_ground: 1,
      sk_astral_retribution: 1,
      sk_celestial_citadel: 1,
      sk_p_starlight: 3,
      sk_p_bulwark: 3,
      sk_p_thorns: 3,
      sk_p_vanguard: 3,
      sk_k_immortal_star: 1,
    };

    const tankBuild = compileBuild({
      char: sk,
      statuses: [
        { id: 'bastion', left: 8, dur: 8, potency: 0.28, stacks: 1, tick: 0 },
        { id: 'thorns', left: 8, dur: 8, potency: 1.0, stacks: 1, tick: 0 },
      ],
    });

    expect(tankBuild.derived.maxLife).toBeGreaterThan(base.derived.maxLife * 1.5);
    expect(tankBuild.derived.armor).toBeGreaterThan(base.derived.armor * 2);
    expect(tankBuild.derived.thorns).toBeGreaterThan(base.derived.thorns + 120);
    expect(tankBuild.derived.taken).toBeLessThan(0.6);
    expect(tankBuild.derived.resist.holy).toBeGreaterThanOrEqual(0.3);

    expect(tankBuild.skills.get('sk_taunt_oath')?.params.taunt).toBeGreaterThanOrEqual(9);
    expect(tankBuild.skills.get('sk_taunt_oath')?.params.tauntRadius).toBeGreaterThanOrEqual(14);
    expect(tankBuild.skills.get('sk_iron_bastion')?.def.status).toBe('bastion');
    expect(tankBuild.skills.get('sk_starfall_lance')?.def.element).toBe('holy');
    expect(tankBuild.skills.get('sk_consecrated_ground')?.def.element).toBe('holy');
    expect(tankBuild.skills.get('sk_astral_retribution')?.params.thornsScale).toBeGreaterThanOrEqual(1);
    expect(tankBuild.triggers.some((tr) => tr.on === 'hurt')).toBe(true);
  });

  it('supports Star Knight signature unique shield Aegis of the Starwall and its unique skill', () => {
    const sk = newCharacter('starknight', '星耀騎士', 79);
    sk.level = 20;
    const shield = generateItem(new Rng(99), { ilvl: 20, rarity: 'unique', unique: 'starwall', classId: 'starknight' });
    expect(shield.unique).toBe('starwall');
    expect(canEquip(CLASSES.starknight, shield, sk.level).ok).toBe(true);
    expect(uniqueGrantedSkill(shield)).toBe('u_star_aegis');

    sk.equipment.offhand = shield;
    const built = compileBuild({ char: sk });
    expect(built.skills.has('u_star_aegis')).toBe(true);
    expect(built.skills.get('u_star_aegis')?.granted).toBe(true);
    expect(built.skills.get('u_star_aegis')?.params.taunt).toBeGreaterThan(0);

    setLang('zh');
    expect(displayName(shield)).toBe('星穹神盾');
    expect(powerText(shield)).toContain('星輝裁決壁壘');
    setLang('en');
  });

  it('defaults Tower menu difficulty to the hero’s previously cleared tier with leaderboard fallback', async () => {
    const { defaultTowerTier, TOWER_MIN_HELL } = await import('./tower');

    expect(defaultTowerTier(undefined)).toBe(TOWER_MIN_HELL);
    expect(defaultTowerTier(0)).toBe(TOWER_MIN_HELL);
    expect(defaultTowerTier(40)).toBe(40);
    expect(defaultTowerTier(46)).toBe(50);

    const records = [
      { id: 'r1', heroName: '阿明', classId: 'swordsman' as const, heroLevel: 50, hellLevel: 30, clearMs: 70000, partySize: 1, clearedAt: 100 },
      { id: 'r2', heroName: '阿明', classId: 'swordsman' as const, heroLevel: 55, hellLevel: 60, clearMs: 85000, partySize: 1, clearedAt: 200 },
      { id: 'r3', heroName: '別人', classId: 'swordsman' as const, heroLevel: 70, hellLevel: 90, clearMs: 60000, partySize: 1, clearedAt: 300 },
    ];
    // Saved towerClearedHell takes priority over fallback records
    expect(defaultTowerTier(40, records, '阿明', 'swordsman')).toBe(40);
    // Falls back to hero's latest matching leaderboard clear when save predates towerClearedHell
    expect(defaultTowerTier(undefined, records, '阿明', 'swordsman')).toBe(60);
    // Different class/hero does not match
    expect(defaultTowerTier(undefined, records, '阿明', 'chef')).toBe(TOWER_MIN_HELL);
  });
});

describe('Full-Auto Quest (全自動任務)', () => {
  it('steers smoothly straight when clear and angles around obstacles when blocked', async () => {
    const { pickSteerPoint } = await import('./autoQuest');

    // Clear path -> moves straight along +X
    const straight = pickSteerPoint(0, 0, 20, 0, () => true, 1, 3.0);
    expect(straight.blocked).toBe(false);
    expect(straight.x).toBeCloseTo(3.0, 4);
    expect(straight.z).toBeCloseTo(0, 4);

    // Circular obstacle blocking straight ahead at (2.2, 0)
    const isClear = (x: number, z: number) => Math.hypot(x - 2.2, z) > 1.3;
    const detour = pickSteerPoint(0, 0, 20, 0, isClear, 1, 3.0);
    expect(detour.blocked).toBe(false);
    expect(isClear(detour.x, detour.z)).toBe(true);
    expect(Math.abs(detour.z)).toBeGreaterThan(0.5);
  });

  it('finds a grid path around a wall barrier without stepping into blocked cells', async () => {
    const { findGridPath } = await import('./autoQuest');

    // Wall along x in [4, 6] for z in [-6, 6] — gap opens above z > 6
    const isOpen = (x: number, z: number) => !(x >= 3.5 && x <= 6.5 && z >= -6.5 && z <= 6.5);
    const path = findGridPath(0, 0, 12, 0, isOpen, 2.0, 500);

    expect(path.length).toBeGreaterThan(3);
    const last = path[path.length - 1];
    expect(last.x).toBeCloseTo(12, 1);
    expect(last.z).toBeCloseTo(0, 1);
    for (const pt of path) {
      expect(isOpen(pt.x, pt.z)).toBe(true);
    }
  });

  it('decides Full-Auto phases accurately across combat, dungeon delve, town return, and warden turn-in', async () => {
    const { decideAutoQuestPhase } = await import('./autoQuest');

    const base = {
      hasBounty: true,
      bountyKind: 'cull' as const,
      readyToTurnIn: false,
      inDungeon: false,
      inTower: false,
      inTownSafe: false,
      wardenDist: null as number | null,
      hasNearbyDrop: false,
      hasObjectiveMonster: false,
      hasSelfDefenseThreat: false,
      atDungeonDoor: false,
      canEnterDungeon: true,
    };

    // Idle when no bounty or inside Endless Tower
    expect(decideAutoQuestPhase({ ...base, hasBounty: false })).toBe('idle');
    expect(decideAutoQuestPhase({ ...base, inTower: true })).toBe('idle');

    // Travel -> collect -> combat progression
    expect(decideAutoQuestPhase(base)).toBe('travel');
    expect(decideAutoQuestPhase({ ...base, hasNearbyDrop: true })).toBe('collect');
    expect(decideAutoQuestPhase({ ...base, hasObjectiveMonster: true })).toBe('combat');

    // Delve bounty: enter dungeon, fight/clear inside, exit once readyToTurnIn
    expect(decideAutoQuestPhase({ ...base, bountyKind: 'delve', atDungeonDoor: true, canEnterDungeon: true })).toBe('dungeon_enter');
    expect(decideAutoQuestPhase({ ...base, bountyKind: 'delve', atDungeonDoor: true, canEnterDungeon: false, hasSelfDefenseThreat: true })).toBe('combat');
    expect(decideAutoQuestPhase({ ...base, bountyKind: 'delve', inDungeon: true })).toBe('dungeon_clear');
    expect(decideAutoQuestPhase({ ...base, bountyKind: 'delve', inDungeon: true, hasObjectiveMonster: true })).toBe('combat');
    expect(decideAutoQuestPhase({ ...base, bountyKind: 'delve', inDungeon: true, readyToTurnIn: true })).toBe('dungeon_exit');

    // Completed bounty: walk back to town -> auto turn-in when next to warden
    expect(decideAutoQuestPhase({ ...base, readyToTurnIn: true })).toBe('return_town');
    expect(decideAutoQuestPhase({ ...base, readyToTurnIn: true, hasSelfDefenseThreat: true })).toBe('combat');
    expect(decideAutoQuestPhase({ ...base, readyToTurnIn: true, inTownSafe: true, hasSelfDefenseThreat: true })).toBe('return_town');
    expect(decideAutoQuestPhase({ ...base, readyToTurnIn: true, inTownSafe: true, wardenDist: 2.4 })).toBe('turn_in');
  });
});

describe('Compact numbers, waystone directions, and town density', () => {
  it('formats combat numbers to at most 4 digits using k, M, B, T, P, E suffixes', async () => {
    const { formatCompactNumber } = await import('./format');

    expect(formatCompactNumber(0)).toBe('0');
    expect(formatCompactNumber(9999)).toBe('9999');
    expect(formatCompactNumber(10_000)).toBe('10k');
    expect(formatCompactNumber(1_000_000)).toBe('1000k');
    expect(formatCompactNumber(9_999_499)).toBe('9999k');
    expect(formatCompactNumber(10_000_000)).toBe('10M');
    expect(formatCompactNumber(1_000_000_000)).toBe('1000M');
    expect(formatCompactNumber(10_000_000_000)).toBe('10B');
    expect(formatCompactNumber(10_000_000_000_000)).toBe('10T');
    expect(formatCompactNumber(10_000_000_000_000_000)).toBe('10P');
    expect(formatCompactNumber(10_000_000_000_000_000_000)).toBe('10E');
    expect(formatCompactNumber(-25_000)).toBe('-25k');

    // Never more than 4 digits before suffix across orders of magnitude up to 10^19
    for (let exp = 0; exp <= 19; exp++) {
      const formatted = formatCompactNumber(Math.pow(10, exp));
      const digits = formatted.replace(/[^0-9]/g, '');
      expect(digits.length).toBeLessThanOrEqual(4);
    }
  });

  it('computes 8-way relative compass directions matching minimap North = -Z, East = +X', async () => {
    const { relativeCompassDir } = await import('./format');

    expect(relativeCompassDir(0, -100)).toEqual({ key: 'N', zh: '北', en: 'N' });
    expect(relativeCompassDir(100, -100)).toEqual({ key: 'NE', zh: '東北', en: 'NE' });
    expect(relativeCompassDir(100, 0)).toEqual({ key: 'E', zh: '東', en: 'E' });
    expect(relativeCompassDir(100, 100)).toEqual({ key: 'SE', zh: '東南', en: 'SE' });
    expect(relativeCompassDir(0, 100)).toEqual({ key: 'S', zh: '南', en: 'S' });
    expect(relativeCompassDir(-100, 100)).toEqual({ key: 'SW', zh: '西南', en: 'SW' });
    expect(relativeCompassDir(-100, 0)).toEqual({ key: 'W', zh: '西', en: 'W' });
    expect(relativeCompassDir(-100, -100)).toEqual({ key: 'NW', zh: '西北', en: 'NW' });
  });

  it('generates towns roughly every 1000-1500m with Merchant, Alchemist, Smith, Warden, and Stash NPCs', async () => {
    const { GAME } = await import('../../config.js');
    const { createWorldGen } = await import('../../world/worldgen.js');

    const gen = createWorldGen(GAME.SEED);
    const towns = gen.sites.inRange(0, 0, 3200).filter((s: { town?: boolean }) => s.town);
    expect(towns.length).toBeGreaterThanOrEqual(16);

    const requiredRoles = ['tinker', 'alchemist', 'smith', 'warden', 'stash'];
    for (const town of towns as { npcs: { role: string }[]; x: number; z: number }[]) {
      const roles = new Set(town.npcs.map((n) => n.role));
      for (const r of requiredRoles) expect(roles.has(r)).toBe(true);
    }

    const nearestDists = towns.map((a: { x: number; z: number }) =>
      Math.min(...towns.filter((b: unknown) => b !== a).map((b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z))),
    );
    const avgNearest = nearestDists.reduce((s: number, v: number) => s + v, 0) / nearestDists.length;
    expect(avgNearest).toBeGreaterThanOrEqual(900);
    expect(avgNearest).toBeLessThanOrEqual(1550);
  });
});



