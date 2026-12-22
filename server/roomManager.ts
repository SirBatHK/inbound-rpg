import {
  AOI_FULL_RADIUS,
  DEFAULT_ROOM_CAPACITY,
  MAX_ROOM_PLAYERS,
  sanitizeRoomCode,
  type ClientMsg,
  type PlayerJoinInfo,
  type RemotePlayerState,
  type ServerMsg,
} from '../src/net/protocol';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface PeerSocket {
  uid: string;
  displayName: string;
  send(msg: ServerMsg): void;
}

export interface Room {
  code: string;
  hostUid: string;
  worldSeed: number;
  maxPlayers: number;
  createdAt: number;
  peers: Map<string, { sock: PeerSocket; state: RemotePlayerState; dirty: boolean }>;
}

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private readonly peerRoom = new Map<string, string>();
  private tickCount = 0;

  private genCode(): string {
    for (let attempt = 0; attempt < 40; attempt++) {
      let out = '';
      for (let i = 0; i < 4; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!this.rooms.has(out)) return out;
    }
    return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  private toState(peer: PeerSocket, hero: PlayerJoinInfo, isHost: boolean): RemotePlayerState {
    return {
      ...hero,
      uid: peer.uid,
      displayName: peer.displayName,
      name: (hero.name || peer.displayName || 'Hero').slice(0, 24),
      move: 0,
      action: 0,
      actionT: 0,
      dead: false,
      isHost,
    };
  }

  createRoom(peer: PeerSocket, hero: PlayerJoinInfo, worldSeed: number, requestedMax?: number): Room {
    this.leaveRoom(peer.uid);
    const code = this.genCode();
    const maxPlayers = Math.max(2, Math.min(MAX_ROOM_PLAYERS, Math.floor(requestedMax ?? DEFAULT_ROOM_CAPACITY)));
    const state = this.toState(peer, hero, true);
    const room: Room = {
      code,
      hostUid: peer.uid,
      worldSeed: Math.trunc(worldSeed || 1337),
      maxPlayers,
      createdAt: Date.now(),
      peers: new Map([[peer.uid, { sock: peer, state, dirty: true }]]),
    };
    this.rooms.set(code, room);
    this.peerRoom.set(peer.uid, code);
    peer.send({
      t: 'room_joined',
      code,
      hostUid: room.hostUid,
      worldSeed: room.worldSeed,
      maxPlayers: room.maxPlayers,
      players: [state],
    });
    return room;
  }

  joinRoom(peer: PeerSocket, rawCode: string, hero: PlayerJoinInfo): { ok: true; room: Room } | { ok: false; code: string; message: string } {
    const code = sanitizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) return { ok: false, code: 'ROOM_NOT_FOUND', message: `Room ${code || '?'} not found.` };
    const existing = room.peers.has(peer.uid);
    if (!existing && room.peers.size >= room.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: `Room ${code} is full (${room.maxPlayers}/${room.maxPlayers}).` };
    }
    if (!existing) this.leaveRoom(peer.uid);

    const isHost = room.hostUid === peer.uid;
    const state = this.toState(peer, hero, isHost);
    room.peers.set(peer.uid, { sock: peer, state, dirty: true });
    this.peerRoom.set(peer.uid, code);

    const players = [...room.peers.values()].map((p) => p.state);
    peer.send({
      t: 'room_joined',
      code: room.code,
      hostUid: room.hostUid,
      worldSeed: room.worldSeed,
      maxPlayers: room.maxPlayers,
      players,
    });
    this.broadcastRoster(room);
    return { ok: true, room };
  }

  leaveRoom(uid: string): void {
    const code = this.peerRoom.get(uid);
    if (!code) return;
    this.peerRoom.delete(uid);
    const room = this.rooms.get(code);
    if (!room) return;
    room.peers.delete(uid);
    if (room.peers.size === 0) {
      this.rooms.delete(code);
      return;
    }
    if (room.hostUid === uid) {
      const nextHost = room.peers.keys().next().value as string;
      room.hostUid = nextHost;
      for (const [pid, entry] of room.peers) {
        entry.state.isHost = pid === nextHost;
      }
    }
    this.broadcastRoster(room);
  }

  roomOf(uid: string): Room | null {
    const code = this.peerRoom.get(uid);
    return code ? (this.rooms.get(code) ?? null) : null;
  }

  handleMessage(peer: PeerSocket, msg: ClientMsg): void {
    switch (msg.t) {
      case 'create_room':
        this.createRoom(peer, msg.hero, msg.worldSeed, msg.maxPlayers);
        return;
      case 'join_room': {
        const res = this.joinRoom(peer, msg.code, msg.hero);
        if (!res.ok) peer.send({ t: 'error', code: res.code, message: res.message });
        return;
      }
      case 'leave_room':
        this.leaveRoom(peer.uid);
        return;
      case 'ping':
        peer.send({ t: 'pong', ts: msg.ts });
        return;
      default:
        break;
    }

    const room = this.roomOf(peer.uid);
    if (!room) return;
    const entry = room.peers.get(peer.uid);
    if (!entry) return;

    switch (msg.t) {
      case 'state': {
        const s = entry.state;
        s.x = msg.x; s.y = msg.y; s.z = msg.z; s.yaw = msg.yaw;
        s.move = msg.move; s.action = msg.action; s.actionT = msg.actionT;
        s.hp = msg.hp; s.maxHp = msg.maxHp; s.barrier = msg.barrier; s.dead = msg.dead;
        s.level = msg.level; s.zone = msg.zone;
        if (msg.name) s.name = msg.name.slice(0, 24);
        if (msg.classId) s.classId = msg.classId;
        if (msg.look) s.look = msg.look;
        if (msg.weaponBase !== undefined) s.weaponBase = msg.weaponBase;
        if (msg.offhandBase !== undefined) s.offhandBase = msg.offhandBase;
        entry.dirty = true;
        break;
      }
      case 'fx':
        this.broadcast(room, {
          t: 'fx', fromUid: peer.uid, kind: msg.kind, skillId: msg.skillId, element: msg.element,
          x: msg.x, y: msg.y, z: msg.z, radius: msg.radius, tx: msg.tx, tz: msg.tz,
        }, peer.uid, AOI_FULL_RADIUS + 16);
        break;
      case 'mob_snap':
        if (room.hostUid !== peer.uid) return;
        this.broadcast(room, { t: 'mob_snap', fromUid: peer.uid, zone: msg.zone, mobs: msg.mobs.slice(0, 64) }, peer.uid);
        break;
      case 'mob_dmg': {
        const host = room.peers.get(room.hostUid);
        if (host && room.hostUid !== peer.uid) {
          host.sock.send({
            t: 'mob_dmg', fromUid: peer.uid, netId: msg.netId,
            amount: Math.max(0, Math.min(1e7, msg.amount)),
            crit: msg.crit, element: msg.element, statuses: msg.statuses?.slice(0, 6),
          });
        }
        break;
      }
      case 'mob_kill':
        if (room.hostUid !== peer.uid) return;
        this.broadcast(room, {
          t: 'mob_kill', fromUid: peer.uid, netId: msg.netId, defId: msg.defId,
          level: msg.level, rank: msg.rank, x: msg.x, z: msg.z, xp: msg.xp, zone: msg.zone,
        }, peer.uid);
        break;
      case 'party_support':
        this.broadcast(room, {
          t: 'party_support', fromUid: peer.uid, fromName: entry.state.name,
          kind: msg.kind, amount: msg.amount, status: msg.status, dur: msg.dur,
          potency: msg.potency, x: msg.x, z: msg.z, radius: msg.radius, zone: msg.zone,
        }, peer.uid);
        break;
      case 'chat': {
        const clean = msg.text.trim().slice(0, 120);
        if (!clean) return;
        this.broadcast(room, { t: 'chat', fromUid: peer.uid, fromName: entry.state.name, text: clean, ts: Date.now() });
        break;
      }
    }
  }

  /** Called ~15 times/sec: broadcasts AOI-filtered nearby players every tick, and coarse distant positions every 8 ticks (~2Hz). */
  tick(): void {
    this.tickCount++;
    const includeCoarse = this.tickCount % 8 === 0;
    for (const room of this.rooms.values()) {
      if (room.peers.size < 2) continue;
      let anyDirty = false;
      for (const e of room.peers.values()) if (e.dirty) { anyDirty = true; break; }
      if (!anyDirty && !includeCoarse) continue;

      for (const [uid, viewer] of room.peers) {
        const nearby: RemotePlayerState[] = [];
        const distant: RemotePlayerState[] = [];
        const vx = viewer.state.x, vz = viewer.state.z, vZone = viewer.state.zone;
        for (const [otherUid, other] of room.peers) {
          if (otherUid === uid) continue;
          const sameZone = other.state.zone === vZone;
          const d = Math.hypot(other.state.x - vx, other.state.z - vz);
          if (sameZone && d <= AOI_FULL_RADIUS) {
            if (other.dirty) nearby.push(other.state);
          } else if (includeCoarse) {
            distant.push(other.state);
          }
        }
        if (nearby.length) viewer.sock.send({ t: 'room_state', players: nearby });
        if (distant.length) viewer.sock.send({ t: 'room_state', players: distant, coarse: true });
      }
      for (const e of room.peers.values()) e.dirty = false;
    }
  }

  private broadcastRoster(room: Room): void {
    const players = [...room.peers.values()].map((p) => p.state);
    for (const entry of room.peers.values()) {
      entry.sock.send({ t: 'room_roster', code: room.code, hostUid: room.hostUid, players });
    }
  }

  private broadcast(room: Room, msg: ServerMsg, skipUid?: string, maxDist?: number): void {
    const origin = skipUid ? room.peers.get(skipUid)?.state : null;
    for (const [uid, entry] of room.peers) {
      if (uid === skipUid) continue;
      if (maxDist !== undefined && origin) {
        if (entry.state.zone !== origin.zone) continue;
        if (Math.hypot(entry.state.x - origin.x, entry.state.z - origin.z) > maxDist) continue;
      }
      entry.sock.send(msg);
    }
  }
}
