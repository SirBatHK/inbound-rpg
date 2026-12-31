import { World } from '../../world/world.js';
import { createDungeonGen } from '../../world/dungeon.js';
import { biomeById } from '../../world/biomes.js';
import type { Game } from '../game';
import type { Difficulty, Monster } from '../types';
import type { Env } from '../environment';
import type { ZoneRef } from '../state/character';
import { MONSTERS } from '../content/monsters';
import { Rng } from '../../engine/rng';
import { levelAt } from '../rules/stats';
import { formatClearTime, sanitizeTowerHellLevel, scaleTowerBoss, TOWER_XP_MAX, towerXpForKill } from '../rules/tower';
import { submitTowerRecord } from '../../cloud/towerBoard';
import { keyName, padName } from '../../engine/bindings';
import { t } from '../../i18n';
import { trMonsterDisplay, trSiteName } from '../../i18n/content';

interface Interactable { x: number; z: number; r: number; label: string; act: () => void; priority?: number; height?: number; hitR?: number }
export interface TowerRunState {
  hellLevel: number;
  xp: number;
  maxXp: number;
  elapsed: number;
  bossSpawned: boolean;
  clearMs: number | null;
}
interface DungeonState {
  ref: Extract<ZoneRef, { kind: 'dungeon' }>;
  biomeId: string;
  world: World;
  gen: ReturnType<typeof createDungeonGen>;
  total: number;
  killed: number;
  boss: Monster | null;
  cleared: boolean;
  tower?: TowerRunState;
}
type Site = { kind: string; key: string; x: number; z: number; name: string; delve?: string; door?: { x: number; z: number }; spire?: { x: number; z: number }; town?: boolean; biome?: string };

const NEAR = 2.8;
const TOWER_MONSTER_POOL: [string, number][] = [
  ['sproutling', 1.1],
  ['puffcap', 1.2],
  ['bristlehog', 1.3],
  ['wisp', 1.25],
  ['shellsnap', 1.2],
  ['cragling', 1.0],
];

export class Zones {
  private readonly game: Game;
  private d: DungeonState | null = null;
  private trip: { t: number; moved: boolean; go: () => void } | null = null;
  private promptTimer = 0;
  private prompt: Interactable | null = null;
  private heading: Interactable | null = null;
  private cache = new Map<string, World>();
  private outsideView: [number, number] | null = null;

  constructor(game: Game) { this.game = game; }

  reset(): void {
    this.d = null; this.trip = null; this.prompt = null; this.heading = null;
    this.game.bus.emit('interact:prompt', null);
  }

  get dungeonName(): string | null { return this.d?.ref.name ?? null; }
  get tower(): TowerRunState | null { return this.d?.tower ?? null; }
  currentDungeonInfo(): { ref: Extract<ZoneRef, { kind: 'dungeon' }>; biomeId: string } | null {
    if (!this.d || this.d.tower) return null;
    return { ref: this.d.ref, biomeId: this.d.biomeId };
  }
  get progress(): { killed: number; total: number; cleared: boolean; bossAlive: boolean; tower?: TowerRunState } | null {
    const d = this.d;
    return d ? { killed: d.killed, total: d.total, cleared: d.cleared, bossAlive: !!d.boss && !d.boss.dead, tower: d.tower } : null;
  }

  activeDifficulty(): { difficulty: Difficulty; hellLevel: number } {
    if (this.d?.tower) {
      return { difficulty: 'hell', hellLevel: this.d.tower.hellLevel };
    }
    const c = this.game.player.char;
    return { difficulty: c.difficulty, hellLevel: c.hellLevel };
  }

  get inTrip(): boolean { return !!this.trip; }
  isDungeonOpen(x: number, z: number): boolean { return this.d ? this.d.gen.open(x, z) : true; }
  dungeonDoorPos(key: string): { x: number; z: number } | null {
    const p = this.game.player;
    for (const s of this.game.overworld.sites.inRange(p.x, p.z, 120) as Site[]) {
      if (s.kind === 'dungeon' && s.key === key) {
        return s.door ? { x: s.door.x, z: s.door.z } : { x: s.x, z: s.z };
      }
    }
    return null;
  }
  enterDungeonByKey(key: string): boolean {
    if (this.d || this.trip) return false;
    const g = this.game, p = g.player;
    if (p.calm < 1.5 && g.monsters.some((m) => !m.dead && m.ai.state === 'chase')) return false;
    for (const s of g.overworld.sites.inRange(p.x, p.z, 60) as Site[]) {
      if (s.kind === 'dungeon' && s.key === key) {
        this.enter(s);
        return true;
      }
    }
    return false;
  }
  leaveDungeonForAuto(): boolean {
    if (!this.d || this.d.tower || this.trip) return false;
    this.leaveWithFade();
    return true;
  }

  goal(): { x: number; z: number } | null {
    const d = this.d;
    if (!d) return null;
    if (d.boss && !d.boss.dead) return { x: d.boss.x, z: d.boss.z };
    return d.gen.entrance ? { x: d.gen.entrance.x, z: d.gen.entrance.z } : null;
  }

  private interactables(): Interactable[] {
    const g = this.game, p = g.player, out: Interactable[] = [];
    if (!this.d) {
      const rp = g.discover.returnPortal;
      if (rp && Math.hypot(rp.portalX - p.x, rp.portalZ - p.z) < 42) {
        out.push({
          x: rp.portalX,
          z: rp.portalZ,
          r: 2.9,
          hitR: 1.7,
          height: 2.9,
          label: t(`經傳送門返回「${rp.destName}」`, `Return to ${rp.destName}`),
          act: () => { g.discover.useReturnPortal(); },
          priority: 1,
        });
      }
      for (const s of g.world.sites.inRange(p.x, p.z, 40) as Site[]) {
        if (s.town && s.spire) {
          out.push({
            x: s.spire.x,
            z: s.spire.z,
            r: 3.6,
            hitR: 2.0,
            height: 8.5,
            label: t('進入「無盡高塔」', 'Enter Endless Spire'),
            act: () => g.bus.emit('ui:open', 'tower'),
          });
        }
        if (s.kind !== 'dungeon' || !s.door) continue;
        const cleared = !!p.char.journey.dungeons[s.key];
        out.push({
          x: s.door.x, z: s.door.z, r: NEAR,
          label: t(`進入「${trSiteName(s.name)}」${cleared ? '（已通關）' : ''}`, `Enter ${s.name}${cleared ? ' (cleared)' : ''}`),
          act: () => this.enter(s),
        });
      }
      return out;
    }
    const d = this.d, gen = d.gen;
    const leaveName = d.tower
      ? t(`離開高塔（地獄 Lv.${d.tower.hellLevel}）`, `Leave Spire (Hell Lv.${d.tower.hellLevel})`)
      : t(`離開「${trSiteName(d.ref.name)}」`, `Leave ${d.ref.name}`);
    if (gen.entrance) out.push({ x: gen.entrance.x, z: gen.entrance.z, r: NEAR + 0.6, label: leaveName, act: () => this.leaveWithFade() });
    if (gen.hoard && !gen.opened.has(gen.hoardKey)) out.push({ x: gen.hoard.x, z: gen.hoard.z, r: NEAR, label: t('開啟地城寶箱', 'Open the hoard'), act: () => this.openHoard() });
    if (d.cleared) out.push({ x: p.x, z: p.z, r: 1e9, label: leaveName, act: () => this.leaveWithFade(), priority: -1 });
    return out;
  }

  private nearest(): Interactable | null {
    const p = this.game.player;
    let best: Interactable | null = null, bd = 1e9;
    for (const it of this.interactables()) {
      const d = Math.hypot(it.x - p.x, it.z - p.z) - (it.priority ?? 0) * 1e6;
      if (Math.hypot(it.x - p.x, it.z - p.z) <= it.r && d < bd) { bd = d; best = it; }
    }
    return best;
  }

  interact(): boolean {
    if (this.trip || this.game.player.dead) return false;
    const it = this.nearest();
    if (!it) return false;
    it.act();
    return true;
  }

  private rayHitsInteractable(ray: { origin: number[]; dir: number[] }, it: Interactable): boolean {
    const h = it.height ?? 2.4;
    const r = it.hitR ?? 1.6;
    const baseY = this.game.world.surface(it.x, it.z);
    const o = ray.origin, d = ray.dir;
    const samples = Math.max(2, Math.ceil(h / 1.4));
    for (let i = 0; i <= samples; i++) {
      const cy = baseY + (h * i) / samples;
      const cx = it.x - o[0], dy = cy - o[1], cz = it.z - o[2];
      const b = cx * d[0] + dy * d[1] + cz * d[2];
      if (b < 0) continue;
      const distSq = cx * cx + dy * dy + cz * cz - b * b;
      if (distSq < r * r) return true;
    }
    return false;
  }

  clickInteract(ray: { origin: number[]; dir: number[] }): boolean {
    const g = this.game;
    const hit = g.world.raycast(ray.origin, ray.dir);
    for (const it of this.interactables()) {
      if (it.r > 100) continue;
      const groundHit = hit ? Math.hypot(hit.x - it.x, hit.z - it.z) < Math.max(2.4, it.hitR ?? 2.4) : false;
      if (groundHit || this.rayHitsInteractable(ray, it)) {
        const p = g.player;
        if (Math.hypot(it.x - p.x, it.z - p.z) <= it.r) {
          this.heading = null;
          it.act();
          return true;
        }
        this.heading = it;
        p.moveTo = { x: it.x, z: it.z }; p.pursue = false; p.target = null; p.queued = null;
        return true;
      }
    }
    return false;
  }

  update(dt: number): void {
    const g = this.game, p = g.player;
    if (this.trip) {
      const t = this.trip;
      t.t += dt;
      if (!t.moved && t.t > 0.55) { t.moved = true; t.go(); g.look.fadeGoal = 1; }
      if (t.t > 1.3) this.trip = null;
      return;
    }
    if (g.paused) return;
    if (this.d?.tower && !this.d.cleared) {
      this.d.tower.elapsed += dt;
    }
    if (this.heading && Math.hypot(this.heading.x - p.x, this.heading.z - p.z) <= this.heading.r) {
      const it = this.heading; this.heading = null; it.act();
    } else if (this.heading && !p.moveTo) this.heading = null;
    if ((this.promptTimer -= dt) <= 0) {
      this.promptTimer = 0.12;
      const it = p.dead ? null : this.nearest();
      if (it !== this.prompt && (it?.label !== this.prompt?.label)) {
        this.prompt = it;
        const s = g.settings;
        const key = g.input.lastDevice === 'pad' ? padName(s.pad.interact) : g.touch ? t('點擊', 'Tap') : keyName(s.keys.interact[0]);
        g.bus.emit('interact:prompt', it ? { text: it.label, key } : null);
      }
    }
    const d = this.d;
    if (d && d.boss && d.boss.gone && !d.cleared && !d.boss.dead) d.boss = null;
  }

  dressEnv(env: Env): void {
    if (!this.d) return;
    env.night = this.d.tower ? 0.84 : 0.76; env.gold = 0; env.cloud = 0.72;
    env.keyDir = [0.28, 0.86, 0.42]; env.sunDir = [0.28, 0.86, 0.42]; env.moonDir = [0.28, 0.86, 0.42];
  }

  private fade(go: () => void): void {
    this.trip = { t: 0, moved: false, go };
    this.game.look.fadeGoal = 0;
  }

  enter(site: Site): void {
    const g = this.game, p = g.player;
    if (p.calm < 1.5 && g.monsters.some((m) => !m.dead && m.ai.state === 'chase')) { g.bus.emit('log', { text: t('被敵人追擊時無法進入地城。', 'Not with creatures on your heels.') }); g.bus.emit('deny'); return; }
    const level = Math.max(1, levelAt(Math.hypot(site.x, site.z)) + 1);
    const ref: Extract<ZoneRef, { kind: 'dungeon' }> = {
      kind: 'dungeon', key: site.key, name: site.name, theme: site.delve ?? 'crypt', level, seed: Rng.hash(site.key, g.seed), x: site.x, z: site.z,
    };
    g.bus.emit('travel', { name: site.name });
    this.fade(() => this.build(ref, site.biome ?? g.overworld.biome(site.x, site.z).id));
  }

  enterTower(rawHellLevel: number): boolean {
    const g = this.game, p = g.player;
    if (this.d || this.trip) {
      g.bus.emit('log', { text: t('你目前已經在地城或高塔內。', 'You are already inside a dungeon or tower.') });
      g.bus.emit('deny');
      return false;
    }
    if (!p.safe) {
      g.bus.emit('log', { text: t('請先返回村鎮安全區再進入無盡高塔。', 'Return to a town safe zone to enter the Endless Tower.') });
      g.bus.emit('deny');
      return false;
    }
    const hellLevel = sanitizeTowerHellLevel(rawHellLevel);
    const seed = ((Date.now() ^ Rng.hash(`tower:${hellLevel}`, g.seed)) >>> 0) || 1;
    const name = t(`無盡高塔 · 地獄 Lv.${hellLevel}`, `Endless Spire · Hell Lv.${hellLevel}`);
    const ref: Extract<ZoneRef, { kind: 'dungeon' }> = {
      kind: 'dungeon',
      key: `tower_${hellLevel}_${seed}`,
      name,
      theme: 'spire',
      level: Math.max(1, p.char.level),
      seed,
      x: p.x - 1.5,
      z: p.z - 4.2,
    };
    g.bus.emit('travel', { name });
    this.fade(() => this.buildTower(ref, hellLevel));
    return true;
  }

  leaveTower(): void {
    if (!this.d || this.trip) return;
    this.leaveWithFade();
  }

  reenterDungeon(ref: Extract<ZoneRef, { kind: 'dungeon' }>, biomeId: string, x: number, z: number): void {
    this.build(ref, biomeId, { x, z });
  }

  private build(ref: Extract<ZoneRef, { kind: 'dungeon' }>, biomeId: string, spawnAt?: { x: number; z: number }): void {
    const g = this.game, p = g.player;
    let world = this.cache.get(ref.key);
    if (!world) {
      const gen = createDungeonGen({ seed: ref.seed, theme: ref.theme });
      world = new World(ref.seed, gen);
      if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value!);
      this.cache.set(ref.key, world);
    }
    const gen = world.gen as unknown as ReturnType<typeof createDungeonGen>;
    this.clearStage();
    g.useWorld(world);
    p.char.zone = ref;
    const start = gen.entrance ?? gen.rooms[0];
    if (spawnAt && gen.open(spawnAt.x, spawnAt.z)) {
      p.x = spawnAt.x; p.z = spawnAt.z;
    } else {
      p.x = start.x + 2.2; p.z = start.z + 2.2;
    }
    p.y = world.surface(p.x, p.z);
    g.camera.target = [p.x, p.y + 1, p.z];
    this.outsideView = [g.camera.goal.pitch, g.camera.goal.distance];
    g.camera.goal.pitch = Math.max(g.camera.goal.pitch, 1.02);
    g.camera.goal.distance = Math.min(g.camera.goal.distance, 15);
    g.fillWorld();
    this.d = { ref, biomeId, world, gen, total: 0, killed: 0, boss: null, cleared: false };
    this.stock(this.d, biomeId);
    g.bus.emit('zone:enter', { zone: ref, name: ref.name });
    g.bus.emit('travel:arrive', { x: p.x, y: p.y, z: p.z, name: ref.name });
    g.save();
  }

  private buildTower(ref: Extract<ZoneRef, { kind: 'dungeon' }>, hellLevel: number): void {
    const g = this.game, p = g.player;
    const gen = createDungeonGen({ seed: ref.seed, theme: 'spire', size: 'tower' });
    const world = new World(ref.seed, gen);
    this.clearStage();
    g.useWorld(world);
    p.char.zone = ref;
    const start = gen.entrance ?? gen.rooms[0];
    p.x = start.x + 2.2; p.z = start.z + 2.2; p.y = world.surface(p.x, p.z);
    g.camera.target = [p.x, p.y + 1, p.z];
    this.outsideView = [g.camera.goal.pitch, g.camera.goal.distance];
    g.camera.goal.pitch = Math.max(g.camera.goal.pitch, 1.02);
    g.camera.goal.distance = Math.min(g.camera.goal.distance, 16);
    g.fillWorld();
    this.d = {
      ref,
      biomeId: 'spire',
      world,
      gen,
      total: 0,
      killed: 0,
      boss: null,
      cleared: false,
      tower: { hellLevel, xp: 0, maxXp: TOWER_XP_MAX, elapsed: 0, bossSpawned: false, clearMs: null },
    };
    this.stockTower(this.d);
    g.bus.emit('zone:enter', { zone: ref, name: ref.name });
    g.bus.emit('travel:arrive', { x: p.x, y: p.y, z: p.z, name: ref.name });
    g.bus.emit('log', {
      text: t(
        `🗼 進入無盡高塔（地獄 Lv.${hellLevel}）！擊殺高密度怪物與精英累積高塔經驗至 100%，召喚高塔層主（地獄 Lv.${hellLevel + 10} 精英級）！`,
        `🗼 Entered Endless Spire (Hell Lv.${hellLevel})! Slay dense packs & elites to reach 100% Tower XP and summon the Spire Guardian!`,
      ),
    });
  }

  private stockTower(d: DungeonState): void {
    const g = this.game, rng = new Rng(d.ref.seed ^ 0x6b91f2a3);
    const lvl = d.ref.level;
    const sp = g.spawner;
    for (const room of d.gen.rooms) {
      if (room.kind === 'entrance') continue;
      const place = (): [number, number] => {
        for (let k = 0; k < 24; k++) {
          const x = room.x0 + 1.4 + rng.next() * Math.max(0.5, room.x1 - room.x0 - 2.8);
          const z = room.z0 + 1.4 + rng.next() * Math.max(0.5, room.z1 - room.z0 - 2.8);
          if (d.gen.open(x, z)) return [x, z];
        }
        return [room.x, room.z];
      };
      // Higher monster density than overworld or standard dungeons + lots of elites
      const count = Math.max(5, Math.min(12, Math.round(room.tiles * 0.52)));
      const eliteCount = room.kind === 'boss' || room.tiles >= 28 ? 2 : rng.chance(0.68) ? 1 : 0;
      for (let k = 0; k < count; k++) {
        const [x, z] = place();
        const isElite = k < eliteCount;
        const m = sp.spawnMonster(
          rng.weighted(TOWER_MONSTER_POOL),
          x,
          z,
          lvl,
          isElite ? { rank: 'elite', affixes: sp.rollAffixes(lvl, 2), resident: true } : { resident: true },
        );
        this.resident(m);
      }
      d.total += count;
    }
  }

  private spawnTowerBoss(d: DungeonState): void {
    if (!d.tower || d.tower.bossSpawned) return;
    d.tower.bossSpawned = true;
    const g = this.game, p = g.player, sp = g.spawner;
    const rng = new Rng((d.ref.seed ^ 0x9e3779b9) >>> 0);
    const bossPool = ['cragling', 'bristlehog', 'shellsnap', 'wisp'];
    const defId = rng.pick(bossPool);
    const def = MONSTERS[defId] ?? MONSTERS.cragling;
    const lvl = d.ref.level;

    // Pick a nearby walkable open spot 8..15 units away so the Floor Boss arrives dramatically nearby
    let bx = p.x + 6, bz = p.z + 6;
    let found = false;
    for (let radius = 9; radius <= 16 && !found; radius += 2.5) {
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2 + rng.next() * 0.3;
        const tx = p.x + Math.cos(ang) * radius;
        const tz = p.z + Math.sin(ang) * radius;
        if (d.gen.open(tx, tz)) { bx = tx; bz = tz; found = true; break; }
      }
    }
    if (!found) {
      const fallback = d.gen.boss ?? d.gen.rooms[d.gen.rooms.length - 1];
      bx = fallback.x; bz = fallback.z;
    }

    const stats = scaleTowerBoss(def, lvl, d.tower.hellLevel);
    const baseName = trMonsterDisplay(def.id, def.name, 'normal');
    const bossName = t(`高塔層主 · ${baseName}`, `Spire Guardian · ${def.name}`);
    const boss = sp.spawnMonster(def.id, bx, bz, lvl, {
      rank: 'boss',
      affixes: sp.rollAffixes(lvl + 20, 2, true),
      resident: true,
      name: bossName,
      overrideStats: { maxHp: stats.maxHp, atk: stats.atk, xp: stats.xp, armor: stats.armor },
    });
    boss.ai.provoked = true;
    boss.ai.state = 'chase';
    boss.ai.target = p;
    d.boss = boss;
    d.total++;
    g.fx.spawn('ring', bx, g.world.surface(bx, bz) + 0.4, bz, { size: 4.2, life: 0.9, color: [0.92, 0.24, 0.16] });
    g.bus.emit('log', {
      text: t(
        `🔥 高塔經驗已滿！<em>${bossName}</em>（地獄 Lv.${stats.hellLevel} 精英級）已降臨！`,
        `🔥 Tower XP full! <em>${bossName}</em> (Hell Lv.${stats.hellLevel} Elite-tier) has appeared!`,
      ),
    });
  }

  private stock(d: DungeonState, biomeId: string): void {
    const g = this.game, rng = new Rng(d.ref.seed ^ 0x5bd1e995);
    const table: [string, number][] = (biomeById(biomeId)?.monsters ?? [['sproutling', 1]]).filter(([id]: [string, number]) => MONSTERS[id]);
    const lvl = d.ref.level;
    const sp = g.spawner;
    let elites = 1 + (lvl >= 12 ? 1 : 0);
    for (const room of d.gen.rooms) {
      if (room.kind === 'entrance') continue;
      const place = (): [number, number] => {
        for (let k = 0; k < 20; k++) {
          const x = room.x0 + 1.5 + rng.next() * (room.x1 - room.x0 - 3), z = room.z0 + 1.5 + rng.next() * (room.z1 - room.z0 - 3);
          if (d.gen.open(x, z)) return [x, z];
        }
        return [room.x, room.z];
      };
      if (room.kind === 'boss') {
        const strongest = [...table].sort((a, b) => MONSTERS[b[0]].hp - MONSTERS[a[0]].hp)[0][0];
        d.boss = sp.spawnMonster(strongest, room.x, room.z, lvl, { rank: 'boss', affixes: sp.rollAffixes(lvl, 1, true), resident: true });
        for (let k = 0; k < 2; k++) { const [x, z] = place(); this.resident(sp.spawnMonster(rng.weighted(table), x, z, lvl, { resident: true })); }
        d.total += 3;
        continue;
      }
      const n = Math.max(2, Math.min(7, Math.round(room.tiles * 0.32)));
      const lead = elites > 0 && room.kind === 'hall' && rng.chance(0.5);
      if (lead) elites--;
      for (let k = 0; k < n; k++) {
        const [x, z] = place();
        const m = sp.spawnMonster(rng.weighted(table), x, z, lvl, k === 0 && lead ? { rank: 'elite', affixes: sp.rollAffixes(lvl), resident: true } : { resident: true });
        this.resident(m);
      }
      d.total += n;
    }
  }

  private resident(m: Monster): void { m.resident = true; }

  onKill(m: Monster): void {
    const d = this.d, g = this.game;
    if (!d || !m.resident) return;
    d.killed++;

    if (d.tower) {
      if (!d.tower.bossSpawned) {
        const gain = towerXpForKill(m.rank);
        if (gain > 0) {
          d.tower.xp = Math.min(d.tower.maxXp, d.tower.xp + gain);
          if (d.tower.xp >= d.tower.maxXp) {
            this.spawnTowerBoss(d);
          }
        }
      }
      if (m === d.boss && !d.cleared) {
        d.cleared = true;
        const clearMs = Math.max(1000, Math.round(d.tower.elapsed * 1000));
        d.tower.clearMs = clearMs;
        g.loot.towerBossReward(m, d.tower.hellLevel);
        const c = g.player.char;
        c.tally.dungeons++;
        c.towerClearedHell = sanitizeTowerHellLevel(d.tower.hellLevel);
        g.combat.grantXp(Math.round(120 + d.ref.level * 45 + d.tower.hellLevel * 25));
        g.bounties.progress();
        g.bus.emit('tower:cleared', { hellLevel: d.tower.hellLevel, clearMs });
        g.bus.emit('log', {
          text: t(
            `🏆 通關無盡高塔（地獄 Lv.${d.tower.hellLevel}）！用時 <em>${formatClearTime(clearMs)}</em>，紀錄已登錄至高塔排行榜！`,
            `🏆 Cleared Endless Spire (Hell Lv.${d.tower.hellLevel}) in <em>${formatClearTime(clearMs)}</em>! Time posted to leaderboard!`,
          ),
        });
        void submitTowerRecord({
          heroName: c.name,
          classId: c.classId,
          heroLevel: c.level,
          hellLevel: d.tower.hellLevel,
          clearMs,
          partySize: g.coop.partySize,
        });
        g.save();
      }
      return;
    }

    if (m === d.boss && !d.cleared) {
      d.cleared = true;
      const j = g.player.char.journey;
      const first = !j.dungeons[d.ref.key];
      j.dungeons[d.ref.key] = { cleared: (j.dungeons[d.ref.key]?.cleared ?? 0) + 1 };
      if (first) { g.player.char.tally.dungeons++; g.combat.grantXp(Math.round(60 + d.ref.level * 30)); }
      g.bounties.progress();
      g.bus.emit('dungeon:cleared', { name: d.ref.name, first });
    }
  }

  private openHoard(): void {
    const d = this.d, g = this.game;
    if (!d || !d.gen.hoard || d.gen.opened.has(d.gen.hoardKey)) return;
    d.gen.opened.add(d.gen.hoardKey);
    const [cx, cz] = d.world.refreshAt(d.gen.hoard.x, d.gen.hoard.z);
    g.renderer.worldTex.refresh(cx, cz);
    g.loot.chest(d.gen.hoard.x, d.gen.hoard.z + 1.2, d.ref.level, 'chest');
    g.bus.emit('found', { kind: 'cache', name: 'The hoard', count: g.discover.count(), x: d.gen.hoard.x, y: d.world.surface(d.gen.hoard.x, d.gen.hoard.z), z: d.gen.hoard.z });
  }

  private leaveWithFade(): void {
    this.game.bus.emit('travel', { name: 'the open air' });
    this.fade(() => this.leave(false));
  }

  leave(_instant: boolean): void {
    const g = this.game, p = g.player, d = this.d;
    if (!d) return;
    this.clearStage();
    this.d = null;
    g.useWorld(g.overworld);
    p.char.zone = { kind: 'overworld' };
    p.x = d.ref.x + 1.5; p.z = d.ref.z + 4.2; p.y = g.world.surface(p.x, p.z);
    g.camera.target = [p.x, p.y + 1, p.z];
    if (this.outsideView) { [g.camera.goal.pitch, g.camera.goal.distance] = this.outsideView; this.outsideView = null; }
    g.spawner.reset();
    g.fillWorld();
    g.bus.emit('zone:enter', { zone: p.char.zone, name: g.world.biome(p.x, p.z).name });
    g.bus.emit('interact:prompt', null);
  }

  private clearStage(): void {
    const g = this.game, p = g.player;
    g.entities.clear((e) => e === p);
    g.monsters = [];
    g.pet.despawn();
    g.loot.reset();
    g.skills.reset();
    g.hazards.clear();
    g.fx.clear();
    p.target = null; p.pursue = false; p.moveTo = null; p.dash = null; p.cast = null; p.queued = null;
    this.prompt = null; this.heading = null;
  }
}
