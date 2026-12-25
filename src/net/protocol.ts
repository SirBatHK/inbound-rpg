import type { ClassId, Element, MonsterRank, StatusId } from '../game/types';
import type { Look } from '../game/content/looks';
import type { ItemInstance } from '../game/rules/items';

export const MAX_ROOM_PLAYERS = 20;
export const DEFAULT_ROOM_CAPACITY = 8;
export const AOI_FULL_RADIUS = 52;
export const TRADE_MAX_SLOTS = 6;

export interface TradeOfferEntry {
  bagIndex: number;
  item: ItemInstance;
}

export interface TradeSideState {
  uid: string;
  name: string;
  items: TradeOfferEntry[];
  confirmed: boolean;
  freeBagSlots: number;
}

export interface TradeSessionState {
  id: string;
  a: TradeSideState;
  b: TradeSideState;
}

export interface PlayerJoinInfo {
  heroId: string;
  name: string;
  classId: ClassId;
  level: number;
  look: Look;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  barrier: number;
  zone: string;
  safe?: boolean;
  weaponBase?: string;
  offhandBase?: string;
}

export interface RemotePlayerState extends PlayerJoinInfo {
  uid: string;
  displayName: string;
  move: number;
  action: number;
  actionT: number;
  dead: boolean;
  isHost: boolean;
  voiceMuted?: boolean;
  speaking?: boolean;
}

export interface SyncedMonster {
  netId: string;
  defId: string;
  level: number;
  rank: MonsterRank;
  elite: boolean;
  boss: boolean;
  name: string;
  affixes: string[];
  x: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  move: number;
  action: number;
  zone: string;
}

export interface AppliedStatusNet {
  id: StatusId;
  dur: number;
  potency: number;
  stacks?: number;
}

export type ClientMsg =
  | { t: 'auth'; token: string }
  | { t: 'create_room'; hero: PlayerJoinInfo; worldSeed: number; maxPlayers?: number }
  | { t: 'join_room'; code: string; hero: PlayerJoinInfo }
  | { t: 'leave_room' }
  | {
      t: 'state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      move: number;
      action: number;
      actionT: number;
      hp: number;
      maxHp: number;
      barrier: number;
      dead: boolean;
      level: number;
      zone: string;
      safe?: boolean;
      name?: string;
      classId?: ClassId;
      look?: Look;
      weaponBase?: string;
      offhandBase?: string;
    }
  | {
      t: 'fx';
      kind: 'cast' | 'hit' | 'heal' | 'buff';
      skillId?: string;
      element?: Element;
      x: number;
      y: number;
      z: number;
      radius?: number;
      tx?: number;
      tz?: number;
    }
  | { t: 'mob_snap'; zone: string; mobs: SyncedMonster[] }
  | { t: 'mob_dmg'; netId: string; amount: number; crit?: boolean; element?: Element; statuses?: AppliedStatusNet[] }
  | { t: 'mob_kill'; netId: string; defId: string; level: number; rank: MonsterRank; x: number; z: number; xp: number; zone: string }
  | { t: 'party_support'; kind: 'heal' | 'buff'; amount?: number; status?: StatusId; dur?: number; potency?: number; x: number; z: number; radius: number; zone: string }
  | { t: 'trade_request'; targetUid: string; freeBagSlots: number }
  | { t: 'trade_accept'; tradeId: string; freeBagSlots: number }
  | { t: 'trade_decline'; tradeId: string }
  | { t: 'trade_offer'; tradeId: string; items: TradeOfferEntry[]; freeBagSlots: number }
  | { t: 'trade_confirm'; tradeId: string; confirmed: boolean; freeBagSlots: number }
  | { t: 'trade_cancel'; tradeId: string }
  | { t: 'chat'; text: string }
  | { t: 'ping'; ts: number };

export type ServerMsg =
  | { t: 'authed'; uid: string; displayName: string }
  | { t: 'room_joined'; code: string; hostUid: string; worldSeed: number; maxPlayers: number; players: RemotePlayerState[] }
  | { t: 'room_roster'; code: string; hostUid: string; players: RemotePlayerState[] }
  | { t: 'room_state'; players: RemotePlayerState[]; coarse?: boolean }
  | { t: 'fx'; fromUid: string; kind: 'cast' | 'hit' | 'heal' | 'buff'; skillId?: string; element?: Element; x: number; y: number; z: number; radius?: number; tx?: number; tz?: number }
  | { t: 'mob_snap'; fromUid: string; zone: string; mobs: SyncedMonster[] }
  | { t: 'mob_dmg'; fromUid: string; netId: string; amount: number; crit?: boolean; element?: Element; statuses?: AppliedStatusNet[] }
  | { t: 'mob_kill'; fromUid: string; netId: string; defId: string; level: number; rank: MonsterRank; x: number; z: number; xp: number; zone: string }
  | { t: 'party_support'; fromUid: string; fromName: string; kind: 'heal' | 'buff'; amount?: number; status?: StatusId; dur?: number; potency?: number; x: number; z: number; radius: number; zone: string }
  | { t: 'trade_invite'; tradeId: string; fromUid: string; fromName: string }
  | { t: 'trade_state'; session: TradeSessionState }
  | { t: 'trade_commit'; tradeId: string; giveBagIndices: number[]; receiveItems: ItemInstance[]; partnerName: string }
  | { t: 'trade_closed'; tradeId: string; reason: 'cancelled' | 'declined' | 'left_safe' | 'left_room' | 'bag_full' | 'completed'; message: string }
  | { t: 'chat'; fromUid: string; fromName: string; text: string; ts: number }
  | { t: 'error'; code: string; message: string }
  | { t: 'pong'; ts: number };

/** Dynamic HP multiplier for monsters/bosses when fighting in a party (scales smoothly 1..20 players). */
export function partyHpMultiplier(partySize: number): number {
  const n = Math.max(1, Math.min(MAX_ROOM_PLAYERS, Math.floor(partySize)));
  if (n <= 1) return 1;
  return +(1 + (n - 1) * 0.55).toFixed(2);
}

export function sanitizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}
