import type { ClassId, SkillId } from '../../types';
import type { ClassDef, SkillDef } from '../skills';
import { SWORDSMAN } from './swordsman';
import { ELEMENTALIST } from './elementalist';
import { CLERIC } from './cleric';
import { NECROMANCER } from './necromancer';
import { CHEF } from './chef';
import { MERCHANT } from './merchant';
import { STARKNIGHT } from './starknight';
import { UNIQUE_SKILLS } from '../uniqueSkills';

export const CLASSES: Record<ClassId, ClassDef> = {
  swordsman: SWORDSMAN,
  elementalist: ELEMENTALIST,
  cleric: CLERIC,
  necromancer: NECROMANCER,
  chef: CHEF,
  merchant: MERCHANT,
  starknight: STARKNIGHT,
};
export const CLASS_LIST: ClassDef[] = [SWORDSMAN, ELEMENTALIST, CLERIC, NECROMANCER, CHEF, MERCHANT, STARKNIGHT];

const skillIndex = new Map<SkillId, SkillDef>();
const skillOwnerIndex = new Map<SkillId, ClassId>();
for (const c of CLASS_LIST) for (const s of c.skills) {
  if (skillIndex.has(s.id)) throw new Error(`Skill id "${s.id}" is used twice`);
  skillIndex.set(s.id, s);
  skillOwnerIndex.set(s.id, c.id);
}
for (const s of UNIQUE_SKILLS) {
  if (skillIndex.has(s.id)) throw new Error(`Skill id "${s.id}" is used twice`);
  skillIndex.set(s.id, s);
}

export const skillDef = (id: SkillId): SkillDef | undefined => skillIndex.get(id);
export const skillOwner = (id: SkillId): ClassId | undefined => skillOwnerIndex.get(id);
