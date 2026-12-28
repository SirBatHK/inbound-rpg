import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, getGame, togglePanel, isOpen, log } from './store';
import { Icon } from './components';
import { ACT_ICONS, MENU_ICONS, glyph, skillIcon } from './icons';
import { GuideArrow, GuidePlate } from './guide';
import { keyName, padName, type ActionId } from '../engine/bindings';
import { STATUSES } from '../game/content/statuses';
import { ELITE_AFFIXES } from '../game/content/monsters';
import { BOONS } from '../game/content/boons';
import { xpToNext, LEVEL_CAP, attrPointsEarned, attrPointsSpent } from '../game/rules/stats';
import { pointsEarned, pointsSpent, rankOf } from '../game/rules/tree';
import { BAR_SIZE } from '../game/state/character';
import type { Monster } from '../game/types';
import { DIFFICULTY_NAME, LABELS, lang, t, trRarity } from '../i18n';
import { trBiomeName, trBoonName, trEliteAffixName, trSiteName } from '../i18n/content';
import { petDisplayName } from '../game/systems/pet';
import { activeAutoSalvageRarities } from '../game/rules/pet';
import { updateSettings } from '../settings/apply';
import type { OneHandedMode } from '../settings/settings';
import { coopState } from '../net/coopClient';
import { resolveQuestCompass } from '../game/rules/questCompass';
import { formatClearTime } from '../game/rules/tower';
import { DISH, DISHES, formatDishDuration } from '../game/content/cooking';
import { canCookDish } from '../game/rules/cooking';
import { formatCompactNumber } from '../game/rules/format';

const HOURS: [number, string, string][] = [[5, '黎明', 'Dawn'], [8, '清晨', 'Morning'], [12, '正午', 'Midday'], [17, '午後', 'Afternoon'], [20, '黃昏', 'Dusk'], [24, '深夜', 'Night']];
const SLOTS: ActionId[] = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'];
const pct = (v: number) => `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`;
const NEXT_ONEHAND: Record<OneHandedMode, OneHandedMode> = { off: 'right', right: 'left', left: 'off' };

export function bindingLabel(action: ActionId): string {
  const g = getGame();
  if (g.input.lastDevice === 'pad') return padName(g.settings.pad[action]);
  const k = g.settings.keys[action][0];
  if (k === 'Mouse0') return 'LMB';
  if (k === 'Mouse2') return 'RMB';
  if (k === 'Mouse1') return 'MMB';
  return keyName(k);
}

function Status() {
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char, res = p.build.cls.resource;
  const resNm = lang.value === 'zh' ? (res.nameZh ?? res.name) : res.name;
  const xpNeed = xpToNext(c.level);
  const xpFrac = c.level >= LEVEL_CAP ? 1 : c.xp / xpNeed;
  const xpTitle = c.level >= LEVEL_CAP
    ? t('已達最高等級', 'Max level reached')
    : t(`經驗值 ${c.xp} / ${xpNeed} (${Math.round(xpFrac * 100)}%)`, `XP ${c.xp} / ${xpNeed} (${Math.round(xpFrac * 100)}%)`);
  const boon = c.journey.boon;
  return (
    <section id="status" class="plate" aria-label={t('你的英雄', 'Your hero')}>
      <div class="badge" title={t('等級', 'Level')}>{c.level}</div>
      <div class="bars">
        <div class="who"><span id="pname">{c.name}</span>
          {boon && <span class="boon">{trBoonName(boon.id, BOONS[boon.id]?.name)} {Math.floor(boon.left / 60)}:{String(Math.max(0, Math.ceil(boon.left) % 60)).padStart(2, '0')}</span>}
          <span class="coin" title={t('金幣', 'Glint')}>{c.gold}</span></div>
        <div class="meter">
          <Icon svg={glyph('heart', '#d8584a')} />
          <div class={`bar hp ${g.low ? 'low' : ''}`} role="meter" aria-label={t('生命', 'Health')} aria-valuemin={0} aria-valuemax={p.maxHp} aria-valuenow={Math.ceil(p.hp)}>
            <i style={{ transform: pct(p.hp / p.maxHp) }} />
            {p.barrier > 0 && <i class="ward" style={{ transform: pct(p.barrier / p.maxHp) }} />}
          </div>
          <b>{formatCompactNumber(Math.ceil(p.hp))} / {formatCompactNumber(p.maxHp)}</b>
        </div>
        <div class="meter">
          <Icon svg={glyph('orb', res.color)} />
          <div class="bar res" style={{ '--res': res.color } as JSX.CSSProperties} role="meter" aria-label={resNm} aria-valuemin={0} aria-valuemax={p.build.derived.maxResource} aria-valuenow={Math.floor(p.resource)}>
            <i style={{ transform: pct(p.resource / p.build.derived.maxResource) }} />
          </div>
          <b>{Math.floor(p.resource)} {resNm}</b>
        </div>
        <div class="bar xp" title={xpTitle} role="meter" aria-label={t('經驗值', 'Experience')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(xpFrac * 100)}><i style={{ transform: pct(xpFrac) }} /></div>
      </div>
    </section>
  );
}

function StatusTray() {
  ui.frame.value;
  lang.value;
  const coop = coopState.value;
  const g = getGame(), p = g.player, c = p.char;
  const statuses = p.statuses.filter((s) => s.id !== 'warded' || p.barrier > 0);
  const activeSummons = g.summons.activeCount;
  const showSummons = activeSummons > 0 || c.classId === 'necromancer' || c.classId === 'merchant';
  const showOrbs = !!p.build.cls.passiveAttack || rankOf(c.tree, 'c_radiant_orbs') > 0 || rankOf(c.tree, 'sk_p_starlight') > 0;
  const petCfg = c.pet;
  const salvageRarities = petCfg ? activeAutoSalvageRarities(petCfg) : [];
  const petLabel = petCfg?.enabled
    ? `🐾 ${petDisplayName(petCfg.kind, petCfg.name)}${salvageRarities.length ? t(` · 分解:${salvageRarities.map(trRarity).join('/')}`, ` · Salvage:${salvageRarities.map(trRarity).join('/')}`) : ''}`
    : t('🐾 寵物休眠', '🐾 Pet off');
  const inParty = coop.status === 'connected' && !!coop.code;
  const partyLabel = inParty
    ? `👥 ${coop.code} (${coop.players.length}/${coop.maxPlayers})`
    : coop.pendingInvite
      ? t(`👥 加入邀請 ${coop.pendingInvite}`, `👥 Join ${coop.pendingInvite}`)
      : t('👥 派對', '👥 Party');
  const cookedBuffs = c.cookedBuffs ?? [];
  const cookableCount = DISHES.filter((d) => canCookDish(c, d.id)).length;
  const cookLabel = cookedBuffs.length > 0
    ? t(`🍳 料理 (${cookedBuffs.length})`, `🍳 Cook (${cookedBuffs.length})`)
    : cookableCount > 0
      ? t(`🍳 可烹飪·${cookableCount}`, `🍳 Cook·${cookableCount}`)
      : t('🍳 料理', '🍳 Cook');
  const autoOn = g.settings.autoSkill;
  const hasBounty = !!c.journey.bounty;
  const autoQuestOn = g.autoQuest.enabled;
  const oneHand = g.settings.oneHanded;
  const oneHandLabel = oneHand === 'right'
    ? t('✋ 單手·右', '✋ 1H Right')
    : oneHand === 'left'
      ? t('✋ 單手·左', '✋ 1H Left')
      : t('✋ 單手', '✋ 1H');
  const diffBase = DIFFICULTY_NAME[c.difficulty] ? t(DIFFICULTY_NAME[c.difficulty][0], DIFFICULTY_NAME[c.difficulty][1]) : c.difficulty;
  const diffLabel = c.difficulty === 'hell'
    ? `🔥 ${diffBase} Lv.${Math.max(1, Math.floor(c.hellLevel || 1))}`
    : `⚔️ ${t('難度', 'Diff')}·${diffBase}`;
  const toggleAuto = () => {
    updateSettings({ autoSkill: !autoOn });
    g.bus.emit('ui:click');
  };
  const toggleAutoQuest = () => {
    g.autoQuest.toggle();
    g.bus.emit('ui:click');
  };
  const cycleOneHand = () => {
    updateSettings({ oneHanded: NEXT_ONEHAND[oneHand] });
    g.bus.emit('ui:click');
  };
  return (
    <section id="status-tray" aria-label={t('狀態與快捷切換', 'Status & quick toggles')}>
      {(statuses.length > 0 || cookedBuffs.length > 0) && <ul class="buffs" aria-label={t('身上狀態', 'Effects on you')}>
        {cookedBuffs.map((cb) => {
          const dish = DISH[cb.id];
          if (!dish) return null;
          const nm = lang.value === 'zh' ? dish.nameZh : dish.name;
          const ds = lang.value === 'zh' ? dish.descZh : dish.desc;
          return <li key={`dish:${cb.id}`} class="dish-buff" title={`${nm}: ${ds}`}>
            <span class="nm">{dish.icon} {nm} {formatDishDuration(cb.left, lang.value === 'zh')}</span>
            <span class="t" style={{ transform: pct(cb.left / Math.max(1, cb.dur)) }} />
          </li>;
        })}
        {statuses.map((s) => {
          const def = STATUSES[s.id];
          const nm = lang.value === 'zh' ? (def.nameZh ?? def.name) : def.name;
          const ds = lang.value === 'zh' ? (def.descZh ?? def.desc) : def.desc;
          return <li key={s.id} class={def.kind} title={`${nm}: ${ds}`}>
            <span class="nm">{nm}{s.stacks > 1 ? ` ×${s.stacks}` : ''}</span>
            <span class="t" style={{ transform: pct(s.left / s.dur) }} />
          </li>;
        })}
      </ul>}
      <div class="status-pills">
        <button type="button" class={`pill cook-pill ${cookedBuffs.length > 0 || cookableCount > 0 ? 'on' : ''}`} title={t('開啟隨身料理鍋（用食材製作增益料理）', 'Open Cooking Pot')} onClick={() => togglePanel('cooking')}>
          {cookLabel}
        </button>
        {(p.safe || c.difficulty === 'hell') && (
          <button
            type="button"
            class={`pill diff-pill ${c.difficulty === 'hell' ? 'hell' : 'on'}`}
            title={p.safe ? t('目前位於城鎮安全區：點擊更改遊戲難度', 'In town safe zone: click to change game difficulty') : t('目前難度（返回城鎮後可更改）', 'Current difficulty (return to town to change)')}
            onClick={() => togglePanel('character')}
          >
            {diffLabel}
          </button>
        )}
        {!p.safe && !g.zones.tower && (
          <button
            type="button"
            class="pill portal-pill"
            title={t('開啟回城傳送門返回城鎮（城鎮內會保留傳送門返回此處）', 'Open a Town Portal to town (leaves a return portal in town)')}
            onClick={() => { g.discover.returnToTown(); }}
          >
            {t('🌀 回城', '🌀 Portal')}
          </button>
        )}
        <button
          type="button"
          class={`pill tower-pill ${g.zones.tower ? 'on' : ''}`}
          title={t('開啟無盡高塔挑戰與公開通關排行榜', 'Open Endless Spire & Leaderboard')}
          onClick={() => togglePanel('tower')}
        >
          {g.zones.tower
            ? t(`🗼 高塔 Lv.${g.zones.tower.hellLevel}`, `🗼 Spire Lv.${g.zones.tower.hellLevel}`)
            : t('🗼 高塔', '🗼 Spire')}
        </button>
        {coop.tradeInvite && (
          <button
            type="button"
            class="pill party-pill invite"
            title={t(`${coop.tradeInvite.fromName} 邀請你交換裝備`, `Trade invite from ${coop.tradeInvite.fromName}`)}
            onClick={() => togglePanel('party')}
          >
            {t(`🤝 交易邀請·${coop.tradeInvite.fromName}`, `🤝 Trade·${coop.tradeInvite.fromName}`)}
          </button>
        )}
        {coop.trade && (
          <button
            type="button"
            class="pill party-pill on"
            title={t('開啟進行中的裝備交換欄', 'Open active item trade')}
            onClick={() => togglePanel('trade')}
          >
            {t('🤝 交換中', '🤝 Trading')}
          </button>
        )}
        <button type="button" class={`pill party-pill ${inParty ? 'on' : ''} ${coop.pendingInvite && !inParty ? 'invite' : ''}`} title={t('開啟多人派對房間', 'Open Co-op Party Room')} onClick={() => togglePanel('party')}>
          {partyLabel}
        </button>
        {!g.zones.tower && (
          <button
            type="button"
            class={`pill autoquest-pill ${autoQuestOn ? 'on' : ''} ${!hasBounty && !autoQuestOn ? 'dim' : ''}`}
            aria-pressed={autoQuestOn}
            title={hasBounty
              ? t('切換全自動任務（自動尋路完成任務、回城並向賞金官交任）', 'Toggle Full-Auto Quest (auto-complete, return to town & turn in)')
              : t('請先向城鎮賞金官接取任務，再開啟全自動', 'Accept a bounty from a warden first to use Full-Auto')}
            onClick={toggleAutoQuest}
          >
            {autoQuestOn ? t('🤖 全自動 ON', '🤖 Full-Auto ON') : t('🤖 全自動', '🤖 Full-Auto')}
          </button>
        )}
        <button type="button" class={`pill auto-pill ${autoOn ? 'on' : ''}`} aria-pressed={autoOn} title={t('切換自動施放技能', 'Toggle Auto-Skill combat')} onClick={toggleAuto}>
          {autoOn ? t('⚡ 自動技 ON', '⚡ Auto ON') : t('⚡ 自動技', '⚡ Auto')}
        </button>
        <button type="button" class={`pill hand-pill ${oneHand !== 'off' ? 'on' : ''}`} aria-pressed={oneHand !== 'off'} title={t('切換單手操作模式（關閉／右手／左手）', 'Cycle One-Handed mode (Off / Right / Left)')} onClick={cycleOneHand}>
          {oneHandLabel}
        </button>
        <button type="button" class="pill view-pill" title={t('調整視角角度（高中低）與視距（遠中近） (V)', 'Camera angle & distance settings (V)')} onClick={() => togglePanel('view')}>
          {t('🎥 視角', '🎥 View')}
        </button>
        <button type="button" class={`pill pet-pill ${petCfg?.enabled ? 'on' : ''}`} title={t('開啟寵物與自動分解設定 (P)', 'Pet & auto-salvage settings (P)')} onClick={() => togglePanel('pet')}>{petLabel}</button>
        {showSummons && <span class="pill summon-pill">{LABELS.summonsActive(activeSummons, p.build.derived.summonCap)}</span>}
        {showOrbs && <span class="pill holy-pill">{LABELS.passiveActive()}</span>}
      </div>
    </section>
  );
}

function Target() {
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player;
  const tgt = p.target && p.target.kind === 'monster' && !p.target.dead ? p.target as Monster : null;
  const boss = g.monsters.find((m) => m.boss && !m.dead && m.ai.provoked);
  const m = boss ?? tgt;
  if (!m) return null;
  const affixes = m.affixes.map((a) => trEliteAffixName(a, ELITE_AFFIXES[a]?.name)).filter(Boolean).join(' · ');
  return (
    <section id="target" class={`plate ${m.boss ? 'boss' : ''}`} aria-label={t('目前目標', 'Your target')}>
      <div class="who"><span>{m.name}</span><span class="dim">{t(`Lv.${m.level}`, `Level ${m.level}`)}</span></div>
      {affixes && <div class="affixes">{affixes}</div>}
      <div class="bar hp" role="meter" aria-label={`${m.name} health`} aria-valuemin={0} aria-valuemax={m.maxHp} aria-valuenow={Math.ceil(m.hp)}>
        <i style={{ transform: pct(m.hp / m.maxHp) }} />
        {m.barrier > 0 && <i class="ward" style={{ transform: pct(m.barrier / m.maxHp) }} />}
      </div>
    </section>
  );
}

function Compass() {
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player;
  const z = g.zones.progress;
  let place = trBiomeName(g.biome.id, g.biome.name);
  if (z) place = trSiteName(g.zones.dungeonName ?? place);
  else {
    const site = g.world.sites.near(p.x, p.z);
    if (site && Math.hypot(site.x - p.x, site.z - p.z) < site.clear + 6) place = trSiteName(site.name);
  }
  const hr = HOURS.find((h) => g.hour < h[0]);
  const clock = z ? (z.cleared ? t('已通關', 'Cleared') : t(`剩餘 ${Math.max(0, z.total - z.killed)} 隻`, `${Math.max(0, z.total - z.killed)} remain`)) : (hr ? t(hr[1], hr[2]) : t('深夜', 'Night'));

  const quest = resolveQuestCompass(g);
  const R = 52;
  const C = 2 * Math.PI * R;
  const arcLen = quest ? quest.arcPct * C : 0;
  const arcRot = quest ? quest.angleDeg - 90 - (quest.arcPct * 360) / 2 : 0;
  const tipRad = quest ? (quest.angleDeg * Math.PI) / 180 : 0;
  const tipX = 50 + R * Math.sin(tipRad);
  const tipY = 50 - R * Math.cos(tipRad);
  const distM = quest ? Math.max(1, Math.round(quest.dist)) : 0;

  return (
    <section id="compass" aria-label={t('地圖與地點', 'Map and place')}>
      <button
        type="button"
        id="map-ring"
        title={quest ? t(`任務目標距離：${distM}m（點擊開啟世界地圖）`, `Quest target: ${distM}m (Open map)`) : LABELS.map()}
        aria-label={`${LABELS.map()}, ${bindingLabel('map')}`}
        onClick={(e) => { togglePanel('map'); if (e.detail) (e.currentTarget as HTMLElement).blur(); }}
      >
        {quest && (
          <svg class="quest-arc-svg" viewBox="-8 -8 116 116" aria-hidden="true">
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="#4a1109"
              stroke-width="9.4"
              stroke-linecap="round"
              stroke-dasharray={`${arcLen.toFixed(2)} ${C.toFixed(2)}`}
              transform={`rotate(${arcRot.toFixed(2)} 50 50)`}
            />
            <circle
              cx="50"
              cy="50"
              r={R}
              fill="none"
              stroke="#e52d22"
              stroke-width="6.2"
              stroke-linecap="round"
              stroke-dasharray={`${arcLen.toFixed(2)} ${C.toFixed(2)}`}
              transform={`rotate(${arcRot.toFixed(2)} 50 50)`}
            />
            <circle
              cx={tipX.toFixed(2)}
              cy={tipY.toFixed(2)}
              r="3.2"
              fill="#fff3d6"
              stroke="#8f140d"
              stroke-width="1.6"
            />
          </svg>
        )}
      </button>
      {quest && (
        <div class="plate small quest-dist" aria-label={t(`任務距離 ${distM} 公尺`, `Quest distance ${distM}m`)}>
          {quest.readyToTurnIn ? t(`🎯 回報 ${distM}m`, `🎯 Turn in ${distM}m`) : `🎯 ${distM}m`}
        </div>
      )}
      <div id="place" class="plate small"><span id="zone">{place}</span><span id="clock" class="dim">{clock}</span></div>
      <Tracker />
    </section>
  );
}

function Tracker() {
  ui.frame.value;
  lang.value;
  const g = getGame(), j = g.player.char.journey, z = g.zones.progress;
  const tw = z?.tower;
  if (tw) {
    const pctVal = Math.min(100, Math.round((tw.xp / tw.maxXp) * 100));
    const ms = tw.clearMs ?? Math.round(tw.elapsed * 1000);
    return (
      <section id="tracker" class="plate small tower-tracker" aria-label={t('高塔進度', 'Tower progress')}>
        <div class="tower-tr-head">
          <span class="label">{t(`🗼 高塔·地獄 ${tw.hellLevel}`, `🗼 Spire H${tw.hellLevel}`)}</span>
          <span class="tower-tr-time">⏱ {formatClearTime(ms)}</span>
        </div>
        <div class="tracker-tower-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pctVal}>
          <i style={{ transform: pct(pctVal / 100) }} />
        </div>
        <div class="tracker-text">
          {z.cleared
            ? t('🏆 層主已倒下！隨時可離開', '🏆 Guardian slain! Leave anytime')
            : tw.bossSpawned
              ? t(`🔥 層主降臨（地獄 ${tw.hellLevel + 10} 精英級）`, `🔥 Guardian spawned (Hell ${tw.hellLevel + 10})`)
              : t(`高塔經驗 ${pctVal}% / 100%`, `Tower XP ${pctVal}% / 100%`)}
        </div>
      </section>
    );
  }
  const lines: string[] = [];
  if (z) lines.push(z.cleared ? t('頭目已倒下，隨時可離開地城。', 'The boss is slain. Leave when ready.') : z.bossAlive ? t('尋找並擊敗地城頭目', 'Find and slay the dungeon boss') : t('清除地城怪物', 'Clear the halls'));
  if (j.bounty) lines.push(g.bounties.track(j.bounty));
  if (!lines.length) return null;
  const autoOn = g.autoQuest.enabled;
  return (
    <section id="tracker" class="plate small" aria-label="Objectives">
      <div class="label">{z ? t('地城', 'Dungeon') : t('賞金任務', 'Bounty')}</div>
      {lines.map((l) => <div class="tracker-text">{l}</div>)}
      {j.bounty && (
        <div class="tracker-auto-row">
          <button
            type="button"
            class={`tracker-auto-btn ${autoOn ? 'on' : ''}`}
            aria-pressed={autoOn}
            onClick={() => { g.autoQuest.toggle(); g.bus.emit('ui:click'); }}
          >
            {autoOn ? t('⏹ 停止全自動', '⏹ Stop Auto') : t('🤖 全自動', '🤖 Full-Auto')}
          </button>
          {autoOn && <span class="tracker-auto-state">{g.autoQuest.statusLabel()}</span>}
        </div>
      )}
    </section>
  );
}

function Log() {
  return (
    <section id="log" role="log" aria-live="polite" aria-label="Messages">
      {ui.log.value.map((l) => <p key={l.id} class={l.old ? 'old' : ''} dangerouslySetInnerHTML={{ __html: l.html }} />)}
    </section>
  );
}

function Toast() {
  const t = ui.toast.value;
  const [shown, setShown] = useState<number>(0);
  useEffect(() => {
    if (!t) return;
    setShown(t.id);
    const h = setTimeout(() => setShown(0), t.seconds * 1000);
    return () => clearTimeout(h);
  }, [t?.id]);
  return (
    <div id="toast" class={`plate ${t && shown === t.id ? 'show' : ''}`} role="status" aria-live="polite">
      {t && <><strong>{t.title}</strong>{t.sub && <span>{t.sub}</span>}</>}
    </div>
  );
}

function Prompt() {
  const p = ui.prompt.value;
  if (!p) return null;
  return (
    <section id="prompt" class="plate" aria-live="polite">
      <button type="button" class="key" onClick={() => getGame().zones.interact()}>{p.key}</button> {p.text}
    </section>
  );
}

function Slot(props: { cls: string; icon: string; keyLabel: string; title: string; onUse: () => void; cooldown?: number; cooldownLeft?: number; state?: string; count?: number; hidden?: boolean }) {
  const touched = useRef(-1e9);
  if (props.hidden) return null;
  const cdFrac = Math.max(0, Math.min(1, props.cooldown ?? 0));
  const cdPct = (cdFrac * 100).toFixed(1);
  const cdLeft = props.cooldownLeft ?? 0;
  const cdText = cdLeft >= 10 ? String(Math.ceil(cdLeft)) : cdLeft > 0.05 ? cdLeft.toFixed(1) : '';
  return (
    <button
      type="button" class={`slot ${props.cls} ${props.state ?? ''} ${cdFrac > 0.001 ? 'cooling' : ''}`} title={props.title}
      aria-label={`${props.title}, ${props.keyLabel}`}
      onPointerDown={(e) => { if (e.pointerType !== 'touch') return; touched.current = performance.now(); getGame().input.any = true; props.onUse(); }}
      onClick={(e) => { if (performance.now() - touched.current < 800) return; props.onUse(); if (e.detail) (e.currentTarget as HTMLElement).blur(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Icon svg={props.icon} />
      {cdFrac > 0.001 && (
        <span
          class="cool"
          style={{ background: `conic-gradient(rgba(54, 30, 14, 0.58) ${cdPct}%, transparent ${cdPct}%)` }}
        />
      )}
      {cdText && <span class="cd-num" aria-hidden="true">{cdText}</span>}
      <span class="key">{props.keyLabel}</span>
      {props.count !== undefined && <span class="count">{props.count}</span>}
    </button>
  );
}

function Hotbar() {
  ui.frame.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char;
  const act = g.touch ? g.controls.actTarget() : null;
  const talk = !!act && act.kind === 'npc';
  const fire = (i: number) => g.controls.useSlot(i);
  const resNm = lang.value === 'zh' ? (p.build.cls.resource.nameZh ?? p.build.cls.resource.name) : p.build.cls.resource.name;
  return (
    <section id="hotbar" aria-label="Skills and tonics">
      {Array.from({ length: BAR_SIZE }, (_, i) => {
        const s = g.skills.skillInSlot(i);
        if (g.touch && i === 0) return null;
        const cd = s ? g.skills.cooldown(s.def.id) : { frac: 0, left: 0 };
        const state = !s ? 'locked' : !g.skills.canAfford(s) ? 'dry' : '';
        const sNm = s ? (lang.value === 'zh' ? (s.def.nameZh ?? s.def.name) : s.def.name) : '';
        const gc = s ? g.skills.goldCostOf(s) : 0;
        const costParts: string[] = [];
        if (s?.params.cost) costParts.push(`${s.params.cost} ${resNm}`);
        if (gc > 0) costParts.push(`💰${gc}`);
        return <Slot cls={`s${g.touch ? i - 1 : i}${s?.granted ? ' unique-slot' : ''}`} icon={s ? skillIcon(s.def.icon, s.def.element) : glyph('star', '#e8e2d4')} keyLabel={bindingLabel(SLOTS[i])}
          title={s ? `${s.granted ? '★ ' : ''}${sNm}${costParts.length ? ` (${costParts.join(' · ')})` : ''}` : t(`空技能槽 ${i + 1}：按 K 從主／副職技能樹配置`, `Empty slot ${i + 1}: assign from Skill Tree (K)`)}
          onUse={() => (s ? fire(i) : togglePanel('skills'))} cooldown={cd.frac} cooldownLeft={cd.left} state={state} count={gc > 0 ? gc : undefined} />;
      })}
      <div class="sep" />
      <Slot cls="d0" icon={glyph('flask', '#c63e3a')} keyLabel={bindingLabel('potion')} title={t('喝藥水', 'Drink tonic')} onUse={() => g.playerSystem.drink()} count={c.potions} cooldown={p.potionCd / 1.2} cooldownLeft={p.potionCd} state={c.potions ? '' : 'empty'} />
      <Slot cls="d1" icon={ACT_ICONS.evade} keyLabel={bindingLabel('evade')} title={t('閃避翻滾', 'Evade')} onUse={() => g.skills.evade(p.intent.moveX, p.intent.moveZ)} cooldown={p.evadeCd / 4} cooldownLeft={p.evadeCd} />
      {g.touch && <ActButton talk={talk} idle={!act} />}
      {g.touch && <Slot cls="next" icon={ACT_ICONS.next} keyLabel="Tab" title={t('切換目標', 'Next target')} onUse={() => g.controls.cycleTarget()} />}
      {g.touch && (
        <button
          type="button"
          class={`slot auto-btn ${g.settings.autoSkill ? 'on' : ''}`}
          aria-pressed={g.settings.autoSkill}
          title={t('切換自動技能', 'Toggle Auto-Skill')}
          onClick={(e) => {
            updateSettings({ autoSkill: !g.settings.autoSkill });
            g.bus.emit('ui:click');
            if (e.detail) (e.currentTarget as HTMLElement).blur();
          }}
        >
          <span class="auto-txt">{g.settings.autoSkill ? t('自動\nON', 'AUTO\nON') : t('自動', 'AUTO')}</span>
        </button>
      )}
    </section>
  );
}

function ActButton({ talk, idle }: { talk: boolean; idle: boolean }) {
  ui.rev.value;
  const g = getGame();
  const s = g.skills.skillInSlot(0);
  return (
    <button type="button" class={`slot act ${talk ? 'talk' : idle ? 'idle' : ''}`} title={talk ? t('對話', 'Talk') : t('攻擊', 'Attack')} aria-label={talk ? 'Talk' : 'Attack'}
      onPointerDown={(e) => { g.input.acting = true; g.controls.act(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch {} }}
      onPointerUp={() => (g.input.acting = false)} onPointerCancel={() => (g.input.acting = false)} onLostPointerCapture={() => (g.input.acting = false)}
      onClick={(e) => { if (e.detail === 0) g.controls.act(); }}>
      <span class="ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: (s ? skillIcon(s.def.icon, s.def.element).replace('<svg ', '<svg class="i-attack" ') : ACT_ICONS.attack) + ACT_ICONS.talk }} />
    </button>
  );
}

function Menu() {
  ui.frame.value;
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char;
  const points = pointsEarned(c.level, c.bonusPoints) - pointsSpent(c.tree);
  const freeAttrs = attrPointsEarned(c.level) - attrPointsSpent(c.attrs);
  const items: [string, string, string, boolean][] = [
    ['character', LABELS.character(), bindingLabel('character'), freeAttrs > 0],
    ['inventory', LABELS.inventory(), bindingLabel('inventory'), c.bag.some((i) => i?.fresh)],
    ['skills', LABELS.skillTree(), bindingLabel('skills'), points > 0],
    ['journal', LABELS.journal(), bindingLabel('journal'), false],
    ['pet', LABELS.pet(), bindingLabel('pet'), false],
    ['menu', LABELS.menu(), 'Esc', false],
  ];
  return (
    <nav id="menu" aria-label="Menus">
      {items.map(([id, title, key, alert]) => (
        <button type="button" class={`${alert ? 'alert' : ''} ${isOpen(id as never) ? 'on' : ''}`} title={`${title} (${key})`} aria-label={`${title}, key ${key}${alert ? ', something new' : ''}`}
          onClick={(e) => { g.bus.emit('ui:toggle', id); if (e.detail) (e.currentTarget as HTMLElement).blur(); }}>
          <Icon svg={MENU_ICONS[id]} />
        </button>
      ))}
    </nav>
  );
}

function Threats() {
  const g = getGame();
  const [list] = useState<{ x: number; z: number; until: number }[]>([]);
  useEffect(() => g.bus.on('telegraph', (d) => {
    if (!g.settings.threatIndicators) return;
    list.push({ x: d.x, z: d.z, until: g.time + d.t + 0.2 });
    if (list.length > 12) list.shift();
  }), []);
  const W = g.renderer.size.cssW, H = g.renderer.size.cssH, cam = g.camera, p = g.player;
  const out: JSX.Element[] = [];
  for (let i = list.length - 1; i >= 0; i--) {
    const t = list[i];
    if (t.until < g.time) { list.splice(i, 1); continue; }
    if (Math.hypot(t.x - p.x, t.z - p.z) > 22) continue;
    const s = cam.project(t.x, g.world.surface(t.x, t.z), t.z);
    if (s && s.x > 0.04 && s.x < 0.96 && s.y > 0.06 && s.y < 0.94) continue;
    let dx: number, dy: number;
    if (s) { dx = (s.x - 0.5) * W; dy = (s.y - 0.5) * H; }
    else { const x = t.x - p.x, z = t.z - p.z, f = cam.fwd, fl = Math.hypot(f[0], f[2]) || 1; dx = x * cam.right[0] + z * cam.right[2]; dy = -(x * f[0] + z * f[2]) / fl; }
    const left = g.touch ? 40 : 370, right = W - (g.touch ? 40 : 230), top = 110, bottom = H - (g.touch ? 200 : 250);
    const cx = (left + right) / 2, cy = (top + bottom) / 2, hw = Math.max(20, (right - left) / 2), hh = Math.max(20, (bottom - top) / 2);
    const l = Math.hypot(dx, dy) || 1, k = Math.min(hw / Math.abs(dx / l || 1e-6), hh / Math.abs(dy / l || 1e-6));
    out.push(<div class="threat" style={{ transform: `translate(${(cx + dx / l * k).toFixed(0)}px, ${(cy + dy / l * k).toFixed(0)}px) translate(-50%, -50%) rotate(${Math.atan2(dy, dx).toFixed(2)}rad)` }} />);
  }
  return <div id="threats" aria-hidden="true">{out}</div>;
}

export function useCaptions(): void {
  useEffect(() => {
    const g = getGame();
    const side = (x: number, z: number) => {
      const p = g.player, cam = g.camera, dx = x - p.x, dz = z - p.z;
      const r = dx * cam.right[0] + dz * cam.right[2], f = -(dx * cam.fwd[0] + dz * cam.fwd[2]);
      return Math.abs(r) > Math.abs(f)
        ? (r > 0 ? t('右方', 'right') : t('左方', 'left'))
        : f > 0 ? t('前方', 'ahead') : t('後方', 'behind');
    };
    const say = (text: string) => { if (g.settings.captions) log(`<span class="caption">[${text}]</span>`); };
    const offs = [
      g.bus.on('monster:special', (m) => say(t(`${m.name} 正在蓄力（${side(m.x, m.z)}）`, `${m.name} gathers itself, ${side(m.x, m.z)}`))),
      g.bus.on('lowhealth', () => say(t('心跳加速：生命危急', 'Your heart pounds: health is low'))),
      g.bus.on('boss:spawn', (m) => say(t(`${m.name} 甦醒了`, `${m.name} stirs`))),
      g.bus.on('nightfall', () => say(t('夜幕低垂，荒野騷動', 'Night sounds rise'))),
      g.bus.on('item:legendary', () => say(t('清脆鈴聲響起：掉落了稀有傳說裝備！', 'A bell rings: something rare has fallen'))),
      g.bus.on('monster:alert', (m) => { if (m.elite) say(t(`${m.name} 發現了你（${side(m.x, m.z)}）`, `${m.name} has seen you, ${side(m.x, m.z)}`)); }),
    ];
    return () => offs.forEach((f) => f());
  }, []);
}

function Fps() {
  const g = getGame();
  if (!g.settings.showFps) return null;
  return <div id="fps" aria-hidden="true">{Math.round(g.fps)} fps · {Math.round(g.renderer.scale * 100)}%</div>;
}

export function Hud() {
  ui.frame.value;
  useCaptions();
  const upright = getGame().touch && innerHeight >= innerWidth;
  return (
    <>
      <div class="hud-col hud-left"><Status />{!upright && <Log />}</div>
      <div class="hud-col hud-center"><Target /><Toast /></div>
      <div class="hud-col hud-right"><Compass /><Fps /></div>
      {upright && <div class="hud-notes"><GuidePlate /><Log /><Prompt /></div>}
      <div class="hud-dock">{!upright && <GuidePlate />}{!upright && <Prompt />}<StatusTray /><div class="hud-row"><Hotbar /><Menu /></div></div>
      <Threats />
      <GuideArrow />
    </>
  );
}
