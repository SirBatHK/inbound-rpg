import { signal } from '@preact/signals';
import type { Game } from '../game/game';
import type { Element, Monster, Pencils, RemotePlayer, StatusId } from '../game/types';
import { baseEntity } from '../game/entities';
import { HAIRS, TUNICS, pencilOf, type Look } from '../game/content/looks';
import { CLASSES } from '../game/content/classes';
import { MONSTERS } from '../game/content/monsters';
import { ELEMENT_COLOR } from '../game/fx';
import { damp, dampAngle } from '../core/math.js';
import { getAuthIdToken, signInWithGoogle } from '../cloud/firebase';
import {
  DEFAULT_ROOM_CAPACITY,
  TRADE_MAX_SLOTS,
  sanitizeRoomCode,
  type AppliedStatusNet,
  type ClientMsg,
  type PlayerJoinInfo,
  type RemotePlayerState,
  type ServerMsg,
  type SyncedMonster,
  type TradeOfferEntry,
  type TradeSessionState,
} from './protocol';
import { closePanel, isOpen, log, openPanel, toast, ui } from '../ui/store';
import { t } from '../i18n';

function remoteColors(classId: RemotePlayerState['classId'], look?: Look): Pencils {
  const cls = CLASSES[classId] ?? CLASSES.swordsman;
  return [
    look && TUNICS[look.tunic] ? pencilOf(TUNICS[look.tunic]) : [...cls.pencils[0]],
    [...cls.pencils[1]],
    look && HAIRS[look.hair] ? pencilOf(HAIRS[look.hair]) : [...cls.pencils[2]],
  ];
}

export interface ChatEntry {
  id: number;
  fromUid: string;
  fromName: string;
  text: string;
  ts: number;
}

export interface TradeInvite {
  tradeId: string;
  fromUid: string;
  fromName: string;
}

export interface CoopUiState {
  status: 'offline' | 'connecting' | 'connected' | 'error';
  code: string | null;
  hostUid: string | null;
  myUid: string | null;
  maxPlayers: number;
  players: RemotePlayerState[];
  chat: ChatEntry[];
  error: string | null;
  pendingInvite: string | null;
  tradeInvite: TradeInvite | null;
  trade: TradeSessionState | null;
}

function readInitialInvite(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('room');
  if (!raw) return null;
  const clean = sanitizeRoomCode(raw);
  return clean.length >= 4 ? clean : null;
}

export const coopState = signal<CoopUiState>({
  status: 'offline',
  code: null,
  hostUid: null,
  myUid: null,
  maxPlayers: DEFAULT_ROOM_CAPACITY,
  players: [],
  chat: [],
  error: null,
  pendingInvite: readInitialInvite(),
  tradeInvite: null,
  trade: null,
});

function setCoop(patch: Partial<CoopUiState>): void {
  coopState.value = { ...coopState.value, ...patch };
}

function wsUrl(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

export class CoopSystem {
  private readonly game: Game;
  private ws: WebSocket | null = null;
  private pendingAction: (() => void) | null = null;
  private readonly remoteEnts = new Map<string, RemotePlayer>();
  private readonly remoteMobs = new Map<string, { m: Monster; tx: number; tz: number; tyaw: number; seenAt: number }>();
  private stateTimer = 0;
  private mobSnapTimer = 0;
  private chatSeq = 0;

  constructor(game: Game) {
    this.game = game;
  }

  get inRoom(): boolean {
    return coopState.value.status === 'connected' && !!coopState.value.code;
  }

  get inTrade(): boolean {
    return !!coopState.value.trade;
  }

  get isHost(): boolean {
    const s = coopState.value;
    return this.inRoom && !!s.myUid && s.hostUid === s.myUid;
  }

  get isGuestInRoom(): boolean {
    return this.inRoom && !this.isHost;
  }

  get partySize(): number {
    return this.inRoom ? Math.max(1, coopState.value.players.length) : 1;
  }

  get currentZone(): string {
    const g = this.game;
    return g.world === g.overworld ? 'overworld' : `dungeon:${g.zones.dungeonName ?? 'd'}`;
  }

  reset(): void {
    // Re-attach remote player entities if we're staying in a room across character reload
    this.remoteEnts.clear();
    this.remoteMobs.clear();
    if (this.inRoom) {
      for (const p of coopState.value.players) {
        if (p.uid !== coopState.value.myUid) this.upsertRemotePlayer(p);
      }
    }
  }

  private buildJoinInfo(): PlayerJoinInfo {
    const g = this.game, p = g.player, c = p.char;
    return {
      heroId: c.id,
      name: c.name,
      classId: c.classId,
      level: c.level,
      look: c.look ?? { tunic: 0, hair: 0 },
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      barrier: Math.ceil(p.barrier),
      zone: this.currentZone,
      safe: p.safe,
      weaponBase: c.equipment.mainhand?.base,
      offhandBase: c.equipment.offhand?.base,
    };
  }

  private send(msg: ClientMsg): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private async ensureConnected(onAuthed: () => void): Promise<boolean> {
    let token = await getAuthIdToken();
    if (!token) {
      const user = await signInWithGoogle();
      if (!user) {
        setCoop({ error: t('請先使用 Google 登入再連線組隊。', 'Please sign in with Google to join Co-op.') });
        return false;
      }
      token = await getAuthIdToken();
    }
    if (!token) {
      setCoop({ error: t('無法取得登入驗證權杖，請重新登入。', 'Could not obtain sign-in token.') });
      return false;
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN && coopState.value.myUid) {
      onAuthed();
      return true;
    }

    this.closeSocket(false);
    this.pendingAction = onAuthed;
    setCoop({ status: 'connecting', error: null });

    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const done = (ok: boolean) => { if (!settled) { settled = true; resolve(ok); } };
      try {
        const ws = new WebSocket(wsUrl());
        this.ws = ws;
        ws.addEventListener('open', () => {
          this.send({ t: 'auth', token: token! });
        });
        ws.addEventListener('message', (ev) => {
          let msg: ServerMsg;
          try { msg = JSON.parse(String(ev.data)) as ServerMsg; } catch { return; }
          if (msg.t === 'authed') done(true);
          if (msg.t === 'error' && msg.code === 'UNAUTHENTICATED') done(false);
          this.onServerMsg(msg);
        });
        ws.addEventListener('error', () => {
          setCoop({ status: 'error', error: t('連線失敗（請確認正在使用 Cloud Run 線上網址而非靜態預覽）。', 'Connection failed (multiplayer requires the live Cloud Run server).') });
          done(false);
        });
        ws.addEventListener('close', () => {
          if (this.ws === ws) {
            const wasInRoom = !!coopState.value.code;
            this.ws = null;
            this.clearRemoteEntities();
            setCoop({
              status: 'offline',
              code: null,
              hostUid: null,
              players: [],
              trade: null,
              tradeInvite: null,
              error: wasInRoom ? t('已與派對房間斷開連線。', 'Disconnected from party room.') : coopState.value.error,
            });
            if (isOpen('trade')) closePanel('trade');
          }
          done(false);
        });
      } catch {
        setCoop({ status: 'error', error: t('瀏覽器無法建立 WebSocket 連線。', 'Could not open WebSocket connection.') });
        done(false);
      }
    });
  }

  async createRoom(maxPlayers = DEFAULT_ROOM_CAPACITY): Promise<void> {
    await this.ensureConnected(() => {
      this.send({
        t: 'create_room',
        hero: this.buildJoinInfo(),
        worldSeed: this.game.seed,
        maxPlayers,
      });
    });
  }

  async joinRoom(rawCode: string): Promise<void> {
    const code = sanitizeRoomCode(rawCode);
    if (code.length < 4) {
      setCoop({ error: t('請輸入 4 位房間碼。', 'Please enter a 4-character room code.') });
      return;
    }
    await this.ensureConnected(() => {
      this.send({ t: 'join_room', code, hero: this.buildJoinInfo() });
    });
  }

  leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send({ t: 'leave_room' });
    }
    this.clearRemoteEntities();
    setCoop({ status: 'offline', code: null, hostUid: null, players: [], error: null, pendingInvite: null, trade: null, tradeInvite: null });
    if (isOpen('trade')) closePanel('trade');
    this.closeSocket(true);
  }

  private closeSocket(clearState: boolean): void {
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try { ws.close(); } catch {}
    }
    if (clearState) {
      this.clearRemoteEntities();
    }
  }

  private clearRemoteEntities(): void {
    for (const rp of this.remoteEnts.values()) rp.gone = true;
    this.remoteEnts.clear();
    for (const rm of this.remoteMobs.values()) rm.m.gone = true;
    this.remoteMobs.clear();
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 120);
    if (!clean || !this.inRoom) return;
    this.send({ t: 'chat', text: clean });
  }

  sendFx(kind: 'cast' | 'hit' | 'heal' | 'buff', opts: { skillId?: string; element?: Element; x: number; y: number; z: number; radius?: number; tx?: number; tz?: number }): void {
    if (!this.inRoom) return;
    this.send({ t: 'fx', kind, ...opts });
  }

  sendPartySupport(opts: { kind: 'heal' | 'buff'; amount?: number; status?: StatusId; dur?: number; potency?: number; x: number; z: number; radius: number }): void {
    if (!this.inRoom) return;
    this.send({ t: 'party_support', ...opts, zone: this.currentZone });
  }

  sendMobDamage(m: Monster, amount: number, crit: boolean, element: Element, statuses?: AppliedStatusNet[]): void {
    if (!this.isGuestInRoom || !m.netId) return;
    this.send({ t: 'mob_dmg', netId: m.netId, amount: Math.round(amount), crit, element, statuses });
  }

  sendMobKill(m: Monster, xp: number): void {
    if (!this.isHost || !m.netId) return;
    this.send({
      t: 'mob_kill',
      netId: m.netId,
      defId: m.defId,
      level: m.level,
      rank: m.rank,
      x: m.x,
      z: m.z,
      xp,
      zone: this.currentZone,
    });
  }

  teleportTo(uid: string): boolean {
    const g = this.game, p = g.player;
    const target = coopState.value.players.find((pl) => pl.uid === uid);
    if (!target || target.uid === coopState.value.myUid) return false;
    if (g.world !== g.overworld) g.zones.leave(true);
    p.x = target.x + 1.8;
    p.z = target.z + 1.8;
    p.y = g.world.surface(p.x, p.z);
    p.moveTo = null;
    p.target = null;
    p.pursue = false;
    g.camera.target = [p.x, p.y + 1, p.z];
    g.fillWorld();
    g.fx.spawn('ring', p.x, p.y + 0.3, p.z, { size: 1.8, life: 0.45, color: ELEMENT_COLOR.holy });
    log(t(`✨ 已傳送到隊友「${target.name}」身邊！`, `✨ Teleported to teammate ${target.name}!`));
    return true;
  }

  inviteUrl(): string | null {
    const code = coopState.value.code;
    if (!code || typeof window === 'undefined') return null;
    const u = new URL(window.location.href);
    u.searchParams.set('room', code);
    return u.toString();
  }

  freeBagSlots(): number {
    return this.game.player.char.bag.filter((x) => !x).length;
  }

  requestTrade(targetUid: string): boolean {
    const g = this.game, p = g.player;
    if (!this.inRoom) return false;
    if (!p.safe) {
      toast(t('無法交換裝備', 'Cannot Trade'), t('請先返回村鎮安全區域再發起交換。', 'Return to a town safe zone to trade items.'), 3);
      g.bus.emit('deny');
      return false;
    }
    const target = coopState.value.players.find((pl) => pl.uid === targetUid);
    if (!target || target.uid === coopState.value.myUid) return false;
    if (!target.safe) {
      toast(t('對方不在安全區', 'Partner Not in Town'), t(`需等「${target.name}」回到村鎮安全區才可交換裝備。`, `${target.name} must also be in a town safe zone to trade.`), 3);
      g.bus.emit('deny');
      return false;
    }
    this.send({ t: 'trade_request', targetUid, freeBagSlots: this.freeBagSlots() });
    toast(t('已發送交換邀請', 'Trade Invite Sent'), t(`等待「${target.name}」接受村鎮裝備交換…`, `Waiting for ${target.name} to accept…`), 2.6);
    return true;
  }

  acceptTrade(tradeId: string): void {
    const g = this.game;
    if (!g.player.safe) {
      toast(t('無法接受交易', 'Cannot Accept'), t('請先返回村鎮安全區再接受交換。', 'Return to a town safe zone first.'), 3);
      g.bus.emit('deny');
      return;
    }
    setCoop({ tradeInvite: null });
    this.send({ t: 'trade_accept', tradeId, freeBagSlots: this.freeBagSlots() });
  }

  declineTrade(tradeId: string): void {
    setCoop({ tradeInvite: null });
    this.send({ t: 'trade_decline', tradeId });
  }

  updateTradeOffer(bagIndices: number[]): void {
    const tr = coopState.value.trade;
    if (!tr || !this.inRoom) return;
    const bag = this.game.player.char.bag;
    const seen = new Set<number>();
    const items: TradeOfferEntry[] = [];
    for (const idx of bagIndices) {
      if (seen.has(idx) || idx < 0 || idx >= bag.length) continue;
      const item = bag[idx];
      if (!item) continue;
      seen.add(idx);
      items.push({ bagIndex: idx, item });
      if (items.length >= TRADE_MAX_SLOTS) break;
    }
    this.send({ t: 'trade_offer', tradeId: tr.id, items, freeBagSlots: this.freeBagSlots() });
  }

  setTradeConfirmed(confirmed: boolean): void {
    const tr = coopState.value.trade;
    if (!tr || !this.inRoom) return;
    this.send({ t: 'trade_confirm', tradeId: tr.id, confirmed, freeBagSlots: this.freeBagSlots() });
  }

  cancelTrade(): void {
    const tr = coopState.value.trade;
    if (tr) this.send({ t: 'trade_cancel', tradeId: tr.id });
    setCoop({ trade: null });
    if (isOpen('trade')) closePanel('trade');
  }

  private onServerMsg(msg: ServerMsg): void {
    const g = this.game;
    switch (msg.t) {
      case 'authed':
        setCoop({ myUid: msg.uid, error: null });
        if (this.pendingAction) {
          const fn = this.pendingAction;
          this.pendingAction = null;
          fn();
        }
        break;
      case 'room_joined': {
        this.clearRemoteEntities();
        // Clear pending invite query param once joined
        if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('room')) {
          const u = new URL(window.location.href);
          u.searchParams.delete('room');
          history.replaceState(null, '', u.pathname + u.search + u.hash);
        }
        setCoop({
          status: 'connected',
          code: msg.code,
          hostUid: msg.hostUid,
          maxPlayers: msg.maxPlayers,
          players: msg.players,
          error: null,
          pendingInvite: null,
        });
        for (const pl of msg.players) {
          if (pl.uid !== coopState.value.myUid) this.upsertRemotePlayer(pl);
        }
        // If joining as guest, clear local overworld wild monsters so we sync with Host's monsters
        if (msg.hostUid !== coopState.value.myUid) {
          for (const m of g.monsters) if (!m.practice) m.gone = true;
          g.monsters = g.monsters.filter((m) => !m.gone);
        }
        toast(
          t(`已進入派對房 ${msg.code}`, `Joined Party Room ${msg.code}`),
          msg.hostUid === coopState.value.myUid
            ? t('你是房主！複製邀請連結給朋友即可一起玩。', 'You are Host! Copy the invite link for friends.')
            : t(`已與 ${msg.players.length} 名隊友連線，可一鍵傳送集合！`, `Connected with ${msg.players.length} hero(es).`),
          3.2,
        );
        ui.rev.value++;
        break;
      }
      case 'room_roster': {
        const prevCount = coopState.value.players.length;
        const wasHost = this.isHost;
        setCoop({ hostUid: msg.hostUid, players: msg.players });
        const aliveUids = new Set(msg.players.map((p) => p.uid));
        for (const [uid, rp] of this.remoteEnts) {
          if (!aliveUids.has(uid)) { rp.gone = true; this.remoteEnts.delete(uid); }
        }
        for (const pl of msg.players) {
          if (pl.uid !== coopState.value.myUid) this.upsertRemotePlayer(pl);
        }
        if (msg.players.length > prevCount) {
          log(t(`🎉 新隊友加入派對房！（目前 ${msg.players.length} 人）`, `🎉 A teammate joined the party! (${msg.players.length} online)`));
        } else if (msg.players.length < prevCount) {
          log(t(`隊友離開了派對房（目前 ${msg.players.length} 人）`, `A teammate left the party (${msg.players.length} online).`));
        }
        if (!wasHost && msg.hostUid === coopState.value.myUid) {
          // Promoted to host: take ownership of all synced monsters
          for (const entry of this.remoteMobs.values()) entry.m.remoteSynced = false;
          this.remoteMobs.clear();
          log(t('👑 原房主離線，你已自動接任新房主！', '👑 Previous host left — you are now the room Host!'));
        }
        ui.rev.value++;
        break;
      }
      case 'room_state': {
        const byUid = new Map(coopState.value.players.map((p) => [p.uid, p]));
        for (const pl of msg.players) {
          byUid.set(pl.uid, pl);
          if (pl.uid !== coopState.value.myUid) this.upsertRemotePlayer(pl);
        }
        setCoop({ players: [...byUid.values()] });
        break;
      }
      case 'fx': {
        const col = msg.element ? ELEMENT_COLOR[msg.element] : ELEMENT_COLOR.holy;
        if (msg.kind === 'cast' || msg.kind === 'buff') {
          g.fx.spawn('ring', msg.x, msg.y + 0.3, msg.z, { size: Math.min(5, msg.radius ?? 1.8), life: 0.35, color: col });
        } else if (msg.kind === 'heal') {
          g.fx.spawn('ring', msg.x, msg.y + 0.3, msg.z, { size: 2.2, life: 0.45, color: [0.46, 0.78, 0.42] });
        } else if (msg.kind === 'hit') {
          g.fx.spawn('burst', msg.x, msg.y + 0.6, msg.z, { size: 1.1, life: 0.3, color: col });
        }
        break;
      }
      case 'mob_snap': {
        if (this.isHost || msg.zone !== this.currentZone) return;
        const now = g.time;
        for (const sm of msg.mobs) {
          let rec = this.remoteMobs.get(sm.netId);
          if (!rec || rec.m.gone) {
            if (sm.dead) continue;
            const m = g.spawner.spawnMonster(sm.defId, sm.x, sm.z, sm.level, {
              rank: sm.rank,
              affixes: sm.affixes,
              name: sm.name,
            });
            m.netId = sm.netId;
            m.remoteSynced = true;
            m.maxHp = sm.maxHp;
            m.hp = sm.hp;
            rec = { m, tx: sm.x, tz: sm.z, tyaw: sm.yaw, seenAt: now };
            this.remoteMobs.set(sm.netId, rec);
          } else {
            rec.tx = sm.x;
            rec.tz = sm.z;
            rec.tyaw = sm.yaw;
            rec.seenAt = now;
            rec.m.maxHp = sm.maxHp;
            rec.m.hp = sm.hp;
            rec.m.move = sm.move;
            rec.m.action = sm.action;
            if (sm.dead && !rec.m.dead) {
              rec.m.dead = true;
              rec.m.deathT = 0;
            }
          }
        }
        break;
      }
      case 'mob_dmg': {
        if (!this.isHost) return;
        const m = g.monsters.find((x) => !x.dead && !x.gone && x.netId === msg.netId);
        if (!m) return;
        g.combat.applyRemoteDamage(m, msg.amount, !!msg.crit, msg.element ?? 'physical', msg.statuses);
        break;
      }
      case 'mob_kill': {
        if (this.isHost) return;
        const rec = this.remoteMobs.get(msg.netId);
        if (rec) {
          rec.m.dead = true;
          rec.m.deathT = 0;
          this.remoteMobs.delete(msg.netId);
        }
        if (msg.zone !== this.currentZone) return;
        const p = g.player;
        if (Math.hypot(msg.x - p.x, msg.z - p.z) <= 48) {
          g.combat.grantXp(msg.xp);
          const def = MONSTERS[msg.defId] ?? MONSTERS.sproutling;
          g.loot.dropFromCoords(def, msg.level, msg.rank, msg.x, msg.z);
        }
        break;
      }
      case 'party_support': {
        if (msg.zone !== this.currentZone) return;
        const p = g.player;
        if (p.dead) return;
        if (Math.hypot(msg.x - p.x, msg.z - p.z) > Math.max(8, msg.radius + 4)) return;
        if (msg.kind === 'heal' && msg.amount && msg.amount > 0) {
          g.combat.healHero(msg.amount, true);
          g.fx.spawn('ring', p.x, p.y + 0.3, p.z, { size: 1.8, life: 0.4, color: [0.46, 0.78, 0.42] });
          log(t(`💚 隊友「${msg.fromName}」為你回復了 ${Math.round(msg.amount)} 點生命！`, `💚 ${msg.fromName} healed you for ${Math.round(msg.amount)} HP!`));
        } else if (msg.kind === 'buff' && msg.status) {
          g.status.apply(p, msg.status, msg.dur ?? 6, msg.potency ?? 0.2);
          g.fx.spawn('ring', p.x, p.y + 0.3, p.z, { size: 1.8, life: 0.4, color: ELEMENT_COLOR.holy });
          log(t(`✨ 獲得隊友「${msg.fromName}」的增益祝福！`, `✨ Received party buff from ${msg.fromName}!`));
        }
        break;
      }
      case 'trade_invite': {
        setCoop({ tradeInvite: { tradeId: msg.tradeId, fromUid: msg.fromUid, fromName: msg.fromName } });
        toast(
          t(`🤝 ${msg.fromName} 邀請你交換裝備`, `🤝 Trade invite from ${msg.fromName}`),
          t('點擊底部「🤝 交易邀請」或開啟派對面板即可接受。', 'Tap the Trade Invite pill or open Party panel to accept.'),
          5,
        );
        log(t(`🤝 隊友 <em>${msg.fromName}</em> 向你發起裝備交換邀請！`, `🤝 Teammate <em>${msg.fromName}</em> invited you to trade!`));
        ui.rev.value++;
        break;
      }
      case 'trade_state': {
        setCoop({ trade: msg.session, tradeInvite: null, error: null });
        if (!isOpen('trade')) openPanel('trade');
        ui.rev.value++;
        break;
      }
      case 'trade_commit': {
        const c = g.player.char;
        for (const idx of msg.giveBagIndices) {
          if (idx >= 0 && idx < c.bag.length) c.bag[idx] = null;
        }
        for (const rawItem of msg.receiveItems) {
          const clone = { ...rawItem, uid: g.rng.uid('i'), fresh: true, junk: false };
          const free = c.bag.findIndex((x) => !x);
          if (free >= 0) c.bag[free] = clone;
        }
        setCoop({ trade: null, tradeInvite: null });
        if (isOpen('trade')) closePanel('trade');
        g.bus.emit('inventory:changed');
        g.bus.emit('trade', { made: 'party_trade' });
        g.save();
        toast(
          t('🤝 裝備交換完成！', '🤝 Trade Completed!'),
          t(
            `已與「${msg.partnerName}」交換：送出 ${msg.giveBagIndices.length} 件、收到 ${msg.receiveItems.length} 件裝備。`,
            `Traded with ${msg.partnerName}: gave ${msg.giveBagIndices.length}, received ${msg.receiveItems.length}.`,
          ),
          3.8,
        );
        log(t(`🤝 已與 <em>${msg.partnerName}</em> 完成裝備交換（送出 ${msg.giveBagIndices.length} 件、獲得 ${msg.receiveItems.length} 件）！`, `🤝 Completed item trade with <em>${msg.partnerName}</em>.`));
        ui.rev.value++;
        break;
      }
      case 'trade_closed': {
        setCoop({ trade: null, tradeInvite: null });
        if (isOpen('trade')) closePanel('trade');
        if (msg.message) {
          toast(t('裝備交換已結束', 'Trade Closed'), msg.message, 3);
          log(`🤝 ${msg.message}`);
        }
        ui.rev.value++;
        break;
      }
      case 'chat': {
        const entry: ChatEntry = { id: ++this.chatSeq, fromUid: msg.fromUid, fromName: msg.fromName, text: msg.text, ts: msg.ts };
        setCoop({ chat: [...coopState.value.chat.slice(-24), entry] });
        log(`💬 <em>${msg.fromName}</em>：${msg.text}`);
        break;
      }
      case 'error':
        setCoop({ error: msg.message });
        toast(t('連線提示', 'Party Room'), msg.message, 3.2);
        break;
    }
  }

  private upsertRemotePlayer(pl: RemotePlayerState): void {
    const g = this.game;
    let rp = this.remoteEnts.get(pl.uid);
    const sameZone = pl.zone === this.currentZone;
    const cls = CLASSES[pl.classId] ?? CLASSES.swordsman;
    const cols = remoteColors(pl.classId, pl.look);
    if (!rp || rp.gone) {
      rp = g.entities.add<RemotePlayer>({
        ...baseEntity('remote', cls.archetype ?? 'humanoid'),
        kind: 'remote',
        uid: pl.uid,
        name: pl.name,
        classId: pl.classId,
        level: pl.level,
        x: pl.x,
        y: sameZone ? g.world.surface(pl.x, pl.z) : pl.y,
        z: pl.z,
        yaw: pl.yaw,
        tx: pl.x,
        ty: pl.y,
        tz: pl.z,
        tyaw: pl.yaw,
        hp: pl.hp,
        maxHp: Math.max(1, pl.maxHp),
        barrier: pl.barrier,
        dead: pl.dead,
        isHost: pl.isHost,
        zone: pl.zone,
        weaponBase: pl.weaponBase,
        offhandBase: pl.offhandBase,
        extra: cls.kit,
        radius: 0.36,
        height: 1.6,
        colors: cols,
        grow: sameZone ? 1 : 0,
      });
      this.remoteEnts.set(pl.uid, rp);
    } else {
      rp.name = pl.name;
      rp.classId = pl.classId;
      rp.level = pl.level;
      rp.tx = pl.x;
      rp.ty = pl.y;
      rp.tz = pl.z;
      rp.tyaw = pl.yaw;
      rp.hp = pl.hp;
      rp.maxHp = Math.max(1, pl.maxHp);
      rp.barrier = pl.barrier;
      rp.dead = pl.dead;
      rp.isHost = pl.isHost;
      rp.zone = pl.zone;
      rp.move = pl.move;
      rp.action = pl.action;
      rp.actionT = pl.actionT;
      rp.weaponBase = pl.weaponBase;
      rp.offhandBase = pl.offhandBase;
      rp.colors = cols;
    }
  }

  update(dt: number): void {
    const g = this.game, p = g.player;
    const zone = this.currentZone;

    // Interpolate remote player 3D models
    for (const rp of this.remoteEnts.values()) {
      const visible = rp.zone === zone && !rp.dead;
      rp.grow = damp(rp.grow, visible ? 1 : 0, 12, dt);
      if (!visible) continue;
      const dist = Math.hypot(rp.tx - rp.x, rp.tz - rp.z);
      if (dist > 14) {
        rp.x = rp.tx;
        rp.z = rp.tz;
      } else {
        rp.x = damp(rp.x, rp.tx, 14, dt);
        rp.z = damp(rp.z, rp.tz, 14, dt);
      }
      rp.y = damp(rp.y, g.world.surface(rp.x, rp.z), 18, dt);
      rp.yaw = dampAngle(rp.yaw, rp.tyaw, 16, dt);
      if (rp.move > 0.08) rp.walk += dt * 7 * rp.move;
    }

    // Interpolate synced monsters on guest clients
    if (this.isGuestInRoom) {
      for (const [netId, rec] of this.remoteMobs) {
        const m = rec.m;
        if (m.gone || (g.time - rec.seenAt > 4.5 && !m.dead)) {
          m.gone = true;
          this.remoteMobs.delete(netId);
          continue;
        }
        if (m.dead) {
          m.deathT += dt;
          m.grow = Math.max(0, 1 - m.deathT * 2.2);
          if (m.deathT > 0.6) { m.gone = true; this.remoteMobs.delete(netId); }
          continue;
        }
        const d = Math.hypot(rec.tx - m.x, rec.tz - m.z);
        if (d > 12) { m.x = rec.tx; m.z = rec.tz; }
        else { m.x = damp(m.x, rec.tx, 12, dt); m.z = damp(m.z, rec.tz, 12, dt); }
        m.y = g.world.surface(m.x, m.z);
        m.yaw = dampAngle(m.yaw, rec.tyaw, 12, dt);
        if (m.move > 0.08) m.walk += dt * 6 * m.move;
      }
    }

    if (!this.inRoom) return;

    // 15Hz local hero state broadcast
    this.stateTimer += dt;
    if (this.stateTimer >= 0.066) {
      this.stateTimer = 0;
      const c = p.char;
      this.send({
        t: 'state',
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        yaw: +p.yaw.toFixed(2),
        move: +p.move.toFixed(2),
        action: p.action,
        actionT: +p.actionT.toFixed(2),
        hp: Math.ceil(p.hp),
        maxHp: p.maxHp,
        barrier: Math.ceil(p.barrier),
        dead: p.dead,
        level: c.level,
        zone,
        safe: p.safe,
        name: c.name,
        classId: c.classId,
        look: c.look,
        weaponBase: c.equipment.mainhand?.base,
        offhandBase: c.equipment.offhand?.base,
      });
    }

    // 8Hz host monster snapshot broadcast
    if (this.isHost && coopState.value.players.length > 1) {
      this.mobSnapTimer += dt;
      if (this.mobSnapTimer >= 0.125) {
        this.mobSnapTimer = 0;
        const mobs: SyncedMonster[] = [];
        for (const m of g.monsters) {
          if (m.gone || m.practice) continue;
          if (!m.netId) m.netId = `m_${m.id}`;
          if (Math.hypot(m.x - p.x, m.z - p.z) > 65) continue;
          mobs.push({
            netId: m.netId,
            defId: m.defId,
            level: m.level,
            rank: m.rank,
            elite: m.elite,
            boss: !!m.boss,
            name: m.name,
            affixes: m.affixes,
            x: +m.x.toFixed(2),
            z: +m.z.toFixed(2),
            yaw: +m.yaw.toFixed(2),
            hp: Math.ceil(m.hp),
            maxHp: Math.ceil(m.maxHp),
            dead: m.dead,
            move: +m.move.toFixed(2),
            action: m.action,
            zone,
          });
          if (mobs.length >= 36) break;
        }
        this.send({ t: 'mob_snap', zone, mobs });
      }
    }
  }
}
