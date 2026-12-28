import { signal } from '@preact/signals';

export type Lang = 'zh' | 'en';

export const lang = signal<Lang>('zh');

export function setLang(next: Lang): void {
  lang.value = next;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next === 'zh' ? 'zh-Hant' : 'en';
    document.title = next === 'zh' ? '鉛筆森林 · Pencil Forest' : 'Pencil Forest';
  }
}

export function t(zh: string, en: string): string {
  return lang.value === 'zh' ? zh : en;
}

export const LABELS = {
  gameTitle: () => t('鉛筆森林', 'Pencil Forest'),
  gameTag: () => t('鋼筆與色鉛筆即時繪製的開放世界動作 RPG', 'An open-world action RPG drawn in pen and coloured pencil'),
  continueBtn: (name: string, lvl: number, cls: string) =>
    t(`繼續冒險 · ${name}（Lv.${lvl} ${cls}）`, `Continue · ${name}, level ${lvl} ${cls}`),
  beginJourney: () => t('踏上冒險', 'Begin a journey'),
  chooseHero: () => t('選擇英雄', 'Choose a hero'),
  newHero: () => t('建立新英雄', 'New hero'),
  settings: () => t('設定', 'Settings'),
  language: () => t('語言 / Language', 'Language / 語言'),
  back: () => t('返回', 'Back'),
  begin: () => t('開始冒險', 'Begin'),
  paused: () => t('暫停', 'Paused'),
  resume: () => t('返回遊戲', 'Back to the game'),
  skillTree: () => t('技能與副職樹', 'Skill & Sub-Class Tree'),
  howToPlay: () => t('玩法說明', 'How to play'),
  guideRestart: () => t('重看新手引導', 'Show first steps again'),
  saveAndTitle: () => t('儲存並返回主畫面', 'Save and go to title'),
  yourHeroes: () => t('你的英雄', 'Your heroes'),
  letGo: () => t('刪除', 'Delete'),
  nameLabel: () => t('角色名稱', 'Name'),
  difficulty: () => t('難度', 'Difficulty'),
  primaryAttr: () => t('核心屬性', 'Primary stat'),
  resourceLabel: () => t('能量系統', 'Resource'),
  weaponsLabel: () => t('擅長武器', 'Weapons'),
  startsWith: () => t('初始技能', 'Starts with'),
  clothColor: () => t('服飾配色', 'Outfit colour'),
  hairColor: () => t('髮色', 'Hair'),
  character: () => t('角色與配點', 'Character & Stats'),
  inventory: () => t('背包與裝備', 'Inventory'),
  journal: () => t('冒險日誌', 'Journal'),
  pet: () => t('寵物夥伴', 'Pet Companion'),
  map: () => t('世界地圖', 'Map'),
  menu: () => t('選單', 'Menu'),
  refundAll: () => t('免費重設全部', 'Free reset all'),
  learn: () => t('學習', 'Learn'),
  addPoint: () => t('升級 +1', 'Rank up +1'),
  refund: () => t('退回', 'Refund'),
  putOnBar: () => t('配置到快捷列', 'Assign to skill bar'),
  primaryClassTab: () => t('主職業', 'Primary'),
  subClassTab: () => t('副職跨修', 'Sub-Class'),
  subClassHint: () =>
    t('自由跨修其他職業技能！基礎與核心技 1 級即學，隨總技能點解鎖更深分支。', 'Cross-train skills from any other class! Basic & Core open immediately; deeper branches unlock with total points spent.'),
  freeAttrPoints: (n: number) => t(`剩餘自由屬性點：${n}`, `Free stat points: ${n}`),
  resetAttrs: () => t('重設配點', 'Reset stats'),
  summonsActive: (n: number, max: number) => t(`召喚物 ${n}/${max}`, `Summons ${n}/${max}`),
  passiveActive: () => t('聖光被動守護中', 'Sacred Passive Active'),
} as const;

export const ELEMENT_NAME: Record<string, [string, string]> = {
  physical: ['物理', 'Physical'],
  fire: ['火焰', 'Fire'],
  frost: ['寒冰', 'Frost'],
  storm: ['雷電', 'Storm'],
  poison: ['劇毒', 'Poison'],
  shadow: ['死靈暗影', 'Shadow'],
  holy: ['神聖', 'Holy'],
};

export const CLUSTER_NAME: Record<string, [string, string]> = {
  basic: ['基礎技能', 'Basic'],
  core: ['核心技能', 'Core'],
  defensive: ['防禦與輔助', 'Defensive'],
  mobility: ['機動與位移', 'Mobility'],
  mastery: ['專精與召喚', 'Mastery'],
  ultimate: ['終極奧義', 'Ultimate'],
  key: ['核心被動', 'Key Passive'],
};

export const RARITY_NAME: Record<string, [string, string]> = {
  common: ['普通', 'Common'],
  magic: ['魔法', 'Magic'],
  rare: ['稀有', 'Rare'],
  legendary: ['傳說', 'Legendary'],
  unique: ['獨特', 'Unique'],
};

export const ATTR_NAME: Record<string, [string, string, string, string]> = {
  might: ['力量', 'Might', '提升物理護甲與近戰威力；劍士的核心屬性。', 'Armor & physical power. Primary stat for Spellblades.'],
  grace: ['敏捷', 'Grace', '提升暴擊率、閃避與攻速，所有職業皆受惠。', 'Crit chance, dodge & speed for every hero.'],
  vigor: ['體質', 'Vigor', '提升生命上限、回血與召喚物血量；聖騎士的核心屬性。', 'Max health, regeneration & minion vitality. Primary stat for Paladins.'],
  mind: ['智力', 'Mind', '提升元素、神聖與死靈召喚威力，以及元素抗性。', 'Elemental, Holy & Necro power + resistances.'],
};

export const DIFFICULTY_NAME: Record<string, [string, string, string, string]> = {
  story: ['劇情', 'Story', '怪物較溫和且預警時間較長，適合輕鬆探索。', 'Gentler foes and longer warnings for relaxed exploration.'],
  normal: ['普通', 'Normal', '平衡的開放世界冒險體驗。', 'Balanced open-world adventure.'],
  veteran: ['老兵', 'Veteran', '敵人更強，同時獲得更高經驗與掉寶率。', 'Tougher foes with better XP and loot drops.'],
  nightmare: ['夢魘', 'Nightmare', '極高風險與豐厚傳說裝備回報。', 'High stakes and rich legendary rewards.'],
  hell: ['地獄', 'Hell', '由 1 級起無上限自由輸入！每升 1 級線性提升金幣、裝備等級與經驗值；怪物每 3 級血量與攻擊力翻倍。', 'Uncapped from Lv.1! Linear gold, gear level & XP scaling per level; monster HP & ATK double every 3 levels.'],
};

export const SLOT_NAME: Record<string, [string, string]> = {
  helm: ['頭盔', 'Helm'],
  chest: ['胸甲', 'Chest'],
  gloves: ['護手', 'Gloves'],
  legs: ['護腿', 'Legs'],
  boots: ['戰靴', 'Boots'],
  amulet: ['護符', 'Amulet'],
  ring1: ['戒指 I', 'Ring I'],
  ring2: ['戒指 II', 'Ring II'],
  mainhand: ['主手武器', 'Main Hand'],
  offhand: ['副手', 'Off Hand'],
};

export const NPC_ROLE_NAME: Record<string, [string, string]> = {
  smith: ['鐵匠', 'Smith'],
  alchemist: ['煉金師', 'Alchemist'],
  warden: ['賞金官', 'Warden'],
  stash: ['倉庫管理員', 'Stash'],
  tinker: ['商人', 'Merchant'],
  sage: ['賢者', 'Sage'],
};

export function trPair(map: Record<string, [string, string]>, id: string): string {
  const p = map[id];
  return p ? t(p[0], p[1]) : id;
}

export function trElement(id: string): string { return trPair(ELEMENT_NAME, id); }
export function trCluster(id: string): string { return trPair(CLUSTER_NAME, id); }
export function trRarity(id: string): string { return trPair(RARITY_NAME, id); }
export function trSlot(id: string): string { return trPair(SLOT_NAME, id); }
export function trNpcRole(id: string): string { return trPair(NPC_ROLE_NAME, id); }

export interface BiText { zh: string; en: string }
export function bi(v: string | BiText | undefined): string {
  if (!v) return '';
  return typeof v === 'string' ? v : lang.value === 'zh' ? v.zh : v.en;
}
