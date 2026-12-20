import type { ClassId, SkillId } from '../../types';
import type { ClassDef, SkillDef } from '../skills';
import { SWORDSMAN } from './swordsman';
import { ELEMENTALIST } from './elementalist';
import { CLERIC } from './cleric';
import { NECROMANCER } from './necromancer';

export const CLASSES: Record<ClassId, ClassDef> = {
  swordsman: SWORDSMAN,
  elementalist: ELEMENTALIST,
  cleric: CLERIC,
  necromancer: NECROMANCER,
};
export const CLASS_LIST: ClassDef[] = [SWORDSMAN, ELEMENTALIST, CLERIC, NECROMANCER];

const skillIndex = new Map<SkillId, SkillDef>();
const skillOwnerIndex = new Map<SkillId, ClassId>();
for (const c of CLASS_LIST) for (const s of c.skills) {
  if (skillIndex.has(s.id)) throw new Error(`Skill id "${s.id}" is used twice`);
  skillIndex.set(s.id, s);
  skillOwnerIndex.set(s.id, c.id);
}

export const skillDef = (id: SkillId): SkillDef | undefined => skillIndex.get(id);
export const skillOwner = (id: SkillId): ClassId | undefined => skillOwnerIndex.get(id);
