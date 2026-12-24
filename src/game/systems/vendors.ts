import type { Game } from '../game';
import type { EquipSlot } from '../types';
import type { ItemInstance } from '../rules/items';
import { AFFIX, AFFIXES, BASES, MATERIAL, affixValue } from '../content/items';
import {
  MAX_ITEM_UPGRADE, affixText, displayName, effectiveIlvl, generateItem, itemUpgradeCost, itemUpgradeLevel,
  maxAffixesFor, reforgeAffixCost, reforgeItemAffix, revokeItemAffix, rollRarity, salvageYield, sellValue, upgradeItem, usableBy,
} from '../rules/items';
import { addMaterial, addToBag, firstFree, fromStash, materialCount, spendMaterial, toStash, type Outcome } from '../rules/inventory';
import { t } from '../../i18n';
import { trMaterialName, trTonicName } from '../../i18n/content';

const fail = (reason: string): Outcome => ({ ok: false, reason });

export const TONIC_TIERS = [
  { name: 'Red Tonic', heal: '45%', needs: {}, glint: 0 },
  { name: 'Strong Tonic', heal: '56%', needs: { sprout_leaf: 6, puff_spore: 4 }, glint: 120 },
  { name: 'Potent Tonic', heal: '67%', needs: { hog_bristle: 6, wisp_ember: 4 }, glint: 600 },
  { name: 'Hearth Tonic', heal: '79%', needs: { crag_shard: 8, snap_claw: 6, inkstone: 1 }, glint: 2400 },
  { name: 'Elder Tonic', heal: '90%', needs: { crag_shard: 14, wisp_ember: 10, inkstone: 3 }, glint: 9000 },
];

export const GAMBLE_KINDS: { id: string; name: string; slot: string }[] = [
  { id: 'weapon', name: 'Weapon', slot: 'weapon' }, { id: 'offhand', name: 'Off-hand', slot: 'offhand' },
  { id: 'helm', name: 'Helm', slot: 'helm' }, { id: 'chest', name: 'Chest', slot: 'chest' }, { id: 'gloves', name: 'Gloves', slot: 'gloves' },
  { id: 'legs', name: 'Legs', slot: 'legs' }, { id: 'boots', name: 'Boots', slot: 'boots' }, { id: 'amulet', name: 'Amulet', slot: 'amulet' }, { id: 'ring', name: 'Ring', slot: 'ring' },
];

export class Vendors {
  private readonly game: Game;
  constructor(game: Game) { this.game = game; }

  private changed(): void { this.game.bus.emit('inventory:changed'); }

  sellMultiplier(): number {
    const c = this.game.player.char;
    const base = c.classId === 'merchant' ? 2.5 : 1;
    const appraise = c.tree.me_p_appraise ?? 0;
    return base + appraise * 0.5;
  }

  sell(index: number): Outcome {
    const c = this.game.player.char, it = c.bag[index];
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    c.bag[index] = null;
    const v = Math.round(sellValue(it) * this.sellMultiplier());
    c.gold += v;
    this.game.bus.emit('trade', { sold: it.base, total: v });
    this.changed();
    return { ok: true };
  }

  sellJunk(): number {
    const c = this.game.player.char;
    const mul = this.sellMultiplier();
    let total = 0;
    c.bag.forEach((it, i) => { if (it?.junk) { total += Math.round(sellValue(it) * mul); c.bag[i] = null; } });
    if (total) { c.gold += total; this.game.bus.emit('trade', { total }); this.changed(); }
    return total;
  }

  salvage(index: number): Outcome {
    const c = this.game.player.char, it = c.bag[index];
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    c.bag[index] = null;
    const yielded = salvageYield(it);
    for (const m of yielded) addMaterial(c, m.id, m.n);
    this.game.bus.emit('trade', { made: 'salvage' });
    this.game.bus.emit('log', {
      text: t(
        `分解獲得：${yielded.map((m) => `${trMaterialName(m.id, MATERIAL[m.id].name)} ×${m.n}`).join('、')}。`,
        `Salvaged: ${yielded.map((m) => `${m.n} ${MATERIAL[m.id].name}`).join(', ')}.`,
      ),
    });
    this.changed();
    return { ok: true };
  }

  sellMaterials(): number {
    const c = this.game.player.char;
    const mul = this.sellMultiplier();
    let total = 0;
    for (const id of Object.keys(c.materials)) {
      if (['scrap', 'thread', 'inkstone', 'nullink'].includes(id)) continue;
      total += Math.round((MATERIAL[id]?.value ?? 1) * c.materials[id] * mul);
      delete c.materials[id];
    }
    if (total) { c.gold += total; this.game.bus.emit('trade', { total }); this.changed(); }
    return total;
  }

  nextTonic(): typeof TONIC_TIERS[number] | null { return TONIC_TIERS[this.game.player.char.potionTier + 1] ?? null; }

  brewTonic(): Outcome {
    const g = this.game, c = g.player.char, next = this.nextTonic();
    if (!next) return fail(t('藥水已達最高等級。', 'Your tonics are as strong as they can be brewed.'));
    if (c.gold < next.glint) return fail(t('金幣不足。', 'Not enough glint.'));
    for (const [id, n] of Object.entries(next.needs)) {
      if (materialCount(c, id) < n) {
        return fail(t(`需要 ${n} 個${trMaterialName(id, MATERIAL[id].name)}。`, `You need ${n} ${MATERIAL[id].name}.`));
      }
    }
    for (const [id, n] of Object.entries(next.needs)) spendMaterial(c, id, n);
    c.gold -= next.glint;
    c.potionTier++;
    c.potions = g.player.build.derived.potionCharges;
    g.bus.emit('trade', { made: 'tonic' });
    g.bus.emit('log', { text: t(`你的藥水已升級為 <em>${trTonicName(c.potionTier, next.name)}</em>！`, `Your tonics are now <em>${next.name}s</em>.`) });
    this.changed();
    return { ok: true };
  }

  refill(): Outcome {
    const p = this.game.player;
    p.char.potions = p.build.derived.potionCharges;
    this.game.bus.emit('drink', { item: 'refill' });
    return { ok: true };
  }

  gamblePrice(): number { return Math.round(60 + this.game.player.char.level * 14); }

  gamble(kind: string): Outcome {
    const g = this.game, c = g.player.char, price = this.gamblePrice();
    if (c.gold < price) return fail(t('金幣不足。', 'Not enough glint.'));
    if (firstFree(c.bag) < 0) return fail(t('背包已滿。', 'Your bag is full.'));
    const cls = g.player.build.cls;
    const pool = BASES.filter((b) => b.slot === kind && usableBy(cls, b));
    if (!pool.length) return fail(t('鐵匠目前沒有適合你職業的此類裝備。', 'The smith has nothing of that kind for you.'));
    const rarity = rollRarity(g.rng, { magicFind: 1.4, rank: 'chest', ilvl: c.level });
    const item = generateItem(g.rng, { ilvl: c.level, rarity: rarity === 'common' ? 'magic' : rarity, classId: c.classId, base: g.rng.pick(pool).id });
    c.gold -= price;
    addToBag(c, item);
    g.bus.emit('trade', { bought: item.base });
    this.changed();
    return { ok: true };
  }

  upgradeCost(it: ItemInstance): { glint: number; materials: Record<string, number> } | null {
    return itemUpgradeCost(it);
  }

  upgradeGear(where: { bag?: number; slot?: EquipSlot }): Outcome {
    const g = this.game, c = g.player.char;
    const it = where.bag !== undefined ? c.bag[where.bag] : where.slot ? c.equipment[where.slot] : null;
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    const cost = this.upgradeCost(it);
    if (!cost) return fail(t(`此裝備已強化至最高等級 (+${MAX_ITEM_UPGRADE})。`, `This item is already at maximum upgrade (+${MAX_ITEM_UPGRADE}).`));
    if (c.gold < cost.glint) return fail(t(`金幣不足（需要 ${cost.glint} 金幣）。`, `Not enough glint (need ${cost.glint}).`));
    for (const [id, n] of Object.entries(cost.materials)) {
      if (materialCount(c, id) < n) {
        return fail(t(`需要 ${n} 個${trMaterialName(id, MATERIAL[id]?.name ?? id)}。`, `You need ${n} ${MATERIAL[id]?.name ?? id}.`));
      }
    }
    c.gold -= cost.glint;
    for (const [id, n] of Object.entries(cost.materials)) spendMaterial(c, id, n);
    upgradeItem(it);
    if (where.slot) { g.player.dirty = true; g.playerSystem.recompile(true); }
    g.bus.emit('trade', { made: 'upgrade' });
    g.bus.emit('log', {
      text: t(
        `🔨 鍛造成功！「<em>${displayName(it)}</em>」性能大幅提升（+${itemUpgradeLevel(it)} / 有效裝等 ${effectiveIlvl(it)}）！`,
        `🔨 Upgraded <em>${displayName(it)}</em> (+${itemUpgradeLevel(it)}, effective iLvl ${effectiveIlvl(it)})!`,
      ),
    });
    this.changed();
    return { ok: true };
  }

  reforgeCost(it: ItemInstance): { materials: Record<string, number> } {
    return reforgeAffixCost(it);
  }

  reforgeAffix(where: { bag?: number; slot?: EquipSlot }, affixIndex: number): Outcome {
    const g = this.game, c = g.player.char;
    const it = where.bag !== undefined ? c.bag[where.bag] : where.slot ? c.equipment[where.slot] : null;
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    if (!it.affixes[affixIndex]) return fail(t('找不到該條詞綴。', 'No such affix.'));
    const cost = this.reforgeCost(it);
    for (const [id, n] of Object.entries(cost.materials)) {
      if (materialCount(c, id) < n) {
        return fail(t(`洗煉需要 ${n} 個${trMaterialName(id, MATERIAL[id]?.name ?? id)}。`, `Reforging requires ${n} ${MATERIAL[id]?.name ?? id}.`));
      }
    }
    for (const [id, n] of Object.entries(cost.materials)) spendMaterial(c, id, n);
    const res = reforgeItemAffix(g.rng, it, affixIndex, c.classId);
    if (!res.ok) return fail(t('無法洗煉此詞綴。', 'Could not reforge that affix.'));
    if (where.slot) { g.player.dirty = true; g.playerSystem.recompile(true); }
    g.bus.emit('trade', { made: 'enchant' });
    g.bus.emit('log', {
      text: t(
        `✨ 洗煉完成！「${displayName(it)}」詞綴重塑：${res.oldText} → <em>${res.newText}</em>`,
        `✨ Reforged ${displayName(it)}: ${res.oldText} → <em>${res.newText}</em>`,
      ),
    });
    this.changed();
    return { ok: true };
  }

  enchantCost(it: ItemInstance): { glint: number; thread: number } {
    return { glint: 0, thread: this.reforgeCost(it).materials.thread ?? 1 };
  }

  enchant(where: { bag?: number; slot?: EquipSlot }, affixIndex: number): Outcome {
    return this.reforgeAffix(where, affixIndex);
  }

  revokeCost(it: ItemInstance): { glint: number; nullink: number } {
    return { glint: Math.round(50 + it.ilvl * 10), nullink: 1 };
  }

  revokeAffix(where: { bag?: number; slot?: EquipSlot }, affixIndex: number): Outcome {
    const g = this.game, c = g.player.char;
    const it = where.bag !== undefined ? c.bag[where.bag] : where.slot ? c.equipment[where.slot] : null;
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    const cur = it.affixes[affixIndex];
    if (!cur) return fail(t('找不到該條詞綴。', 'No such affix.'));
    const cost = this.revokeCost(it);
    if (c.gold < cost.glint) return fail(t('金幣不足。', 'Not enough glint.'));
    if (materialCount(c, 'nullink') < cost.nullink) return fail(t(`需要 ${cost.nullink} 個洗墨結晶（分解傳說或獨特裝備獲得）。`, `You need ${cost.nullink} Nullink Crystal (salvage Legendary or Unique gear).`));
    const def = AFFIX[cur.id];
    const removedText = def ? affixText(def, affixValue(def, cur.roll, effectiveIlvl(it)), cur.skill) : cur.id;
    c.gold -= cost.glint;
    spendMaterial(c, 'nullink', cost.nullink);
    revokeItemAffix(it, affixIndex);
    if (where.slot) { g.player.dirty = true; g.playerSystem.recompile(true); }
    g.bus.emit('trade', { made: 'enchant' });
    g.bus.emit('log', {
      text: t(
        `✦ 已從「${displayName(it)}」抹除詞綴「${removedText}」${it.affixes.length ? '，並凝練了剩餘詞綴！' : '。'}`,
        `✦ Revoked “${removedText}” from ${displayName(it)}${it.affixes.length ? ' and concentrated remaining affixes!' : '.'}`,
      ),
    });
    this.changed();
    return { ok: true };
  }

  inscribeCost(it: ItemInstance): { glint: number; thread: number } {
    return { glint: Math.round(60 + it.ilvl * 12), thread: it.rarity === 'legendary' ? 2 : 1 };
  }

  inscribeAffix(where: { bag?: number; slot?: EquipSlot }): Outcome {
    const g = this.game, c = g.player.char;
    const it = where.bag !== undefined ? c.bag[where.bag] : where.slot ? c.equipment[where.slot] : null;
    if (!it) return fail(t('該欄位沒有物品。', 'Nothing there.'));
    if (it.rarity === 'unique' || it.rarity === 'common') return fail(t('此裝備無法銘刻新詞綴。', 'Cannot inscribe a new affix on this item.'));
    if (it.affixes.length >= maxAffixesFor(it)) return fail(t('詞綴數量已達上限。', 'Affix slots are already full.'));
    const cost = this.inscribeCost(it);
    if (c.gold < cost.glint) return fail(t('金幣不足。', 'Not enough glint.'));
    if (materialCount(c, 'thread') < cost.thread) return fail(t(`需要 ${cost.thread} 個鎏金絲線。`, `You need ${cost.thread} Gilded Thread.`));
    const roll = generateItem(g.rng, { ilvl: it.ilvl, rarity: 'rare', base: it.base, classId: c.classId });
    const taken = new Set(it.affixes.map((a) => a.id));
    const groups = new Set(it.affixes.map((a) => AFFIX[a.id]?.group).filter(Boolean));
    const fresh = roll.affixes.find((a) => !taken.has(a.id) && !(AFFIX[a.id]?.group && groups.has(AFFIX[a.id].group)))
      ?? { id: AFFIXES[0].id, roll: g.rng.next() };
    c.gold -= cost.glint;
    spendMaterial(c, 'thread', cost.thread);
    it.affixes.push(fresh);
    if (where.slot) { g.player.dirty = true; g.playerSystem.recompile(true); }
    const def = AFFIX[fresh.id];
    const addedText = def ? affixText(def, affixValue(def, fresh.roll, effectiveIlvl(it)), fresh.skill) : fresh.id;
    g.bus.emit('trade', { made: 'enchant' });
    g.bus.emit('log', { text: t(`✦ 已於「${displayName(it)}」銘刻新詞綴：${addedText}`, `✦ Inscribed new affix on ${displayName(it)}: ${addedText}`) });
    this.changed();
    return { ok: true };
  }

  deposit(bagIndex: number, tab: number): Outcome {
    const out = toStash(this.game.player.char, this.game.stash[tab], bagIndex);
    if (out.ok) { this.changed(); this.game.persistAccount(); }
    return out;
  }
  withdraw(stashIndex: number, tab: number): Outcome {
    const out = fromStash(this.game.player.char, this.game.stash[tab], stashIndex);
    if (out.ok) { this.changed(); this.game.persistAccount(); }
    return out;
  }
}
