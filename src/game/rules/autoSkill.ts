import type { SkillState } from './build';

export interface AutoSkillInput {
  slots: (SkillState | null)[];
  ready: (s: SkillState) => boolean;
  hpFrac: number;
  targetDist: number;
  targetRadius: number;
  activeSummons: number;
  summonCap: number;
}

const isPureSurvival = (s: SkillState): boolean =>
  s.def.behavior === 'heal' || s.def.behavior === 'barrier';

const isMovementSkill = (s: SkillState): boolean =>
  s.def.behavior === 'dash' || s.def.behavior === 'leap';

const isSummonSkill = (s: SkillState): boolean =>
  s.def.behavior === 'summon';

function inRange(s: SkillState, dist: number, targetRadius: number): boolean {
  const { def, params } = s;
  if (def.behavior === 'heal' || def.behavior === 'barrier') return true;
  if (def.behavior === 'summon') return dist <= 11.5;
  if (def.behavior === 'buff') return dist <= 10.5;
  if (def.behavior === 'nova' && def.targeting === 'self') {
    return dist <= (params.radius ?? def.range) + targetRadius + 0.6;
  }
  return dist <= Math.max(1.6, def.range) + targetRadius + 0.4;
}

/**
 * Picks the best ready, affordable hotbar slot to auto-cast in combat.
 * Priority:
 *  1. Emergency heal/barrier/defensive when HP < 62%
 *  2. Summon maintenance when below summon cap (or ultimate summon in combat)
 *  3. Ready offensive / buff / debuff / Unique skills on slots 1..N-1 (skipping dashes/leaps)
 *  4. Basic / slot 0 attack when target is in range
 */
export function pickAutoSkillSlot(input: AutoSkillInput): number | null {
  const { slots, ready, hpFrac, targetDist, targetRadius, activeSummons, summonCap } = input;

  // 1. Emergency heal / barrier / defensive
  if (hpFrac < 0.62) {
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (!s || !ready(s)) continue;
      if (isPureSurvival(s) || (s.def.tags.includes('defensive') && !isMovementSkill(s) && inRange(s, targetDist, targetRadius))) {
        return i;
      }
    }
  }

  // 2. Maintain summons up to cap (or cast summon ultimate in combat)
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s || !ready(s) || !isSummonSkill(s)) continue;
    const isUlt = s.def.category === 'ultimate';
    if ((activeSummons < summonCap || (isUlt && targetDist <= 10.5)) && inRange(s, targetDist, targetRadius)) {
      return i;
    }
  }

  // 3. Offensive, buff, debuff, zone, and Unique active skills (slots 1..N-1)
  for (let i = 1; i < slots.length; i++) {
    const s = slots[i];
    if (!s || !ready(s)) continue;
    if (isMovementSkill(s) || isSummonSkill(s)) continue;
    if (isPureSurvival(s) && hpFrac >= 0.72) continue;
    if (!inRange(s, targetDist, targetRadius)) continue;
    return i;
  }

  // 4. Primary slot 0 fallback
  const s0 = slots[0];
  if (s0 && ready(s0) && !isMovementSkill(s0) && !isSummonSkill(s0) && (!isPureSurvival(s0) || hpFrac < 0.72) && inRange(s0, targetDist, targetRadius)) {
    return 0;
  }

  return null;
}
