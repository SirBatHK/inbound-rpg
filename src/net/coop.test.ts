import { describe, it, expect } from 'vitest';
import { RoomManager, type PeerSocket } from '../../server/roomManager';
import { MAX_ROOM_PLAYERS, partyHpMultiplier, sanitizeRoomCode, type PlayerJoinInfo, type ServerMsg } from './protocol';
import { buildCloudAccountDoc, buildCloudHeroDoc } from '../cloud/cloudSave';
import { newCharacter } from '../game/state/character';

function mockPeer(uid: string, displayName: string): { peer: PeerSocket; inbox: ServerMsg[] } {
  const inbox: ServerMsg[] = [];
  return {
    inbox,
    peer: {
      uid,
      displayName,
      send: (msg) => inbox.push(msg),
    },
  };
}

function heroInfo(name: string, x = 0, z = 0): PlayerJoinInfo {
  return {
    heroId: `hero_${name}`,
    name,
    classId: 'swordsman',
    level: 5,
    look: { tunic: 0, hair: 0 },
    x,
    y: 0,
    z,
    yaw: 0,
    hp: 100,
    maxHp: 100,
    barrier: 0,
    zone: 'overworld',
  };
}

describe('co-op protocol and RoomManager', () => {
  it('scales monster HP reasonably for 1..20 players and sanitizes room codes', () => {
    expect(partyHpMultiplier(1)).toBe(1);
    expect(partyHpMultiplier(2)).toBeCloseTo(1.55);
    expect(partyHpMultiplier(4)).toBeCloseTo(2.65);
    expect(partyHpMultiplier(20)).toBeGreaterThan(partyHpMultiplier(10));
    expect(sanitizeRoomCode('ab-3k!')).toBe('AB3K');
    expect(sanitizeRoomCode('  zz99xx11 ')).toBe('ZZ99XX');
  });

  it('creates rooms, joins players, enforces maxPlayers, and migrates Host on disconnect', () => {
    const mgr = new RoomManager();
    const p1 = mockPeer('u1', 'Alice');
    const p2 = mockPeer('u2', 'Bob');
    const p3 = mockPeer('u3', 'Charlie');

    mgr.handleMessage(p1.peer, { t: 'create_room', hero: heroInfo('Alice', 0, 0), worldSeed: 42, maxPlayers: 2 });
    const joined1 = p1.inbox.find((m) => m.t === 'room_joined');
    expect(joined1 && joined1.t === 'room_joined').toBe(true);
    if (!joined1 || joined1.t !== 'room_joined') return;
    const code = joined1.code;
    expect(code.length).toBe(4);
    expect(joined1.hostUid).toBe('u1');
    expect(joined1.maxPlayers).toBe(2);

    // Second player joins successfully
    mgr.handleMessage(p2.peer, { t: 'join_room', code, hero: heroInfo('Bob', 4, 2) });
    const joined2 = p2.inbox.find((m) => m.t === 'room_joined');
    expect(joined2 && joined2.t === 'room_joined' && joined2.players.length === 2).toBe(true);
    expect(p1.inbox.some((m) => m.t === 'room_roster' && m.players.some((pl) => pl.uid === 'u2'))).toBe(true);

    // Third player rejected when room is full
    mgr.handleMessage(p3.peer, { t: 'join_room', code, hero: heroInfo('Charlie', 1, 1) });
    expect(p3.inbox.some((m) => m.t === 'error' && m.code === 'ROOM_FULL')).toBe(true);

    // Host leaves -> Bob becomes new host
    mgr.leaveRoom('u1');
    expect(p2.inbox.some((m) => m.t === 'room_roster' && m.hostUid === 'u2' && m.players.length === 1)).toBe(true);
    expect(mgr.rooms.get(code)?.hostUid).toBe('u2');

    // Last player leaves -> room cleaned up
    mgr.leaveRoom('u2');
    expect(mgr.rooms.has(code)).toBe(false);
  });

  it('supports up to 20 players with AOI-filtered state snapshots and chat/damage relays', () => {
    const mgr = new RoomManager();
    const host = mockPeer('host', 'Host');
    const near = mockPeer('near', 'Near');
    const far = mockPeer('far', 'Far');

    mgr.handleMessage(host.peer, { t: 'create_room', hero: heroInfo('Host', 0, 0), worldSeed: 99, maxPlayers: MAX_ROOM_PLAYERS });
    const created = host.inbox.find((m) => m.t === 'room_joined');
    if (!created || created.t !== 'room_joined') throw new Error('expected room_joined');
    const code = created.code;

    mgr.handleMessage(near.peer, { t: 'join_room', code, hero: heroInfo('Near', 10, 0) });
    mgr.handleMessage(far.peer, { t: 'join_room', code, hero: heroInfo('Far', 120, 0) });

    host.inbox.length = 0;
    near.inbox.length = 0;

    // Move far & near and tick 1 (coarse not due on tick 1 -> host should only receive near player!)
    mgr.handleMessage(near.peer, { t: 'state', x: 11, y: 0, z: 0, yaw: 0.5, move: 1, action: 0, actionT: 0, hp: 95, maxHp: 100, barrier: 0, dead: false, level: 5, zone: 'overworld' });
    mgr.handleMessage(far.peer, { t: 'state', x: 121, y: 0, z: 0, yaw: 0.2, move: 1, action: 0, actionT: 0, hp: 80, maxHp: 100, barrier: 0, dead: false, level: 5, zone: 'overworld' });
    mgr.tick();

    const snap1 = host.inbox.find((m) => m.t === 'room_state');
    expect(snap1 && snap1.t === 'room_state').toBe(true);
    if (snap1 && snap1.t === 'room_state') {
      expect(snap1.players.some((p) => p.uid === 'near')).toBe(true);
      expect(snap1.players.some((p) => p.uid === 'far')).toBe(false);
    }

    // Chat reaches everyone
    mgr.handleMessage(near.peer, { t: 'chat', text: '開打頭目！' });
    expect(host.inbox.some((m) => m.t === 'chat' && m.text === '開打頭目！')).toBe(true);

    // Guest mob_dmg forwards exclusively to host
    mgr.handleMessage(near.peer, { t: 'mob_dmg', netId: 'm1', amount: 42, crit: true, element: 'fire' });
    expect(host.inbox.some((m) => m.t === 'mob_dmg' && m.netId === 'm1' && m.amount === 42 && m.fromUid === 'near')).toBe(true);
  });

  it('enforces town safe zone for party item trading, resets confirm on offer edit, and commits atomic swaps', () => {
    const mgr = new RoomManager();
    const a = mockPeer('ua', 'Alice');
    const b = mockPeer('ub', 'Bob');
    const sword = { uid: 'i_a', base: 'sword', rarity: 'legendary' as const, ilvl: 25, affixes: [] };
    const staff = { uid: 'i_b', base: 'staff', rarity: 'rare' as const, ilvl: 24, affixes: [] };

    mgr.handleMessage(a.peer, { t: 'create_room', hero: { ...heroInfo('Alice', 0, 0), safe: true }, worldSeed: 7, maxPlayers: 4 });
    const joined = a.inbox.find((m) => m.t === 'room_joined');
    if (!joined || joined.t !== 'room_joined') throw new Error('expected room_joined');
    // Bob starts outside town safe zone
    mgr.handleMessage(b.peer, { t: 'join_room', code: joined.code, hero: { ...heroInfo('Bob', 40, 40), safe: false } });

    a.inbox.length = 0;
    b.inbox.length = 0;

    // Trade request rejected while Bob is outside town
    mgr.handleMessage(a.peer, { t: 'trade_request', targetUid: 'ub', freeBagSlots: 10 });
    expect(a.inbox.some((m) => m.t === 'error' && m.code === 'TRADE_TOWN_ONLY')).toBe(true);

    // Bob enters town safe zone
    mgr.handleMessage(b.peer, { t: 'state', x: 2, y: 0, z: 2, yaw: 0, move: 0, action: 0, actionT: 0, hp: 100, maxHp: 100, barrier: 0, dead: false, level: 5, zone: 'overworld', safe: true });
    mgr.handleMessage(a.peer, { t: 'trade_request', targetUid: 'ub', freeBagSlots: 10 });
    const inv = b.inbox.find((m) => m.t === 'trade_invite');
    expect(inv && inv.t === 'trade_invite').toBe(true);
    if (!inv || inv.t !== 'trade_invite') return;

    mgr.handleMessage(b.peer, { t: 'trade_accept', tradeId: inv.tradeId, freeBagSlots: 10 });
    expect(a.inbox.some((m) => m.t === 'trade_state' && m.session.id === inv.tradeId)).toBe(true);

    // Alice puts sword in offer & confirms; Bob adds staff -> Alice's confirmation resets
    mgr.handleMessage(a.peer, { t: 'trade_offer', tradeId: inv.tradeId, items: [{ bagIndex: 0, item: sword }], freeBagSlots: 10 });
    mgr.handleMessage(a.peer, { t: 'trade_confirm', tradeId: inv.tradeId, confirmed: true, freeBagSlots: 10 });
    mgr.handleMessage(b.peer, { t: 'trade_offer', tradeId: inv.tradeId, items: [{ bagIndex: 2, item: staff }], freeBagSlots: 10 });
    const latestState = [...a.inbox].reverse().find((m) => m.t === 'trade_state');
    expect(latestState && latestState.t === 'trade_state' && !latestState.session.a.confirmed && !latestState.session.b.confirmed).toBe(true);

    // Both confirm -> atomic trade_commit to both sides
    mgr.handleMessage(a.peer, { t: 'trade_confirm', tradeId: inv.tradeId, confirmed: true, freeBagSlots: 10 });
    mgr.handleMessage(b.peer, { t: 'trade_confirm', tradeId: inv.tradeId, confirmed: true, freeBagSlots: 10 });
    const commitA = a.inbox.find((m) => m.t === 'trade_commit');
    const commitB = b.inbox.find((m) => m.t === 'trade_commit');
    expect(commitA && commitA.t === 'trade_commit' && commitA.giveBagIndices[0] === 0 && commitA.receiveItems[0].base === 'staff').toBe(true);
    expect(commitB && commitB.t === 'trade_commit' && commitB.giveBagIndices[0] === 2 && commitB.receiveItems[0].base === 'sword').toBe(true);

    // Leaving town mid-trade cancels the trade automatically
    a.inbox.length = 0;
    b.inbox.length = 0;
    mgr.handleMessage(a.peer, { t: 'trade_request', targetUid: 'ub', freeBagSlots: 10 });
    const inv2 = b.inbox.find((m) => m.t === 'trade_invite');
    if (!inv2 || inv2.t !== 'trade_invite') throw new Error('expected second trade_invite');
    mgr.handleMessage(b.peer, { t: 'trade_accept', tradeId: inv2.tradeId, freeBagSlots: 10 });
    mgr.handleMessage(b.peer, { t: 'state', x: 60, y: 0, z: 60, yaw: 0, move: 1, action: 0, actionT: 0, hp: 100, maxHp: 100, barrier: 0, dead: false, level: 5, zone: 'overworld', safe: false });
    expect(a.inbox.some((m) => m.t === 'trade_closed' && m.reason === 'left_safe')).toBe(true);
  });
});

describe('cloud save document builders', () => {
  it('builds Firestore-rule-compliant PlayerAccount and HeroSave payloads', () => {
    const accDoc = buildCloudAccountDoc('uid_123', 'SirBat', {
      version: 2,
      seed: 12345,
      created: Date.now(),
      stash: [[], [], []],
      heroes: ['h1'],
    });
    expect(accDoc.ownerId).toBe('uid_123');
    expect(accDoc.displayName).toBe('SirBat');
    expect(accDoc.heroIds).toEqual(['h1']);
    expect(typeof accDoc.stashJson).toBe('string');

    const c = newCharacter('necromancer', '骨影', 7);
    const heroDoc = buildCloudHeroDoc('uid_123', c);
    expect(heroDoc.heroId).toBe(c.id);
    expect(heroDoc.ownerId).toBe('uid_123');
    expect(heroDoc.classId).toBe('necromancer');
    expect(heroDoc.level).toBe(1);
    expect(JSON.parse(heroDoc.payloadJson).name).toBe('骨影');
  });
});
