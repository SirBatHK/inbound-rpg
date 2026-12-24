import type { Attr, ClassId, Element, Pencils, SkillCategory, SkillId, SkillTag, StatusId, SummonKind } from '../types';
import type { Effect, Power } from './effects';

export type BehaviorId =
  | 'melee' | 'projectile' | 'nova' | 'blast' | 'zone' | 'dash' | 'leap'
  | 'buff' | 'heal' | 'barrier' | 'chain' | 'trap' | 'mark' | 'beam' | 'summon' | 'debuff' | 'bribe';

export type SkillParams = Record<string, number>;

export interface Upgrade extends Power { name: string; nameZh?: string; descZh?: string }

export interface SkillDef {
  id: SkillId;
  name: string;
  nameZh?: string;
  category: SkillCategory;
  tags: SkillTag[];
  element: Element;
  icon: string;
  behavior: BehaviorId;
  anim: 'swing' | 'cast' | 'lunge' | 'shoot';
  targeting: 'enemy' | 'ground' | 'direction' | 'self';
  range: number;
  params: SkillParams;
  status?: StatusId;
  summonKind?: SummonKind;
  summonSquad?: SummonKind[];
  desc: string;
  descZh?: string;
  enhance: Power & { descZh?: string };
  upgrades: [Upgrade, Upgrade];
}

export interface PassiveDef {
  id: string;
  name: string;
  nameZh?: string;
  cluster: SkillCategory;
  max: number;
  effects: Effect[];
  desc: string;
  descZh?: string;
  icon: string;
}

export interface KeyPassiveDef {
  id: string;
  name: string;
  nameZh?: string;
  effects: Effect[];
  desc: string;
  descZh?: string;
  icon: string;
}

export interface ResourceDef {
  name: string;
  nameZh?: string;
  max: number;
  regen: number;
  startFull: boolean;
  onHurt?: number;
  decay?: [after: number, perSecond: number];
  color: string;
}

export interface PassiveAttackDef {
  interval: number;
  range: number;
  coef: number;
  element: Element;
  orbs: number;
}

export interface ClassDef {
  id: ClassId;
  name: string;
  nameZh?: string;
  tagline: string;
  taglineZh?: string;
  about: string;
  aboutZh?: string;
  primary: Attr;
  resource: ResourceDef;
  weapons: string[];
  offhands: string[];
  kit: number;
  pencils: Pencils;
  start: SkillId[];
  gear: string[];
  skills: SkillDef[];
  passives: PassiveDef[];
  keys: KeyPassiveDef[];
  passiveAttack?: PassiveAttackDef;
  archetype?: string;
  heroName?: string;
  startLevel?: number;
  bar?: SkillId[];
}

export type ClusterId = SkillCategory | 'key';

export const CLUSTERS: { id: ClusterId; name: string; req: number; subReq: number }[] = [
  { id: 'basic', name: 'Basic', req: 0, subReq: 0 },
  { id: 'core', name: 'Core', req: 1, subReq: 0 },
  { id: 'defensive', name: 'Defensive', req: 4, subReq: 3 },
  { id: 'mobility', name: 'Mobility', req: 7, subReq: 5 },
  { id: 'mastery', name: 'Mastery', req: 11, subReq: 8 },
  { id: 'ultimate', name: 'Ultimate', req: 16, subReq: 999 },
  { id: 'key', name: 'Key Passive', req: 22, subReq: 999 },
];

export const SKILL_MAX_RANK = Number.POSITIVE_INFINITY;
export const PASSIVE_RANK_STEP = 0.1;
export const START_POINTS = 3;
