import type { Game } from '../game';
import type { Element, Monster } from '../types';
import type { Particle } from '../fx';
import { ELEMENT_COLOR } from '../fx';
import { DISH, formatDishDuration, type DishAuraSpec, type DishElemMagicSpec } from '../content/cooking';
import { cookDish, type CookResult } from '../rules/cooking';
import { rankOf } from '../rules/tree';
import { lang, t } from '../../i18n';

export class CookingSystem {
  private readonly game: Game;
  private auraTimer = 1.0;
  private auraRingTimer = 0.2;
  private elemTimer = 0.9;
  private elemStep = 0;
  private elemOrbs: Particle[] = [];

  constructor(game: Game) {
    this.game = game;
  }

  reset(): void {
    for (const o of this.elemOrbs) this.game.fx.release(o);
    this.elemOrbs = [];
    this.auraTimer = 1.0;
    this.auraRingTimer = 0.2;
    this.elemTimer = 0.9;
    this.elemStep = 0;
  }

  cook(dishId: string): CookResult {
    const g = this.game, p = g.player, c = p.char;
    const res = cookDish(c, dishId);
    if (!res.ok || !res.dish || !res.buff) {
      g.bus.emit('deny');
      return res;
    }
    const nm = lang.value === 'zh' ? res.dish.nameZh : res.dish.name;
    const durText = formatDishDuration(res.buff.dur, lang.value === 'zh');
    g.fx.spawn('ring', p.x, p.y + 0.3, p.z, { size: 2.5, life: 0.55, color: ELEMENT_COLOR.fire });
    g.fx.sparkle(p.x, p.y + 0.9, p.z, [0.98, 0.82, 0.32], 10);
    g.coop.sendFx('buff', { element: 'fire', x: p.x, y: p.y, z: p.z, radius: 2.5 });
    p.dirty = true;
    g.playerSystem.recompile(true);
    g.bus.emit('inventory:changed');
    g.bus.emit('cooking:changed');
    g.bus.emit('ui:click');
    g.bus.emit('log', {
      text: t(
        `🍳 烹製並享用了「${res.dish.icon} ${nm}」（持續 ${durText}）！`,
        `🍳 Cooked & enjoyed ${res.dish.icon} ${nm} (${durText})!`,
      ),
      big: true,
    });
    return res;
  }

  private activeAura(): DishAuraSpec | null {
    const buffs = this.game.player.char.cookedBuffs;
    if (!buffs?.length) return null;
    for (const b of buffs) {
      const d = DISH[b.id];
      if (d?.aura) return d.aura;
    }
    return null;
  }

  private activeElemMagic(): DishElemMagicSpec | null {
    const buffs = this.game.player.char.cookedBuffs;
    if (!buffs?.length) return null;
    let best: DishElemMagicSpec | null = null;
    for (const b of buffs) {
      const d = DISH[b.id];
      if (!d?.elemMagic) continue;
      if (!best || d.elemMagic.elements.length > best.elements.length || d.elemMagic.interval < best.interval) {
        best = d.elemMagic;
      }
    }
    return best;
  }

  update(dt: number): void {
    const g = this.game, p = g.player, c = p.char;
    const buffs = c.cookedBuffs;
    if (!buffs || !buffs.length) {
      this.clearElemOrbs();
      return;
    }

    // 1. Tick dish buff timers
    let expired = false;
    for (let i = buffs.length - 1; i >= 0; i--) {
      buffs[i].left -= dt;
      if (buffs[i].left <= 0) {
        const d = DISH[buffs[i].id];
        buffs.splice(i, 1);
        expired = true;
        if (d) {
          const nm = lang.value === 'zh' ? d.nameZh : d.name;
          g.bus.emit('log', { text: t(`🍽️ 料理效果「${nm}」已結束。`, `🍽️ Dish buff ${nm} wore off.`) });
        }
      }
    }
    if (expired) {
      p.dirty = true;
      g.playerSystem.recompile(true);
      g.bus.emit('cooking:changed');
    }

    if (p.dead) {
      this.clearElemOrbs();
      return;
    }

    // 2. Dish Aura (golden / prismatic healing & ally buff aura)
    const aura = this.activeAura();
    if (aura) {
      this.auraRingTimer -= dt;
      if (this.auraRingTimer <= 0) {
        this.auraRingTimer = 1.4;
        g.fx.spawn('ring', p.x, p.y + 0.18, p.z, { size: 2.8, life: 0.9, color: aura.color, ground: true, alpha: 0.78 });
      }
      this.auraTimer -= dt;
      if (this.auraTimer <= 0) {
        this.auraTimer = aura.interval;
        const healAmt = Math.max(2, Math.round(p.maxHp * aura.healPct));
        if (p.hp < p.maxHp) g.combat.healHero(healAmt, false);
        // Heal nearby friendly summons
        for (const e of g.entities.list) {
          if (e.kind === 'summon' && !e.dead && Math.hypot(e.x - p.x, e.z - p.z) <= aura.radius) {
            e.hp = Math.min(e.maxHp, e.hp + e.maxHp * aura.healPct * 1.5);
          }
        }
        // Share healing & damage/DR aura with co-op party members
        if (g.coop.inRoom) {
          g.coop.sendPartySupport({ kind: 'heal', amount: healAmt, x: p.x, z: p.z, radius: aura.radius });
          g.coop.sendPartySupport({ kind: 'buff', status: 'blessing', dur: aura.interval + 1.5, potency: aura.allyDmgPct, x: p.x, z: p.z, radius: aura.radius });
        }
      }
    }

    // 3. Ambient Elemental Magic around the player
    const em = this.activeElemMagic();
    if (!em) {
      this.clearElemOrbs();
      return;
    }

    const orbCount = Math.min(3, Math.max(2, em.elements.length));
    while (this.elemOrbs.length < orbCount) {
      const el = em.elements[this.elemOrbs.length % em.elements.length];
      const part = g.fx.spawn('orb', p.x, p.y + 1.35, p.z, { size: 0.22, color: ELEMENT_COLOR[el], hold: true, alpha: 0.95 });
      if (!part) break;
      this.elemOrbs.push(part);
    }
    while (this.elemOrbs.length > orbCount) g.fx.release(this.elemOrbs.pop());

    const tNow = g.time;
    for (let i = 0; i < this.elemOrbs.length; i++) {
      const a = -tNow * 2.5 + (i / this.elemOrbs.length) * Math.PI * 2;
      const o = this.elemOrbs[i];
      o.x = p.x + Math.cos(a) * 1.45;
      o.y = p.y + 1.25 + Math.sin(tNow * 5 + i * 2.1) * 0.16;
      o.z = p.z + Math.sin(a) * 1.45;
    }

    if (p.safe) return;
    this.elemTimer -= dt;
    if (this.elemTimer > 0) return;

    const elemKeystone = rankOf(c.tree, 'ch_k_element_feast') > 0;
    const interval = em.interval * (elemKeystone ? 0.65 : 1);
    const coef = em.coef * (elemKeystone ? 1.3 : 1);

    const nearby = g.monsters.filter((m) => !m.dead && !m.gone && Math.hypot(m.x - p.x, m.z - p.z) <= em.radius);
    if (!nearby.length) {
      this.elemTimer = 0.35;
      return;
    }

    this.elemTimer = interval;
    const element: Element = em.elements[this.elemStep++ % em.elements.length];
    this.unleashElementalMagic(element, nearby, coef);
  }

  private clearElemOrbs(): void {
    if (!this.elemOrbs.length) return;
    for (const o of this.elemOrbs) this.game.fx.release(o);
    this.elemOrbs = [];
  }

  private unleashElementalMagic(element: Element, nearby: Monster[], coef: number): void {
    const g = this.game, p = g.player;
    const base = g.combat.weaponRoll() * coef;
    const col = ELEMENT_COLOR[element];
    nearby.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const primary = nearby[0];

    if (element === 'storm') {
      // Chain lightning across up to 3 nearby foes
      const hits = nearby.slice(0, 3);
      let fx = p.x, fy = p.y + 1.3, fz = p.z;
      for (const m of hits) {
        g.fx.chain(fx, fy, fz, m.x, m.y + m.height * 0.55, m.z, 'storm');
        g.fx.spawn('burst', m.x, m.y + m.height * 0.55, m.z, { size: 0.7, life: 0.25, color: col });
        g.combat.heroHit(m, { skill: null, base, element: 'storm', tags: ['area', 'storm', 'ranged'], fromX: fx, fromZ: fz, noTriggers: true });
        if (!m.dead && g.rng.chance(0.25)) g.status.apply(m, 'stun', 0.8, 0);
        fx = m.x; fy = m.y + m.height * 0.55; fz = m.z;
      }
      g.coop.sendFx('cast', { element: 'storm', x: primary.x, y: primary.y, z: primary.z, radius: 2.2 });
    } else if (element === 'frost') {
      // Frost nova burst around primary target or player
      const cx = primary.x, cy = primary.y + 0.3, cz = primary.z;
      g.fx.spawn('ring', cx, cy, cz, { size: 3.4, life: 0.4, color: col, ground: true });
      g.fx.spawn('burst', cx, cy + 0.3, cz, { size: 1.2, life: 0.3, color: col });
      for (const m of nearby) {
        if (Math.hypot(m.x - cx, m.z - cz) > 3.6) continue;
        g.combat.heroHit(m, { skill: null, base: base * 0.92, element: 'frost', tags: ['area', 'frost'], fromX: cx, fromZ: cz, noTriggers: true });
        if (!m.dead) g.status.apply(m, 'chill', 3.5, 0.35);
      }
      g.coop.sendFx('cast', { element: 'frost', x: cx, y: cy, z: cz, radius: 3.4 });
    } else {
      // Fiery magic blast at nearest enemy + Burn
      const cx = primary.x, cy = primary.y + 0.35, cz = primary.z;
      g.fx.chain(p.x, p.y + 1.25, p.z, cx, cy + 0.3, cz, 'fire');
      g.fx.spawn('ring', cx, cy, cz, { size: 3.0, life: 0.38, color: col, ground: true });
      g.fx.spawn('burst', cx, cy + 0.3, cz, { size: 1.35, life: 0.32, color: col });
      for (const m of nearby) {
        if (Math.hypot(m.x - cx, m.z - cz) > 3.2) continue;
        g.combat.heroHit(m, { skill: null, base, element: 'fire', tags: ['area', 'fire'], fromX: cx, fromZ: cz, noTriggers: true });
        if (!m.dead) g.status.apply(m, 'burn', 3.5, base * 0.35);
      }
      g.coop.sendFx('cast', { element: 'fire', x: cx, y: cy, z: cz, radius: 3.0 });
    }
  }
}
