import type { Game } from '../game';
import type { Monster } from '../types';
import type { Particle } from '../fx';
import { FX_COLORS } from '../fx';
import { rankOf } from '../rules/tree';

export class PassiveAttackSystem {
  private readonly game: Game;
  private timer = 0.8;
  private orbs: Particle[] = [];

  constructor(game: Game) { this.game = game; }

  reset(): void {
    for (const o of this.orbs) this.game.fx.release(o);
    this.orbs = [];
    this.timer = 0.8;
  }

  private activeConfig(): { interval: number; range: number; coef: number; count: number; sunder: boolean } | null {
    const p = this.game.player;
    const cls = p.build.cls;
    const auraRank = rankOf(p.char.tree, 'c_radiant_orbs') + rankOf(p.char.tree, 'sk_p_starlight');
    const base = cls.passiveAttack;
    if (!base && auraRank <= 0) return null;
    const baseInterval = base?.interval ?? 2.1;
    const baseCoef = base?.coef ?? 0.55;
    const baseOrbs = base?.orbs ?? 1;
    const count = Math.min(4, baseOrbs + (auraRank > 0 ? Math.min(2, auraRank) : 0));
    const interval = Math.max(0.65, (baseInterval / (1 + auraRank * 0.12)) / Math.max(0.7, p.build.derived.attackSpeed));
    const coef = baseCoef * (1 + auraRank * 0.18);
    return { interval, range: base?.range ?? 9.5, coef, count, sunder: auraRank >= 2 || cls.id === 'cleric' || cls.id === 'starknight' };
  }

  triggerRetribution(attacker: Monster | null): void {
    const g = this.game, p = g.player;
    const cfg = this.activeConfig();
    if (!cfg || p.dead || p.safe) return;
    const m = attacker && !attacker.dead ? attacker : g.entities.nearest('monster', p.x, p.z, cfg.range);
    if (!m) return;
    this.smite(m, cfg.coef * 1.15, cfg.sunder);
  }

  update(dt: number): void {
    const g = this.game, p = g.player;
    const cfg = this.activeConfig();
    if (!cfg || p.dead) {
      if (this.orbs.length) {
        for (const o of this.orbs) g.fx.release(o);
        this.orbs = [];
      }
      return;
    }

    while (this.orbs.length < cfg.count) {
      const part = g.fx.spawn('orb', p.x, p.y + 1.7, p.z, { size: 0.24, color: FX_COLORS.HOLY, hold: true, alpha: 0.95 });
      if (!part) break;
      this.orbs.push(part);
    }
    while (this.orbs.length > cfg.count) {
      g.fx.release(this.orbs.pop());
    }

    const t = g.time;
    for (let i = 0; i < this.orbs.length; i++) {
      const a = t * 2.1 + (i / this.orbs.length) * Math.PI * 2;
      const o = this.orbs[i];
      o.x = p.x + Math.cos(a) * 1.15;
      o.y = p.y + 1.65 + Math.sin(t * 4.2 + i * 2) * 0.14;
      o.z = p.z + Math.sin(a) * 1.15;
    }
    if (this.orbs.length > 0 && Math.random() < dt * 15) {
      g.fx.light(p.x, p.y + 1.5, p.z, 5.2, 0.14, FX_COLORS.HOLY, 0.62);
    }

    if (p.safe) return;
    this.timer -= dt;
    if (this.timer > 0) return;
    const target = (p.target && p.target.kind === 'monster' && !p.target.dead && Math.hypot(p.target.x - p.x, p.target.z - p.z) <= cfg.range)
      ? p.target
      : g.entities.nearest('monster', p.x, p.z, cfg.range);
    if (!target) {
      this.timer = 0.25;
      return;
    }
    this.timer = cfg.interval;
    this.smite(target, cfg.coef, cfg.sunder);
  }

  private smite(m: Monster, coef: number, sunder: boolean): void {
    const g = this.game, p = g.player;
    const o = this.orbs[0];
    const sx = o ? o.x : p.x, sy = o ? o.y : p.y + 1.6, sz = o ? o.z : p.z;
    g.fx.chain(sx, sy, sz, m.x, m.y + m.height * 0.55, m.z, 'holy');
    g.fx.spawn('burst', m.x, m.y + m.height * 0.55, m.z, { size: 0.55, life: 0.22, color: FX_COLORS.HOLY });
    const base = g.combat.weaponRoll() * coef;
    g.combat.heroHit(m, { skill: null, base, element: 'holy', tags: ['passive_atk', 'holy', 'ranged'], fromX: sx, fromZ: sz, noTriggers: true });
    if (sunder && !m.dead && g.rng.chance(0.45)) {
      g.status.apply(m, 'sunder', 4.5, 0.18, 1);
    }
  }
}
