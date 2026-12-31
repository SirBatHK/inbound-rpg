import { useEffect, useState } from 'preact/hooks';
import { ui, getGame, log, toast, closePanel, openPanel, canDualPanel } from './store';
import { Panel, ItemCell, Icon, rarityColor, confirmThen, useTip, ItemTooltip, Toggle } from './components';
import { glyph } from './icons';
import type { EquipSlot, PetKind, Rarity } from '../game/types';
import { ATTRS, RARITIES } from '../game/types';
import type { ItemInstance } from '../game/rules/items';
import { MAX_ITEM_UPGRADE, affixLines, affixText, armorOf, displayName, effectiveIlvl, itemUpgradeLevel, maxAffixesFor, powerText, sellValue, salvageYield, typeLine, uniqueGrantedSkill, weaponOf } from '../game/rules/items';
import { equipFromBag, unequip, sortBag, freeSlots, type Outcome } from '../game/rules/inventory';
import { applyAutoSalvagePreset, salvageBagByPetRules } from '../game/rules/pet';
import { PET_LIST, petDisplayName } from '../game/systems/pet';
import { AFFIX, MATERIAL, affixValue } from '../game/content/items';
import { ATTRIBUTE_INFO, ATTR_STEPS, attrPointsEarned, attrPointsSpent, clampAttrDelta, xpToNext, LEVEL_CAP, RESIST_CAP, type AttrStep } from '../game/rules/stats';
import { DIFFICULTY, difficultyMultipliers, formatMultiplier, sanitizeHellLevel } from '../game/content/monsters';
import { BOONS } from '../game/content/boons';
import { TONIC_TIERS, GAMBLE_KINDS } from '../game/systems/vendors';
import { damageScore, toughScore } from './compare';
import { BAG_SIZE } from '../game/state/character';
import { STASH_TABS } from '../game/save/store';
import { ATTR_NAME, DIFFICULTY_NAME, LABELS, lang, t, trNpcRole, trRarity, trSlot } from '../i18n';
import { trBoonDesc, trBoonName, trGambleKind, trGlint, trMaterialDesc, trMaterialName, trSiteName, trTonicName } from '../i18n/content';
import type { CameraAngle, CameraDistance } from '../settings/settings';
import { updateSettings } from '../settings/apply';
import { formatCompactNumber, relativeCompassDir } from '../game/rules/format';

const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;

function act(out: Outcome, ok?: string): boolean {
  const g = getGame();
  if (!out.ok) { if (out.reason) log(out.reason); g.bus.emit('deny'); return false; }
  if (ok) log(ok);
  g.player.dirty = true;
  g.playerSystem.recompile(true);
  g.bus.emit('equipment:changed');
  g.bus.emit('inventory:changed');
  g.bus.emit('ui:click');
  return true;
}

type Sel = { where: 'bag'; uid: string } | { where: 'worn'; slot: EquipSlot } | null;

const DOLL: [EquipSlot, string][] = [
  ['helm', 'helm'], ['amulet', 'amulet'],
  ['mainhand', 'sword'], ['chest', 'chest'], ['offhand', 'shield'],
  ['gloves', 'gloves'], ['legs', 'legs'], ['ring1', 'ring'],
  ['boots', 'boots'], ['ring2', 'ring'],
];

function NpcSwitchBar({ active }: { active: 'vendor' | 'stash' | 'inventory' }) {
  ui.rev.value;
  lang.value;
  const npc = ui.npc.value;
  if (!npc || npc.role === 'warden' || canDualPanel()) return null;
  const isStash = npc.role === 'stash';
  const npcPanel = isStash ? 'stash' : 'vendor';
  const npcLabel = npc.role === 'smith'
    ? t('🔨 鐵匠鍛造', '🔨 Blacksmith')
    : npc.role === 'alchemist'
      ? t('🧪 煉金師', '🧪 Alchemist')
      : npc.role === 'tinker'
        ? t('🛒 商人', '🛒 Merchant')
        : t('📦 共享倉庫', '📦 Stash');
  const bagLabel = isStash
    ? t('🎒 背包（存入）', '🎒 Bag (Deposit)')
    : npc.role === 'alchemist'
      ? t('🎒 背包（賣出）', '🎒 Bag (Sell)')
      : t('🎒 背包（賣出／分解）', '🎒 Bag (Sell / Salvage)');
  return (
    <div class="npc-switch-bar" role="tablist" aria-label={t('切換介面', 'Switch panel')}>
      <button type="button" role="tab" aria-selected={active === npcPanel} class={`btn small ${active === npcPanel ? 'on' : ''}`} onClick={() => openPanel(npcPanel)}>
        {npcLabel}
      </button>
      <button type="button" role="tab" aria-selected={active === 'inventory'} class={`btn small ${active === 'inventory' ? 'on' : ''}`} onClick={() => openPanel('inventory')}>
        {bagLabel}
      </button>
    </div>
  );
}

function ItemBrief({ item }: { item: ItemInstance }) {
  const w = weaponOf(item), arm = armorOf(item), up = itemUpgradeLevel(item);
  const lines = affixLines(item);
  const pwr = powerText(item);
  return (
    <div class="sel-brief">
      <div class="sel-meta">
        <span>{trRarity(item.rarity)} {typeLine(item)} · {t(`裝等 ${item.ilvl}`, `iLvl ${item.ilvl}`)}</span>
        {up > 0 && <span class="forge-lv-badge">+{up}</span>}
        {w && <span><b>{w.min}–{w.max}</b> {t('傷害', 'dmg')}</span>}
        {arm > 0 && <span><b>{arm}</b> {t('護甲', 'armor')}</span>}
      </div>
      {lines.length > 0 && (
        <ul class="sel-affixes">
          {lines.map((l) => <li class={l.implicit ? 'dim' : l.greater ? 'good' : ''}>{l.text}</li>)}
        </ul>
      )}
      {pwr && <div class="sel-power">{pwr}</div>}
    </div>
  );
}

export function InventoryPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char;
  const [sel, setSel] = useState<Sel>(null);
  const npc = ui.npc.value;
  const vendor = npc && (npc.role === 'smith' || npc.role === 'alchemist' || npc.role === 'tinker') ? npc : null;
  const stash = npc?.role === 'stash';
  const tab = ui.stashTab.value;
  const selBagIndex = sel?.where === 'bag' ? c.bag.findIndex((x) => x?.uid === sel.uid) : -1;
  const item: ItemInstance | null = sel ? (sel.where === 'bag' ? (selBagIndex >= 0 ? c.bag[selBagIndex] : null) : c.equipment[sel.slot] ?? null) : null;
  const autoSort = g.settings.autoSortBag;
  const toggleAutoSort = () => {
    const next = !autoSort;
    updateSettings({ autoSortBag: next });
    if (next) { sortBag(c); }
    g.bus.emit('inventory:changed');
    ui.rev.value++;
  };

  const useBag = (i: number) => {
    const it = c.bag[i];
    if (!it) return;
    if (stash) { act(g.vendors.deposit(i, tab), t(`已將「${displayName(it)}」存入倉庫分頁 ${tab + 1}。`, `Stored ${displayName(it)} in stash tab ${tab + 1}.`)); setSel(null); return; }
    if (act(equipFromBag(c, i), t(`已裝備「${displayName(it)}」。`, `You put on the ${displayName(it)}.`))) setSel(null);
  };
  const useWorn = (slot: EquipSlot) => { if (act(unequip(c, slot))) setSel(null); };
  const sell = (i: number) => {
    const it = c.bag[i];
    if (!it) return;
    const price = Math.round(sellValue(it) * g.vendors.sellMultiplier());
    const go = () => { if (act(g.vendors.sell(i))) setSel(null); };
    if (g.settings.confirmValuable && (it.rarity === 'legendary' || it.rarity === 'unique')) {
      confirmThen(
        t('確定要賣出嗎？', 'Sell this?'),
        t(
          `「${displayName(it)}」是${trRarity(it.rarity)}裝備，可售得 ${price} 金幣，售出後無法買回。`,
          `${displayName(it)} is ${trRarity(it.rarity).toLowerCase()}. It fetches ${price} glint and cannot be bought back.`,
        ),
        t('賣出', 'Sell it'),
        go,
        true,
      );
    } else go();
  };
  const salvage = (i: number) => {
    const it = c.bag[i];
    if (!it) return;
    const go = () => { if (act(g.vendors.salvage(i))) setSel(null); };
    if (g.settings.confirmValuable && (it.rarity === 'legendary' || it.rarity === 'unique')) {
      const y = salvageYield(it);
      confirmThen(
        t('確定要分解嗎？', 'Break it down?'),
        t(
          `「${displayName(it)}」將分解為 ${y.map((m) => `${trMaterialName(m.id, MATERIAL[m.id].name)} ×${m.n}`).join('、')}，此操作無法復原。`,
          `${displayName(it)} will become ${y.map((m) => `${m.n} ${MATERIAL[m.id].name}`).join(' and ')}. This cannot be undone.`,
        ),
        t('分解', 'Salvage'),
        go,
        true,
      );
    } else go();
  };
  const drop = (i: number) => {
    const it = c.bag[i];
    if (!it) return;
    const go = () => { c.bag[i] = null; g.loot.discard(it); act({ ok: true }); setSel(null); };
    if (it.rarity !== 'common' && g.settings.confirmValuable) {
      confirmThen(
        t('確定要丟棄嗎？', 'Drop this?'),
        t(`「${displayName(it)}」將會被丟在目前位置的地面上。`, `${displayName(it)} will be left on the ground here.`),
        t('丟棄', 'Drop it'),
        go,
      );
    } else go();
  };

  const onGridKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement, i = Number(el.dataset.index);
    if (!Number.isFinite(i)) return;
    const step: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 11, ArrowUp: -11 };
    if (step[e.key] !== undefined) {
      e.preventDefault();
      const n = Math.max(0, Math.min(BAG_SIZE - 1, i + step[e.key]));
      (el.parentElement!.children[n] as HTMLElement)?.focus();
    } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(i); }
    else if (e.key.toLowerCase() === 'j') { const it = c.bag[i]; if (it) { it.junk = !it.junk; g.bus.emit('inventory:changed'); } }
  };

  const tonicLabel = trTonicName(c.potionTier, TONIC_TIERS[c.potionTier].name);
  return (
    <Panel id="inventory" title={LABELS.inventory()} side="right" wide actions={<><button type="button" class="btn small" onClick={() => openPanel('pet')}>🐾 {t('寵物', 'Pet')}</button><button type="button" class={`btn small ${autoSort ? 'on' : ''}`} aria-pressed={autoSort} title={t('自動按裝備強度由強至弱排序背包', 'Automatically sort bag by item power')} onClick={toggleAutoSort}>{autoSort ? t('自動排序：開', 'Auto-sort: On') : t('自動排序：關', 'Auto-sort: Off')}</button><button type="button" class="btn small" title={t('立即按裝備強度排序', 'Sort now by item power')} onClick={() => { sortBag(c); g.bus.emit('inventory:changed'); }}>{t('強度排序', 'Sort')}</button></>}>
      <NpcSwitchBar active="inventory" />
      <div class="doll-row">
        <div class="doll" aria-label={t('已穿戴裝備', 'Worn')}>
          {DOLL.map(([slot, ghost]) => (
            <div class={`doll-slot d-${slot}`}>
              <ItemCell item={c.equipment[slot]} label={trSlot(slot)} empty={ghost} worn selected={sel?.where === 'worn' && sel.slot === slot}
                onClick={() => setSel(c.equipment[slot] ? { where: 'worn', slot } : null)} onUse={() => useWorn(slot)} />
            </div>
          ))}
        </div>
        <div class="doll-side">
          <div class="sheet small">
            <div><span>{t('傷害', 'Damage')}</span>{formatCompactNumber(damageScore(g.player.build))}</div>
            <div><span>{t('堅韌', 'Toughness')}</span>{formatCompactNumber(toughScore(g.player.build))}</div>
            <div><span>{t('生命', 'Health')}</span>{formatCompactNumber(g.player.maxHp)}</div>
            <div><span>{t('護甲', 'Armor')}</span>{formatCompactNumber(g.player.build.derived.armor)}</div>
          </div>
          <div class="row compact-row"><span class="coin">{trGlint(c.gold)}</span><span class="small">{t(`${tonicLabel} ×${c.potions}`, `${c.potions} ${tonicLabel}${c.potions === 1 ? '' : 's'}`)}</span></div>
        </div>
      </div>
      <div class="row">
        <div class="label">{t(`背包 · ${BAG_SIZE - freeSlots(c.bag)} / ${BAG_SIZE}`, `Bag · ${BAG_SIZE - freeSlots(c.bag)} / ${BAG_SIZE}`)}</div>
        {vendor && <button type="button" class="btn small" disabled={!c.bag.some((x) => x?.junk)} onClick={() => { const n = g.vendors.sellJunk(); if (n) log(t(`已賣出所有垃圾，獲得 <em>${trGlint(n)}</em>。`, `Sold your junk for <em>${n} glint</em>.`)); }}>{t('賣出垃圾', 'Sell junk')}</button>}
      </div>
      <div class="bag" role="grid" aria-label={t('背包', 'Bag')} onKeyDown={onGridKey}>
        {c.bag.map((it, i) => (
          <ItemCell item={it} index={i} selected={sel?.where === 'bag' && !!it && sel.uid === it.uid}
            onClick={() => { if (it) { it.fresh = false; setSel({ where: 'bag', uid: it.uid }); } else setSel(null); }}
            onUse={() => (vendor && vendor.role !== 'alchemist' ? sell(i) : useBag(i))} />
        ))}
      </div>
      {item && sel && (
        <div class="sel-actions" aria-label={t('物品操作', 'What to do with it')}>
          <div class="sel-name" style={{ color: rarityColor(item.rarity) }}>{displayName(item)}</div>
          <ItemBrief item={item} />
          <div class="btns">
            {sel.where === 'bag' && selBagIndex >= 0 && !stash && <button type="button" class="btn primary small" onClick={() => useBag(selBagIndex)}>{t('裝備', 'Wear')}</button>}
            {sel.where === 'worn' && <button type="button" class="btn small" onClick={() => useWorn(sel.slot)}>{t('卸下', 'Take off')}</button>}
            {sel.where === 'worn' && uniqueGrantedSkill(item) && <button type="button" class="btn primary small" onClick={() => openPanel('skills')}>★ {t('配置獨特技', 'Unique skill')}</button>}
            {sel.where === 'bag' && selBagIndex >= 0 && stash && <button type="button" class="btn primary small" onClick={() => useBag(selBagIndex)}>{t(`存入倉庫（分頁 ${tab + 1}）`, `Store (Tab ${tab + 1})`)}</button>}
            {sel.where === 'bag' && selBagIndex >= 0 && vendor && <button type="button" class="btn small" onClick={() => sell(selBagIndex)}>{t(`賣出 · ${Math.round(sellValue(item) * g.vendors.sellMultiplier())}`, `Sell · ${Math.round(sellValue(item) * g.vendors.sellMultiplier())}`)}</button>}
            {sel.where === 'bag' && selBagIndex >= 0 && vendor && vendor.role !== 'alchemist' && <button type="button" class="btn small" onClick={() => salvage(selBagIndex)}>{t('分解', 'Salvage')}</button>}
            {sel.where === 'bag' && selBagIndex >= 0 && <button type="button" class="btn small" aria-pressed={!!item.junk} onClick={() => { item.junk = !item.junk; g.bus.emit('inventory:changed'); }}>{item.junk ? t('取消垃圾', 'Not junk') : t('標為垃圾', 'Junk')}</button>}
            {sel.where === 'bag' && selBagIndex >= 0 && <button type="button" class="btn small danger" onClick={() => drop(selBagIndex)}>{t('丟棄', 'Drop')}</button>}
          </div>
        </div>
      )}
      <Materials />
      <p class="hint dim">{g.touch ? t('點擊裝備查看屬性並操作，雙擊快速穿戴／賣出／存入。', 'Tap an item to inspect and act; double-tap to quickly wear, sell, or store.') : t('左鍵選取，右鍵直接裝備或卸下。方向鍵移動、J 標記垃圾、Delete 丟棄。', 'Click to choose, right-click to wear or take off. Arrow keys move, J marks junk, Delete drops.')}</p>
    </Panel>
  );
}

function Materials() {
  ui.rev.value;
  lang.value;
  const c = getGame().player.char;
  const ids = Object.keys(c.materials).filter((id) => c.materials[id] > 0);
  if (!ids.length) return null;
  return (
    <div class="mats" aria-label={t('材料', 'Materials')}>
      {ids.map((id) => {
        const m = MATERIAL[id];
        return <span class="mat" title={trMaterialDesc(id, m?.desc)}><Icon svg={glyph(id === 'scrap' || id === 'thread' || id === 'inkstone' || id === 'nullink' ? 'gem' : 'pouch', `rgb(${(m?.color ?? [200, 200, 200]).join(',')})`)} />{trMaterialName(id, m?.name ?? id)} ×{c.materials[id]}</span>;
      })}
    </div>
  );
}

function TownDifficultyBox() {
  ui.frame.value;
  ui.rev.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char;
  const hellLv = sanitizeHellLevel(c.hellLevel);
  const [draft, setDraft] = useState(String(hellLv));
  const [editing, setEditing] = useState(false);
  const cur = DIFFICULTY[c.difficulty];
  const dm = difficultyMultipliers(c.difficulty, hellLv);
  const curInfo = DIFFICULTY_NAME[c.difficulty];
  const applyHellLevel = (nextRaw: number) => {
    if (!p.safe) {
      log(t('請先返回城鎮或安全區再更改遊戲難度。', 'Return to a town safe zone to change difficulty.'));
      g.bus.emit('deny');
      return;
    }
    const next = sanitizeHellLevel(nextRaw);
    setDraft(String(next));
    if (c.difficulty === 'hell' && sanitizeHellLevel(c.hellLevel) === next) return;
    c.difficulty = 'hell';
    c.hellLevel = next;
    g.spawner.refreshOverworld();
    const m = difficultyMultipliers('hell', next);
    const title = t(`地獄 Lv.${next}`, `Hell Lv.${next}`);
    toast(
      t(`難度已更改：${title}`, `Difficulty: ${title}`),
      t(
        `怪物血量 ×${formatMultiplier(m.hp)} · 攻擊 ×${formatMultiplier(m.atk)} · 金幣 ×${formatMultiplier(m.gold)} · 裝等 +${m.ilvlBonus} · 經驗 ×${formatMultiplier(m.xp)}`,
        `HP ×${formatMultiplier(m.hp)} · ATK ×${formatMultiplier(m.atk)} · Gold ×${formatMultiplier(m.gold)} · iLvl +${m.ilvlBonus} · XP ×${formatMultiplier(m.xp)}`,
      ),
      3.8,
    );
    log(t(`🔥 已在城鎮將難度調整為 <em>${title}</em>，城外怪物已重新刷新。`, `🔥 Difficulty changed to <em>${title}</em>. Wild monsters outside town refreshed.`));
    g.bus.emit('build:changed');
    g.bus.emit('ui:click');
  };
  const onPick = (v: typeof c.difficulty) => {
    if (!p.safe) {
      log(t('請先返回城鎮或安全區再更改遊戲難度。', 'Return to a town safe zone to change difficulty.'));
      g.bus.emit('deny');
      return;
    }
    if (v === 'hell') {
      applyHellLevel(hellLv);
      return;
    }
    if (c.difficulty === v) return;
    c.difficulty = v;
    g.spawner.refreshOverworld();
    const dp = DIFFICULTY_NAME[v];
    const title = dp ? t(dp[0], dp[1]) : DIFFICULTY[v].name;
    const desc = dp ? t(dp[2], dp[3]) : DIFFICULTY[v].desc;
    toast(t(`難度已更改：${title}`, `Difficulty: ${title}`), desc, 3.4);
    log(t(`⚔️ 已在城鎮將遊戲難度調整為 <em>${title}</em>，城外怪物已重新刷新。`, `⚔️ Difficulty changed to <em>${title}</em>. Wild monsters outside town refreshed.`));
    g.bus.emit('build:changed');
    g.bus.emit('ui:click');
  };
  const submitDraft = () => {
    setEditing(false);
    const parsed = Number(draft.trim());
    if (!Number.isFinite(parsed) || parsed < 1) {
      setDraft(String(hellLv));
      return;
    }
    applyHellLevel(parsed);
  };
  const shownDraft = editing ? draft : String(hellLv);
  return (
    <div class={`town-diff-box ${p.safe ? 'safe' : 'locked'} ${c.difficulty === 'hell' ? 'hell' : ''}`}>
      <div class="forge-upgrade-head">
        <span>{t('⚔️ 遊戲難度（城鎮可自由切換）', '⚔️ Game Difficulty (Change in Town)')}</span>
        <span class={`forge-chip ${p.safe ? 'ok' : 'short'}`}>
          {p.safe ? t('✅ 城鎮安全區', '✅ In Town') : t('🔒 需在城鎮', '🔒 Town Only')}
        </span>
      </div>
      <div class="forge-tabs" role="radiogroup" aria-label={LABELS.difficulty()}>
        {(Object.entries(DIFFICULTY) as [typeof c.difficulty, typeof DIFFICULTY[keyof typeof DIFFICULTY]][]).map(([k, v]) => {
          const dn = DIFFICULTY_NAME[k];
          const baseLabel = dn ? t(dn[0], dn[1]) : v.name;
          const label = k === 'hell' ? `🔥 ${baseLabel}` : baseLabel;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={c.difficulty === k}
              class={`btn small ${c.difficulty === k ? 'on' : ''}`}
              disabled={!p.safe && c.difficulty !== k}
              onClick={() => onPick(k)}
            >
              {label}
            </button>
          );
        })}
      </div>
      {c.difficulty === 'hell' && (
        <div class="hell-level-bar">
          <span class="hell-level-label">{t('🔥 地獄等級（無上限）', '🔥 Hell Level (Uncapped)')}</span>
          <div class="hell-level-controls">
            <button type="button" class="btn small" disabled={!p.safe || hellLv <= 1} onClick={() => applyHellLevel(Math.max(1, hellLv - 3))}>-3</button>
            <button type="button" class="btn small" disabled={!p.safe || hellLv <= 1} onClick={() => applyHellLevel(Math.max(1, hellLv - 1))}>-1</button>
            <input
              class="hell-level-input"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              disabled={!p.safe}
              value={shownDraft}
              aria-label={t('輸入地獄難度等級', 'Enter Hell difficulty level')}
              onFocus={() => { setDraft(String(hellLv)); setEditing(true); }}
              onInput={(e) => { setEditing(true); setDraft((e.currentTarget as HTMLInputElement).value); }}
              onBlur={submitDraft}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitDraft();
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
            />
            <button type="button" class="btn small" disabled={!p.safe} onClick={() => applyHellLevel(hellLv + 1)}>+1</button>
            <button type="button" class="btn small" disabled={!p.safe} onClick={() => applyHellLevel(hellLv + 3)}>+3</button>
            <button type="button" class="btn small primary" disabled={!p.safe} onClick={submitDraft}>{t('套用', 'Apply')}</button>
          </div>
        </div>
      )}
      <div class="dim small">
        {curInfo ? t(curInfo[2], curInfo[3]) : cur.desc}
        {' · '}
        {c.difficulty === 'hell'
          ? t(
              `地獄 Lv.${dm.hellLevel}：怪物血量 ×${formatMultiplier(dm.hp)} · 攻擊 ×${formatMultiplier(dm.atk)} · 金幣 ×${formatMultiplier(dm.gold)} · 裝等 +${dm.ilvlBonus} · 經驗 ×${formatMultiplier(dm.xp)} · 掉寶 ×${formatMultiplier(dm.find)}`,
              `Hell Lv.${dm.hellLevel}: HP ×${formatMultiplier(dm.hp)} · ATK ×${formatMultiplier(dm.atk)} · Gold ×${formatMultiplier(dm.gold)} · iLvl +${dm.ilvlBonus} · XP ×${formatMultiplier(dm.xp)} · Loot ×${formatMultiplier(dm.find)}`,
            )
          : t(
              `怪物血量 ×${formatMultiplier(dm.hp)} · 攻擊 ×${formatMultiplier(dm.atk)} · 經驗 ×${formatMultiplier(dm.xp)} · 掉寶 ×${formatMultiplier(dm.find)}`,
              `HP ×${formatMultiplier(dm.hp)} · ATK ×${formatMultiplier(dm.atk)} · XP ×${formatMultiplier(dm.xp)} · Loot ×${formatMultiplier(dm.find)}`,
            )}
      </div>
    </div>
  );
}

let savedAttrStep: AttrStep = 1;

export function CharacterPanel() {
  ui.rev.value;
  lang.value;
  const [attrStep, setAttrStep] = useState<AttrStep>(savedAttrStep);
  const g = getGame(), p = g.player, c = p.char, d = p.build.derived, cls = p.build.cls;
  const base = p.build.derived.attrs;
  const res = d.resist;
  const avgRes = (res.fire + res.frost + res.storm + res.poison + res.shadow + res.holy) / 6;
  const attrEarned = attrPointsEarned(c.level);
  const attrSpent = attrPointsSpent(c.attrs);
  const attrLeft = Math.max(0, attrEarned - attrSpent);

  const pickAttrStep = (step: AttrStep) => {
    savedAttrStep = step;
    setAttrStep(step);
    g.bus.emit('ui:click');
  };

  const modAttr = (a: (typeof ATTRS)[number], delta: number) => {
    const cur = c.attrs[a] ?? 0;
    const actual = clampAttrDelta(cur, attrLeft, delta);
    if (actual === 0) { g.bus.emit('deny'); return; }
    c.attrs[a] = Math.max(0, cur + actual);
    p.dirty = true;
    g.playerSystem.recompile(true);
    g.bus.emit('ui:click');
    g.bus.emit('build:changed');
  };
  const resetAttrs = () => {
    if (attrSpent <= 0) return;
    c.attrs = { might: 0, grace: 0, vigor: 0, mind: 0 };
    p.dirty = true;
    g.playerSystem.recompile(true);
    g.bus.emit('ui:click');
    g.bus.emit('build:changed');
  };

  const clsNm = lang.value === 'zh' ? (cls.nameZh ?? cls.name) : cls.name;
  const resNm = lang.value === 'zh' ? (cls.resource.nameZh ?? cls.resource.name) : cls.resource.name;
  const priPair = ATTR_NAME[cls.primary];
  const minusLabel = attrStep === 1 ? '−' : `−${attrStep}`;
  const plusLabel = attrStep === 1 ? '+' : `+${attrStep}`;
  return (
    <Panel id="character" title={LABELS.character()} side="left">
      <div class="row"><p><strong>{c.name}</strong> · Lv.{c.level} {clsNm}</p><p class="dim">{c.level >= LEVEL_CAP ? t('已達滿級', 'Highest level') : `${c.xp} / ${xpToNext(c.level)} XP`}</p></div>
      <TownDifficultyBox />
      <div class="row attr-header">
        <span class={attrLeft > 0 ? 'points' : 'dim'}>{LABELS.freeAttrPoints(attrLeft)}</span>
        <button type="button" class="btn small" disabled={attrSpent <= 0} onClick={resetAttrs}>{LABELS.resetAttrs()}</button>
      </div>
      <div class="row attr-step-bar">
        <span class="dim">{t('每次加減', 'Step')}</span>
        <div class="attr-step-btns" role="group" aria-label={t('能力點加減倍率', 'Attribute step multiplier')}>
          {ATTR_STEPS.map((s) => (
            <button
              type="button"
              key={s}
              class={`btn small attr-step-btn ${attrStep === s ? 'on' : ''}`}
              aria-pressed={attrStep === s}
              onClick={() => pickAttrStep(s)}
            >
              ×{s}
            </button>
          ))}
        </div>
      </div>
      <div class="attrs">
        {ATTRS.map((a) => {
          const info = ATTR_NAME[a];
          const added = c.attrs?.[a] ?? 0;
          return (
            <div class={`attr ${a === cls.primary ? 'primary' : ''}`}>
              <div><strong>{info ? t(info[0], info[1]) : ATTRIBUTE_INFO[a].name}{added > 0 ? <em class="attr-add"> +{added}</em> : null}</strong><small>{info ? t(info[2], info[3]) : ATTRIBUTE_INFO[a].hint}</small></div>
              <div class="attr-ctrl">
                <button
                  type="button"
                  class="btn small attr-btn"
                  disabled={added <= 0}
                  aria-label={`-${attrStep} ${a}`}
                  title={t(`減少最多 ${attrStep} 點`, `Remove up to ${attrStep}`)}
                  onClick={() => modAttr(a, -attrStep)}
                >{minusLabel}</button>
                <div class="val">{base[a]}</div>
                <button
                  type="button"
                  class="btn small attr-btn"
                  disabled={attrLeft <= 0}
                  aria-label={`+${attrStep} ${a}`}
                  title={t(`增加最多 ${attrStep} 點`, `Add up to ${attrStep}`)}
                  onClick={() => modAttr(a, attrStep)}
                >{plusLabel}</button>
              </div>
            </div>
          );
        })}
      </div>
      <div class="label">{t('攻擊與召喚', 'Offence & Summons')}</div>
      <div class="sheet">
        <div><span>{t('武器傷害', 'Weapon')}</span>{formatCompactNumber(d.weapon.min)}–{formatCompactNumber(d.weapon.max)}</div>
        <div><span>{priPair ? t(priPair[0], priPair[1]) : ATTRIBUTE_INFO[cls.primary].name} {t('倍率', 'bonus')}</span>×{d.mainMult.toFixed(2)}</div>
        <div><span>{t('暴擊率', 'Crit chance')}</span>{pct(d.critChance, 1)}</div>
        <div><span>{t('暴擊傷害', 'Crit damage')}</span>+{pct(d.critMult - 1)}</div>
        <div><span>{t('攻速／施法', 'Attack speed')}</span>{pct(d.attackSpeed - 1, 1)}</div>
        <div><span>{t('全傷害加成', 'Damage bonus')}</span>+{pct(p.build.totals.add.damage)}</div>
        <div><span>{t('冷卻縮減', 'Cooldown red.')}</span>{pct(d.cdr)}</div>
        <div><span>{resNm}</span>{d.maxResource}</div>
        <div><span>{t('召喚上限', 'Max summons')}</span>{g.summons.activeCount} / {d.summonCap}</div>
        <div><span>{t('召喚增傷', 'Summon dmg')}</span>+{pct(p.build.totals.add.dmgSummon)}</div>
      </div>
      <div class="label">{t('防禦與回復', 'Defence')}</div>
      <div class="sheet">
        <div><span>{t('最大生命', 'Health')}</span>{formatCompactNumber(p.maxHp)}</div>
        <div><span>{t('每秒回血', 'HP / sec')}</span>{d.lifeRegen.toFixed(1)}</div>
        <div><span>{t('護甲', 'Armor')}</span>{formatCompactNumber(d.armor)}</div>
        <div><span>{t('閃避', 'Dodge')}</span>{pct(d.dodge, 1)}</div>
        <div><span>{t('格擋', 'Block')}</span>{pct(d.block)}</div>
        <div><span>{t('承受傷害', 'Damage taken')}</span>{pct(d.taken)}</div>
        <div title={`Fire ${pct(res.fire)}, Frost ${pct(res.frost)}, Storm ${pct(res.storm)}, Poison ${pct(res.poison)}, Shadow ${pct(res.shadow)}, Holy ${pct(res.holy)} (max ${pct(RESIST_CAP)})`}><span>{t('平均抗性', 'Resistance')}</span>{pct(avgRes)}</div>
        <div><span>{t('治療倍率', 'Healing')}</span>×{d.healing.toFixed(2)}</div>
      </div>
      <div class="label">{t('探索與收益', 'Fortune')}</div>
      <div class="sheet">
        <div><span>{t('移動速度', 'Movement')}</span>{pct(d.moveSpeed - 1)}</div>
        <div><span>{t('金幣掉率', 'Glint found')}</span>+{pct(d.goldFind - 1)}</div>
        <div><span>{t('尋寶率', 'Magic find')}</span>+{pct(d.magicFind - 1)}</div>
        <div><span>{t('經驗加成', 'Experience')}</span>+{pct(d.xpMul - 1)}</div>
      </div>
      <div class="label">{t('冒險紀錄', 'Journey')}</div>
      <div class="sheet">
        <div><span>{t('擊殺怪物', 'Kills')}</span>{c.tally.kills}</div>
        <div><span>{t('擊殺菁英', 'Elites')}</span>{c.tally.elites}</div>
        <div><span>{t('擊殺頭目', 'Bosses')}</span>{c.tally.bosses}</div>
        <div><span>{t('通關地城', 'Dungeons')}</span>{c.tally.dungeons}</div>
        <div><span>{t('倒地次數', 'Falls')}</span>{c.tally.deaths}</div>
        <div><span>{t('遊玩時間', 'Played')}</span>{Math.floor(c.played / 3600)}h {Math.floor(c.played / 60) % 60}m</div>
      </div>
    </Panel>
  );
}

type VendorTab = 'upgrade' | 'reforge' | 'gamble' | 'alch';

export function VendorPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char, npc = ui.npc.value;
  const role = npc?.role ?? 'smith';
  const defaultTab: VendorTab = role === 'alchemist' ? 'alch' : 'upgrade';
  const [tab, setTab] = useState<VendorTab>(defaultTab);
  useEffect(() => {
    setTab(role === 'alchemist' ? 'alch' : 'upgrade');
  }, [npc?.id, role]);

  if (!npc) return null;
  const smith = role === 'smith' || role === 'tinker';
  const alch = role === 'alchemist' || role === 'tinker';
  const activeTab: VendorTab = !smith ? 'alch' : (!alch && tab === 'alch' ? 'upgrade' : tab);
  const next = g.vendors.nextTonic();
  const canBrewNext = !!next
    && c.gold >= next.glint
    && Object.entries(next.needs).every(([id, n]) => (c.materials[id] ?? 0) >= n);
  const say = (out: Outcome, ok?: string) => { if (!out.ok) { log(out.reason ?? t('無法執行。', 'No.')); g.bus.emit('deny'); } else if (ok) log(ok); };
  const sellMul = g.vendors.sellMultiplier();
  const sellableMats = Object.keys(c.materials)
    .filter((id) => !['scrap', 'thread', 'inkstone', 'nullink'].includes(id))
    .reduce((n, id) => n + Math.round((MATERIAL[id]?.value ?? 0) * c.materials[id] * sellMul), 0);

  return (
    <Panel id="vendor" title={`${npc.name} · ${trNpcRole(role)}`} side="left" wide={smith}>
      <NpcSwitchBar active="vendor" />
      <div class="row compact-row">
        <span class="coin">{trGlint(c.gold)}</span>
        <span class="dim small">
          {canDualPanel()
            ? t('點擊右側背包物品可賣出或分解', 'Click bag items on the right to sell or salvage')
            : t('上方可隨時切換至背包賣出／分解', 'Use the top switcher to sell or salvage from bag')}
        </span>
      </div>

      {smith && (
        <div class="forge-tabs" role="tablist" aria-label={t('鐵匠功能', 'Blacksmith tabs')}>
          <button type="button" role="tab" aria-selected={activeTab === 'upgrade'} class={`btn small ${activeTab === 'upgrade' ? 'on' : ''}`} onClick={() => setTab('upgrade')}>
            {t('🔨 裝備升級', '🔨 Upgrade')}
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'reforge'} class={`btn small ${activeTab === 'reforge' ? 'on' : ''}`} onClick={() => setTab('reforge')}>
            {t('✨ 詞綴洗煉', '✨ Reforge')}
          </button>
          <button type="button" role="tab" aria-selected={activeTab === 'gamble'} class={`btn small ${activeTab === 'gamble' ? 'on' : ''}`} onClick={() => setTab('gamble')}>
            {t('🎲 神秘包裹', '🎲 Mystery')}
          </button>
          {alch && (
            <button type="button" role="tab" aria-selected={activeTab === 'alch'} class={`btn small ${activeTab === 'alch' ? 'on' : ''}`} onClick={() => setTab('alch')}>
              {t('🧪 藥水', '🧪 Tonics')}
            </button>
          )}
        </div>
      )}

      {alch && activeTab === 'alch' && <>
        <div class="offer">
          <strong>{t('免費補滿藥水', 'Refill your tonics')}</strong>
          <small>{t(`目前攜帶 ${c.potions} / ${g.player.build.derived.potionCharges} 瓶，任何城鎮皆免費補充。`, `${c.potions} of ${g.player.build.derived.potionCharges} carried. Free in any town.`)}</small>
          <button type="button" class="btn small primary" disabled={c.potions >= g.player.build.derived.potionCharges} onClick={() => say(g.vendors.refill(), t('藥水已補滿。', 'Your tonics are full.'))}>{t('補滿', 'Refill')}</button>
        </div>
        {next ? (
          <div class="forge-upgrade-box">
            <div class="forge-upgrade-head">
              <span>{t(`🧪 升級為「${trTonicName(c.potionTier + 1, next.name)}」`, `🧪 Brew ${next.name}s`)}</span>
              <span class="forge-lv-badge">{t(`回復 ${next.heal}`, `Heal ${next.heal}`)}</span>
            </div>
            <div class="forge-cost-chips">
              <span class={`forge-chip ${c.gold >= next.glint ? 'ok' : 'short'}`}>💰 {t(`${next.glint} 金幣`, `${next.glint} glint`)}</span>
              {Object.entries(next.needs).map(([id, n]) => {
                const have = c.materials[id] ?? 0;
                return (
                  <span key={id} class={`forge-chip ${have >= n ? 'ok' : 'short'}`}>
                    {trMaterialName(id, MATERIAL[id]?.name ?? id)} {have}/{n}
                  </span>
                );
              })}
            </div>
            <button type="button" class="btn primary line" disabled={!canBrewNext} onClick={() => say(g.vendors.brewTonic())}>
              {t(`釀造升級 · ${next.glint} 金幣`, `Brew Upgrade · ${next.glint} glint`)}
            </button>
          </div>
        ) : <p class="dim">{t('你的藥水已升級至最高階。', 'Your tonics are as strong as they can be brewed.')}</p>}
        <div class="offer">
          <strong>{t('售出魔物材料', 'Sell materials')}</strong>
          <small>{t('售出怪物材料（保留鐵塊、鎏金絲線、墨魂石與洗墨結晶）。', 'Sells monster parts (keeps Scrap, Thread, Inkstone & Nullink).')}</small>
          <button type="button" class="btn small" disabled={!sellableMats} onClick={() => { const n = g.vendors.sellMaterials(); if (n) log(t(`已售出材料，獲得 <em>${trGlint(n)}</em>。`, `Sold materials for <em>${n} glint</em>.`)); }}>{t(`賣出 · ${sellableMats}`, `Sell · ${sellableMats}`)}</button>
        </div>
      </>}

      {smith && (activeTab === 'upgrade' || activeTab === 'reforge') && <Enchant mode={activeTab} />}

      {smith && activeTab === 'gamble' && <>
        <div class="label">{t(`神秘包裹（隨機鍛造）· ${trGlint(g.vendors.gamblePrice())}`, `Mystery Forge · ${g.vendors.gamblePrice()} glint`)}</div>
        <p class="dim small">{t('指定部位隨機鍛造一件你可使用的裝備，有機會開出稀有或傳說品級！', 'Forges a random usable piece for that slot — may roll Rare or Legendary!')}</p>
        <div class="gamble">
          {GAMBLE_KINDS.map((k) => <button type="button" class="btn small" disabled={c.gold < g.vendors.gamblePrice()} onClick={() => say(g.vendors.gamble(k.slot))}>{trGambleKind(k.slot, k.name)}</button>)}
        </div>
      </>}
    </Panel>
  );
}

type ForgeTarget = { where: 'slot'; slot: EquipSlot } | { where: 'bag'; uid: string };

function Enchant({ mode }: { mode: 'upgrade' | 'reforge' }) {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char;
  const [target, setTarget] = useState<ForgeTarget | null>(null);
  const candidates: { key: string; target: ForgeTarget; bagIndex?: number; it: ItemInstance; worn: boolean }[] = [];
  for (const s of Object.keys(c.equipment) as EquipSlot[]) {
    const it = c.equipment[s];
    if (it) candidates.push({ key: `s:${s}`, target: { where: 'slot', slot: s }, it, worn: true });
  }
  c.bag.forEach((it, i) => {
    if (it) candidates.push({ key: `b:${it.uid}`, target: { where: 'bag', uid: it.uid }, bagIndex: i, it, worn: false });
  });
  const list = mode === 'reforge'
    ? candidates.filter((x) => x.it.affixes.length > 0 || (x.it.rarity !== 'common' && x.it.rarity !== 'unique' && x.it.affixes.length < maxAffixesFor(x.it)))
    : candidates;

  const pickedKey = target ? (target.where === 'slot' ? `s:${target.slot}` : `b:${target.uid}`) : null;
  const cur = list.find((x) => x.key === pickedKey) ?? list[0] ?? null;
  const activeKey = cur?.key ?? null;
  const it = cur?.it ?? null;
  const whereArg = cur ? (cur.target.where === 'slot' ? { slot: cur.target.slot } : { bag: cur.bagIndex! }) : null;
  const canInscribe = !!it && it.rarity !== 'unique' && it.rarity !== 'common' && it.affixes.length < maxAffixesFor(it);
  const run = (out: Outcome) => { if (!out.ok) { log(out.reason!); g.bus.emit('deny'); } };

  const upLv = it ? itemUpgradeLevel(it) : 0;
  const upCost = it ? g.vendors.upgradeCost(it) : null;
  const nextPreview = it && upCost ? { ...it, upgrade: upLv + 1 } : null;
  const curW = it ? weaponOf(it) : null;
  const nextW = nextPreview ? weaponOf(nextPreview) : null;
  const curA = it ? armorOf(it) : 0;
  const nextA = nextPreview ? armorOf(nextPreview) : 0;
  const canUpgrade = !!upCost
    && c.gold >= upCost.glint
    && Object.entries(upCost.materials).every(([id, n]) => (c.materials[id] ?? 0) >= n);

  const refCost = it ? g.vendors.reforgeCost(it) : null;
  const canReforge = !!refCost && Object.entries(refCost.materials).every(([id, n]) => (c.materials[id] ?? 0) >= n);

  return (
    <div class="enchant">
      <div class="forge-mat-bar">
        <span>{t('鐵塊廢料', 'Scrap')} <b>{c.materials.scrap ?? 0}</b></span>
        <span>{t('鎏金絲線', 'Thread')} <b>{c.materials.thread ?? 0}</b></span>
        <span>{t('墨魂石', 'Inkstone')} <b>{c.materials.inkstone ?? 0}</b></span>
        <span>{t('洗墨結晶', 'Nullink')} <b>{c.materials.nullink ?? 0}</b></span>
      </div>

      {list.length > 0 ? <>
        <div class="label">{t('選擇裝備（身上／背包）', 'Choose gear (Worn / Bag)')}</div>
        <div class="gamble">
          {list.map((x) => (
            <button
              key={x.key}
              type="button"
              class={`btn small ${x.key === activeKey ? 'on' : ''}`}
              style={{ color: rarityColor(x.it.rarity) }}
              aria-pressed={x.key === activeKey}
              onClick={() => setTarget(x.target)}
            >
              {x.worn ? '' : t('[包] ', '[Bag] ')}{displayName(x.it)}
            </button>
          ))}
        </div>
      </> : (
        <p class="dim small">{mode === 'reforge'
          ? t('身上或背包內沒有含詞綴的裝備可洗煉（普通白裝無詞綴，可切回「裝備升級」強化）。', 'No affixed gear to reforge (switch to Upgrade for plain items).')
          : t('身上或背包內沒有可升級的裝備。', 'Equip or carry gear to upgrade it.')}</p>
      )}

      {it && whereArg && mode === 'upgrade' && (
        <div class="forge-upgrade-box">
          <div class="forge-upgrade-head">
            <span style={{ color: rarityColor(it.rarity) }}>{displayName(it)}</span>
            <span class="forge-lv-badge">+{upLv} / +{MAX_ITEM_UPGRADE}</span>
          </div>
          {upCost && nextPreview ? <>
            <div class="forge-preview">
              {curW && nextW && <span>{t('武器傷害', 'Weapon')}: {curW.min}–{curW.max} → <b>{nextW.min}–{nextW.max}</b></span>}
              {curA > 0 && <span>{t('護甲', 'Armor')}: {curA} → <b>{nextA}</b></span>}
              <span>{t('有效裝等（強化全詞條）', 'Effective iLvl')}: {effectiveIlvl(it)} → <b>{effectiveIlvl(nextPreview)}</b></span>
            </div>
            <div class="forge-cost-chips">
              <span class={`forge-chip ${c.gold >= upCost.glint ? 'ok' : 'short'}`}>
                💰 {t(`${upCost.glint} 金幣`, `${upCost.glint} glint`)}
              </span>
              {Object.entries(upCost.materials).map(([id, n]) => {
                const have = c.materials[id] ?? 0;
                return (
                  <span key={id} class={`forge-chip ${have >= n ? 'ok' : 'short'}`}>
                    {trMaterialName(id, MATERIAL[id]?.name ?? id)} {have}/{n}
                  </span>
                );
              })}
            </div>
            <button type="button" class="btn primary line" disabled={!canUpgrade} onClick={() => run(g.vendors.upgradeGear(whereArg))}>
              {t(`🔨 升級至 +${upLv + 1}`, `🔨 Upgrade to +${upLv + 1}`)}
            </button>
          </> : (
            <p class="dim small">{t(`此裝備已強化至最高等級 (+${MAX_ITEM_UPGRADE})！`, `Maximum upgrade (+${MAX_ITEM_UPGRADE}) reached!`)}</p>
          )}
        </div>
      )}

      {it && whereArg && mode === 'reforge' && <>
        {refCost && (
          <div class="forge-cost-chips">
            <span class="forge-chip ok">{t('✨ 洗煉消耗（免金幣）：', '✨ Reforge (0 glint):')}</span>
            {Object.entries(refCost.materials).map(([id, n]) => {
              const have = c.materials[id] ?? 0;
              return (
                <span key={id} class={`forge-chip ${have >= n ? 'ok' : 'short'}`}>
                  {trMaterialName(id, MATERIAL[id]?.name ?? id)} {have}/{n}
                </span>
              );
            })}
            <span class="forge-chip">{t(`抹除：${g.vendors.revokeCost(it).glint}金+${g.vendors.revokeCost(it).nullink}洗墨`, `Revoke: ${g.vendors.revokeCost(it).glint}g+${g.vendors.revokeCost(it).nullink} Nullink`)}</span>
          </div>
        )}
        {it.affixes.map((_, i) => (
          <EnchantLine
            key={`${activeKey}:${i}`}
            item={it}
            index={i}
            worn={cur!.worn}
            canReforge={canReforge}
            onReforge={() => run(g.vendors.reforgeAffix(whereArg, i))}
            onRevoke={() => {
              const go = () => run(g.vendors.revokeAffix(whereArg, i));
              if (it.rarity === 'unique' || it.rarity === 'legendary') {
                confirmThen(
                  t('確定抹除此詞綴？', 'Revoke this affix?'),
                  t('消耗 1 個洗墨結晶永久抹除該行詞綴，並將剩餘詞綴品質凝練提升 +15%！', 'Spend 1 Nullink Crystal to permanently remove this affix and concentrate remaining affixes (+15% roll)!'),
                  t('確認抹除', 'Revoke'),
                  go,
                );
              } else go();
            }}
          />
        ))}
        {canInscribe && (
          <button type="button" class="btn primary line" onClick={() => run(g.vendors.inscribeAffix(whereArg))}>
            {t(
              `＋ 銘刻新詞綴（${g.vendors.inscribeCost(it).glint} 金幣 · ${g.vendors.inscribeCost(it).thread} 鎏金絲線）`,
              `+ Inscribe new affix (${g.vendors.inscribeCost(it).glint} glint · ${g.vendors.inscribeCost(it).thread} Thread)`,
            )}
          </button>
        )}
      </>}
    </div>
  );
}

function EnchantLine({ item, index, worn, canReforge, onReforge, onRevoke }: { item: ItemInstance; index: number; worn: boolean; canReforge: boolean; onReforge: () => void; onRevoke: () => void }) {
  ui.rev.value;
  lang.value;
  const tip = useTip(() => <ItemTooltip item={item} compare={false} worn={worn} />, true);
  const r = item.affixes[index], a = AFFIX[r.id];
  const text = a ? affixText(a, affixValue(a, r.roll, effectiveIlvl(item)), r.skill) : r.id;
  return (
    <div class="forge-line" {...tip}>
      <span class="forge-affix">{text}</span>
      <div class="forge-btns">
        <button type="button" class="btn small reforge-btn" disabled={!canReforge} onClick={onReforge}>{t('✨ 洗煉', '✨ Reforge')}</button>
        <button type="button" class="btn small revoke-btn" onClick={onRevoke}>{t('抹除', 'Revoke')}</button>
      </div>
    </div>
  );
}

export function StashPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame();
  const tab = ui.stashTab.value;
  const [selIdx, setSelIdx] = useState<number | null>(null);
  const items = g.stash[tab];
  const used = items.filter(Boolean).length;
  const selItem = selIdx !== null ? items[selIdx] : null;
  const take = (i: number) => {
    const it = items[i];
    if (!it) return;
    if (act(g.vendors.withdraw(i, tab), t(`已從倉庫取出「${displayName(it)}」。`, `Took ${displayName(it)} from stash.`))) setSelIdx(null);
  };
  return (
    <Panel id="stash" title={t('共享倉庫', 'Stash')} side="left" wide>
      <NpcSwitchBar active="stash" />
      <p class="dim small">{canDualPanel()
        ? t('所有英雄共用此倉庫。點擊倉庫物品檢視／取出；在右側背包選取物品存入。', 'Shared by all your heroes. Click items here to inspect/take; click bag items on the right to deposit.')
        : t('所有英雄共用此倉庫。點選物品取出，或按上方切換「🎒 背包（存入）」把裝備放進倉庫。', 'Shared by all your heroes. Tap an item to take it, or switch to Bag above to store items.')}</p>
      <div class="row compact-row">
        <div class="tabs row" role="tablist" aria-label={t('倉庫分頁', 'Stash tabs')}>
          {Array.from({ length: STASH_TABS }, (_, i) => (
            <button type="button" role="tab" aria-selected={i === tab} class={`tab small-tab ${i === tab ? 'on' : ''}`} onClick={() => { ui.stashTab.value = i; setSelIdx(null); }}>
              {t(`分頁 ${i + 1}`, `Tab ${i + 1}`)}
            </button>
          ))}
        </div>
        <span class="dim small">{used} / {items.length}</span>
      </div>
      <div class="bag stash" aria-label={t(`倉庫分頁 ${tab + 1}`, `Stash tab ${tab + 1}`)}>
        {items.map((it, i) => (
          <ItemCell
            item={it}
            index={i}
            selected={selIdx === i}
            onClick={() => setSelIdx(it ? i : null)}
            onUse={() => take(i)}
          />
        ))}
      </div>
      {selItem && selIdx !== null && (
        <div class="sel-actions">
          <div class="sel-name" style={{ color: rarityColor(selItem.rarity) }}>{displayName(selItem)}</div>
          <ItemBrief item={selItem} />
          <div class="btns">
            <button type="button" class="btn primary small" onClick={() => take(selIdx)}>{t('取出至背包', 'Take to bag')}</button>
          </div>
        </div>
      )}
    </Panel>
  );
}

export function BountyPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), j = g.player.char.journey, b = j.bounty, npc = ui.npc.value;
  if (b) {
    const done = b.have >= b.need;
    const autoOn = g.autoQuest.enabled;
    return (
      <Panel id="bounty" title={npc ? t(`${npc.name} 的賞金佈告欄`, `${npc.name}’s board`) : t('賞金任務', 'Bounty')} side="left">
        <TownDifficultyBox />
        <p>「{done ? t('幹得好！這是你應得的報酬。', 'Good work out there. Here is your pay.') : t('還在執行中嗎？完成後再回來找我。', 'Still at it? Come back when it is done.')}」</p>
        <div class="offer">
          <strong>{g.bounties.title(b)}</strong>
          <small>{t(
            `${b.need > 1 ? `進度 ${b.have} / ${b.need} · ` : ''}獎勵 ${b.xp} 經驗、${b.glint} 金幣`,
            `${b.need > 1 ? `${b.have} of ${b.need} · ` : ''}reward ${b.xp} xp, ${b.glint} glint`,
          )}</small>
          {done ? <button type="button" class="btn primary" data-autofocus onClick={() => { g.bounties.claim(); }}>{t('領取獎勵', 'Claim')}</button>
            : (
              <div class="offer-actions">
                <button
                  type="button"
                  class={`btn ${autoOn ? '' : 'primary'}`}
                  onClick={() => {
                    if (autoOn) g.autoQuest.stop();
                    else if (g.autoQuest.start()) closePanel('bounty');
                    g.bus.emit('ui:click');
                  }}
                >
                  {autoOn ? t('⏹ 停止全自動', '⏹ Stop Auto') : t('🤖 開啟全自動', '🤖 Start Full-Auto')}
                </button>
                <button type="button" class="btn" onClick={() => confirmThen(t('確定放棄這個賞金任務？', 'Give up this bounty?'), t('已收集的材料會保留在你的背包中。', 'Anything gathered for it stays with you.'), t('放棄任務', 'Give up'), () => g.bounties.abandon())}>{t('放棄', 'Give up')}</button>
              </div>
            )}
        </div>
      </Panel>
    );
  }
  return (
    <Panel id="bounty" title={npc ? t(`${npc.name} 的賞金佈告欄`, `${npc.name}’s board`) : t('賞金任務', 'Bounties')} side="left">
      <TownDifficultyBox />
      <p>「{t('荒野總是需要英雄相助，挑一件委託吧。', 'There is always work for a hero. Take a job.')}」</p>
      {g.bounties.offers.filter(Boolean).map((o, i) => (
        <div class="offer">
          <strong>{g.bounties.title(o!)}</strong>
          <small>{t(
            `獎勵 ${o!.xp} 經驗、${o!.glint} 金幣${o!.x !== undefined ? ' · 已在地圖以紅點標記' : ''}`,
            `Reward ${o!.xp} xp, ${o!.glint} glint${o!.x !== undefined ? ' · marked in red on your map' : ''}`,
          )}</small>
          <div class="offer-actions">
            <button type="button" class="btn" onClick={() => { g.bounties.accept(i); closePanel('bounty'); }}>{t('接受任務', 'Accept')}</button>
            <button type="button" class="btn primary" onClick={() => { g.bounties.accept(i); g.autoQuest.start(); closePanel('bounty'); }}>{t('🤖 接受並全自動', '🤖 Accept & Auto')}</button>
          </div>
        </div>
      ))}
    </Panel>
  );
}

export function MapPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), p = g.player, j = p.char.journey;
  const ways = j.ways.map((w, i) => ({ w, i, d: Math.hypot(w.x - p.x, w.z - p.z) })).sort((a, b) => a.d - b.d);
  const known = Object.keys(j.known).length;
  const holes = g.overworld.sites.inRange(p.x, p.z, 700).filter((s: { kind: string; key: string }) => s.kind === 'dungeon' && j.found[s.key]);
  const lands = Object.keys(j.lands).length;
  return (
    <Panel id="map" title={t('世界地圖與傳送石', 'Map and waystones')} side="right">
      <div class="row">
        <p>{t(`已探索 ${g.discover.count()} 處地點`, `${g.discover.count()} places found`)}</p>
        <p class="dim">{known ? t(`另有 ${known} 處標記於地圖上`, `${known} more marked on the map`) : ''}</p>
      </div>
      <div class="label">{t(`長途跋涉：已踏足 ${lands} / ${g.discover.totalCountries} 個地區`, `The Long Walk: ${lands} of ${g.discover.totalCountries} countries`)}</div>
      <p class="dim">{g.discover.nextMark() ? t(`踏足 ${g.discover.nextMark()} 個地區時可獲得額外 1 點技能點。`, `The road teaches a skill point at ${g.discover.nextMark()}.`) : t('你已走遍這片世界的所有地區！', 'You have walked them all.')}</p>
      {j.boon && <p>{trBoonName(j.boon.id, BOONS[j.boon.id]?.name)}：{trBoonDesc(j.boon.id, BOONS[j.boon.id]?.desc)}</p>}
      {g.discover.returnPortal && (
        <>
          <div class="label">{t('城鎮返回傳送門', 'Town Return Portal')}</div>
          <div class="way">
            <strong>{t(`🌀 返回「${g.discover.returnPortal.destName}」`, `🌀 Return to ${g.discover.returnPortal.destName}`)}</strong>
            <small>{t(`位於 ${trSiteName(g.discover.returnPortal.townName)} 廣場，靠近或點擊傳送門即可返回`, `Open in ${g.discover.returnPortal.townName} plaza — interact to return`)}</small>
            {p.safe && g.world === g.overworld && (
              <button type="button" class="btn primary" onClick={() => { if (g.discover.useReturnPortal()) closePanel('map'); }}>{t('返回', 'Return')}</button>
            )}
          </div>
        </>
      )}
      <div class="label">{t('已共鳴的傳送石', 'Waystones you are attuned to')}</div>
      {ways.map(({ w, i, d }) => {
        const dir = relativeCompassDir(w.x - p.x, w.z - p.z);
        return (
          <div class="way">
            <strong>{trSiteName(w.name)}</strong>
            <small>{d < 12 ? t('你就在這裡', 'You are here') : t(`${dir.zh} · 距離約 ${Math.round(d)} 步`, `${dir.en} · ${Math.round(d)} paces away`)}</small>
            <button type="button" class="btn" disabled={d < 12} onClick={() => { if (g.discover.travel(i)) closePanel('map'); }}>{t('傳送', 'Go')}</button>
          </div>
        );
      })}
      <p class="dim">{ways.length < 2 ? t('靠近各地城鎮與神殿的傳送石即可共鳴解鎖快速傳送。', 'Walk up to a waystone to attune to it. Every town and shrine has one.') : t('傳送回城後，城鎮內會開啟對應傳送門讓你返回剛離開的位置。', 'Portaling to town opens a return portal in town back to where you left.')}</p>
      {holes.length > 0 && <>
        <div class="label">{t('已發現的地城', 'Dungeons found')}</div>
        {holes.map((h: { key: string; name: string; x: number; z: number }) => {
          const hd = Math.hypot(h.x - p.x, h.z - p.z);
          const hdir = relativeCompassDir(h.x - p.x, h.z - p.z);
          return (
            <div class="way">
              <strong>{trSiteName(h.name)}</strong>
              <small>{t(
                `${j.dungeons[h.key] ? `已通關 ${j.dungeons[h.key].cleared} 次` : '尚未通關'} · ${hdir.zh} ${Math.round(hd)} 步`,
                `${j.dungeons[h.key] ? `Cleared ${j.dungeons[h.key].cleared} time${j.dungeons[h.key].cleared === 1 ? '' : 's'}` : 'Not yet cleared'} · ${hdir.en} ${Math.round(hd)} paces`,
              )}</small>
            </div>
          );
        })}
      </>}
    </Panel>
  );
}

export function JournalPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char, j = c.journey;
  return (
    <Panel id="journal" title={LABELS.journal()} side="left">
      <div class="label">{t('目前賞金任務', 'Bounty')}</div>
      <p>{j.bounty ? `${g.bounties.title(j.bounty)} — ${g.bounties.track(j.bounty)}` : t('尚未接取任何任務。每個城鎮的賞金官都有佈告欄。', 'None taken. Every town’s warden has a board.')}</p>
      <div class="label">{t('冒險指南', 'What to do')}</div>
      <ul class="todo">
        <li>{lang.value === 'zh'
          ? <>強化角色：在<button type="button" class="link" onClick={() => openPanel('skills')}>技能與副職樹</button>學習與跨修技能，並在<button type="button" class="link" onClick={() => openPanel('character')}>角色面板</button>自由分配屬性點。</>
          : <>Grow stronger: spend skill points in the <button type="button" class="link" onClick={() => openPanel('skills')}>skill tree</button> and wear what you find.</>}
        </li>
        <li>{t('探索其他城鎮：每座城鎮皆有傳送石、商人、煉金師、鐵匠、賞金官與共享倉庫。', 'Find the other towns: each has a waystone, a merchant, an alchemist, a smith, a warden and your stash.')}</li>
        <li>{t('深入地下墓穴與洞窟：最深處潛伏著地城頭目與豐厚寶藏箱。', 'Go down into the crypts and hollows. A dungeon boss waits at the bottom of each, and a hoard.')}</li>
        <li>{t(`踏遍世界各處地區完成長途跋涉（目前 ${Object.keys(j.lands).length} / ${g.discover.totalCountries}）。`, `Walk every country for the Long Walk (${Object.keys(j.lands).length} of ${g.discover.totalCountries}).`)}</li>
        <li>{t('在角色面板調高難度，可獲得更多經驗值與更高品質的傳說裝備。', 'Raise the difficulty in the character sheet for more experience and finer finds.')}</li>
      </ul>
      <div class="label">{t('已完成賞金數', 'Bounties done')}</div>
      <p>{j.bountiesDone}</p>
    </Panel>
  );
}

export function ViewPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), cam = g.camera;
  const curAngle = g.settings.cameraAngle;
  const curDist = g.settings.cameraDistance;
  const b = (text: string, fn: () => void, on = false) => (
    <button type="button" class={`btn ${on ? 'on' : ''}`} aria-pressed={on || undefined} onClick={() => { fn(); g.bus.emit('ui:click'); }}>{text}</button>
  );
  const pickAngle = (angle: CameraAngle) => {
    updateSettings({ cameraAngle: angle });
    g.applyCameraPreset({ angle });
    ui.rev.value++;
  };
  const pickDist = (distance: CameraDistance) => {
    updateSettings({ cameraDistance: distance });
    g.applyCameraPreset({ distance });
    ui.rev.value++;
  };
  const d = document as Document & { webkitFullscreenElement?: Element };
  return (
    <Panel id="view" title={t('視角設定', 'View')} side="right">
      <div class="label">{t('視角角度（高／中／低）', 'Camera Angle (High / Med / Low)')}</div>
      <div class="row">
        {b(t('高角度', 'High'), () => pickAngle('high'), curAngle === 'high')}
        {b(t('中角度', 'Medium'), () => pickAngle('mid'), curAngle === 'mid')}
        {b(t('低角度', 'Low'), () => pickAngle('low'), curAngle === 'low')}
      </div>
      <div class="label">{t('視角視距（遠／中／近）', 'Camera Distance (Far / Med / Near)')}</div>
      <div class="row">
        {b(t('遠視距', 'Far'), () => pickDist('far'), curDist === 'far')}
        {b(t('中視距', 'Medium'), () => pickDist('mid'), curDist === 'mid')}
        {b(t('近視距', 'Near'), () => pickDist('near'), curDist === 'near')}
      </div>
      <div class="label">{t('微調控制', 'Fine Adjustments')}</div>
      <div class="pair">{b(t('向左旋轉', 'Turn left'), () => cam.rotate(0.5, 0))}{b(t('向右旋轉', 'Turn right'), () => cam.rotate(-0.5, 0))}</div>
      <div class="pair">{b(t('拉高鏡頭', 'Look from higher'), () => cam.rotate(0, 0.16))}{b(t('放低鏡頭', 'Look from lower'), () => cam.rotate(0, -0.16))}</div>
      <div class="pair">{b(t('拉近', 'Closer'), () => cam.zoom(0.84))}{b(t('拉遠', 'Farther'), () => cam.zoom(1.19))}</div>
      {document.fullscreenEnabled && <div class="pair">{b(t('切換全螢幕', 'Full screen on or off'), () => { (d.fullscreenElement ? d.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); })}</div>}
      <p class="dim">{g.touch ? t('也可以直接拖曳畫面旋轉視角，或雙指縮放。', 'You can also drag the picture to turn it and pinch to zoom.') : t('也可以按住滑鼠右鍵拖曳旋轉、用 Q / E 轉向，並用滾輪縮放。', 'You can also drag with the right mouse button, turn with Q and E, and zoom with the wheel.')}</p>
    </Panel>
  );
}

export function PetPanel() {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char, pet = c.pet;

  const commit = (syncEntity = false) => {
    if (syncEntity) g.pet.sync(false);
    g.bus.emit('pet:changed');
    g.bus.emit('ui:click');
  };

  const setKind = (k: PetKind) => {
    pet.kind = k;
    commit(true);
  };

  const toggleRarity = (r: Rarity) => {
    pet.autoSalvage[r] = !pet.autoSalvage[r];
    commit(false);
  };

  const setPreset = (max: Rarity | 'none') => {
    applyAutoSalvagePreset(pet, max);
    commit(false);
  };

  const matchingInBag = c.bag.filter((it): it is ItemInstance => !!it && !!pet.autoSalvage[it.rarity]).length;
  const hasHighRaritySalvage = !!pet.autoSalvage.legendary || !!pet.autoSalvage.unique;

  const salvageBagNow = () => {
    const go = () => {
      const res = salvageBagByPetRules(c);
      if (!res.count) return;
      const matsText = Object.entries(res.materials)
        .map(([id, n]) => `${trMaterialName(id, MATERIAL[id]?.name ?? id)} ×${n}`)
        .join(t('、', ', '));
      const nm = petDisplayName(pet.kind, pet.name);
      log(t(
        `🐾 ${nm}一口氣分解了背包內 ${res.count} 件裝備 → ${matsText}`,
        `🐾 ${nm} salvaged ${res.count} bag item${res.count === 1 ? '' : 's'} → ${matsText}`,
      ));
      g.bus.emit('trade', { made: 'salvage' });
      g.bus.emit('inventory:changed');
      g.bus.emit('pet:changed');
    };
    if (hasHighRaritySalvage && matchingInBag > 0) {
      confirmThen(
        t('包含傳說／獨特裝備！', 'Includes Legendary / Unique gear!'),
        t(`即將分解背包中符合條件的 ${matchingInBag} 件裝備（含傳說或獨特品級），確定執行？`, `This will salvage ${matchingInBag} matching item(s), which may include Legendary or Unique gear. Continue?`),
        t('確認分解', 'Salvage all'),
        go,
        true,
      );
    } else go();
  };

  const curSpec = PET_LIST.find((s) => s.kind === pet.kind) ?? PET_LIST[0];

  return (
    <Panel id="pet" title={LABELS.pet()} side="left">
      <Toggle
        label={t('召喚寵物隨行', 'Summon pet companion')}
        hint={t('寵物會自動巡迴身邊撿取金幣、材料與裝備，戰鬥中不會受傷。', 'Runs around collecting gold, materials, and gear. Never takes damage.')}
        value={pet.enabled}
        onChange={(v) => { pet.enabled = v; commit(true); }}
      />

      <div class="label">{t('寵物外觀', 'Companion species')}</div>
      <div class="pet-species-grid" role="radiogroup" aria-label={t('選擇寵物外觀', 'Choose pet species')}>
        {PET_LIST.map((sp) => (
          <button
            type="button"
            role="radio"
            aria-checked={pet.kind === sp.kind}
            class={`btn small pet-card ${pet.kind === sp.kind ? 'on' : ''}`}
            onClick={() => setKind(sp.kind)}
          >
            <strong>{t(sp.nameZh, sp.nameEn)}</strong>
          </button>
        ))}
      </div>
      <p class="dim small">{t(curSpec.descZh, curSpec.descEn)}</p>

      <label class="pet-name-row">
        <span>{t('寵物暱稱', 'Pet name')}</span>
        <input
          type="text"
          maxLength={16}
          value={pet.name}
          placeholder={t(curSpec.nameZh, curSpec.nameEn)}
          onInput={(e) => {
            pet.name = (e.currentTarget as HTMLInputElement).value;
            g.pet.sync(false);
            g.bus.emit('pet:changed');
          }}
        />
      </label>

      <div class="label">{t('自動拾取設定', 'Auto-pickup')}</div>
      <Toggle
        label={t('自動拾取金幣', 'Pick up glint (gold)')}
        hint={t('自動跑去撿起怪物與寶箱掉落的所有金幣。', 'Automatically runs to collect dropped gold.')}
        value={pet.pickupGold}
        onChange={(v) => { pet.pickupGold = v; commit(false); }}
      />
      <Toggle
        label={t('自動拾取材料與藥水', 'Pick up materials & tonics')}
        hint={t('自動收集魔物材料、鍛造素材與缺少時的紅藥水。', 'Collects crafting materials and refills missing tonics.')}
        value={pet.pickupMaterials}
        onChange={(v) => { pet.pickupMaterials = v; commit(false); }}
      />
      <Toggle
        label={t('自動拾取裝備', 'Pick up equipment')}
        hint={t('自動撿取地面裝備；符合下方品級規則時會直接分解（背包滿亦可分解）。', 'Collects gear; auto-salvages matching rarities even when your bag is full.')}
        value={pet.pickupItems}
        onChange={(v) => { pet.pickupItems = v; commit(false); }}
      />

      <div class="label">{t('自動分解裝備品級', 'Auto-salvage gear by rarity')}</div>
      <p class="dim small">{t('勾選的品級在拾取時會直接由寵物分解為鐵塊廢料、鎏金絲線或墨魂石：', 'Checked rarities are automatically salvaged into crafting materials on pickup:')}</p>
      <div class="pet-presets">
        <button type="button" class="btn small" onClick={() => setPreset('none')}>{t('全部關閉', 'None')}</button>
        <button type="button" class="btn small" onClick={() => setPreset('common')}>{t('僅普通', 'Common')}</button>
        <button type="button" class="btn small" onClick={() => setPreset('magic')}>{t('魔法以下', '≤ Magic')}</button>
        <button type="button" class="btn small" onClick={() => setPreset('rare')}>{t('稀有以下', '≤ Rare')}</button>
      </div>
      <div class="pet-rarities" role="group" aria-label={t('自動分解稀有度', 'Auto-salvage rarities')}>
        {RARITIES.map((r) => {
          const on = !!pet.autoSalvage[r];
          return (
            <button
              type="button"
              aria-pressed={on}
              class={`chip pet-rarity-chip ${on ? 'on' : ''}`}
              style={{ '--rc': rarityColor(r) } as Record<string, string>}
              onClick={() => toggleRarity(r)}
            >
              <i class="r-dot" aria-hidden="true" />
              {trRarity(r)}
            </button>
          );
        })}
      </div>
      {hasHighRaritySalvage && (
        <p class="bad small">{t('⚠ 注意：已勾選傳說或獨特裝備自動分解，撿起時將直接化成材料！', '⚠ Warning: Legendary or Unique auto-salvage is ON—drops will be salvaged immediately!')}</p>
      )}

      <div class="offer" style={{ marginTop: '10px' }}>
        <strong>{t('整理背包符合裝備', 'Salvage matching bag items')}</strong>
        <small>{matchingInBag > 0 ? t(`背包中共有 ${matchingInBag} 件裝備符合目前自動分解品級。`, `${matchingInBag} item(s) in your bag match your auto-salvage filter.`) : t('背包內目前沒有符合自動分解條件的裝備。', 'No items in your bag match your current filter.')}</small>
        <button type="button" class="btn primary" disabled={matchingInBag === 0} onClick={salvageBagNow}>
          {t(`立即分解 (${matchingInBag})`, `Salvage (${matchingInBag})`)}
        </button>
      </div>
    </Panel>
  );
}
