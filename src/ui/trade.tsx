import { useState } from 'preact/hooks';
import { ItemCell, Panel } from './components';
import { getGame, ui } from './store';
import { coopState } from '../net/coopClient';
import { TRADE_MAX_SLOTS } from '../net/protocol';
import { affixLines, armorOf, displayName, itemUpgradeLevel, powerText, typeLine, weaponOf, type ItemInstance } from '../game/rules/items';
import { lang, t, trRarity } from '../i18n';

function TradeItemPreview({ item }: { item: ItemInstance }) {
  const w = weaponOf(item), arm = armorOf(item), up = itemUpgradeLevel(item);
  const lines = affixLines(item);
  const pwr = powerText(item);
  return (
    <div class="sel-brief">
      <div class="sel-name">{displayName(item)}</div>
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

export function TradePanel() {
  ui.rev.value;
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char;
  const coop = coopState.value;
  const tr = coop.trade;
  const [inspect, setInspect] = useState<ItemInstance | null>(null);

  if (!tr || !coop.myUid) {
    return (
      <Panel id="trade" title={t('🤝 裝備交換', '🤝 Item Trade')} side="left">
        <p class="dim">{t('目前沒有進行中的裝備交換。在派對房間內與同在村鎮的隊友點擊「交換裝備」即可開始！', 'No active trade. Invite a party member who is also in town from the Party panel.')}</p>
      </Panel>
    );
  }

  const amA = tr.a.uid === coop.myUid;
  const me = amA ? tr.a : tr.b;
  const partner = amA ? tr.b : tr.a;
  const offeredSet = new Set(me.items.map((x) => x.bagIndex));
  const totalOffered = me.items.length + partner.items.length;

  const toggleBagSlot = (bagIndex: number) => {
    const item = c.bag[bagIndex];
    if (!item) return;
    setInspect(item);
    const next = [...offeredSet];
    const at = next.indexOf(bagIndex);
    if (at >= 0) {
      next.splice(at, 1);
    } else {
      if (next.length >= TRADE_MAX_SLOTS) return;
      next.push(bagIndex);
    }
    g.coop.updateTradeOffer(next);
  };

  const removeMyOffer = (bagIndex: number) => {
    const next = [...offeredSet].filter((i) => i !== bagIndex);
    g.coop.updateTradeOffer(next);
  };

  return (
    <Panel id="trade" title={t(`🤝 與 ${partner.name} 交換裝備`, `🤝 Trade with ${partner.name}`)} side="left" wide>
      <div class="trade-panel">
        <div class="trade-status-note">
          <span class={`forge-chip ${p.safe ? 'ok' : 'short'}`}>
            {p.safe ? t('✅ 雙方皆位於村鎮安全區', '✅ In Town Safe Zone') : t('⚠️ 已離開安全區', '⚠️ Left Safe Zone')}
          </span>
          <span class="dim small">{t('增減物品會重置雙方確認狀態，雙方同時確認即完成交換。', 'Changing offers resets confirmations. Both must confirm to finish.')}</span>
        </div>

        <div class="trade-trays">
          <div class={`trade-box ${me.confirmed ? 'confirmed' : ''}`}>
            <div class="trade-box-head">
              <strong>{t(`我方交換欄 (${me.items.length}/${TRADE_MAX_SLOTS})`, `Your Offer (${me.items.length}/${TRADE_MAX_SLOTS})`)}</strong>
              <span class={`trade-badge ${me.confirmed ? 'ok' : ''}`}>
                {me.confirmed ? t('✅ 已確認', '✅ Ready') : t('⏳ 待確認', '⏳ Pending')}
              </span>
            </div>
            <div class="trade-slots">
              {Array.from({ length: TRADE_MAX_SLOTS }, (_, i) => {
                const entry = me.items[i];
                return (
                  <ItemCell
                    key={`m-${i}`}
                    item={entry?.item ?? null}
                    empty={t('空位', 'Empty')}
                    onClick={() => { if (entry) removeMyOffer(entry.bagIndex); }}
                  />
                );
              })}
            </div>
          </div>

          <div class={`trade-box ${partner.confirmed ? 'confirmed' : ''}`}>
            <div class="trade-box-head">
              <strong>{t(`${partner.name} 的交換欄 (${partner.items.length}/${TRADE_MAX_SLOTS})`, `${partner.name}'s Offer (${partner.items.length}/${TRADE_MAX_SLOTS})`)}</strong>
              <span class={`trade-badge ${partner.confirmed ? 'ok' : ''}`}>
                {partner.confirmed ? t('✅ 已確認', '✅ Ready') : t('⏳ 待確認', '⏳ Pending')}
              </span>
            </div>
            <div class="trade-slots">
              {Array.from({ length: TRADE_MAX_SLOTS }, (_, i) => {
                const entry = partner.items[i];
                return (
                  <ItemCell
                    key={`p-${i}`}
                    item={entry?.item ?? null}
                    empty={t('等待放入', 'Empty')}
                    onClick={() => { if (entry) setInspect(entry.item); }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div class="pair">
          <button
            type="button"
            class={`btn ${me.confirmed ? '' : 'primary'}`}
            disabled={!p.safe || (!me.confirmed && totalOffered === 0)}
            onClick={() => g.coop.setTradeConfirmed(!me.confirmed)}
          >
            {me.confirmed ? t('取消確認', 'Unconfirm') : t('✅ 確認交換', '✅ Confirm Trade')}
          </button>
          <button type="button" class="btn danger" onClick={() => g.coop.cancelTrade()}>
            {t('取消交易', 'Cancel Trade')}
          </button>
        </div>

        {inspect && <TradeItemPreview item={inspect} />}

        <div class="trade-bag-sec">
          <div class="label">{t('我的背包（點擊裝備加入或移出交換欄）', 'Your Bag (tap items to add or remove from offer)')}</div>
          <div class="bag">
            {c.bag.map((it, i) => (
              <ItemCell
                key={i}
                item={it}
                selected={offeredSet.has(i)}
                worn={offeredSet.has(i)}
                onClick={() => { if (it) toggleBagSlot(i); }}
              />
            ))}
          </div>
        </div>
      </div>
    </Panel>
  );
}
