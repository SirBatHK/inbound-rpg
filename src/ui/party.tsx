import { useState } from 'preact/hooks';
import { Panel } from './components';
import { getGame, toast } from './store';
import { coopState } from '../net/coopClient';
import { cloudUser, signInWithGoogle } from '../cloud/firebase';
import { CLASSES } from '../game/content/classes';
import { lang, t } from '../i18n';

const QUICK_CHATS_ZH = ['👋 集合！', '🔥 開打頭目！', '💚 幫補血！', '🎉 掉傳說啦！'];
const QUICK_CHATS_EN = ['👋 Group up!', '🔥 Boss fight!', '💚 Need heal!', '🎉 Legendary drop!'];

const ROOM_SIZES = [4, 8, 20] as const;

export function PartyPanel() {
  lang.value;
  const coop = coopState.value;
  const user = cloudUser.value;
  const g = getGame();
  const [joinCode, setJoinCode] = useState(coop.pendingInvite ?? '');
  const [maxPlayers, setMaxPlayers] = useState<number>(8);
  const [chatText, setChatText] = useState('');
  const [copied, setCopied] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const inRoom = coop.status === 'connected' && !!coop.code;
  const isHost = inRoom && !!coop.myUid && coop.hostUid === coop.myUid;

  const copyInvite = async () => {
    const url = g.coop.inviteUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast(t('已複製邀請連結！', 'Invite link copied!'), t(`房間碼：${coop.code}`, `Room: ${coop.code}`), 2.2);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast(t('房間碼已就緒', 'Room code ready'), url, 3.2);
    }
  };

  const sendChatNow = (raw?: string) => {
    const msg = (raw ?? chatText).trim();
    if (!msg) return;
    g.coop.sendChat(msg);
    if (!raw) setChatText('');
  };

  const classLabel = (classId: string) => {
    const cls = CLASSES[classId as keyof typeof CLASSES];
    if (!cls) return classId;
    return lang.value === 'zh' ? (cls.nameZh ?? cls.name) : cls.name;
  };

  return (
    <Panel id="party" title={t('多人派對房間', 'Party Room')} side="left">
      <div class="party-panel">
        {!user && (
          <div class="party-notice">
            <p>{t('連線組隊與雲端存檔需要 Google 帳號登入（單機訪客仍可照常遊玩）。', 'Co-op multiplayer & cloud saves use Google Sign-In (offline solo play stays available anytime).')}</p>
            <button
              type="button"
              class="btn primary"
              disabled={signingIn}
              onClick={async () => {
                setSigningIn(true);
                try { await signInWithGoogle(); } finally { setSigningIn(false); }
              }}
            >
              {signingIn ? t('登入中…', 'Signing in…') : t('使用 Google 登入', 'Sign in with Google')}
            </button>
          </div>
        )}

        {coop.error && (
          <div class="party-error" role="alert">
            {coop.error}
          </div>
        )}

        {!inRoom ? (
          <>
            {coop.pendingInvite && (
              <div class="party-invite-card">
                <div>
                  <strong>{t(`收到好友房間邀請：${coop.pendingInvite}`, `Party Invite: ${coop.pendingInvite}`)}</strong>
                  <p class="dim">{t('點擊下方按鈕立即加入並傳送到隊友身邊', 'Join now and teleport straight to your friends')}</p>
                </div>
                <button
                  type="button"
                  class="btn primary"
                  disabled={coop.status === 'connecting'}
                  onClick={() => void g.coop.joinRoom(coop.pendingInvite!)}
                >
                  {coop.status === 'connecting' ? t('連線中…', 'Joining…') : t('立即加入', 'Join Now')}
                </button>
              </div>
            )}

            <div class="party-card">
              <h3>{t('建立新房間', 'Create Party Room')}</h3>
              <p class="dim">{t('由房主主導怪物同步，全隊共享經驗值與個人獨立掉落（不會搶裝！）。', 'Host syncs monsters while everyone shares XP and gets personal instanced loot.')}</p>
              <div class="party-size-row" role="radiogroup" aria-label={t('房間人數上限', 'Room capacity')}>
                <span>{t('人數上限：', 'Max players:')}</span>
                {ROOM_SIZES.map((n) => (
                  <button
                    key={n}
                    type="button"
                    class={`btn sm ${maxPlayers === n ? 'primary' : ''}`}
                    aria-pressed={maxPlayers === n}
                    onClick={() => setMaxPlayers(n)}
                  >
                    {t(`${n} 人`, `${n}P`)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                class="btn primary full"
                disabled={coop.status === 'connecting'}
                onClick={() => void g.coop.createRoom(maxPlayers)}
              >
                {coop.status === 'connecting' ? t('建立連線中…', 'Connecting…') : t('🚀 建立派對房間', '🚀 Create Room')}
              </button>
            </div>

            <div class="party-card">
              <h3>{t('輸入房間碼加入', 'Join by Room Code')}</h3>
              <div class="party-join-row">
                <input
                  type="text"
                  maxLength={6}
                  value={joinCode}
                  placeholder={t('例如：AB3K', 'e.g. AB3K')}
                  aria-label={t('房間碼', 'Room code')}
                  onInput={(e) => setJoinCode((e.currentTarget as HTMLInputElement).value.toUpperCase())}
                  onKeyDown={(e) => { if (e.key === 'Enter') void g.coop.joinRoom(joinCode); }}
                />
                <button
                  type="button"
                  class="btn primary"
                  disabled={coop.status === 'connecting' || joinCode.trim().length < 4}
                  onClick={() => void g.coop.joinRoom(joinCode)}
                >
                  {t('加入', 'Join')}
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div class="party-room-head">
              <div>
                <div class="party-code-row">
                  <span class="party-code-badge">{coop.code}</span>
                  <span class="party-count">{t(`${coop.players.length} / ${coop.maxPlayers} 人`, `${coop.players.length} / ${coop.maxPlayers}`)}</span>
                  {isHost && <span class="party-host-tag">👑 {t('房主', 'Host')}</span>}
                </div>
                <p class="dim">{t('將邀請連結傳給朋友，打開即可同圖組隊！', 'Share the invite link so friends can join your world!')}</p>
              </div>
              <div class="party-head-btns">
                <button type="button" class="btn primary sm" onClick={() => void copyInvite()}>
                  {copied ? t('✓ 已複製', '✓ Copied') : t('🔗 複製邀請連結', '🔗 Copy Invite')}
                </button>
                <button type="button" class="btn sm" onClick={() => g.coop.leaveRoom()}>
                  {t('離開房間', 'Leave')}
                </button>
              </div>
            </div>

            {coop.tradeInvite && (
              <div class="party-invite-card">
                <div>
                  <strong>{t(`🤝 ${coop.tradeInvite.fromName} 邀請你交換裝備`, `🤝 Trade invite from ${coop.tradeInvite.fromName}`)}</strong>
                  <p class="dim">{t('雙方都在村鎮安全區時即可開啟交換欄！', 'Both players must be in a town safe zone.')}</p>
                </div>
                <div class="pair">
                  <button type="button" class="btn primary sm" onClick={() => g.coop.acceptTrade(coop.tradeInvite!.tradeId)}>
                    {t('✅ 接受交換', '✅ Accept')}
                  </button>
                  <button type="button" class="btn sm" onClick={() => g.coop.declineTrade(coop.tradeInvite!.tradeId)}>
                    {t('婉拒', 'Decline')}
                  </button>
                </div>
              </div>
            )}

            <div class="party-section">
              <h3>{t('派對成員', 'Party Roster')}</h3>
              <ul class="party-roster">
                {coop.players.map((pl) => {
                  const isMe = pl.uid === coop.myUid;
                  const host = pl.uid === coop.hostUid;
                  const hpPct = Math.max(0, Math.min(100, Math.round((pl.hp / Math.max(1, pl.maxHp)) * 100)));
                  const inTown = isMe ? g.player.safe : !!pl.safe;
                  const canTrade = !isMe && g.player.safe && !!pl.safe;
                  return (
                    <li key={pl.uid} class={`party-member ${isMe ? 'me' : ''}`}>
                      <div class="pm-top">
                        <span class="pm-name">
                          {host ? '👑 ' : ''}{pl.name}{isMe ? t(' (你)', ' (You)') : ''}
                          {' '}
                          <small class="dim">{inTown ? t('🏘 城鎮', '🏘 Town') : t('🌲 野外', '🌲 Wild')}</small>
                        </span>
                        <span class="pm-meta dim">Lv.{pl.level} · {classLabel(pl.classId)}</span>
                      </div>
                      <div class="pm-bottom">
                        <div class="pm-hp" aria-label={`HP ${hpPct}%`}>
                          <i style={{ width: `${hpPct}%` }} />
                        </div>
                        {!isMe && (
                          <div class="pm-actions">
                            <button
                              type="button"
                              class={`btn xs ${canTrade ? 'primary' : ''}`}
                              disabled={!canTrade}
                              title={canTrade ? t('在村鎮安全區交換背包裝備', 'Trade backpack equipment in town') : t('需雙方皆在村鎮安全區域才可交換裝備', 'Both players must be in a town safe zone to trade')}
                              onClick={() => g.coop.requestTrade(pl.uid)}
                            >
                              {t('🤝 交換', '🤝 Trade')}
                            </button>
                            <button type="button" class="btn xs" onClick={() => g.coop.teleportTo(pl.uid)}>
                              {t('傳送', 'Teleport')}
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div class="party-section">
              <h3>{t('派對聊天', 'Party Chat')}</h3>
              <div class="party-quick">
                {(lang.value === 'zh' ? QUICK_CHATS_ZH : QUICK_CHATS_EN).map((q) => (
                  <button key={q} type="button" class="btn xs" onClick={() => sendChatNow(q)}>{q}</button>
                ))}
              </div>
              <div class="party-chat-log" role="log" aria-live="polite">
                {coop.chat.length === 0 ? (
                  <p class="dim">{t('還沒有訊息，發一句跟隊友打招呼吧！', 'No messages yet—say hi to your party!')}</p>
                ) : (
                  coop.chat.slice(-18).map((m) => (
                    <div key={m.id} class="party-chat-line">
                      <strong>{m.fromName}：</strong><span>{m.text}</span>
                    </div>
                  ))
                )}
              </div>
              <div class="party-chat-input">
                <input
                  type="text"
                  maxLength={120}
                  value={chatText}
                  placeholder={t('輸入訊息…', 'Type a message…')}
                  onInput={(e) => setChatText((e.currentTarget as HTMLInputElement).value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') sendChatNow(); }}
                />
                <button type="button" class="btn sm primary" onClick={() => sendChatNow()}>
                  {t('送出', 'Send')}
                </button>
              </div>
            </div>
          </>
        )}

        <div class="party-voice-box">
          <span>🎤 {t('語音派對房（Phase 2 預留）', 'Voice Party Room (Phase 2 Ready)')}</span>
          <small class="dim">{t('架構已預留 20 人房位與 AOI 頻寬優化，下一階段即可無縫接入 SFU 語音聊天。', 'Built for up to 20 players with AOI filtering, ready to plug in LiveKit SFU voice next.')}</small>
        </div>
      </div>
    </Panel>
  );
}
