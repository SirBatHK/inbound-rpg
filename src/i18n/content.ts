import { lang, t, trRarity } from './index';
import type { Rarity } from '../game/types';

export const BASE_ZH: Record<string, string> = {
  sword: '長劍',
  axe: '戰斧',
  mace: '戰錘',
  greatsword: '雙手巨劍',
  greataxe: '雙手巨斧',
  staff: '長法杖',
  wand: '短魔杖',
  shortbow: '長弓',
  armcannon: '臂砲',
  dagger: '匕首',
  cleaver: '主廚菜刀',
  shield: '盾牌',
  focus: '法器',
  quiver: '箭袋',
  hood: '頭巾',
  jerkin: '皮甲',
  plating: '裝甲胸鎧',
  robe: '法袍',
  gloves: '護手',
  breeches: '護腿',
  boots: '戰靴',
  amulet: '護符',
  ring: '戒指',
};

export const TIER_ZH: Record<string, string> = {
  Rough: '粗糙',
  Fine: '精良',
  Masterwork: '大師',
  Starforged: '星鍛',
  Inkbound: '墨印',
};

export const AFFIX_ZH: Record<string, { text: string; adj: string }> = {
  might: { text: '+{v} 力量', adj: '蠻力' },
  grace: { text: '+{v} 敏捷', adj: '靈巧' },
  vigor: { text: '+{v} 體質', adj: '強健' },
  mind: { text: '+{v} 智力', adj: '睿智' },
  allAttrs: { text: '+{v} 全屬性', adj: '全能' },
  life: { text: '+{v} 最大生命', adj: '厚實' },
  lifePct: { text: '+{v} 最大生命', adj: '生機' },
  lifeRegen: { text: '每秒回復 {v} 生命', adj: '癒合' },
  lifeOnHit: { text: '每次命中回復 {v} 生命', adj: '嗜血' },
  lifeOnKill: { text: '每次擊殺回復 {v} 生命', adj: '盛宴' },
  armor: { text: '+{v} 護甲', adj: '鑲鐵' },
  armorPct: { text: '+{v} 護甲', adj: '重鎧' },
  resistAll: { text: '+{v} 全元素抗性', adj: '結界' },
  resistFire: { text: '+{v} 火焰抗性', adj: '防火' },
  resistFrost: { text: '+{v} 寒冰抗性', adj: '禦寒' },
  resistStorm: { text: '+{v} 雷電抗性', adj: '避雷' },
  resistPoison: { text: '+{v} 劇毒抗性', adj: '解毒' },
  resistShadow: { text: '+{v} 暗影抗性', adj: '提燈' },
  resistHoly: { text: '+{v} 神聖抗性', adj: '祝聖' },
  dodge: { text: '+{v} 閃避機率', adj: '輕盈' },
  block: { text: '+{v} 格擋機率', adj: '堅守' },
  thorns: { text: '+{v} 荊棘反傷', adj: '荊棘' },
  damage: { text: '+{v} 全傷害', adj: '兇猛' },
  dmgPhysical: { text: '+{v} 物理傷害', adj: '鋒銳' },
  dmgFire: { text: '+{v} 火焰傷害', adj: '熾燃' },
  dmgFrost: { text: '+{v} 寒冰傷害', adj: '霜覆' },
  dmgStorm: { text: '+{v} 雷電傷害', adj: '霹靂' },
  dmgHoly: { text: '+{v} 神聖傷害', adj: '輝耀' },
  dmgShadow: { text: '+{v} 暗影傷害', adj: '幽暗' },
  dmgSummon: { text: '+{v} 召喚物傷害', adj: '統御' },
  summonHp: { text: '+{v} 召喚物生命', adj: '不朽' },
  healing: { text: '+{v} 治療效果', adj: '祈福' },
  dmgBasic: { text: '+{v} 基礎技能傷害', adj: '熟練' },
  dmgCore: { text: '+{v} 核心技能傷害', adj: '專注' },
  dmgMastery: { text: '+{v} 專精技能傷害', adj: '大師' },
  dmgDot: { text: '+{v} 持續傷害', adj: '腐蝕' },
  dmgVsElite: { text: '對菁英敵人 +{v} 傷害', adj: '狩魔' },
  dmgVsVulnerable: { text: '對易傷敵人 +{v} 傷害', adj: '殘酷' },
  dmgVsCC: { text: '對昏迷或凍結敵人 +{v} 傷害', adj: '無情' },
  dmgVsClose: { text: '對近距離敵人 +{v} 傷害', adj: '搏殺' },
  dmgVsDistant: { text: '對遠距離敵人 +{v} 傷害', adj: '遠眺' },
  dmgVsInjured: { text: '對重傷敵人 +{v} 傷害', adj: '處決' },
  critChance: { text: '+{v} 暴擊機率', adj: '敏銳' },
  critDamage: { text: '+{v} 暴擊傷害', adj: '致命' },
  attackSpeed: { text: '+{v} 攻擊與施法速度', adj: '迅捷' },
  moveSpeed: { text: '+{v} 移動速度', adj: '疾行' },
  cdr: { text: '冷卻時間縮短 {v}', adj: '先機' },
  costReduction: { text: '技能消耗降低 {v}', adj: '節流' },
  resourceGen: { text: '+{v} 能量獲取', adj: '湧流' },
  resourceMax: { text: '+{v} 能量上限', adj: '深邃' },
  resourceOnKill: { text: '每次擊殺回復 {v} 能量', adj: '收割' },
  potionHeal: { text: '藥水回復量提高 {v}', adj: '藥師' },
  potionCharges: { text: '藥水攜帶上限 +{v}', adj: '行囊' },
  goldFind: { text: '+{v} 金幣掉率', adj: '聚財' },
  magicFind: { text: '+{v} 稀有掉寶率', adj: '幸運' },
  xpPct: { text: '+{v} 經驗獲取', adj: '博學' },
  statusDuration: { text: '你施加的異常狀態持續時間延長 {v}', adj: '延綿' },
  rank: { text: '{skill} 技能等級 +{v}', adj: '傳承' },
  rankCore: { text: '核心技能等級 +{v}', adj: '學者' },
  rankBasic: { text: '基礎技能等級 +{v}', adj: '歷練' },
};

export const EXTRA_STAT_ZH: Record<string, [string, string]> = {
  resourceRegen: ['+{v} 能量回復速度', '+{v} resource regeneration'],
  dmgRanged: ['+{v} 遠程傷害', '+{v} ranged damage'],
};

export const ASPECT_ZH: Record<string, { name: string; desc: string }> = {
  bulwark: { name: '壁壘之', desc: '擁有護盾期間，你造成的傷害提高 {v}（乘算）。' },
  wayfarer: { name: '行旅之', desc: '+{v} 移動速度。' },
  hearthward: { name: '爐火守護之', desc: '受到攻擊使生命低於 35% 時，獲得相當於最大生命 {v} 的護盾（每 30 秒觸發一次）。' },
  thirsting: { name: '渴血之', desc: '暴擊時回復 {v} 最大生命。' },
  elderbane: { name: '弒長老之', desc: '對菁英敵人造成的傷害提高 {v}（乘算）。' },
  magpie: { name: '喜鵲之', desc: '+{v} 金幣掉率並大幅提升掉寶品質。' },
  stormcall: { name: '喚雷之', desc: '暴擊時召喚落雷轟擊目標，造成 {v} 武器傷害。' },
  frostbitten: { name: '霜蝕之', desc: '你的攻擊會使敵人寒冷 {v}。' },
  kindled: { name: '燃焰之', desc: '命中時有 20% 機率點燃敵人，3 秒內造成該次傷害 {v} 的燃燒傷害。' },
  twinblade: { name: '雙刃之', desc: '「裂空重斬」會額外斬擊第二次，造成 {v} 傷害。' },
  flamewake: { name: '烈焰餘波之', desc: '「烈焰劍氣」額外釋放 {v} 道火浪。' },
  ironbound: { name: '鐵壁之', desc: '「鋼鐵壁壘」的護盾值提高 {v}，並賦予「振奮」增益。' },
  trefoil: { name: '三葉火之', desc: '「熾焰火球」額外發射 {v} 枚火彈。' },
  tempest: { name: '狂嵐之', desc: '「連鎖閃電」額外彈跳 {v} 次。' },
  cataclysm_a: { name: '墜星之', desc: '「隕石墜擊」額外在附近落下 {v} 顆隕石。' },
  seraphic: { name: '熾天使之', desc: '神聖技能造成的傷害提高 {v}（乘算）。' },
  star_thorns: { name: '星棘之', desc: '反傷 +{v}，且護甲 +22%。' },
  sanctified: { name: '聖化之', desc: '「治癒禱言」治療量提高 {v}，並賦予「神聖祝福」（提升攻擊力）。' },
  necrolord: { name: '死靈領主之', desc: '最大召喚物上限 +{v}，且召喚物傷害 +20%。' },
  legion_a: { name: '萬靈統領之', desc: '最大召喚物上限 +{v}，且召喚物生命值與傷害各 +15%。' },
  bonecall: { name: '喚骨之', desc: '所有召喚物造成的傷害提高 {v}（乘算）。' },
  auto_chain: { name: '天雷感應之', desc: '⚡ 被動施放：暴擊時有 {v} 機率免費自動施放「連鎖閃電」（冷卻 2.5 秒）。' },
  auto_frost_nova: { name: '霜織反擊之', desc: '⚡ 被動施放：受到攻擊時自動在周圍施放 {v} 威力的「寒冰新星」凍結敵人（冷卻 5 秒）。' },
  auto_flame_arc: { name: '熾焰劍意之', desc: '⚡ 被動施放：基礎技能命中時有 {v} 機率自動揮出「烈焰劍氣」（冷卻 2.2 秒）。' },
  auto_judgment: { name: '天罰代行之', desc: '⚡ 被動施放：攻擊命中時有 {v} 機率自動對敵人降下「天罰聖柱」（冷卻 4 秒）。' },
  auto_skeleton: { name: '喚靈迴響之', desc: '⚡ 被動施放：擊殺敵人時有 {v} 機率自動施放「召喚骷髏戰士」（冷卻 4 秒）。' },
  auto_meteor: { name: '墜星迴響之', desc: '⚡ 被動施放：施放核心技能時有 {v} 機率自動對目標降下「隕石墜擊」（冷卻 5 秒）。' },
};

export const UNIQUE_ZH: Record<string, { name: string; flavor: string; desc: string }> = {
  hearthkeeper: {
    name: '守爐者之盾',
    flavor: '曾高懸於爐湖鎮門楣之上，歷經百冬風霜。',
    desc: '「疾風斬」連續斬出兩下，且你受到的傷害降低 {v}。解鎖獨特技能：爐火審判震擊。',
  },
  ashenstaff: {
    name: '灰燼法杖',
    flavor: '即便身處暴雪之中，握在手裡依然溫熱。',
    desc: '你擊殺的敵人會炸裂成餘燼，對周圍造成 {v} 武器火焰傷害。解鎖獨特技能：餘燼連爆新星。',
  },
  sunmace: {
    name: '破曉聖錘',
    flavor: '哪怕在最幽深的地窖裡，它的光芒也從未黯淡。',
    desc: '你的攻擊附加「破甲」（降低防禦），且神聖傷害提高 {v}（乘算）。解鎖獨特技能：破曉審判陣。',
  },
  bonecrown: {
    name: '白骨君王之冠',
    flavor: '低語的白骨皆向其佩戴者俯首稱臣。',
    desc: '召喚物上限 +{v}，且「亡靈狂熱」持續時間延長 5 秒。解鎖獨特技能：骸骨共鳴爆裂。',
  },
  wayboots: {
    name: '長途行者戰靴',
    flavor: '靴底不知翻修過多少回，仍能走遍天涯。',
    desc: '閃避翻滾後，你的下一次攻擊傷害提高 {v}（乘算）。解鎖獨特技能：殘影瞬閃。',
  },
  starglass: {
    name: '星璃戒',
    flavor: '一縷夜空星光，鑲嵌於黃銅之中。',
    desc: '暴擊時縮短所有技能冷卻 {v}。解鎖獨特技能：星辰殞落陣。',
  },
  longwalk: {
    name: '行遍萬里之冠',
    flavor: '由每一片國土的絲線交織而成。',
    desc: '你學會的所有技能等級 +{v}。解鎖獨特技能：萬象共鳴。',
  },
  dragoncleaver: {
    name: '龍焰主廚刀',
    flavor: '以龍焰炭火千錘百鍊，刀鋒所至香氣四溢、烈火奔騰。',
    desc: '火焰與物理傷害獨立提高 {v}（乘算）且命中點燃敵人。解鎖獨特技能：燼炎爆裂。',
  },
  midaspouch: {
    name: '點金錢袋',
    flavor: '錢袋越沉重，荒野裡的怪物越爭先恐後替主人效勞。',
    desc: '怪物聘用／召喚上限 +{v}、金幣掉率 +100%，且「撒金連射」額外多射出 2 枚金幣。解鎖獨特技能：星辰殞落陣。',
  },
  starwall: {
    name: '星穹神盾',
    flavor: '以墜落星光鍛造而成的巨盾，每一次格擋都會回敬耀眼神聖反擊。',
    desc: '護甲 +45%、反傷 +{v}，且受擊時在攻擊者周圍被動觸發神聖反擊爆裂（冷卻 2 秒）。解鎖獨特技能：星輝裁決壁壘。',
  },
};

export const MATERIAL_ZH: Record<string, { name: string; desc: string }> = {
  sprout_leaf: { name: '嫩芽葉片', desc: '拿在手裡還會微微蠕動。' },
  puff_spore: { name: '膨菇孢子', desc: '千萬別對著它打噴嚏。' },
  hog_bristle: { name: '野豬剛毛', desc: '堅硬得像鐵釘一樣。' },
  wisp_ember: { name: '幽火微燼', desc: '觸摸起來竟帶著涼意。' },
  crag_shard: { name: '岩核碎片', desc: '敲擊時會發出低沉嗡鳴。' },
  snap_claw: { name: '巨蟹鉗爪', desc: '小心別被夾到手指。' },
  scrap: { name: '鐵塊廢料', desc: '分解普通與魔法裝備所得，鐵匠正需要它。' },
  thread: { name: '鎏金絲線', desc: '從稀有裝備中抽出的絲線，用於裝備附魔重鑄與銘刻詞綴。' },
  inkstone: { name: '墨魂石', desc: '凝結成石的一滴深墨，分解傳說裝備時獲得。' },
  nullink: { name: '洗墨結晶', desc: '分解傳說或獨特裝備提煉出的稀有結晶，可在鐵匠處「抹除（Revoke）」指定詞綴並凝練剩餘屬性。' },
  ing_greens: { name: '嫩芽鮮蔬', desc: '打敗嫩芽怪獲得的爽脆鮮蔬，適合製作加速沙拉與暖胃高湯。' },
  ing_shroom: { name: '鮮香野菇', desc: '打敗孢子菇獲得的鮮甜野菇，適合熬煮拉麵與濃湯。' },
  ing_pork: { name: '霜降野豬肉', desc: '打敗剛毛野豬獲得的上等肉排，適合爆炒肉串與炙烤牛排。' },
  ing_crab: { name: '海味蟹膏', desc: '打敗鐵甲蟹獲得的金黃蟹膏，製作防禦煲鍋的頂級鮮味。' },
  ing_spice: { name: '星火香料', desc: '打敗幽光火靈獲得的熾熱辛香料，能激發料理的火焰威力。' },
  ing_salt: { name: '地脈岩鹽', desc: '打敗碎岩怪獲得的天然岩鹽，能鎖住數十分鐘的長效料理風味。' },
  ing_dragon_chili: { name: '秘製龍焰椒', desc: '菁英怪、頭目與寶箱掉落的珍稀辣椒，能令料理在身邊不斷湧現元素魔法！' },
};

export const RARE_FIRST_ZH: Record<string, string> = {
  Bramble: '荊棘', Gloom: '幽暗', Hearth: '爐火', Ash: '星灰', Thorn: '尖刺', Dusk: '暮色',
  Ember: '餘燼', Rime: '寒霜', Storm: '風暴', Moss: '青苔', Iron: '玄鐵', Hollow: '空谷',
  Wren: '林雀', Briar: '薔薇', Ink: '深墨', Lantern: '提燈', Cinder: '赤燼', Tallow: '燭脂',
  Raven: '渡鴉', Fern: '幽蕨', Quill: '羽筆', Saltmarsh: '鹽澤', Larch: '落葉松', Kestrel: '紅隼',
};

export const RARE_SECOND_ZH: Record<string, string> = {
  Bite: '之噬', Edge: '之鋒', Fang: '之牙', Song: '之歌', Reaver: '奪魂刃', Whisper: '低語', Brand: '烙印', Spite: '怨鋒', Thorn: '之棘',
  Ward: '結界', Bulwark: '壁壘', Wall: '之盾', Eye: '之眼', Lamp: '明燈', Keeper: '守護',
  Crown: '王冠', Cowl: '兜帽', Brow: '額飾', Visage: '面甲', Hood: '頭巾',
  Coat: '長衣', Mantle: '斗篷', Shell: '甲殼', Hide: '獸皮甲', Carapace: '重甲',
  Grip: '之握', Grasp: '之攫', Touch: '之觸', Knuckles: '拳套', Fist: '鐵拳',
  Stride: '行腿', Legguards: '護脛', Wraps: '腿甲', Greaves: '重護腿',
  Tread: '行靴', Step: '輕靴', Road: '旅靴', Trail: '蹤靴', Heels: '疾靴',
  Charm: '護符', Locket: '吊墜', Heart: '之心', Token: '信物', Talisman: '靈符',
  Loop: '指環', Band: '戒環', Coil: '盤戒', Circle: '圓戒', Seal: '印戒',
};

export const MONSTER_ZH: Record<string, string> = {
  sproutling: '嫩芽怪',
  puffcap: '孢子菇',
  bristlehog: '剛毛野豬',
  wisp: '幽光火靈',
  cragling: '碎岩怪',
  shellsnap: '鐵甲蟹',
};

export const ELITE_AFFIX_ZH: Record<string, { name: string; desc: string }> = {
  swift: { name: '迅捷', desc: '移動與攻擊速度大幅提升。' },
  stonehide: { name: '岩膚', desc: '減傷三分之一且無法被擊退。' },
  blazing: { name: '熾熱', desc: '移動時在身後留下燃燒地面。' },
  frostbound: { name: '寒霜', desc: '攻擊會附加寒冷緩速。' },
  vampiric: { name: '吸血', desc: '命中時回復自身生命。' },
  warded: { name: '護盾', desc: '受能量護盾保護，脫戰後會恢復。' },
};

export const BOON_ZH: Record<string, { name: string; desc: string }> = {
  kindled: { name: '熾焰祝禱', desc: '造成傷害提高 20%。' },
  fleet: { name: '疾風祝禱', desc: '移動速度提高 20%。' },
  hale: { name: '生機祝禱', desc: '最大生命提高 25%。' },
};

export const VARIANT_PREFIX_ZH: Record<string, string> = {
  Petal: '花瓣',
  Fir: '深杉',
  Amber: '琥珀',
  Tide: '海潮',
  Crag: '岩嶺',
  Straw: '麥田',
  Marsh: '沼澤',
  Frost: '寒霜',
  Heath: '荒原',
  Gloom: '幽暗',
  Birch: '銀樺',
  Cinder: '餘燼',
};

export const BIOME_ZH: Record<string, string> = {
  meadow: '雲雀原野',
  grove: '花瓣林',
  pinewood: '深杉林',
  amberwood: '琥珀林',
  shore: '鹽潮岸',
  highland: '天墜高地',
  wheat: '金麥原',
  marsh: '蘆葦沼',
  frost: '霜木林',
  heath: '薔薇荒原',
  capwood: '巨傘菇林',
  birchwood: '銀樺林',
  cinder: '餘燼荒嶺',
  crypt: '古老地窖',
  cave: '幽暗洞窟',
};

export const TONIC_TIER_ZH = ['紅藥水', '強效紅藥水', '濃郁紅藥水', '爐火靈藥', '古木聖藥'];

export const GAMBLE_KIND_ZH: Record<string, string> = {
  weapon: '武器',
  offhand: '副手',
  helm: '頭盔',
  chest: '胸甲',
  gloves: '護手',
  legs: '護腿',
  boots: '戰靴',
  amulet: '護符',
  ring: '戒指',
};

export function trBase(id: string, fallback: string): string {
  return lang.value === 'zh' ? (BASE_ZH[id] ?? fallback) : fallback;
}

export function trTier(enTier: string): string {
  return lang.value === 'zh' ? (TIER_ZH[enTier] ?? enTier) : enTier;
}

export function trRareName(enName: string): string {
  if (lang.value !== 'zh') return enName;
  const parts = enName.split(' ');
  if (parts.length === 2) {
    const a = RARE_FIRST_ZH[parts[0]];
    const b = RARE_SECOND_ZH[parts[1]];
    if (a && b) return `${a}${b}`;
  }
  return enName;
}

export function trMaterialName(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (MATERIAL_ZH[id]?.name ?? fallback ?? id) : (fallback ?? id);
}

export function trMaterialDesc(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (MATERIAL_ZH[id]?.desc ?? fallback ?? '') : (fallback ?? '');
}

export function trMonsterName(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (MONSTER_ZH[id] ?? fallback ?? id) : (fallback ?? id);
}

export function trEliteAffixName(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (ELITE_AFFIX_ZH[id]?.name ?? fallback ?? id) : (fallback ?? id);
}

export function trBoonName(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (BOON_ZH[id]?.name ?? fallback ?? id) : (fallback ?? id);
}

export function trBoonDesc(id: string, fallback?: string): string {
  return lang.value === 'zh' ? (BOON_ZH[id]?.desc ?? fallback ?? '') : (fallback ?? '');
}

export function trBiomeName(id: string, fallback: string): string {
  return lang.value === 'zh' ? (BIOME_ZH[id] ?? fallback) : fallback;
}

const PLACE_ROOT_ZH: Record<string, string> = {
  Ald: '奧德', Bram: '荊棘', Cor: '鴉羽', Dun: '灰岩', Eld: '古林', Fen: '澤霧',
  Gar: '石嶺', Hal: '晨光', Ith: '銀溪', Kel: '清泉', Lor: '蒼原', Mar: '海灣',
  Nor: '北風', Oak: '橡木', Pen: '峰巒', Quil: '羽筆', Ros: '薔薇', Sel: '靜湖',
  Tor: '高崖', Ul: '霜谷', Ver: '翠野', Wyn: '微風', Ash: '星灰', Brin: '鹽灣',
  Cal: '暖陽', Thorn: '棘刺',
};

const PLACE_END_ZH: Record<string, string> = {
  wick: '鎮', stead: '莊', mere: '湖', holt: '林', ford: '渡', combe: '谷',
  garth: '園', low: '丘', den: '巢', by: '村', rest: '歇', hollow: '坳',
  well: '泉', moor: '原', reach: '灣',
};

const SITE_EXACT_ZH: Record<string, string> = {
  Hearthmere: '爐湖鎮',
  'A cache': '無主寶箱',
  Cache: '無主寶箱',
};

function trPlaceBase(en: string): string {
  if (SITE_EXACT_ZH[en]) return SITE_EXACT_ZH[en];
  for (const [root, rZh] of Object.entries(PLACE_ROOT_ZH)) {
    if (!en.startsWith(root)) continue;
    const rest = en.slice(root.length).toLowerCase();
    const eZh = PLACE_END_ZH[rest];
    if (eZh) return `${rZh}${eZh}`;
  }
  return en;
}

export function trSiteName(name: string): string {
  if (lang.value !== 'zh' || !name) return name;
  if (SITE_EXACT_ZH[name]) return SITE_EXACT_ZH[name];

  let m: RegExpMatchArray | null;
  if ((m = name.match(/^Ruins of (.+)$/))) return `${trPlaceBase(m[1])}遺址`;
  if ((m = name.match(/^Caves of (.+)$/))) return `${trPlaceBase(m[1])}洞窟`;
  if ((m = name.match(/^Crypt of (.+)$/))) return `${trPlaceBase(m[1])}古墓`;
  if ((m = name.match(/^(.+) Hollow$/))) return `${trPlaceBase(m[1])}幽洞`;
  if ((m = name.match(/^(.+) Shrine$/))) return `${trPlaceBase(m[1])}神殿`;
  if ((m = name.match(/^(.+) Camp$/))) return `${trPlaceBase(m[1])}營地`;
  if ((m = name.match(/^(.+) Farm$/))) return `${trPlaceBase(m[1])}農莊`;
  if ((m = name.match(/^(.+) Stones$/))) return `${trPlaceBase(m[1])}祝福石碑`;
  if ((m = name.match(/^(.+) Beacon$/))) return `${trPlaceBase(m[1])}瞭望烽火台`;

  return trPlaceBase(name);
}

export function trTonicName(tier: number, fallback: string): string {
  return lang.value === 'zh' ? (TONIC_TIER_ZH[tier] ?? fallback) : fallback;
}

export function trGambleKind(slot: string, fallback: string): string {
  return lang.value === 'zh' ? (GAMBLE_KIND_ZH[slot] ?? fallback) : fallback;
}

export function trMonsterDisplay(defId: string, enFallback: string, rank: 'normal' | 'elite' | 'boss', variantPrefix?: string): string {
  if (lang.value !== 'zh') return enFallback;
  const base = MONSTER_ZH[defId] ?? enFallback;
  const pref = variantPrefix ? (VARIANT_PREFIX_ZH[variantPrefix] ?? '') : '';
  const kind = `${pref}${base}`;
  if (rank === 'boss') return `墨境頭目 · ${kind}`;
  if (rank === 'elite') return `菁英${kind}`;
  return kind;
}

export function trRarityName(r: Rarity): string {
  return trRarity(r);
}

export function trGlint(n: number): string {
  return t(`${n} 金幣`, `${n} glint`);
}
