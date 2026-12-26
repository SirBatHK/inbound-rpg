import type { Game } from '../game';
import type { Drop, Monster, Npc } from '../types';
import { yawFromDir } from '../entities';
import { bountyMonsterIds, resolveQuestCompass } from '../rules/questCompass';
import {
  decideAutoQuestPhase,
  findGridPath,
  pickSteerPoint,
  type AutoQuestPhase,
  type Point2D,
} from '../rules/autoQuest';
import { t } from '../../i18n';

const THINK_INTERVAL = 0.14;
const PATH_RECALC_INTERVAL = 0.85;

export class AutoQuestSystem {
  private readonly game: Game;
  enabled = false;
  phase: AutoQuestPhase = 'idle';

  private thinkTimer = 0;
  private pathTimer = 0;
  private stuckTimer = 0;
  private patrolTimer = 0;
  private patrolAngle = 0;
  private detourSign = 1;
  private lastX = 0;
  private lastZ = 0;
  private lastWorld: unknown = null;
  private path: Point2D[] = [];
  private pathGoal: Point2D | null = null;

  constructor(game: Game) {
    this.game = game;
    game.bus.on('bounty:changed', () => {
      if (this.enabled && !game.player?.char.journey.bounty) {
        this.stop(true);
      }
    });
  }

  reset(): void {
    const wasEnabled = this.enabled;
    this.enabled = false;
    this.setPhase('idle');
    this.clearNav();
    if (wasEnabled) this.game.bus.emit('autoquest:changed');
  }

  private clearNav(): void {
    this.path = [];
    this.pathGoal = null;
    this.pathTimer = 0;
    this.stuckTimer = 0;
    this.patrolTimer = 0;
  }

  private setPhase(next: AutoQuestPhase): void {
    if (this.phase === next) return;
    this.phase = next;
    this.game.bus.emit('autoquest:changed');
  }

  start(): boolean {
    const g = this.game;
    const p = g.player;
    if (!p) return false;
    if (g.zones.tower) {
      g.bus.emit('log', { text: t('無盡高塔內無法使用任務全自動。', 'Full-Auto Quest is unavailable inside the Endless Spire.') });
      g.bus.emit('deny');
      return false;
    }
    if (!p.char.journey.bounty) {
      g.bus.emit('log', { text: t('請先向城鎮賞金官接取任務，再開啟全自動！', 'Accept a bounty from a town warden before starting Full-Auto.') });
      g.bus.emit('deny');
      return false;
    }
    this.enabled = true;
    this.clearNav();
    this.thinkTimer = 0;
    this.lastX = p.x;
    this.lastZ = p.z;
    this.lastWorld = g.world;
    g.bus.emit('autoquest:changed');
    g.bus.emit('log', { text: t('🤖 已開啟全自動任務：角色將自動前往目標、完成任務並回城提交。', '🤖 Full-Auto Quest enabled: heading out to complete and turn in your bounty.') });
    return true;
  }

  stop(silent = false): void {
    if (!this.enabled && this.phase === 'idle') return;
    const g = this.game;
    this.enabled = false;
    this.phase = 'idle';
    this.clearNav();
    if (g.player) {
      g.player.moveTo = null;
      g.player.pursue = false;
      g.player.queued = null;
    }
    g.bus.emit('autoquest:changed');
    if (!silent) {
      g.bus.emit('log', { text: t('⏹ 已停止全自動任務。', '⏹ Full-Auto Quest stopped.') });
    }
  }

  toggle(): boolean {
    if (this.enabled) {
      this.stop(false);
      return false;
    }
    return this.start();
  }

  statusLabel(): string {
    switch (this.phase) {
      case 'travel': return t('前往任務目標', 'Heading to objective');
      case 'combat': return t('自動戰鬥中', 'Fighting target');
      case 'collect': return t('拾取任務掉落', 'Collecting quest drop');
      case 'dungeon_enter': return t('進入任務地城', 'Entering dungeon');
      case 'dungeon_clear': return t('探索攻略地城', 'Clearing dungeon');
      case 'dungeon_exit': return t('離開地城中', 'Leaving dungeon');
      case 'return_town': return t('自動回城交任', 'Returning to town');
      case 'turn_in': return t('向賞金官交任', 'Turning in bounty');
      default: return t('待機中', 'Idle');
    }
  }

  private isPointWalkable(x: number, z: number, inDungeon: boolean): boolean {
    const g = this.game;
    const r = (g.player?.radius ?? 0.36) + 0.25;
    if (inDungeon) {
      if (!g.zones.isDungeonOpen(x, z)) return false;
    } else if (!g.world.walkable(x, z)) {
      return false;
    }
    let blocked = false;
    g.world.forEachProp(x, z, r, (prop: { x: number; z: number; scale: number; def: { collide: number } }) => {
      if (blocked) return;
      const cr = prop.def.collide * prop.scale;
      if (cr <= 0) return;
      if (Math.hypot(x - prop.x, z - prop.z) < cr + r) blocked = true;
    });
    return !blocked;
  }

  private lineClear(ax: number, az: number, bx: number, bz: number, inDungeon: boolean): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(2, Math.min(8, Math.ceil(dist / 2.2)));
    for (let i = 1; i < steps; i++) {
      const f = i / steps;
      if (!this.isPointWalkable(ax + (bx - ax) * f, az + (bz - az) * f, inDungeon)) return false;
    }
    return true;
  }

  private findNearestWarden(): { npc: Npc; dist: number } | null {
    const g = this.game, p = g.player;
    let best: Npc | null = null;
    let bestD = Infinity;
    for (const e of g.entities.list) {
      if (e.kind === 'npc' && e.role === 'warden' && !e.gone) {
        const d = Math.hypot(e.x - p.x, e.z - p.z);
        if (d < bestD) { bestD = d; best = e; }
      }
    }
    return best ? { npc: best, dist: bestD } : null;
  }

  private findNearbyQuestDrop(bountyItem?: string): Drop | null {
    const g = this.game, p = g.player;
    let best: Drop | null = null;
    let bestD = Infinity;
    for (const d of g.loot.drops) {
      if (d.gone || d.age < 0.35) continue;
      const dist = Math.hypot(d.x - p.x, d.z - p.z);
      const isQuestMat = bountyItem && d.loot.type === 'material' && d.loot.id === bountyItem;
      const maxR = isQuestMat ? 24 : 5.5;
      if (dist > maxR) continue;
      if (!isQuestMat && d.loot.type === 'item' && !g.settings.autoPickup) continue;
      if (d.loot.type === 'potion' && p.char.potions >= p.build.derived.potionCharges) continue;
      const score = isQuestMat ? dist - 20 : dist;
      if (score < bestD) { bestD = score; best = d; }
    }
    return best;
  }

  private findObjectiveMonster(inDungeon: boolean): Monster | null {
    const g = this.game, p = g.player;
    const b = p.char.journey.bounty;
    if (!b) return null;

    let best: Monster | null = null;
    let bestD = Infinity;

    if (inDungeon) {
      for (const m of g.monsters) {
        if (m.dead || m.gone) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < 16 && d < bestD) { bestD = d; best = m; }
      }
      return best;
    }

    if (b.kind === 'elder' && b.x !== undefined && b.z !== undefined) {
      if (Math.hypot(b.x - p.x, b.z - p.z) > 60) return null;
      for (const m of g.monsters) {
        if (m.dead || m.gone || !m.elite) continue;
        if (Math.hypot(m.x - b.x, m.z - b.z) > 52) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bestD) { bestD = d; best = m; }
      }
      return best;
    }

    if ((b.kind ?? 'cull') === 'cull' || b.kind === 'gather') {
      const ids = bountyMonsterIds(b.kind, b.monster, b.item);
      if (ids.size === 0) return null;
      for (const m of g.monsters) {
        if (m.dead || m.gone || !ids.has(m.defId)) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < 42 && d < bestD) { bestD = d; best = m; }
      }
    }
    return best;
  }

  private findSelfDefenseThreat(radius: number): Monster | null {
    const g = this.game, p = g.player;
    let best: Monster | null = null;
    let bestD = Infinity;
    for (const m of g.monsters) {
      if (m.dead || m.gone) continue;
      if (m.ai.state !== 'chase' && m.ai.state !== 'attack' && m.ai.state !== 'special') continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d <= radius && d < bestD) { bestD = d; best = m; }
    }
    return best;
  }

  private moveToward(tx: number, tz: number, dt: number, inDungeon: boolean): void {
    const g = this.game, p = g.player;
    p.pursue = false;
    p.queued = null;
    if (p.target && p.target.kind !== 'monster') p.target = null;

    const moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ);
    if (moved < 0.25 * Math.max(dt, 0.05) * 4) {
      this.stuckTimer += dt;
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - dt * 2);
      this.lastX = p.x;
      this.lastZ = p.z;
    }

    const goalMoved = !this.pathGoal || Math.hypot(tx - this.pathGoal.x, tz - this.pathGoal.z) > 4.5;
    const needGrid = inDungeon || this.stuckTimer > 0.7;

    this.pathTimer -= dt;
    if (needGrid && (this.path.length === 0 || goalMoved || this.pathTimer <= 0)) {
      const cell = inDungeon ? 2.0 : 2.6;
      const maxExp = inDungeon ? 520 : 320;
      const computed = findGridPath(
        p.x,
        p.z,
        tx,
        tz,
        (x, z) => this.isPointWalkable(x, z, inDungeon),
        cell,
        maxExp,
      );
      this.path = computed;
      this.pathGoal = { x: tx, z: tz };
      this.pathTimer = PATH_RECALC_INTERVAL;
      if (this.stuckTimer > 0.7) {
        this.detourSign = -this.detourSign;
        this.stuckTimer = 0.2;
      }
    }

    while (this.path.length > 1 && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 1.8) {
      this.path.shift();
    }

    const wp = this.path.length > 0 ? this.path[0] : { x: tx, z: tz };
    const steer = pickSteerPoint(
      p.x,
      p.z,
      wp.x,
      wp.z,
      (x, z) => this.isPointWalkable(x, z, inDungeon),
      this.detourSign,
      inDungeon ? 2.4 : 3.4,
    );
    this.detourSign = steer.detourSign;
    p.moveTo = { x: steer.x, z: steer.z };
  }

  update(dt: number): void {
    if (!this.enabled) return;
    const g = this.game, p = g.player;
    if (!p || g.paused || p.dead || g.discover.trip || g.zones.inTrip) return;

    if (g.zones.tower || !p.char.journey.bounty) {
      this.stop(true);
      return;
    }

    if (this.lastWorld !== g.world) {
      this.lastWorld = g.world;
      this.clearNav();
      this.lastX = p.x;
      this.lastZ = p.z;
    }

    // Yield steering for the frame when the player manually moves
    if (p.intent.moveX || p.intent.moveZ) return;

    // Auto-drink tonic when HP drops below 52%
    if (p.maxHp > 0 && p.hp / p.maxHp < 0.52 && p.char.potions > 0 && p.potionCd <= 0) {
      g.playerSystem.drink();
    }

    this.thinkTimer -= dt;
    if (this.thinkTimer > 0) return;
    const stepDt = THINK_INTERVAL;
    this.thinkTimer = THINK_INTERVAL;

    g.bounties.progress();
    const b = p.char.journey.bounty;
    if (!b) { this.stop(true); return; }

    const inDungeon = g.world !== g.overworld;
    const readyToTurnIn = b.have >= b.need;
    const wardenInfo = !inDungeon ? this.findNearestWarden() : null;
    const questDrop = !readyToTurnIn ? this.findNearbyQuestDrop(b.kind === 'gather' ? b.item : undefined) : null;
    const objMob = !readyToTurnIn ? this.findObjectiveMonster(inDungeon) : null;

    let doorPos: Point2D | null = null;
    let atDungeonDoor = false;
    let canEnterDungeon = true;
    if (!inDungeon && !readyToTurnIn && b.kind === 'delve' && b.key) {
      doorPos = g.zones.dungeonDoorPos(b.key) ?? (b.x !== undefined && b.z !== undefined ? { x: b.x, z: b.z } : null);
      if (doorPos) {
        atDungeonDoor = Math.hypot(doorPos.x - p.x, doorPos.z - p.z) <= 3.0;
        const chasing = g.monsters.some((m) => !m.dead && !m.gone && m.ai.state === 'chase');
        canEnterDungeon = p.calm >= 1.55 || !chasing;
      }
    }

    const threatRadius = atDungeonDoor && !canEnterDungeon ? 16 : (readyToTurnIn ? 6.5 : 8.5);
    const threatMob = this.findSelfDefenseThreat(threatRadius);

    const nextPhase = decideAutoQuestPhase({
      hasBounty: true,
      bountyKind: b.kind ?? 'cull',
      readyToTurnIn,
      inDungeon,
      inTower: !!g.zones.tower,
      inTownSafe: p.safe,
      wardenDist: wardenInfo ? wardenInfo.dist : null,
      hasNearbyDrop: !!questDrop,
      hasObjectiveMonster: !!objMob,
      hasSelfDefenseThreat: !!threatMob,
      atDungeonDoor,
      canEnterDungeon,
    });
    this.setPhase(nextPhase);

    switch (nextPhase) {
      case 'turn_in': {
        if (!wardenInfo) break;
        const npc = wardenInfo.npc;
        p.yaw = yawFromDir(npc.x - p.x, npc.z - p.z);
        npc.yaw = yawFromDir(p.x - npc.x, p.z - npc.z);
        p.moveTo = null;
        p.pursue = false;
        p.target = null;
        p.queued = null;
        const title = g.bounties.title(b);
        const xp = b.xp;
        const glint = b.glint;
        if (g.bounties.claim()) {
          g.bus.emit('log', {
            text: t(
              `🤖 全自動任務完成！已自行回城提交「${title}」（+${xp} 經驗、+${glint} 金幣）。`,
              `🤖 Full-Auto complete! Returned to town and turned in "${title}" (+${xp} XP, +${glint} glint).`,
            ),
          });
          this.stop(true);
        }
        break;
      }

      case 'dungeon_exit': {
        p.moveTo = null;
        p.pursue = false;
        p.target = null;
        p.queued = null;
        g.zones.leaveDungeonForAuto();
        break;
      }

      case 'dungeon_enter': {
        p.moveTo = null;
        p.pursue = false;
        p.target = null;
        p.queued = null;
        if (b.key) g.zones.enterDungeonByKey(b.key);
        break;
      }

      case 'collect': {
        if (questDrop) {
          this.moveToward(questDrop.x, questDrop.z, stepDt, inDungeon);
        }
        break;
      }

      case 'combat': {
        const mob = objMob ?? threatMob;
        if (!mob) break;
        const dist = Math.hypot(mob.x - p.x, mob.z - p.z);
        if (dist > 7.5 && !this.lineClear(p.x, p.z, mob.x, mob.z, inDungeon)) {
          this.moveToward(mob.x, mob.z, stepDt, inDungeon);
        } else if (p.target !== mob || !p.pursue) {
          this.path = [];
          g.controls.engage(mob, 0);
        }
        break;
      }

      case 'return_town': {
        let tx: number | null = null;
        let tz: number | null = null;
        if (wardenInfo) {
          tx = wardenInfo.npc.x;
          tz = wardenInfo.npc.z;
        } else {
          const compass = resolveQuestCompass(g);
          if (compass) { tx = compass.x; tz = compass.z; }
          else { tx = 0; tz = 0; }
        }
        this.moveToward(tx, tz, stepDt, false);
        break;
      }

      case 'dungeon_clear': {
        const goal = g.zones.goal();
        let tx: number | null = goal?.x ?? null;
        let tz: number | null = goal?.z ?? null;
        if (tx === null || tz === null) {
          let bestD = Infinity;
          for (const m of g.monsters) {
            if (m.dead || m.gone) continue;
            const d = Math.hypot(m.x - p.x, m.z - p.z);
            if (d < bestD) { bestD = d; tx = m.x; tz = m.z; }
          }
        }
        if (tx !== null && tz !== null) {
          this.moveToward(tx, tz, stepDt, true);
        }
        break;
      }

      case 'travel': {
        let tx: number | null = null;
        let tz: number | null = null;
        if (b.kind === 'delve' && doorPos) {
          tx = doorPos.x;
          tz = doorPos.z;
        } else {
          const compass = resolveQuestCompass(g);
          if (compass) { tx = compass.x; tz = compass.z; }
          else if (b.x !== undefined && b.z !== undefined) { tx = b.x; tz = b.z; }
        }
        if (tx === null || tz === null) break;

        // If at habitat center for cull/gather/elder and waiting for monsters to spawn, patrol around it
        const distToGoal = Math.hypot(tx - p.x, tz - p.z);
        if ((b.kind === 'cull' || b.kind === 'gather' || b.kind === 'elder') && distToGoal < 12) {
          this.patrolTimer -= stepDt;
          if (this.patrolTimer <= 0) {
            this.patrolAngle += 1.15;
            this.patrolTimer = 3.2;
          }
          const rad = b.kind === 'elder' ? 9 : 18;
          const px = tx + Math.cos(this.patrolAngle) * rad;
          const pz = tz + Math.sin(this.patrolAngle) * rad;
          this.moveToward(px, pz, stepDt, false);
        } else {
          this.moveToward(tx, tz, stepDt, false);
        }
        break;
      }

      default:
        break;
    }
  }
}
