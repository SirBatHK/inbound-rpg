import { useEffect, useRef, useState } from 'preact/hooks';
import { Panel } from './components';
import { closePanel, getGame, ui } from './store';
import { difficultyMultipliers, formatMultiplier } from '../game/content/monsters';
import {
  defaultTowerTier,
  formatClearTime,
  sanitizeTowerHellLevel,
  sortTowerRecords,
  TOWER_MIN_HELL,
  TOWER_STEP_HELL,
  TOWER_XP_ELITE,
  TOWER_XP_NORMAL,
} from '../game/rules/tower';
import { refreshTowerBoard, towerBoardState } from '../cloud/towerBoard';
import { CLASSES } from '../game/content/classes';
import { lang, t } from '../i18n';

export function TowerPanel() {
  ui.rev.value;
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char;
  const activeTower = g.zones.tower;
  const board = towerBoardState.value;

  const resolvedDefault = defaultTowerTier(c.towerClearedHell, board.records, c.name, c.classId);
  const [tab, setTab] = useState<'challenge' | 'board'>('challenge');
  const [tier, setTier] = useState<number>(() => resolvedDefault);
  const [draft, setDraft] = useState<string>(() => String(resolvedDefault));
  const [editing, setEditing] = useState<boolean>(false);
  const [filterHell, setFilterHell] = useState<number | null>(null);
  const touchedRef = useRef<boolean>(false);

  useEffect(() => {
    void refreshTowerBoard();
  }, []);

  useEffect(() => {
    touchedRef.current = false;
  }, [c.id]);

  useEffect(() => {
    if (!touchedRef.current) {
      setTier(resolvedDefault);
      setDraft(String(resolvedDefault));
    }
  }, [resolvedDefault]);

  const applyTier = (raw: number) => {
    touchedRef.current = true;
    const next = sanitizeTowerHellLevel(raw);
    setTier(next);
    setDraft(String(next));
  };

  const submitDraft = () => {
    setEditing(false);
    const parsed = Number(draft.trim());
    if (!Number.isFinite(parsed) || parsed < TOWER_MIN_HELL) {
      setDraft(String(tier));
      return;
    }
    applyTier(parsed);
  };

  const floorMult = difficultyMultipliers('hell', tier);
  const bossMult = difficultyMultipliers('hell', tier + TOWER_STEP_HELL);
  // Floor boss uses Elite base multipliers (2.8x HP, 1.45x ATK) at tier + 10 Hell difficulty
  const bossHpTotal = bossMult.hp * 2.8;
  const bossAtkTotal = bossMult.atk * 1.45;

  const classLabel = (cid: string) => {
    const cls = CLASSES[cid as keyof typeof CLASSES];
    if (!cls) return cid;
    return lang.value === 'zh' ? (cls.nameZh ?? cls.name) : cls.name;
  };

  const availableTiers = [...new Set(board.records.map((r) => r.hellLevel))].sort((a, b) => b - a);
  const shownRecords = sortTowerRecords(board.records, filterHell).slice(0, 50);

  return (
    <Panel id="tower" title={t('🗼 無盡高塔', '🗼 Endless Spire')} side="left" wide>
      <div class="tower-panel">
        <div class="forge-tabs" role="tablist" aria-label={t('高塔分頁', 'Tower tabs')}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'challenge'}
            class={`btn small ${tab === 'challenge' ? 'on' : ''}`}
            onClick={() => setTab('challenge')}
          >
            {t('🗼 挑戰高塔', '🗼 Enter Spire')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'board'}
            class={`btn small ${tab === 'board' ? 'on' : ''}`}
            onClick={() => { setTab('board'); void refreshTowerBoard(); }}
          >
            {t(`🏆 通關排行榜 (${board.records.length})`, `🏆 Leaderboard (${board.records.length})`)}
          </button>
        </div>

        {tab === 'challenge' && (
          <>
            {activeTower ? (
              <div class="tower-active-card">
                <div class="forge-upgrade-head">
                  <strong>{t(`正在挑戰：高塔 · 地獄 Lv.${activeTower.hellLevel}`, `Active Run: Spire Hell Lv.${activeTower.hellLevel}`)}</strong>
                  <span class="tower-timer">⏱ {formatClearTime(activeTower.clearMs ?? Math.round(activeTower.elapsed * 1000))}</span>
                </div>
                <div class="tower-xp-bar">
                  <i style={{ width: `${Math.min(100, Math.round((activeTower.xp / activeTower.maxXp) * 100))}%` }} />
                </div>
                <p class="dim small">
                  {activeTower.clearMs != null
                    ? t(`🏆 已擊敗高塔層主！通關時間 ${formatClearTime(activeTower.clearMs)} 已記錄至排行榜。`, `🏆 Spire Guardian slain! Clear time ${formatClearTime(activeTower.clearMs)} recorded.`)
                    : activeTower.bossSpawned
                      ? t('🔥 高塔經驗已滿！高塔層主已降臨，擊敗他即可通關並領取豐富寶物！', '🔥 100% Tower XP! Defeat the Spire Guardian for massive loot!')
                      : t(`高塔經驗：${activeTower.xp}% / 100%（普通怪 +${TOWER_XP_NORMAL}% · 精英怪 +${TOWER_XP_ELITE}%）`, `Tower XP: ${activeTower.xp}% / 100% (Normal +${TOWER_XP_NORMAL}% · Elite +${TOWER_XP_ELITE}%)`)}
                </p>
                <button
                  type="button"
                  class="btn primary full"
                  onClick={() => { closePanel('tower'); g.zones.leaveTower(); }}
                >
                  {t('🚪 離開高塔返回村鎮', '🚪 Leave Spire to Town')}
                </button>
              </div>
            ) : (
              <div class="town-diff-box hell">
                <div class="forge-upgrade-head">
                  <span>{t('🔥 設定高塔難度（由地獄 10 級起，每次 +10 級）', '🔥 Tower Difficulty (Starts Hell Lv.10, +10 steps)')}</span>
                  <span class={`forge-chip ${p.safe ? 'ok' : 'short'}`}>
                    {p.safe ? t('✅ 村鎮安全區', '✅ In Town') : t('🔒 需在村鎮', '🔒 Town Only')}
                  </span>
                </div>

                <div class="hell-level-bar">
                  <span class="hell-level-label">{t('高塔地獄等級', 'Tower Hell Lv.')}</span>
                  <div class="hell-level-controls">
                    <button type="button" class="btn small" disabled={tier <= TOWER_MIN_HELL} onClick={() => applyTier(tier - 50)}>-50</button>
                    <button type="button" class="btn small" disabled={tier <= TOWER_MIN_HELL} onClick={() => applyTier(tier - 10)}>-10</button>
                    <input
                      class="hell-level-input"
                      type="number"
                      inputMode="numeric"
                      min={TOWER_MIN_HELL}
                      step={TOWER_STEP_HELL}
                      value={editing ? draft : String(tier)}
                      aria-label={t('高塔地獄等級（10 的倍數）', 'Tower Hell level (multiple of 10)')}
                      onFocus={() => { setDraft(String(tier)); setEditing(true); }}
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
                    <button type="button" class="btn small" onClick={() => applyTier(tier + 10)}>+10</button>
                    <button type="button" class="btn small" onClick={() => applyTier(tier + 50)}>+50</button>
                  </div>
                </div>
                {(!!c.towerClearedHell || board.records.some((r) => r.heroName === c.name && r.classId === c.classId)) && (
                  <div class="dim small">
                    {t(`🏆 上次通關難度：地獄 Lv.${resolvedDefault}（已自動預設）`, `🏆 Last cleared: Hell Lv.${resolvedDefault} (auto-selected)`)}
                  </div>
                )}

                <div class="tower-preview">
                  <div>
                    <strong>{t(`塔內怪物（地獄 Lv.${tier}）`, `Tower Monsters (Hell Lv.${tier})`)}</strong>
                    <div class="dim small">
                      {t(
                        `超大迷宮 · 高密度怪物與大量精英 · 血量 ×${formatMultiplier(floorMult.hp)} · 攻擊 ×${formatMultiplier(floorMult.atk)} · 裝等 +${floorMult.ilvlBonus}`,
                        `Large halls · Dense packs & elites · HP ×${formatMultiplier(floorMult.hp)} · ATK ×${formatMultiplier(floorMult.atk)} · iLvl +${floorMult.ilvlBonus}`,
                      )}
                    </div>
                  </div>
                  <div>
                    <strong>{t(`🔥 高塔層主（該層精英怪 +10 級 ＝ 地獄 Lv.${tier + 10}）`, `🔥 Spire Guardian (Floor Elite +10 = Hell Lv.${tier + 10})`)}</strong>
                    <div class="dim small">
                      {t(
                        `血量 ×${formatMultiplier(bossHpTotal)} · 攻擊 ×${formatMultiplier(bossAtkTotal)} · 必掉 6–8 件高裝等裝備（裝等 +${bossMult.ilvlBonus}，含 3 件以上傳說／獨特！）`,
                        `HP ×${formatMultiplier(bossHpTotal)} · ATK ×${formatMultiplier(bossAtkTotal)} · 6–8 high-iLvl drops (+${bossMult.ilvlBonus} iLvl, 3+ Legendary/Unique!)`,
                      )}
                    </div>
                  </div>
                  <div class="dim small">
                    {t(
                      `規則：擊殺普通怪獲得 +${TOWER_XP_NORMAL}%、精英怪獲得 +${TOWER_XP_ELITE}% 高塔經驗；累積滿 100% 立即召喚高塔層主，通關時間將公開紀錄在排行榜上！`,
                      `Slay normal (+${TOWER_XP_NORMAL}%) & elite (+${TOWER_XP_ELITE}%) monsters to fill Tower XP to 100% and summon the Spire Guardian. Clear times are posted publicly!`,
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  class="btn primary full"
                  disabled={!p.safe}
                  onClick={() => {
                    if (g.zones.enterTower(tier)) closePanel('tower');
                  }}
                >
                  {p.safe
                    ? t(`🚀 進入無盡高塔（地獄 Lv.${tier}）`, `🚀 Enter Endless Spire (Hell Lv.${tier})`)
                    : t('🔒 請先返回村鎮安全區再進入高塔', '🔒 Return to Town Safe Zone to Enter')}
                </button>
              </div>
            )}
          </>
        )}

        {tab === 'board' && (
          <div class="tower-board">
            <div class="row compact-row">
              <div class="chips">
                <button
                  type="button"
                  class={`chip ${filterHell === null ? 'on' : ''}`}
                  onClick={() => setFilterHell(null)}
                >
                  {t('全部層數', 'All Tiers')}
                </button>
                {availableTiers.slice(0, 8).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    class={`chip ${filterHell === lv ? 'on' : ''}`}
                    onClick={() => setFilterHell(lv)}
                  >
                    {t(`地獄 ${lv}`, `Hell ${lv}`)}
                  </button>
                ))}
              </div>
              <button type="button" class="btn xs" disabled={board.loading} onClick={() => void refreshTowerBoard()}>
                {board.loading ? t('更新中…', 'Loading…') : t('🔄 重新整理', '🔄 Refresh')}
              </button>
            </div>

            {shownRecords.length === 0 ? (
              <p class="dim">{t('目前尚無高塔通關紀錄，成為第一位攻克無盡高塔的英雄吧！', 'No tower clears yet—be the first hero on the leaderboard!')}</p>
            ) : (
              <ol class="tower-board-list">
                {shownRecords.map((rec, idx) => {
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
                  return (
                    <li key={rec.id} class={`tower-rec ${idx < 3 ? 'top' : ''}`}>
                      <span class="tr-rank">{medal}</span>
                      <div class="tr-who">
                        <strong>{rec.heroName}</strong>
                        <small class="dim">Lv.{rec.heroLevel} {classLabel(rec.classId)}{rec.partySize > 1 ? t(` · ${rec.partySize}人隊`, ` · ${rec.partySize}P`) : ''}</small>
                      </div>
                      <span class="tr-tier">{t(`地獄 ${rec.hellLevel}`, `Hell ${rec.hellLevel}`)}</span>
                      <span class="tr-time">⏱ {formatClearTime(rec.clearMs)}</span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        )}
      </div>
    </Panel>
  );
}
