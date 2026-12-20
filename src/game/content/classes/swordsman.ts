import type { ClassDef } from '../skills';
import { barrier, gain, heal, onCast, onHitDo, onKill, param, selfStatus, stat } from './helpers';

export const SWORDSMAN: ClassDef = {
  id: 'swordsman',
  name: 'Spellblade',
  nameZh: '劍士',
  tagline: 'Steel laced with elemental arcs',
  taglineZh: '物理劍術為主・輔以元素魔刃',
  about: 'A frontline swordsman built around crisp physical strikes, wide cleaves and heavy mobility, laced with fire, frost and lightning blade arts.',
  aboutZh: '以扎實物理斬擊、重劈與突進為核心的前線劍士，能在武器上纏繞火、冰、雷元素劍氣，攻守兼備。',
  primary: 'might',
  resource: { name: 'Aura', nameZh: '劍氣', max: 100, regen: 2, startFull: false, onHurt: 1.2, decay: [8, 3], color: '#b3341f' },
  weapons: ['sword', 'axe', 'greatsword', 'greataxe'],
  offhands: ['shield'],
  kit: 0,
  pencils: [[214 / 255, 70 / 255, 52 / 255], [84 / 255, 108 / 255, 156 / 255], [122 / 255, 62 / 255, 44 / 255]],
  start: ['sw_slash', 'sw_cleave', 'sw_flame_arc'],
  gear: ['sword', 'jerkin'],

  skills: [
    {
      id: 'sw_slash', name: 'Steel Slash', nameZh: '疾風斬', category: 'basic', tags: ['basic', 'melee', 'physical'], element: 'physical', icon: 'slash',
      behavior: 'melee', anim: 'swing', targeting: 'enemy', range: 1.8,
      params: { coef: 1.0, generate: 14, castTime: 0.4, reach: 2.0, arc: 0.25, targets: 2, hits: 1 },
      desc: 'A crisp physical slash for {coef} weapon damage. Generates {generate} Aura.',
      descZh: '迅速揮劍造成 {coef} 武器物理傷害，並回復 {generate} 點劍氣。',
      enhance: { desc: 'Generates 4 more Aura and mends 1.5% health on hit.', descZh: '額外回復 4 點劍氣，命中時回復 1.5% 生命。', effects: [param('sw_slash', 'generate', 'add', 4), onHitDo('sw_slash', heal(0.015))] },
      upgrades: [
        { name: 'Armor Rend', nameZh: '裂甲連斬', desc: 'Applies Sunder for 5s, shredding enemy armor.', descZh: '命中附加 5 秒破甲，削弱敵人護甲。', effects: [param('sw_slash', 'sunder', 'set', 0.16), param('sw_slash', 'sunderDur', 'set', 5)] },
        { name: 'Double Cut', nameZh: '雙重拔刀', desc: 'Strikes twice per swing for 65% each hit.', descZh: '每次揮砍連斬兩次，每擊造成 65% 傷害。', effects: [param('sw_slash', 'hits', 'set', 2), param('sw_slash', 'coef', 'mul', 0.65)] },
      ],
    },
    {
      id: 'sw_frost_cut', name: 'Frost Edge', nameZh: '寒霜挑斬', category: 'basic', tags: ['basic', 'melee', 'frost'], element: 'frost', icon: 'shard',
      behavior: 'melee', anim: 'swing', targeting: 'enemy', range: 1.9,
      params: { coef: 0.9, generate: 12, castTime: 0.43, reach: 2.1, arc: 0.2, targets: 3, hits: 1, chill: 0.35 },
      desc: 'A frost-laced sword cut for {coef} frost damage that Chills foes. Generates {generate} Aura.',
      descZh: '纏繞寒氣的斬擊，造成 {coef} 寒冰傷害並冰緩敵人，回復 {generate} 點劍氣。',
      enhance: { desc: 'Chills 20% stronger and freezes already Chilled foes for 1.5s.', descZh: '冰緩效果提高 20%，對已冰緩敵人造成 1.5 秒凍結。', effects: [param('sw_frost_cut', 'chill', 'add', 0.2), param('sw_frost_cut', 'freezeChilled', 'set', 1.5)] },
      upgrades: [
        { name: 'Glacial Guard', nameZh: '冰壁劍意', desc: 'Each swing grants a 5% max health barrier for 3s.', descZh: '每次揮斬獲得 5% 最大生命護盾，持續 3 秒。', effects: [onCast('sw_frost_cut', barrier(0.05, 3))] },
        { name: 'Biting Steel', nameZh: '霜刃增幅', desc: 'Deals 30% more damage to Chilled or Frozen foes.', descZh: '對冰緩或凍結敵人傷害提高 30%。', effects: [param('sw_frost_cut', 'moreVsChilled', 'set', 0.3)] },
      ],
    },
    {
      id: 'sw_cleave', name: 'Heavy Cleave', nameZh: '裂空重斬', category: 'core', tags: ['core', 'melee', 'area', 'physical'], element: 'physical', icon: 'cleave',
      behavior: 'melee', anim: 'swing', targeting: 'direction', range: 2.7,
      params: { coef: 1.7, cost: 26, castTime: 0.46, hitAt: 0.5, reach: 3.1, arc: 0, targets: 12, hits: 1, knock: 2.0, heavy: 1 },
      desc: 'A heavy physical arc through everything ahead for {coef} weapon damage.',
      descZh: '蓄力重劈前方大範圍敵人，造成 {coef} 物理武器傷害並擊退目標。',
      enhance: { desc: 'Reach increases by 20% and crit chance +10%.', descZh: '斬擊距離提高 20%，暴擊率額外 +10%。', effects: [param('sw_cleave', 'reach', 'mul', 1.2), param('sw_cleave', 'crit', 'add', 0.1)] },
      upgrades: [
        { name: 'Rending Cut', nameZh: '斷脈重傷', desc: 'Applies Bleed for 60% of the blow over 4s.', descZh: '命中附加流血，4 秒內額外造成 60% 傷害。', effects: [param('sw_cleave', 'bleed', 'set', 0.6), param('sw_cleave', 'bleedDur', 'set', 4)] },
        { name: 'Echoing Blade', nameZh: '殘影劍鳴', desc: 'Strikes a second time for 50% damage.', descZh: '延遲觸發一道劍氣殘影，再造成 50% 傷害。', effects: [param('sw_cleave', 'echo', 'set', 0.5)] },
      ],
    },
    {
      id: 'sw_flame_arc', name: 'Flame Arc', nameZh: '烈焰劍氣', category: 'core', tags: ['core', 'ranged', 'projectile', 'fire'], element: 'fire', icon: 'flame',
      behavior: 'projectile', anim: 'swing', targeting: 'direction', range: 9,
      params: { coef: 1.35, cost: 24, castTime: 0.42, speed: 18, life: 0.65, radius: 0.65, pierce: 2, burn: 0.4, burnDur: 3 },
      desc: 'Unleash a piercing wave of fire from your blade for {coef} fire damage that Burns foes.',
      descZh: '揮出穿透敵人的熾熱劍氣，造成 {coef} 火焰傷害並點燃目標。',
      enhance: { desc: 'Launches 2 flame waves in a narrow spread.', descZh: '同時揮出 2 道烈焰劍氣。', effects: [param('sw_flame_arc', 'count', 'set', 2), param('sw_flame_arc', 'spread', 'set', 0.22)] },
      upgrades: [
        { name: 'Blazing Detonation', nameZh: '爆炎劍氣', desc: 'Explodes on hit in a 2.6m radius for 75% damage.', descZh: '命中時引發 2.6 米火焰爆炸，造成 75% 範圍傷害。', effects: [param('sw_flame_arc', 'explode', 'set', 2.6), param('sw_flame_arc', 'explodeCoef', 'set', 0.75)] },
        { name: 'Storm-Forged Arc', nameZh: '雷火劍氣', desc: 'Chains lightning to 2 nearby enemies on hit.', descZh: '命中時額外彈射雷電至 2 名附近敵人。', effects: [param('sw_flame_arc', 'chain', 'set', 2)] },
      ],
    },
    {
      id: 'sw_iron_guard', name: 'Iron Guard', nameZh: '鋼鐵壁壘', category: 'defensive', tags: ['defensive', 'buff'], element: 'physical', icon: 'shield',
      behavior: 'barrier', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 14, castTime: 0.3, pct: 0.3, duration: 5.5 },
      desc: 'Raise a stalwart barrier worth {pct} of your health for {duration}s.',
      descZh: '凝聚鋼鐵意志，獲得 {pct} 最大生命的護盾，持續 {duration} 秒。',
      enhance: { desc: 'Barrier is 10% stronger and grants Unstoppable for 4s.', descZh: '護盾量提高 10%，並獲得 4 秒不可阻擋。', effects: [param('sw_iron_guard', 'pct', 'add', 0.1), onCast('sw_iron_guard', selfStatus('unstoppable', 4))] },
      upgrades: [
        { name: 'Thorns of Steel', nameZh: '反震劍甲', desc: 'Reflects 60% of damage taken back to attackers for 5s.', descZh: '持續期間反彈 60% 傷害給近身敵人。', effects: [onCast('sw_iron_guard', selfStatus('thorns', 5, 0.6))] },
        { name: 'Counter Shock', nameZh: '震地反擊', desc: 'Blasts nearby enemies for 120% weapon damage on cast.', descZh: '施放時震飛周圍敵人並造成 120% 武器傷害。', effects: [param('sw_iron_guard', 'coef', 'set', 1.2), param('sw_iron_guard', 'radius', 'set', 3.4)] },
      ],
    },
    {
      id: 'sw_battle_cry', name: 'Battle Cry', nameZh: '破陣戰吼', category: 'defensive', tags: ['defensive', 'shout', 'buff'], element: 'physical', icon: 'horn',
      behavior: 'buff', anim: 'cast', targeting: 'self', range: 0, status: 'rally',
      params: { cooldown: 16, castTime: 0.35, duration: 6, potency: 0.22 },
      desc: 'A warcry granting {potency} damage reduction and +40% Aura gain for {duration}s.',
      descZh: '發出戰吼，{duration} 秒內減免 {potency} 所受傷害並提升 40% 劍氣回復。',
      enhance: { desc: 'Also restores 18% health immediately.', descZh: '同時立即回復 18% 生命值。', effects: [onCast('sw_battle_cry', heal(0.18))] },
      upgrades: [
        { name: 'Fierce Haste', nameZh: '疾風戰意', desc: 'Also grants +25% Haste for 6s.', descZh: '同時獲得 6 秒疾速（移速與攻速提升）。', effects: [onCast('sw_battle_cry', selfStatus('haste', 6, 0.25))] },
        { name: 'Surging Aura', nameZh: '劍氣爆發', desc: 'Instantly grants 35 Aura.', descZh: '立即獲得 35 點劍氣。', effects: [onCast('sw_battle_cry', gain(35))] },
      ],
    },
    {
      id: 'sw_thunder_dash', name: 'Thunder Dash', nameZh: '雷閃突進', category: 'mobility', tags: ['mobility', 'movement', 'storm'], element: 'storm', icon: 'charge',
      behavior: 'dash', anim: 'lunge', targeting: 'direction', range: 9,
      params: { cooldown: 8, distance: 9, speed: 28, width: 1.5, coef: 1.15, knock: 3, invuln: 0.35 },
      desc: 'Dash {distance}m in a flash of lightning, slashing everything in your path for {coef} storm damage.',
      descZh: '化作雷光向前疾衝 {distance} 米，貫穿並造成 {coef} 雷電傷害，期間短暫無敵。',
      enhance: { desc: 'Cooldown 2s shorter and generates 18 Aura.', descZh: '冷卻減少 2 秒並回復 18 點劍氣。', effects: [param('sw_thunder_dash', 'cooldown', 'add', -2), param('sw_thunder_dash', 'generate', 'add', 18)] },
      upgrades: [
        { name: 'Shocking Wake', nameZh: '麻痺雷痕', desc: 'Stuns enemies struck for 1.2s.', descZh: '命中敵人造成 1.2 秒暈眩。', effects: [param('sw_thunder_dash', 'stun', 'set', 1.2)] },
        { name: 'Overdrive Cut', nameZh: '閃電重擊', desc: 'Deals 60% more damage and makes foes Vulnerable.', descZh: '傷害提高 60% 並附加易傷。', effects: [param('sw_thunder_dash', 'coef', 'mul', 1.6), param('sw_thunder_dash', 'vuln', 'set', 3)] },
      ],
    },
    {
      id: 'sw_leap', name: 'Sky Leap', nameZh: '破空躍斬', category: 'mobility', tags: ['mobility', 'movement', 'area', 'physical'], element: 'physical', icon: 'leap',
      behavior: 'leap', anim: 'lunge', targeting: 'ground', range: 8.5,
      params: { cooldown: 10, castTime: 0.5, distance: 8.5, radius: 3.0, coef: 1.4, knock: 2.5 },
      desc: 'Leap into the air and crash down for {coef} physical area damage.',
      descZh: '高高躍起並重劈落地，對周圍造成 {coef} 物理範圍傷害並震退敵人。',
      enhance: { desc: 'Stuns enemies landed on for 1.5s.', descZh: '落地衝擊暈眩敵人 1.5 秒。', effects: [param('sw_leap', 'stun', 'set', 1.5)] },
      upgrades: [
        { name: 'Scorched Earth', nameZh: '炎裂餘燼', desc: 'Leaves burning ground for 3.5s.', descZh: '落地留下燃燒火場，持續 3.5 秒。', effects: [param('sw_leap', 'zoneDur', 'set', 3.5), param('sw_leap', 'zoneCoef', 'set', 0.45)] },
        { name: 'Shattering Drop', nameZh: '碎甲重落', desc: 'Applies Sunder and Vulnerable for 4s.', descZh: '落地附加 4 秒破甲與易傷。', effects: [param('sw_leap', 'sunder', 'set', 0.2), param('sw_leap', 'vuln', 'set', 4)] },
      ],
    },
    {
      id: 'sw_elem_blade', name: 'Elemental Imbue', nameZh: '元素附魔', category: 'mastery', tags: ['mastery', 'buff', 'fire'], element: 'fire', icon: 'star',
      behavior: 'buff', anim: 'cast', targeting: 'self', range: 0, status: 'elem_blade',
      params: { cooldown: 14, castTime: 0.35, duration: 8, potency: 0.28 },
      desc: 'Infuse your blade with fire, frost & storm for {duration}s: +{potency} damage, +15% attack speed, and melee hits trigger elemental effects.',
      descZh: '為武器注入火、冰、雷三元魔力 {duration} 秒：傷害 +{potency}、攻速 +15%，近戰命中附帶元素異常！',
      enhance: { desc: 'Lasts 3s longer and also grants 15% crit chance.', descZh: '持續時間延長 3 秒，同時賦予 6 秒暴擊洞察。', effects: [param('sw_elem_blade', 'duration', 'add', 3), onCast('sw_elem_blade', selfStatus('hawkeye', 6, 0.15))] },
      upgrades: [
        { name: 'Tri-Element Surge', nameZh: '三元共鳴', desc: 'Damage bonus rises to +45%.', descZh: '附魔傷害加成提升至 +45%。', effects: [param('sw_elem_blade', 'potency', 'set', 0.45)] },
        { name: 'Siphoning Edge', nameZh: '魔刃汲血', desc: 'Restores 15% health and grants 25 Aura on cast.', descZh: '施放時回復 15% 生命並獲得 25 點劍氣。', effects: [onCast('sw_elem_blade', heal(0.15), gain(25))] },
      ],
    },
    {
      id: 'sw_whirl', name: 'Whirlwind Blade', nameZh: '旋風劍舞', category: 'mastery', tags: ['mastery', 'melee', 'area', 'physical'], element: 'physical', icon: 'spiral',
      behavior: 'nova', anim: 'swing', targeting: 'self', range: 0,
      params: { coef: 1.55, cost: 28, castTime: 0.45, hitAt: 0.45, radius: 3.2, knock: 1, heavy: 1 },
      desc: 'Spin in a steel tempest hitting all nearby foes for {coef} physical damage.',
      descZh: '高速迴旋斬擊周圍所有敵人，造成 {coef} 物理範圍傷害。',
      enhance: { desc: 'Strikes a second spin for 65% damage.', descZh: '追加第二圈旋風斬，造成 65% 傷害。', effects: [param('sw_whirl', 'echo', 'set', 0.65)] },
      upgrades: [
        { name: 'Vortex Spin', nameZh: '吸星劍旋', desc: 'Pulls nearby foes inward toward you.', descZh: '將周圍敵人拉扯至身旁。', effects: [param('sw_whirl', 'pull', 'set', 1), param('sw_whirl', 'knock', 'set', 0)] },
        { name: 'Tempest Recovery', nameZh: '回氣劍舞', desc: 'Each enemy hit returns 5 Aura.', descZh: '每命中一名敵人回復 5 點劍氣。', effects: [param('sw_whirl', 'genPerHit', 'add', 5)] },
      ],
    },
    {
      id: 'sw_sky_breaker', name: 'Skybreaker Nova', nameZh: '天裂奧義斬', category: 'ultimate', tags: ['ultimate', 'melee', 'area', 'storm'], element: 'storm', icon: 'burst',
      behavior: 'nova', anim: 'swing', targeting: 'self', range: 0,
      params: { cooldown: 28, castTime: 0.5, hitAt: 0.45, radius: 5.2, coef: 3.4, stun: 2.0, heavy: 1, echo: 0.6 },
      desc: 'Unleash a colossal physical-lightning shockwave for {coef} damage around you, echoing once and Stunning for {stun}s.',
      descZh: '釋放毀天滅地的雷霆劍氣新星，造成 {coef} 巨額範圍傷害並引發二次餘震，暈眩敵人 {stun} 秒。',
      enhance: { desc: 'Also grants Last Stand for 6s (+50% damage, -30% damage taken).', descZh: '施放後進入 6 秒背水一戰（傷害 +50%、減傷 30%）。', effects: [onCast('sw_sky_breaker', selfStatus('laststand', 6))] },
      upgrades: [
        { name: 'Catastrophic Arc', nameZh: '裂穹重壓', desc: 'Radius increases by 30% and deals 35% more damage.', descZh: '範圍擴大 30%，傷害提高 35%。', effects: [param('sw_sky_breaker', 'radius', 'mul', 1.3), param('sw_sky_breaker', 'coef', 'mul', 1.35)] },
        { name: 'Endless Momentum', nameZh: '無盡劍勢', desc: 'Cooldown 8s shorter and refills 60 Aura.', descZh: '冷卻縮短 8 秒並回復 60 點劍氣。', effects: [param('sw_sky_breaker', 'cooldown', 'add', -8), onCast('sw_sky_breaker', gain(60))] },
      ],
    },
  ],

  passives: [
    { id: 'sw_p_steel', name: 'Tempered Steel', nameZh: '百煉劍心', cluster: 'basic', max: 3, icon: 'sword', desc: '+8% physical damage and +5% attack speed per rank.', descZh: '每級提高 8% 物理傷害與 5% 攻擊速度。', effects: [stat('dmgPhysical', 0.08), stat('attackSpeed', 0.05)] },
    { id: 'sw_p_elem', name: 'Runed Edge', nameZh: '魔紋劍鋒', cluster: 'core', max: 3, icon: 'flame', desc: '+10% Fire, Frost & Storm damage per rank.', descZh: '每級提高 10% 火、冰、雷元素傷害。', effects: [stat('dmgFire', 0.1), stat('dmgFrost', 0.1), stat('dmgStorm', 0.1)] },
    { id: 'sw_p_bulwark', name: 'Bulwark Stance', nameZh: '不動如山', cluster: 'defensive', max: 3, icon: 'armor', desc: '+10% max health and +12% armor per rank.', descZh: '每級提高 10% 最大生命與 12% 護甲。', effects: [stat('lifePct', 0.1), stat('armorPct', 0.12)] },
    { id: 'sw_p_stride', name: 'Fleet Footwork', nameZh: '踏風步法', cluster: 'mobility', max: 3, icon: 'boot', desc: '+6% move speed and +6% cooldown reduction per rank.', descZh: '每級提高 6% 移動速度與 6% 冷卻縮減。', effects: [stat('moveSpeed', 0.06), stat('cdr', 0.06)] },
    { id: 'sw_p_fervor', name: 'Blooded Blade', nameZh: '嗜戰劍魂', cluster: 'mastery', max: 3, icon: 'drop', desc: 'Kills grant Battle Fervor (+5% damage, stacks 5x) and heal 4% HP.', descZh: '擊殺敵人疊加劍氣狂熱（每層 +5% 傷害，最多 5 層）並回血 4%。', effects: [onKill(selfStatus('bloodrage', 8, 0, 1), heal(0.04)), stat('critDamage', 0.12)] },
  ],

  keys: [
    {
      id: 'sw_k_spellblade', name: 'Grand Spellblade', nameZh: '元素劍聖', icon: 'star',
      desc: 'Melee skills deal 25% more damage (×) and Elemental Imbue grants +15% crit chance.',
      descZh: '所有近戰技能傷害獨立提高 25%（×），暴擊率提高 10%，且擊殺縮短冷卻 1 秒。',
      effects: [stat('dmgMelee', 0.25, true), stat('critChance', 0.1), onKill({ do: 'cooldowns', seconds: 1 })],
    },
    {
      id: 'sw_k_titan', name: 'Unbroken Vanguard', nameZh: '不滅戰神', icon: 'shield',
      desc: '+25% max health, -15% damage taken (×), and +20% physical damage (×).',
      descZh: '最大生命 +25%、所受傷害獨立減免 15%（×）、物理傷害獨立提高 20%（×）。',
      effects: [stat('lifePct', 0.25), stat('damageTaken', -0.15, true), stat('dmgPhysical', 0.2, true)],
    },
  ],
};
