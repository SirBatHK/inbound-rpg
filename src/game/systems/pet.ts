import { damp, dampAngle } from '../../core/math.js';
import type { Game } from '../game';
import type { Drop, Pencils, PetEntity, PetKind } from '../types';
import { baseEntity, pencils, yawFromDir } from '../entities';
import { firstFree } from '../rules/inventory';
import { shouldAutoSalvage } from '../rules/pet';
import { FX_COLORS } from '../fx';
import { t } from '../../i18n';

export interface PetSpec {
  kind: PetKind;
  archetype: string;
  nameZh: string;
  nameEn: string;
  descZh: string;
  descEn: string;
  scale: number;
  radius: number;
  height: number;
  speed: number;
  colors: Pencils;
}

export const PET_SPECS: Record<PetKind, PetSpec> = {
  fox: {
    kind: 'fox',
    archetype: 'pet_fox',
    nameZh: '墨尾小狐',
    nameEn: 'Ink Fox',
    descZh: '身手矯健的橘尾小狐，跑去撿金幣與戰利品時總是搖著大尾巴。',
    descEn: 'A nimble brush-tailed fox that darts across the field for gold and loot.',
    scale: 1.0,
    radius: 0.30,
    height: 0.72,
    speed: 9.8,
    colors: pencils([[230, 126, 58], [248, 238, 218], [208, 66, 60]]),
  },
  owl: {
    kind: 'owl',
    archetype: 'pet_owl',
    nameZh: '星羽貓頭鷹',
    nameEn: 'Star Owl',
    descZh: '振翅滑翔的圓滾滾貓頭鷹，眼神銳利，絕不漏掉地上的裝備與寶物。',
    descEn: 'A keen-eyed gliding owl that spots every shiny drop from afar.',
    scale: 1.0,
    radius: 0.28,
    height: 0.95,
    speed: 10.4,
    colors: pencils([[122, 98, 84], [244, 234, 212], [240, 186, 62]]),
  },
  slime: {
    kind: 'slime',
    archetype: 'pet_slime',
    nameZh: '果凍史萊姆',
    nameEn: 'Ink Slime',
    descZh: '彈跳力十足的水彩史萊姆，能一口吞掉指定品級裝備並吐出鍛造材料。',
    descEn: 'A bouncy watercolour slime that gobbles drops and digests junk gear into materials.',
    scale: 1.0,
    radius: 0.30,
    height: 0.72,
    speed: 9.2,
    colors: pencils([[88, 196, 174], [186, 240, 224], [246, 202, 82]]),
  },
};

export const PET_LIST: PetSpec[] = [PET_SPECS.fox, PET_SPECS.owl, PET_SPECS.slime];

export function petDisplayName(kind: PetKind, customName?: string): string {
  const trimmed = (customName ?? '').trim();
  if (trimmed) return trimmed;
  const spec = PET_SPECS[kind] ?? PET_SPECS.fox;
  return t(spec.nameZh, spec.nameEn);
}

const SEARCH_RADIUS = 18;
const PICKUP_REACH = 1.05;
const LEASH_DIST = 22;

export class PetSystem {
  private readonly game: Game;
  entity: PetEntity | null = null;
  private scanTimer = 0;

  constructor(game: Game) {
    this.game = game;
    game.bus.on('zone:enter', () => this.sync(true));
    game.bus.on('travel:arrive', () => this.sync(true));
    game.bus.on('player:respawn', () => this.sync(true));
  }

  reset(): void {
    this.despawn();
    this.scanTimer = 0;
    this.sync(true);
  }

  despawn(): void {
    if (this.entity) {
      this.entity.gone = true;
      this.entity = null;
    }
  }

  sync(snapNearPlayer = false): void {
    const g = this.game, p = g.player;
    if (!p) return;
    const cfg = p.char.pet;
    if (!cfg?.enabled) {
      this.despawn();
      return;
    }
    const spec = PET_SPECS[cfg.kind] ?? PET_SPECS.fox;
    const needNew = !this.entity || this.entity.gone || this.entity.petKind !== cfg.kind;
    if (needNew) {
      this.despawn();
      const ang = p.yaw + 2.3;
      const sx = p.x + Math.cos(ang) * 1.9;
      const sz = p.z + Math.sin(ang) * 1.9;
      const sy = g.world.surface(sx, sz);
      const ent: PetEntity = {
        ...baseEntity('pet', spec.archetype),
        kind: 'pet',
        petKind: cfg.kind,
        name: petDisplayName(cfg.kind, cfg.name),
        level: p.level,
        x: sx, y: sy, z: sz, yaw: p.yaw,
        scale: spec.scale, grow: 0.1,
        radius: spec.radius, height: spec.height,
        colors: spec.colors,
        targetDrop: null,
        hopPhase: 0,
      };
      g.entities.add(ent);
      this.entity = ent;
      g.fx.sparkle(sx, sy + 0.45, sz, FX_COLORS.GOLD, 6);
      return;
    }
    this.entity!.name = petDisplayName(cfg.kind, cfg.name);
    if (snapNearPlayer) {
      const e = this.entity!;
      e.x = p.x + 1.8;
      e.z = p.z + 1.5;
      e.y = g.world.surface(e.x, e.z);
      e.targetDrop = null;
      e.grow = 1;
    }
  }

  private canCollect(d: Drop): boolean {
    const g = this.game, p = g.player, c = p.char, cfg = c.pet;
    if (d.gone || d.keep || d.age < 0.35) return false;
    if (Math.hypot(d.x - p.x, d.z - p.z) > SEARCH_RADIUS) return false;
    const loot = d.loot;
    if (loot.type === 'gold') return cfg.pickupGold;
    if (loot.type === 'material') return cfg.pickupMaterials;
    if (loot.type === 'potion') return cfg.pickupMaterials && c.potions < p.build.derived.potionCharges;
    if (!cfg.pickupItems) return false;
    return shouldAutoSalvage(cfg, loot.item) || firstFree(c.bag) >= 0;
  }

  private findDrop(): Drop | null {
    const g = this.game, e = this.entity;
    if (!e) return null;
    let best: Drop | null = null;
    let bestScore = 1e9;
    for (const d of g.loot.drops) {
      if (!this.canCollect(d)) continue;
      const dist = Math.hypot(d.x - e.x, d.z - e.z);
      const priority = d.loot.type === 'gold' ? -2 : d.loot.type === 'material' ? -1 : 0;
      const score = dist + priority;
      if (score < bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  update(dt: number): void {
    const g = this.game, p = g.player;
    if (!p) return;
    const cfg = p.char.pet;
    if (!cfg?.enabled) {
      if (this.entity) this.despawn();
      return;
    }
    if (!this.entity || this.entity.gone) this.sync(true);
    const e = this.entity;
    if (!e) return;
    if (g.paused) return;

    const spec = PET_SPECS[cfg.kind] ?? PET_SPECS.fox;
    e.grow = Math.min(1, e.grow + dt * 5);
    e.name = petDisplayName(cfg.kind, cfg.name);

    const distToPlayer = Math.hypot(e.x - p.x, e.z - p.z);
    if (distToPlayer > LEASH_DIST) {
      const ang = p.yaw + 2.3;
      e.x = p.x + Math.cos(ang) * 1.9;
      e.z = p.z + Math.sin(ang) * 1.9;
      e.y = g.world.surface(e.x, e.z);
      e.targetDrop = null;
      g.fx.sparkle(e.x, e.y + 0.4, e.z, FX_COLORS.GOLD, 5);
    }

    if (e.targetDrop && !this.canCollect(e.targetDrop)) e.targetDrop = null;
    if ((this.scanTimer -= dt) <= 0) {
      this.scanTimer = 0.16;
      if (!e.targetDrop) e.targetDrop = this.findDrop();
    }

    let gx: number, gz: number;
    let chasing = false;
    if (e.targetDrop && !p.dead) {
      gx = e.targetDrop.x;
      gz = e.targetDrop.z;
      chasing = true;
    } else {
      const behind = p.yaw + 2.35;
      gx = p.x + Math.cos(behind) * 2.1;
      gz = p.z + Math.sin(behind) * 2.1;
    }

    const dx = gx - e.x, dz = gz - e.z;
    const d = Math.hypot(dx, dz);

    if (chasing && d <= PICKUP_REACH && e.targetDrop) {
      const drop = e.targetDrop;
      e.targetDrop = null;
      if (g.loot.collectDrop(drop)) {
        g.fx.sparkle(e.x, e.y + 0.45, e.z, FX_COLORS.GOLD, 4);
      }
      e.move = damp(e.move, 0, 12, dt);
      e.y = g.world.surface(e.x, e.z);
      return;
    }

    const stopDist = chasing ? 0.1 : 0.45;
    if (d > stopDist) {
      const nx = dx / d, nz = dz / d;
      const spd = chasing ? spec.speed : (d > 4.5 ? spec.speed * 0.95 : Math.min(spec.speed * 0.8, d * 2.2));
      const step = Math.min(d, spd * dt);
      e.x += nx * step;
      e.z += nz * step;
      e.yaw = dampAngle(e.yaw, yawFromDir(nx, nz), 14, dt);
      e.move = damp(e.move, 1, 10, dt);
      e.walk += step * 5.2;
    } else {
      e.move = damp(e.move, 0, 10, dt);
      e.yaw = dampAngle(e.yaw, p.yaw, 5, dt);
    }
    e.y = g.world.surface(e.x, e.z);
  }
}
