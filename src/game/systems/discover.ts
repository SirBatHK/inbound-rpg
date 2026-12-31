import type { Game } from '../game';
import { BIOMES } from '../../world/biomes.js';
import { BOONS } from '../content/boons';
import { levelAt } from '../rules/stats';
import { generateItem } from '../rules/items';
import type { LootPayload } from '../types';
import type { Particle } from '../fx';
import { CYBER, FX_COLORS } from '../fx';
import { pickHomeTownWaypoint, shouldCreateReturnPortal, townPortalPosition, type TownReturnPortal } from '../rules/portal';
import { t } from '../../i18n';
import { trBiomeName, trBoonDesc, trBoonName, trSiteName } from '../../i18n/content';

const COUNTRIES = BIOMES.filter((b: { hidden?: boolean }) => !b.hidden);
const WALK_MARKS = [4, 8, COUNTRIES.length];
const MATS = ['sprout_leaf', 'puff_spore', 'hog_bristle', 'wisp_ember', 'crag_shard', 'snap_claw'];

interface Lead { key: string; x: number; z: number; name: string }
interface TravelTrip {
  way: { x: number; z: number; name: string };
  t: number;
  moved: boolean;
  spawnPortal?: TownReturnPortal | null;
  arriveOffset?: { x: number; z: number };
  returnPortal?: TownReturnPortal | null;
}

export class Discover {
  private readonly game: Game;
  private timer = 0;
  private portalSparkTimer = 0;
  private portalBody: Particle | null = null;
  private portalRing: Particle | null = null;
  trip: TravelTrip | null = null;
  lead: Lead | null = null;
  returnPortal: TownReturnPortal | null = null;

  constructor(game: Game) {
    this.game = game;
    game.bus.on('attune', (d) => {
      const j = game.player.char.journey;
      if (!j.ways.some((w) => w.x === d.x && w.z === d.z)) j.ways.push({ x: d.x, z: d.z, name: d.name });
    });
    game.bus.on('player:respawn', () => { this.trip = null; });
  }

  reset(): void {
    const g = this.game, j = g.player.char.journey;
    this.trip = null; this.lead = null; this.timer = 0; this.portalSparkTimer = 0;
    this.clearReturnPortal();
    if (!j.ways.length) j.ways.push({ x: 0, z: 0, name: 'Hearthmere' });
    if (!j.ways.some((w) => w.x === j.waystone.x && w.z === j.waystone.z)) j.ways.push({ ...j.waystone });
    for (const key in j.found) if (key[0] === 'f') g.overworld.gen.opened.add(key);
  }

  private releasePortalFx(): void {
    if (this.portalBody) { this.game.fx.release(this.portalBody); this.portalBody = null; }
    if (this.portalRing) { this.game.fx.release(this.portalRing); this.portalRing = null; }
  }

  clearReturnPortal(): void {
    this.returnPortal = null;
    this.releasePortalFx();
  }

  private captureDeparturePortal(way: { x: number; z: number; name: string }): TownReturnPortal | null {
    const g = this.game, p = g.player;
    const destSite = g.overworld.sites.near(way.x, way.z);
    const destIsTown = !!(destSite && destSite.town && Math.hypot(destSite.x - way.x, destSite.z - way.z) < 8);
    if (!destSite || !destIsTown) return null;

    const inOverworld = g.world === g.overworld;
    const inTower = !!g.zones.tower;
    if (!shouldCreateReturnPortal({
      destIsTown,
      destTownX: destSite.x,
      destTownZ: destSite.z,
      destTownSafeRadius: destSite.safe || 30,
      fromInOverworld: inOverworld,
      fromInTower: inTower,
      fromX: p.x,
      fromZ: p.z,
    })) {
      return null;
    }

    const pos = townPortalPosition(destSite.x, destSite.z);
    if (!inOverworld) {
      const info = g.zones.currentDungeonInfo();
      if (!info) return null;
      return {
        townX: destSite.x,
        townZ: destSite.z,
        townName: destSite.name,
        portalX: pos.x,
        portalZ: pos.z,
        destKind: 'dungeon',
        destX: p.x,
        destZ: p.z,
        destName: trSiteName(info.ref.name),
        dungeonRef: { ...info.ref },
        dungeonBiomeId: info.biomeId,
      };
    }

    let destName = trBiomeName(g.biome.id, g.biome.name);
    const nearSite = g.overworld.sites.near(p.x, p.z);
    if (nearSite && Math.hypot(nearSite.x - p.x, nearSite.z - p.z) < (nearSite.clear || 12) + 8) {
      destName = trSiteName(nearSite.name);
    }
    return {
      townX: destSite.x,
      townZ: destSite.z,
      townName: destSite.name,
      portalX: pos.x,
      portalZ: pos.z,
      destKind: 'overworld',
      destX: p.x,
      destZ: p.z,
      destName,
    };
  }

  nextMark(): number {
    const n = Object.keys(this.game.player.char.journey.lands).length;
    return WALK_MARKS.find((m) => m > n) ?? 0;
  }
  get totalCountries(): number { return COUNTRIES.length; }

  private land(biome: { id: string; name: string; hidden?: boolean }): void {
    const g = this.game, c = g.player.char, j = c.journey;
    if (biome.hidden) return;
    const first = Object.keys(j.lands).length === 0;
    j.lands[biome.id] = 1;
    const n = Object.keys(j.lands).length;
    if (first) return;
    const mark = WALK_MARKS.includes(n);
    if (mark) { c.bonusPoints++; g.bus.emit('tree:changed'); }
    g.combat.grantXp(10 + n * 6);
    g.bus.emit('land', { name: trBiomeName(biome.id, biome.name), count: n, total: COUNTRIES.length, mark, all: n === COUNTRIES.length });
  }

  count(): number { return Object.keys(this.game.player.char.journey.found).length; }

  private note(key: string, x: number, z: number): void {
    const g = this.game, j = g.player.char.journey;
    j.found[key] = 1;
    delete j.known[key];
    g.combat.grantXp(6 + levelAt(Math.hypot(x, z)) * 4);
  }

  travel(i: number): boolean {
    const g = this.game, p = g.player, way = p.char.journey.ways[i];
    if (!way || p.dead || this.trip) return false;
    if (p.calm < 4) { g.bus.emit('log', { text: t('戰鬥中無法使用傳送石。', 'Not in the middle of a fight.') }); g.bus.emit('deny'); return false; }
    const spawnPortal = this.captureDeparturePortal(way);
    const arriveOffset = spawnPortal
      ? { x: spawnPortal.portalX - way.x + 2.2, z: spawnPortal.portalZ - way.z + 1.2 }
      : { x: 2.6, z: 2.6 };
    this.trip = { way, t: 0, moved: false, spawnPortal, arriveOffset };
    g.look.fadeGoal = 0;
    g.bus.emit('travel', { name: way.name });
    return true;
  }

  returnToTown(): boolean {
    const g = this.game, p = g.player, j = p.char.journey;
    if (p.dead || this.trip) return false;
    if (g.zones.tower) {
      g.bus.emit('log', { text: t('無盡高塔內請從入口或高塔面板離開。', 'Leave the Endless Spire via its entrance or Spire panel.') });
      g.bus.emit('deny');
      return false;
    }
    if (p.safe && g.world === g.overworld) {
      g.bus.emit('log', { text: t('你目前已在城鎮安全區內。', 'You are already in a town safe zone.') });
      g.bus.emit('deny');
      return false;
    }
    if (p.calm < 4) {
      g.bus.emit('log', { text: t('戰鬥中無法開啟回城傳送門。', 'Cannot open a town portal in the middle of a fight.') });
      g.bus.emit('deny');
      return false;
    }
    const home = pickHomeTownWaypoint(
      j.ways,
      j.waystone,
      (x, z) => {
        const s = g.overworld.sites.near(x, z);
        return !!(s && s.town && Math.hypot(s.x - x, s.z - z) < 8);
      },
      p.x,
      p.z,
    );
    const spawnPortal = this.captureDeparturePortal(home);
    const arriveOffset = spawnPortal
      ? { x: spawnPortal.portalX - home.x + 2.2, z: spawnPortal.portalZ - home.z + 1.2 }
      : { x: 2.6, z: 2.6 };
    this.trip = { way: home, t: 0, moved: false, spawnPortal, arriveOffset };
    g.look.fadeGoal = 0;
    g.bus.emit('travel', { name: home.name });
    return true;
  }

  useReturnPortal(): boolean {
    const g = this.game, p = g.player, rp = this.returnPortal;
    if (!rp || p.dead || this.trip || g.world !== g.overworld) return false;
    this.clearReturnPortal();
    this.trip = {
      way: { x: rp.destX, z: rp.destZ, name: rp.destName },
      t: 0,
      moved: false,
      returnPortal: rp,
    };
    g.look.fadeGoal = 0;
    g.bus.emit('travel', { name: rp.destName });
    return true;
  }

  private updatePortalFx(dt: number): void {
    const g = this.game, p = g.player, rp = this.returnPortal;
    if (!rp || g.world !== g.overworld) {
      if (this.portalBody || this.portalRing) this.releasePortalFx();
      return;
    }
    const dist = Math.hypot(rp.portalX - p.x, rp.portalZ - p.z);
    if (dist > 64) {
      if (this.portalBody || this.portalRing) this.releasePortalFx();
      return;
    }
    const y = g.world.surface(rp.portalX, rp.portalZ);
    if (!g.fx.isLive(this.portalRing)) {
      this.portalRing = g.fx.spawn('mark', rp.portalX, y + 0.08, rp.portalZ, {
        size: 1.55, color: CYBER.CYAN, ground: true, hold: true, alpha: 1.15,
      });
    }
    if (!g.fx.isLive(this.portalBody)) {
      this.portalBody = g.fx.spawn('portal', rp.portalX, y + 1.38, rp.portalZ, {
        size: 1.08, aspect: 1.48, color: FX_COLORS.SKY, hold: true, alpha: 1.15,
      });
    }
    this.portalSparkTimer -= dt;
    if (this.portalSparkTimer <= 0) {
      this.portalSparkTimer = 0.22;
      const a = Math.random() * Math.PI * 2;
      const rad = 0.5 + Math.random() * 0.65;
      g.fx.spawn('spark', rp.portalX + Math.cos(a) * rad, y + 0.25 + Math.random() * 0.5, rp.portalZ + Math.sin(a) * rad, {
        size: 0.14 + Math.random() * 0.07,
        life: 0.9 + Math.random() * 0.4,
        color: Math.random() < 0.55 ? CYBER.CYAN : FX_COLORS.SKY,
        vy: 1.1 + Math.random() * 0.8,
        sway: 0.45,
        drag: 0.5,
      });
      g.fx.light(rp.portalX, y + 1.4, rp.portalZ, 9.5, 0.36, CYBER.CYAN, 1.15);
    }
  }

  update(dt: number): void {
    const g = this.game, p = g.player, c = p.char, j = c.journey, w = g.world;
    if (this.trip) {
      const tr = this.trip;
      tr.t += dt;
      if (!tr.moved && tr.t > 0.55) {
        tr.moved = true;
        if (tr.returnPortal) {
          const rp = tr.returnPortal;
          if (rp.destKind === 'dungeon' && rp.dungeonRef) {
            g.zones.reenterDungeon(rp.dungeonRef, rp.dungeonBiomeId ?? g.overworld.biome(rp.dungeonRef.x, rp.dungeonRef.z).id, rp.destX, rp.destZ);
            g.look.fadeGoal = 1;
          } else {
            if (g.world !== g.overworld) g.zones.leave(true);
            p.x = rp.destX; p.z = rp.destZ; p.y = g.world.surface(p.x, p.z);
            Object.assign(p, { target: null, pursue: false, moveTo: null, dash: null, queued: null });
            g.camera.target = [p.x, p.y + 1, p.z];
            g.hazards.clear();
            g.fillWorld();
            g.look.fadeGoal = 1;
            g.bus.emit('travel:arrive', { x: p.x, y: p.y, z: p.z, name: rp.destName });
          }
        } else {
          if (g.world !== g.overworld) g.zones.leave(true);
          const off = tr.arriveOffset ?? { x: 2.6, z: 2.6 };
          p.x = tr.way.x + off.x; p.z = tr.way.z + off.z; p.y = g.world.surface(p.x, p.z);
          Object.assign(p, { target: null, pursue: false, moveTo: null, dash: null, queued: null });
          g.camera.target = [p.x, p.y + 1, p.z];
          g.hazards.clear();
          g.fillWorld();
          if (tr.spawnPortal) {
            this.releasePortalFx();
            this.returnPortal = tr.spawnPortal;
            g.bus.emit('log', {
              text: t(
                `🌀 城鎮內已開啟傳送門，可返回 <em>${tr.spawnPortal.destName}</em>。`,
                `🌀 A return portal to <em>${tr.spawnPortal.destName}</em> has opened in town.`,
              ),
            });
          }
          g.look.fadeGoal = 1;
          g.bus.emit('travel:arrive', { x: p.x, y: p.y, z: p.z, name: tr.way.name });
        }
      }
      if (tr.t > 1.3) this.trip = null;
      return;
    }
    if (g.paused || p.dead) return;
    this.updatePortalFx(dt);
    if (j.boon) {
      j.boon.left -= dt;
      if (j.boon.left <= 0) {
        const bName = trBoonName(j.boon.id, BOONS[j.boon.id]?.name ?? 'The boon');
        g.bus.emit('log', { text: t(`「${bName}」的效果已消散。`, `${bName} fades.`) });
        j.boon = null;
        p.dirty = true;
      }
    }
    if (w !== g.overworld) return;
    if ((this.timer -= dt) > 0) return;
    this.timer = 0.25;

    const biome = w.biome(p.x, p.z);
    if (!j.lands[biome.id]) this.land(biome);

    let lead: Lead | null = null, best = 1e9;
    for (const site of w.sites.inRange(p.x, p.z, 420)) {
      const d = Math.hypot(site.x - p.x, site.z - p.z);
      if (!j.found[site.key]) {
        if (d < Math.max(6, site.plaza || 0) + 3) { this.note(site.key, site.x, site.z); g.bus.emit('found', { kind: site.kind, name: site.name, count: this.count() }); }
        else if (d < best) { best = d; lead = site; }
      }
    }
    this.lead = lead;

    for (const f of w.finds.inRange(p.x, p.z, 8)) {
      const d = Math.hypot(f.x - p.x, f.z - p.z);
      if (f.kind === 'cache' && d < 2.3 && !j.found[f.key]) this.open(f);
      else if (f.kind === 'stones' && d < 3.4) this.bless(f);
      else if (f.kind === 'beacon' && d < 4.2 && !j.found[f.key]) this.survey(f);
    }
  }

  private open(f: { key: string; x: number; z: number; i: number; j: number; name: string }): void {
    const g = this.game, c = g.player.char, lvl = levelAt(Math.hypot(f.x, f.z));
    const y = g.world.surface(f.x, f.z);
    const roll = (k: number) => { const v = Math.sin(f.i * 127.1 + f.j * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
    const loot: LootPayload[] = [
      { type: 'gold', n: Math.round(14 + lvl * 7 + roll(1) * 12) },
      { type: 'potion', n: 1 },
      { type: 'material', id: MATS[Math.floor(roll(3) * MATS.length)], n: 2 + Math.floor(roll(4) * 2) },
      { type: 'item', item: generateItem(g.rng, { ilvl: lvl + 1, rarity: roll(5) < 0.08 ? 'legendary' : roll(5) < 0.4 ? 'rare' : 'magic', classId: c.classId }) },
    ];
    g.loot.scatter(loot, f.x, f.z);
    this.note(f.key, f.x, f.z);
    const [cx, cz] = g.world.openFind(f);
    g.renderer.worldTex.refresh(cx, cz);
    g.bus.emit('found', { kind: 'cache', name: t('無主寶箱', 'A cache'), count: this.count(), x: f.x, y, z: f.z });
  }

  private bless(f: { key: string; x: number; z: number; i: number; j: number; name: string }): void {
    const g = this.game, p = g.player, j = p.char.journey;
    if (!j.found[f.key]) { this.note(f.key, f.x, f.z); g.bus.emit('found', { kind: 'stones', name: f.name, count: this.count() }); }
    if (j.boon) return;
    const ids = Object.keys(BOONS), id = ids[Math.abs(f.i * 3 + f.j * 5 + this.count()) % ids.length];
    j.boon = { id, left: BOONS[id].seconds };
    p.dirty = true;
    g.playerSystem.recompile(true);
    if (id === 'hale') p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.2);
    g.bus.emit('boon', { id, name: trBoonName(id, BOONS[id].name), desc: trBoonDesc(id, BOONS[id].desc), entity: p });
  }

  private survey(f: { key: string; x: number; z: number; name: string }): void {
    const g = this.game, j = g.player.char.journey;
    this.note(f.key, f.x, f.z);
    const near = [...g.world.sites.inRange(f.x, f.z, 520), ...g.world.finds.inRange(f.x, f.z, 300)]
      .filter((o: Lead) => !j.found[o.key])
      .sort((a: Lead, b: Lead) => Math.hypot(a.x - f.x, a.z - f.z) - Math.hypot(b.x - f.x, b.z - f.z)).slice(0, 6);
    for (const o of near) j.known[o.key] = [o.x, o.z, o.name];
    g.bus.emit('found', { kind: 'beacon', name: f.name, count: this.count(), shown: near.length });
  }
}
