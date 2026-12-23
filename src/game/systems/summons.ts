import { damp, dampAngle } from '../../core/math.js';
import type { Game } from '../game';
import type { Element, Pencils, Summon, SummonKind } from '../types';
import { baseEntity, pencils, yawFromDir } from '../entities';
import { FX_COLORS } from '../fx';
import type { CastCtx } from './skills';

const out = { x: 0, z: 0 };

interface SummonSpec {
  archetype: string;
  name: string;
  scale: number;
  radius: number;
  height: number;
  speed: number;
  range: number;
  attackCd: number;
  hpMult: number;
  ranged: boolean;
  taunt: boolean;
  cleave: boolean;
  colors: Pencils;
}

const SPECS: Record<SummonKind, SummonSpec> = {
  skeleton: {
    archetype: 'skeleton', name: 'Skeleton Warrior',
    scale: 0.92, radius: 0.36, height: 1.35, speed: 5.8, range: 1.65, attackCd: 1.05, hpMult: 0.65,
    ranged: false, taunt: false, cleave: false,
    colors: pencils([[234, 228, 212], [110, 178, 148], [160, 152, 144]]),
  },
  wraith: {
    archetype: 'wraith', name: 'Spectral Wraith',
    scale: 0.95, radius: 0.36, height: 1.5, speed: 6.2, range: 7.5, attackCd: 1.3, hpMult: 0.45,
    ranged: true, taunt: false, cleave: false,
    colors: pencils([[88, 76, 124], [134, 198, 174], [226, 240, 180]]),
  },
  golem: {
    archetype: 'golem', name: 'Bone Golem',
    scale: 1.22, radius: 0.62, height: 1.85, speed: 4.5, range: 2.2, attackCd: 1.5, hpMult: 1.65,
    ranged: false, taunt: true, cleave: true,
    colors: pencils([[198, 188, 170], [96, 86, 118], [122, 218, 176]]),
  },
  merc_sprout: {
    archetype: 'sproutling', name: '受雇嫩芽怪',
    scale: 1.0, radius: 0.36, height: 0.95, speed: 6.2, range: 1.55, attackCd: 0.95, hpMult: 0.72,
    ranged: false, taunt: false, cleave: false,
    colors: pencils([[150, 198, 118], [238, 190, 58], [248, 224, 120]]),
  },
  merc_puff: {
    archetype: 'puffcap', name: '受雇孢子菇',
    scale: 1.05, radius: 0.4, height: 1.05, speed: 5.5, range: 1.85, attackCd: 1.15, hpMult: 0.85,
    ranged: false, taunt: false, cleave: true,
    colors: pencils([[232, 112, 74], [244, 194, 62], [248, 232, 190]]),
  },
  merc_hog: {
    archetype: 'bristlehog', name: '受雇剛毛野豬',
    scale: 1.12, radius: 0.48, height: 1.0, speed: 6.8, range: 1.75, attackCd: 1.0, hpMult: 1.05,
    ranged: false, taunt: false, cleave: true,
    colors: pencils([[134, 96, 70], [244, 190, 62], [238, 210, 148]]),
  },
  merc_wisp: {
    archetype: 'wisp', name: '受雇幽光火靈',
    scale: 1.02, radius: 0.36, height: 1.45, speed: 6.4, range: 8.0, attackCd: 1.2, hpMult: 0.68,
    ranged: true, taunt: false, cleave: false,
    colors: pencils([[244, 196, 68], [116, 196, 226], [255, 240, 170]]),
  },
  merc_crab: {
    archetype: 'shellsnap', name: '受雇鐵甲蟹',
    scale: 1.08, radius: 0.48, height: 0.82, speed: 5.4, range: 1.65, attackCd: 1.05, hpMult: 1.35,
    ranged: false, taunt: true, cleave: false,
    colors: pencils([[214, 106, 62], [244, 190, 62], [240, 212, 150]]),
  },
  merc_crag: {
    archetype: 'cragling', name: '受雇碎岩保鑣',
    scale: 1.18, radius: 0.58, height: 1.65, speed: 4.9, range: 2.25, attackCd: 1.4, hpMult: 1.9,
    ranged: false, taunt: true, cleave: true,
    colors: pencils([[170, 156, 134], [244, 190, 62], [110, 140, 186]]),
  },
};

const MONSTER_TO_MERC: Record<string, SummonKind> = {
  sproutling: 'merc_sprout',
  puffcap: 'merc_puff',
  bristlehog: 'merc_hog',
  wisp: 'merc_wisp',
  shellsnap: 'merc_crab',
  cragling: 'merc_crag',
};

export class SummonsSystem {
  private readonly game: Game;
  list: Summon[] = [];

  constructor(game: Game) { this.game = game; }

  reset(): void {
    for (const s of this.list) s.gone = true;
    this.list = [];
  }

  get activeCount(): number {
    let n = 0;
    for (const s of this.list) if (!s.dead && !s.gone) n++;
    return n;
  }

  private createUnit(kind: SummonKind, ctx: CastCtx, at?: { x: number; z: number; name?: string; colors?: Pencils; scale?: number; eliteBonus?: number }): Summon {
    const g = this.game, p = g.player, P = ctx.P;
    const spec = SPECS[kind];
    const cap = p.build.derived.summonCap;
    const life = P.duration ?? 28;
    const alive = this.list.filter((s) => !s.dead && !s.gone);
    if (alive.length >= cap) {
      const oldest = alive.find((s) => s.skillId === ctx.def.id) ?? alive[0];
      if (oldest) {
        oldest.dead = true; oldest.gone = true;
        g.fx.poof(oldest, kind.startsWith('merc_') ? FX_COLORS.GOLD : FX_COLORS.VIOLET);
      }
    }
    const ang = g.rng.angle();
    const dist = 1.6 + g.rng.next() * 1.1;
    const sx = at?.x ?? (p.x + Math.cos(ang) * dist);
    const sz = at?.z ?? (p.z + Math.sin(ang) * dist);
    const sy = g.world.surface(sx, sz);
    const eliteBonus = at?.eliteBonus ?? 1;
    const maxHp = Math.max(25, Math.round(p.maxHp * spec.hpMult * (P.hpMult ?? 1) * eliteBonus * p.build.derived.summonHpMul));
    const isMerc = kind.startsWith('merc_');
    const ringCol = isMerc ? FX_COLORS.GOLD : FX_COLORS.VIOLET;
    const summon: Summon = {
      ...baseEntity('summon', spec.archetype),
      kind: 'summon',
      summonKind: kind,
      skillId: ctx.def.id,
      name: at?.name ?? spec.name,
      level: p.level,
      x: sx, y: sy, z: sz, yaw: p.yaw,
      scale: at?.scale ?? spec.scale, grow: 0.05,
      radius: spec.radius, height: spec.height,
      colors: at?.colors ?? spec.colors,
      hp: maxHp, maxHp,
      statuses: [], barrier: 0, invuln: 0.35,
      element: (ctx.def.element as Element) || 'physical',
      coef: (P.coef ?? 0.68) * (eliteBonus > 1 ? 1.25 : 1),
      speed: spec.speed * (P.speedMul ?? 1),
      range: spec.range,
      attackCd: spec.attackCd,
      cd: 0.2,
      life, maxLife: life,
      ranged: spec.ranged,
      taunt: spec.taunt || !!P.taunt,
      cleave: spec.cleave || !!P.cleave,
      deathT: 0,
      target: null,
      struck: false,
      orbitAngle: ang,
    };
    g.entities.add(summon);
    this.list.push(summon);
    g.fx.spawn('ring', sx, sy + 0.08, sz, { size: 1.55 * summon.scale, life: 0.55, color: ringCol, ground: true });
    g.fx.sparkle(sx, sy + 0.65, sz, isMerc ? FX_COLORS.GOLD : FX_COLORS.LEAFY, 8);
    return summon;
  }

  spawn(kind: SummonKind, ctx: CastCtx): void {
    const count = Math.max(1, Math.round(ctx.P.count ?? 1));
    for (let i = 0; i < count; i++) this.createUnit(kind, ctx);
  }

  spawnSquad(kinds: SummonKind[], ctx: CastCtx): void {
    const targetCount = Math.max(kinds.length, Math.round(ctx.P.count ?? kinds.length));
    for (let i = 0; i < targetCount; i++) {
      this.createUnit(kinds[i % kinds.length], ctx);
    }
  }

  bribeTarget(target: import('../types').Monster | null, ctx: CastCtx): void {
    const g = this.game, p = g.player, P = ctx.P;
    const allowElite = !!P.bribeElite;
    const count = Math.max(1, Math.round(P.count ?? 1));
    let recruited = 0;

    // 1. Try converting the targeted wild monster (or nearest eligible monster within range)
    let cand = target && !target.dead && !target.gone && !target.boss && (!target.elite || allowElite) ? target : null;
    if (!cand) {
      let bestD = ctx.def.range + 2;
      for (const m of g.monsters) {
        if (m.dead || m.gone || m.boss || (m.elite && !allowElite)) continue;
        const d = Math.hypot(m.x - p.x, m.z - p.z);
        if (d < bestD) { bestD = d; cand = m; }
      }
    }

    if (cand) {
      const mercKind = MONSTER_TO_MERC[cand.defId] ?? 'merc_hog';
      const isElite = cand.elite;
      const mx = cand.x, mz = cand.z;
      const mName = `💰 ${cand.name}`;
      const mCols: Pencils = [cand.colors[0], [244 / 255, 190 / 255, 62 / 255], cand.colors[2]];
      cand.dead = true;
      cand.gone = true;
      if (p.target === cand) p.target = null;
      this.createUnit(mercKind, ctx, { x: mx, z: mz, name: mName, colors: mCols, scale: Math.min(1.4, cand.scale), eliteBonus: isElite ? 1.55 : 1 });
      g.bus.emit('log', { text: `💰 重金收買了「${cand.name}」為你作戰！` });
      recruited++;
    }

    // 2. Fill remaining hire count with local biome mercenary monsters
    const bioList: [string, number][] = g.world.biome(p.x, p.z).monsters ?? [];
    for (let i = recruited; i < count; i++) {
      const pickDef = bioList.length ? bioList[i % bioList.length][0] : 'bristlehog';
      const mercKind = MONSTER_TO_MERC[pickDef] ?? 'merc_hog';
      this.createUnit(mercKind, ctx);
    }
  }

  healAll(pct: number): void {
    const g = this.game;
    for (const s of this.list) {
      if (s.dead || s.gone) continue;
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * pct);
      s.life = Math.min(s.maxLife, s.life + s.maxLife * 0.25);
      g.fx.heal(s, FX_COLORS.LEAFY);
    }
  }

  empowerAll(color = FX_COLORS.GOLD): void {
    const g = this.game;
    for (const s of this.list) {
      if (s.dead || s.gone) continue;
      s.life = Math.min(s.maxLife, s.life + 4);
      g.fx.spawn('ring', s.x, s.y + 0.08, s.z, { size: 1.3 * s.scale, life: 0.55, color, ground: true });
      g.fx.sparkle(s.x, s.y + 0.8, s.z, color, 5);
    }
  }

  detonateOldest(radius: number, coef: number, element: Element): boolean {
    const g = this.game;
    const target = this.list.find((s) => !s.dead && !s.gone);
    if (!target) return false;
    target.dead = true; target.gone = true;
    const y = g.world.surface(target.x, target.z);
    g.bus.emit('blast', { x: target.x, y, z: target.z, r: radius, element, heavy: true });
    const base = g.combat.weaponRoll() * coef;
    for (const m of g.monsters) {
      if (m.dead || Math.hypot(m.x - target.x, m.z - target.z) > radius + m.radius) continue;
      g.combat.heroHit(m, { skill: null, base, element, tags: ['summon', 'area', element], fromX: target.x, fromZ: target.z, noTriggers: true });
    }
    return true;
  }

  pulseAll(radius: number, coef: number, element: Element): number {
    const g = this.game;
    let count = 0;
    for (const s of this.list) {
      if (s.dead || s.gone) continue;
      count++;
      const y = g.world.surface(s.x, s.z);
      g.bus.emit('blast', { x: s.x, y, z: s.z, r: radius, element, heavy: true });
      const base = g.combat.weaponRoll() * coef;
      for (const m of g.monsters) {
        if (m.dead || Math.hypot(m.x - s.x, m.z - s.z) > radius + m.radius) continue;
        g.combat.heroHit(m, { skill: null, base, element, tags: ['summon', 'area', element], fromX: s.x, fromZ: s.z, noTriggers: true });
      }
    }
    return count;
  }

  update(dt: number): void {
    const g = this.game, p = g.player;
    const hasFrenzy = p.statuses.some((st) => st.id === 'frenzy');
    const speedBoost = hasFrenzy ? 1.35 : 1;
    const cdBoost = (hasFrenzy ? 1.4 : 1) * Math.min(1.8, p.build.derived.attackSpeed);
    let w = 0;
    for (let i = 0; i < this.list.length; i++) {
      const s = this.list[i];
      s.flash = Math.max(0, s.flash - dt * 5);
      s.invuln = Math.max(0, s.invuln - dt);
      if (s.dead) {
        s.deathT += dt;
        s.grow = Math.max(0, 1 - s.deathT * 3.5);
        if (s.deathT > 0.35) s.gone = true;
        if (!s.gone) this.list[w++] = s;
        continue;
      }
      s.life -= dt;
      if (s.life <= 0 || p.dead) {
        s.dead = true; s.deathT = 0;
        g.fx.poof(s, s.summonKind.startsWith('merc_') ? FX_COLORS.GOLD : FX_COLORS.VIOLET);
        this.list[w++] = s;
        continue;
      }
      s.grow = Math.min(1, s.grow + dt * 3.5);
      if (s.action) {
        s.actionT += dt / s.actionDur;
        if (s.action === 1 && !s.struck && s.actionT >= 0.45) {
          s.struck = true;
          this.strike(s);
        }
        if (s.actionT >= 1) s.action = 0;
      }
      s.cd = Math.max(0, s.cd - dt * cdBoost);

      const toP = Math.hypot(p.x - s.x, p.z - s.z);
      if (toP > 24) {
        s.x = p.x + Math.cos(s.orbitAngle) * 2;
        s.z = p.z + Math.sin(s.orbitAngle) * 2;
        s.y = g.world.surface(s.x, s.z);
        s.target = null;
      }

      if (s.target && (s.target.dead || s.target.gone || Math.hypot(s.target.x - p.x, s.target.z - p.z) > 18)) {
        s.target = null;
      }
      if (!s.target && !p.safe) {
        if (p.target && p.target.kind === 'monster' && !p.target.dead && Math.hypot(p.target.x - p.x, p.target.z - p.z) < 16) {
          s.target = p.target;
        } else {
          s.target = g.entities.nearest('monster', s.x, s.z, 13, (m) => !m.dead && Math.hypot(m.x - p.x, m.z - p.z) < 17);
        }
      }

      let dx = 0, dz = 0;
      const mvSpeed = s.speed * speedBoost;
      if (s.target && !p.safe) {
        const m = s.target;
        const tx = m.x - s.x, tz = m.z - s.z, d = Math.hypot(tx, tz) || 1;
        const reach = s.range + m.radius;
        s.yaw = dampAngle(s.yaw, yawFromDir(tx, tz), 10, dt);
        if (s.taunt && d < 6.5 && !m.dead && !m.boss) {
          m.ai.target = s;
          m.ai.provoked = true;
          if (m.ai.state === 'idle') m.ai.state = 'chase';
        }
        if (d > reach * 0.9) {
          dx = (tx / d) * mvSpeed;
          dz = (tz / d) * mvSpeed;
        } else if (s.ranged && d < 3.2) {
          dx = -(tx / d) * mvSpeed * 0.6;
          dz = -(tz / d) * mvSpeed * 0.6;
        }
        if (d <= reach + 0.35 && s.cd <= 0 && s.action !== 1) {
          s.action = 1; s.actionT = 0; s.actionDur = 0.44;
          s.struck = false;
          s.cd = s.attackCd;
        }
      } else {
        const angle = s.orbitAngle + g.time * 0.25;
        const gx = p.x + Math.cos(angle) * 2.4;
        const gz = p.z + Math.sin(angle) * 2.4;
        const tx = gx - s.x, tz = gz - s.z, d = Math.hypot(tx, tz);
        if (d > 0.6) {
          dx = (tx / d) * mvSpeed * Math.min(1, d * 0.6);
          dz = (tz / d) * mvSpeed * Math.min(1, d * 0.6);
        }
      }

      for (let j = 0; j < this.list.length; j++) {
        const o = this.list[j];
        if (o === s || o.dead || o.gone) continue;
        const ox = s.x - o.x, oz = s.z - o.z, d = Math.hypot(ox, oz), min = s.radius + o.radius + 0.25;
        if (d < min && d > 1e-3) { dx += (ox / d) * (min - d) * 4; dz += (oz / d) * (min - d) * 4; }
      }

      const ox = s.x, oz = s.z;
      if (dx || dz) {
        g.world.moveCircle(s.x, s.z, dx * dt, dz * dt, s.radius, out);
        s.x = out.x; s.z = out.z;
      }
      const moved = Math.hypot(s.x - ox, s.z - oz);
      if (!s.target && moved > 1e-4) s.yaw = dampAngle(s.yaw, yawFromDir(s.x - ox, s.z - oz), 9, dt);
      s.walk += moved * 2.8;
      s.move = damp(s.move, Math.min(1, moved / Math.max(dt, 1e-4) / (mvSpeed * 0.55)), 10, dt);
      s.y = damp(s.y, g.world.surface(s.x, s.z), 18, dt);

      if (!s.gone) this.list[w++] = s;
    }
    this.list.length = w;
  }

  private strike(s: Summon): void {
    const g = this.game, m = s.target;
    if (!m || m.dead || m.gone) return;
    const isMerc = s.summonKind.startsWith('merc_');
    const fxCol = isMerc ? FX_COLORS.GOLD : FX_COLORS.VIOLET;
    const base = g.combat.weaponRoll() * s.coef;
    let landed = false;
    if (s.ranged) {
      g.fx.chain(s.x, s.y + 1.0, s.z, m.x, m.y + 0.8, m.z, s.element);
      g.combat.heroHit(m, { skill: null, base, element: s.element, tags: ['summon', 'ranged', s.element], fromX: s.x, fromZ: s.z, noTriggers: true });
      landed = true;
    } else if (s.cleave) {
      g.bus.emit('slam', { x: s.x, y: s.y, z: s.z, r: 2.5, color: fxCol });
      for (const o of g.monsters) {
        if (o.dead || Math.hypot(o.x - s.x, o.z - s.z) > 2.6 + o.radius) continue;
        g.combat.heroHit(o, { skill: null, base, element: s.element, tags: ['summon', 'melee', 'area', s.element], fromX: s.x, fromZ: s.z, noTriggers: true });
        landed = true;
      }
    } else {
      g.fx.slash(s, 1.5, fxCol);
      if (Math.hypot(m.x - s.x, m.z - s.z) <= s.range + m.radius + 0.9) {
        g.combat.heroHit(m, { skill: null, base, element: s.element, tags: ['summon', 'melee', s.element], fromX: s.x, fromZ: s.z, noTriggers: true });
        landed = true;
      }
    }
    // Syndicate keystone: hired monsters shake extra Glint out of enemies on hit or kill
    if (isMerc && landed && g.player.char.tree.me_k_syndicate > 0 && (m.dead || g.rng.next() < 0.35)) {
      const bonus = Math.max(2, Math.round(g.player.build.derived.goldFind * (m.dead ? 2.5 : 1.1)));
      g.player.char.gold += bonus;
      g.fx.sparkle(m.x, m.y + 0.75, m.z, FX_COLORS.GOLD, 3);
    }
  }
}
