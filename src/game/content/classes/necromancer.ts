import type { ClassDef } from '../skills';
import { barrier, gain, heal, onCast, onKill, param, selfStatus, stat } from './helpers';

export const NECROMANCER: ClassDef = {
  id: 'necromancer',
  name: 'Necromancer',
  nameZh: '死術法師',
  tagline: 'Command undead legions & unholy buffs',
  taglineZh: '召喚軍團為主・亡靈自動作戰與增益輔助',
  about: 'A master of death who raises Skeleton Warriors, ranged Spectral Wraiths and a towering taunting Bone Golem, empowering them with dark frenzies and soul siphons.',
  aboutZh: '操縱亡靈軍團的死靈法師：可召喚骷髏戰士、遠程幽靈與嘲諷坦傷的骨魔像自動圍攻敵人，並施展狂熱增益、虹吸回血與死靈引爆。',
  primary: 'mind',
  resource: { name: 'Essence', nameZh: '魂能', max: 110, regen: 11, startFull: true, color: '#7a5aa8' },
  weapons: ['staff', 'wand', 'dagger'],
  offhands: ['focus'],
  kit: 2,
  pencils: [[72 / 255, 62 / 255, 96 / 255], [116 / 255, 184 / 255, 148 / 255], [220 / 255, 214 / 255, 198 / 255]],
  start: ['ne_soul_bolt', 'ne_raise_skeleton', 'ne_frenzy'],
  gear: ['staff', 'robe'],

  skills: [
    {
      id: 'ne_soul_bolt', name: 'Soul Bolt', nameZh: '魂能箭', category: 'basic', tags: ['basic', 'ranged', 'projectile', 'shadow'], element: 'shadow', icon: 'skull',
      behavior: 'projectile', anim: 'cast', targeting: 'enemy', range: 13,
      params: { coef: 0.85, generate: 14, castTime: 0.38, speed: 21, life: 0.8, radius: 0.45, vuln: 3, vulnChance: 0.45 },
      desc: 'Fire a bolt of necrotic essence for {coef} shadow damage with a chance to make foes Vulnerable for your minions. Restores {generate} Essence.',
      descZh: '射出死靈箭矢造成 {coef} 暗影傷害，機率附加易傷以配合召喚物集火，並回復 {generate} 點魂能。',
      enhance: { desc: 'Pierces 1 foe and restores 4 more Essence.', descZh: '穿透 1 名敵人並額外回復 4 點魂能。', effects: [param('ne_soul_bolt', 'pierce', 'set', 1), param('ne_soul_bolt', 'generate', 'add', 4)] },
      upgrades: [
        { name: 'Split Souls', nameZh: '分裂魂箭', desc: 'Launches 2 bolts in a spread.', descZh: '一次射出 2 發魂能箭。', effects: [param('ne_soul_bolt', 'count', 'set', 2), param('ne_soul_bolt', 'spread', 'set', 0.16)] },
        { name: 'Soul Mark', nameZh: '亡靈標記', desc: 'Applies Sunder (DEF down) on hit for 5s.', descZh: '命中附加 5 秒破甲減防，讓骷髏傷害倍增。', effects: [param('ne_soul_bolt', 'sunder', 'set', 0.16), param('ne_soul_bolt', 'sunderDur', 'set', 5)] },
      ],
    },
    {
      id: 'ne_bone_scythe', name: 'Bone Scythe', nameZh: '白骨收割', category: 'basic', tags: ['basic', 'melee', 'area', 'shadow'], element: 'shadow', icon: 'cleave',
      behavior: 'melee', anim: 'swing', targeting: 'direction', range: 2.5,
      params: { coef: 0.95, generate: 16, castTime: 0.42, reach: 2.7, arc: -0.1, targets: 6 },
      desc: 'Sweep a spectral scythe for {coef} shadow damage in a wide arc. Generates {generate} Essence.',
      descZh: '揮動靈魂死神鐮刀橫掃前方造成 {coef} 暗影傷害，回復 {generate} 點魂能。',
      enhance: { desc: 'Restores 3% max health on cast.', descZh: '每次收割回復 3% 生命值。', effects: [onCast('ne_bone_scythe', heal(0.03))] },
      upgrades: [
        { name: 'Blighted Edge', nameZh: '劇毒鐮刃', desc: 'Poisons enemies for 50% damage over 4s.', descZh: '命中附加劇毒，4 秒內造成 50% 額外傷害。', effects: [param('ne_bone_scythe', 'poison', 'set', 0.5), param('ne_bone_scythe', 'poisonDur', 'set', 4)] },
        { name: 'Soul Harvest', nameZh: '魂魄汲取', desc: 'Returns 5 extra Essence per enemy struck.', descZh: '每命中一名敵人額外回復 5 點魂能。', effects: [param('ne_bone_scythe', 'genPerHit', 'add', 5)] },
      ],
    },
    {
      id: 'ne_raise_skeleton', name: 'Raise Skeleton', nameZh: '喚起骷髏戰士', category: 'core', tags: ['core', 'summon', 'shadow'], element: 'shadow', icon: 'skull',
      behavior: 'summon', anim: 'cast', targeting: 'self', range: 0, summonKind: 'skeleton',
      params: { coef: 0.78, cost: 22, cooldown: 2.5, castTime: 0.35, count: 2, duration: 28, hpMult: 1.0 },
      desc: 'Raise {count} Skeleton Warriors that chase and slash nearby enemies for {coef} damage each for {duration}s.',
      descZh: '召喚 {count} 名骷髏戰士自動追擊並揮劍斬殺敵人，每擊造成 {coef} 傷害，持續 {duration} 秒！',
      enhance: { desc: 'Skeletons deal 25% more damage and have 30% more health.', descZh: '骷髏戰士攻擊力提高 25%，血量提高 30%。', effects: [param('ne_raise_skeleton', 'coef', 'mul', 1.25), param('ne_raise_skeleton', 'hpMult', 'mul', 1.3)] },
      upgrades: [
        { name: 'Reaper Guard', nameZh: '橫掃骸骨衛', desc: 'Skeletons gain AoE cleave attacks and taunt.', descZh: '骷髏獲得範圍順劈攻擊並能吸引仇恨。', effects: [param('ne_raise_skeleton', 'cleave', 'set', 1), param('ne_raise_skeleton', 'taunt', 'set', 1)] },
        { name: 'Horde Caller', nameZh: '骨海召喚', desc: 'Raises 3 Skeletons per cast and lasts 10s longer.', descZh: '每次召喚提升至 3 名骷髏，持續時間延長 10 秒。', effects: [param('ne_raise_skeleton', 'count', 'set', 3), param('ne_raise_skeleton', 'duration', 'add', 10)] },
      ],
    },
    {
      id: 'ne_summon_wraith', name: 'Summon Wraith', nameZh: '召喚幽靈法師', category: 'core', tags: ['core', 'summon', 'ranged', 'shadow'], element: 'shadow', icon: 'wraith',
      behavior: 'summon', anim: 'cast', targeting: 'self', range: 0, summonKind: 'wraith',
      params: { coef: 0.92, cost: 26, cooldown: 4, castTime: 0.38, count: 1, duration: 26, hpMult: 1.0 },
      desc: 'Summon {count} floating Spectral Wraith that fires ranged shadow bolts at enemies for {coef} damage.',
      descZh: '召喚 {count} 名漂浮幽靈法師，於遠距離持續發射暗影靈彈攻擊敵人，每擊造成 {coef} 暗影傷害。',
      enhance: { desc: 'Summons 2 Wraiths at once.', descZh: '一次同時召喚 2 名幽靈法師。', effects: [param('ne_summon_wraith', 'count', 'set', 2)] },
      upgrades: [
        { name: 'Frost Wraiths', nameZh: '寒霜怨靈', desc: 'Wraith attacks deal 30% more damage and last 10s longer.', descZh: '幽靈攻擊力提高 30%，存在時間延長 10 秒。', effects: [param('ne_summon_wraith', 'coef', 'mul', 1.3), param('ne_summon_wraith', 'duration', 'add', 10)] },
        { name: 'Frenzied Shades', nameZh: '狂躁幽魂', desc: 'Also triggers Unholy Frenzy for 4s on cast.', descZh: '召喚同時觸發 4 秒亡靈狂熱增益。', effects: [param('ne_summon_wraith', 'frenzyDur', 'set', 4), param('ne_summon_wraith', 'frenzyPot', 'set', 0.3)] },
      ],
    },
    {
      id: 'ne_bone_armor', name: 'Bone Armor', nameZh: '骸骨護盾', category: 'defensive', tags: ['defensive', 'buff', 'shadow'], element: 'shadow', icon: 'armor',
      behavior: 'barrier', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 13, castTime: 0.32, pct: 0.32, duration: 6, coef: 1.15, radius: 3.6 },
      desc: 'Encase yourself in swirling bone for a {pct} barrier lasting {duration}s, slashing nearby foes for {coef} damage.',
      descZh: '凝聚旋轉骨甲獲得 {pct} 最大生命護盾（持續 {duration} 秒），並震傷周圍敵人造成 {coef} 傷害。',
      enhance: { desc: 'Barrier +12% stronger and grants Unstoppable for 4s.', descZh: '護盾量提高 12%，並獲得 4 秒不可阻擋。', effects: [param('ne_bone_armor', 'pct', 'add', 0.12), onCast('ne_bone_armor', selfStatus('unstoppable', 4))] },
      upgrades: [
        { name: 'Thorny Bones', nameZh: '骨刺反傷', desc: 'Reflects 65% damage back to attackers for 6s.', descZh: '持續 6 秒反彈 65% 傷害給攻擊者。', effects: [onCast('ne_bone_armor', selfStatus('thorns', 6, 0.65))] },
        { name: 'Soul Shield', nameZh: '魂盾回能', desc: 'Restores 30 Essence on cast.', descZh: '施放時立即回復 30 點魂能。', effects: [onCast('ne_bone_armor', gain(30))] },
      ],
    },
    {
      id: 'ne_soul_siphon', name: 'Soul Siphon', nameZh: '靈魂虹吸', category: 'defensive', tags: ['defensive', 'heal', 'summon', 'shadow'], element: 'shadow', icon: 'drop',
      behavior: 'heal', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 10, cost: 16, castTime: 0.35, pct: 0.35, instant: 0.6, duration: 4, novaCoef: 1.1, radius: 4.5 },
      desc: 'Drain life around you for {novaCoef} shadow damage, healing yourself and all active summons for {pct} max HP and extending their duration.',
      descZh: '汲取周圍敵人生命造成 {novaCoef} 暗影傷害，並為自己及全體召喚物回復 {pct} 生命兼延長召喚時間！',
      enhance: { desc: 'Heal +15% and drains 30% wider.', descZh: '回復量提高 15%，虹吸範圍擴大 30%。', effects: [param('ne_soul_siphon', 'pct', 'add', 0.15), param('ne_soul_siphon', 'radius', 'mul', 1.3)] },
      upgrades: [
        { name: 'Curse of Frailty', nameZh: '衰弱詛咒', desc: 'Enemies hit are Sundered and Slowed.', descZh: '命中的敵人附加破甲與減速。', effects: [param('ne_soul_siphon', 'sunder', 'set', 0.2), param('ne_soul_siphon', 'slow', 'set', 0.4)] },
        { name: 'Dark Harvest', nameZh: '幽魂汲取', desc: 'Restores 35 Essence on cast.', descZh: '施放時回復 35 點魂能。', effects: [onCast('ne_soul_siphon', gain(35))] },
      ],
    },
    {
      id: 'ne_shadow_step', name: 'Shadow Step', nameZh: '幽冥暗步', category: 'mobility', tags: ['mobility', 'movement', 'shadow'], element: 'shadow', icon: 'smoke',
      behavior: 'dash', anim: 'lunge', targeting: 'direction', range: 9,
      params: { cooldown: 8, distance: 9, speed: 32, width: 1.4, coef: 0.85, invuln: 0.4, zoneDur: 3.5, zoneSlow: 0.45, radius: 2.8 },
      desc: 'Slip through the veil {distance}m, leaving a choking shadow cloud that slows pursuing monsters.',
      descZh: '化作黑霧位移 {distance} 米，穿過敵人造成 {coef} 傷害並留下減速暗霧。',
      enhance: { desc: 'Cooldown 2s shorter.', descZh: '冷卻縮短 2 秒。', effects: [param('ne_shadow_step', 'cooldown', 'add', -2)] },
      upgrades: [
        { name: 'Phantom Veil', nameZh: '幽影庇護', desc: 'Grants +25% Haste for 4s.', descZh: '位移後獲得 4 秒疾速（+25%）。', effects: [onCast('ne_shadow_step', selfStatus('haste', 4, 0.25))] },
        { name: 'Reaping Mist', nameZh: '亡霧易傷', desc: 'Applies Vulnerable to foes passed through.', descZh: '穿過的敵人陷入 4 秒易傷。', effects: [param('ne_shadow_step', 'vuln', 'set', 4)] },
      ],
    },
    {
      id: 'ne_frenzy', name: 'Unholy Frenzy', nameZh: '亡靈狂熱', category: 'mastery', tags: ['mastery', 'buff', 'aura', 'summon', 'shadow'], element: 'shadow', icon: 'horn',
      behavior: 'buff', anim: 'cast', targeting: 'self', range: 0, status: 'frenzy',
      params: { cooldown: 12, castTime: 0.3, duration: 9, potency: 0.45, healPct: 0.25 },
      desc: 'Infuse all active summons with dark fury for {duration}s: +{potency} summon damage, +40% summon attack speed, +4s duration, and {healPct} heal!',
      descZh: '對所有召喚物施展 {duration} 秒狂暴增益：召喚傷害 +{potency}、攻速大幅提升、延長存在時間並回血 {healPct}！',
      enhance: { desc: 'Lasts 4s longer and grants 25 Essence.', descZh: '持續時間延長 4 秒並回復 25 點魂能。', effects: [param('ne_frenzy', 'duration', 'add', 4), onCast('ne_frenzy', gain(25))] },
      upgrades: [
        { name: 'Bloodlust Legion', nameZh: '血怒軍團', desc: 'Summon damage bonus rises to +75%!', descZh: '召喚物傷害增益飆升至 +75%！', effects: [param('ne_frenzy', 'potency', 'set', 0.75)] },
        { name: 'Volatile Offering', nameZh: '獻祭爆破', desc: 'Also detonates your oldest minion in a 4.8m blast for 240% shadow damage!', descZh: '同時引爆最舊的一隻召喚物，造成 4.8 米 240% 暗影大爆炸！', effects: [param('ne_frenzy', 'detonate', 'set', 1), param('ne_frenzy', 'radius', 'set', 4.8), param('ne_frenzy', 'coef', 'set', 2.4)] },
      ],
    },
    {
      id: 'ne_bone_golem', name: 'Bone Golem', nameZh: '召喚骨魔像', category: 'mastery', tags: ['mastery', 'summon', 'area', 'shadow'], element: 'shadow', icon: 'golem',
      behavior: 'summon', anim: 'cast', targeting: 'self', range: 0, summonKind: 'golem',
      params: { coef: 1.35, cost: 34, cooldown: 14, castTime: 0.45, count: 1, duration: 35, hpMult: 1.4, taunt: 1, cleave: 1 },
      desc: 'Assemble a towering Bone Golem that TAUNTS nearby monsters and smashes packs with AoE cleaves for {coef} damage.',
      descZh: '召喚巨型骨魔像！自動嘲諷吸引周圍怪物火力，並以大範圍重拳造成 {coef} 範圍傷害，持續 {duration} 秒。',
      enhance: { desc: 'Golem has +40% health and deals 30% more cleave damage.', descZh: '骨魔像血量再提高 40%，範圍重擊傷害 +30%。', effects: [param('ne_bone_golem', 'hpMult', 'mul', 1.4), param('ne_bone_golem', 'coef', 'mul', 1.3)] },
      upgrades: [
        { name: 'Juggernaut Titan', nameZh: '泰坦骨像', desc: 'Lasts 15s longer and moves 25% faster.', descZh: '存在時間延長 15 秒，移速加快 25%。', effects: [param('ne_bone_golem', 'duration', 'add', 15), param('ne_bone_golem', 'speedMul', 'set', 1.25)] },
        { name: 'Frenzied Colossus', nameZh: '狂暴魔像', desc: 'Triggers Unholy Frenzy for 6s upon summoning.', descZh: '召喚完成時自動附帶 6 秒亡靈狂熱。', effects: [param('ne_bone_golem', 'frenzyDur', 'set', 6), param('ne_bone_golem', 'frenzyPot', 'set', 0.4)] },
      ],
    },
    {
      id: 'ne_army_dead', name: 'Army of the Dead', nameZh: '亡靈大軍', category: 'ultimate', tags: ['ultimate', 'summon', 'shadow'], element: 'shadow', icon: 'skull',
      behavior: 'summon', anim: 'cast', targeting: 'self', range: 0, summonKind: 'skeleton',
      params: { cooldown: 26, castTime: 0.48, count: 4, coef: 1.25, duration: 24, hpMult: 1.5, cleave: 1, frenzyDur: 9, frenzyPot: 0.55 },
      desc: 'Summon an empowered legion of {count} cleaving Skeleton Reapers at once and trigger Unholy Frenzy (+55% minion damage) for {frenzyDur}s!',
      descZh: '瞬間召喚 {count} 名強化骸骨收割者（自帶範圍斬擊），並啟動 {frenzyDur} 秒超強亡靈狂熱（召喚傷害 +55%）！',
      enhance: { desc: 'Raises 2 additional Skeleton Reapers and restores 50 Essence.', descZh: '額外多召喚 2 名收割者，並回復 50 點魂能。', effects: [param('ne_army_dead', 'count', 'add', 2), onCast('ne_army_dead', gain(50))] },
      upgrades: [
        { name: 'Undying Legion', nameZh: '不滅軍團', desc: 'Reapers have +50% HP and taunt nearby enemies.', descZh: '骸骨收割者血量 +50% 並強制嘲諷敵人。', effects: [param('ne_army_dead', 'hpMult', 'mul', 1.5), param('ne_army_dead', 'taunt', 'set', 1)] },
        { name: 'Lord of Bones', nameZh: '骸骨君王', desc: 'Cooldown 7s shorter and grants you a 35% max health barrier.', descZh: '冷卻縮短 7 秒並為你展開 35% 護盾。', effects: [param('ne_army_dead', 'cooldown', 'add', -7), onCast('ne_army_dead', barrier(0.35, 6))] },
      ],
    },
  ],

  passives: [
    { id: 'ne_p_cap', name: 'Grave Commander', nameZh: '亡靈統領', cluster: 'basic', max: 3, icon: 'skull', desc: '+1 maximum active Summon and +10% Summon damage per rank.', descZh: '每級提高 +1 召喚物上限與 +10% 召喚物傷害！', effects: [stat('summonCap', 1), stat('dmgSummon', 0.1)] },
    { id: 'ne_p_vitality', name: 'Reinforced Bones', nameZh: '強韌骸骨', cluster: 'core', max: 3, icon: 'armor', desc: '+20% Summon max health and +8% hero max health per rank.', descZh: '每級提高 20% 召喚物血量與 8% 主角血量。', effects: [stat('summonHp', 0.2), stat('lifePct', 0.08)] },
    { id: 'ne_p_essence', name: 'Soul Conduit', nameZh: '魂能湧泉', cluster: 'defensive', max: 3, icon: 'gem', desc: '+15 Max Essence, +15% Essence regen and +5 Essence on kill per rank.', descZh: '每級提高 15 魂能上限、15% 回復與擊殺回魂 +5。', effects: [stat('resourceMax', 15), stat('resourceRegen', 0.15), stat('resourceOnKill', 5)] },
    { id: 'ne_p_haste', name: 'Spectral Haste', nameZh: '幽魂疾馳', cluster: 'mobility', max: 3, icon: 'boot', desc: '+7% move speed and +8% attack speed (also speeds up summons) per rank.', descZh: '每級提高 7% 移速與 8% 攻速（召喚物同步受惠）。', effects: [stat('moveSpeed', 0.07), stat('attackSpeed', 0.08)] },
    { id: 'ne_p_reap', name: 'Grim Harvest', nameZh: '收割者契約', cluster: 'mastery', max: 3, icon: 'drop', desc: 'Kills heal 3% HP and +14% Summon & Shadow damage per rank.', descZh: '擊殺回復 3% 生命，每級提高 14% 召喚與暗影傷害。', effects: [onKill(heal(0.03)), stat('dmgSummon', 0.14), stat('dmgShadow', 0.14)] },
  ],

  keys: [
    {
      id: 'ne_k_overlord', name: 'Overlord of the Dead', nameZh: '死靈大君主', icon: 'skull',
      desc: '+2 maximum active Summons, +35% more Summon damage (×), and +40% Summon health.',
      descZh: '最大召喚上限再 +2、召喚物傷害獨立提高 35%（×）、召喚物血量 +40%！',
      effects: [stat('summonCap', 2), stat('dmgSummon', 0.35, true), stat('summonHp', 0.4)],
    },
    {
      id: 'ne_k_lich', name: 'Lich Sovereign', nameZh: '巫妖至尊', icon: 'wraith',
      desc: '+25% more Shadow & Summon damage (×), +15% cooldown reduction, and kills shorten cooldowns by 1s.',
      descZh: '暗影與召喚傷害獨立提高 25%（×）、冷卻縮減 +15%，且擊殺縮短所有技能冷卻 1 秒。',
      effects: [stat('dmgShadow', 0.25, true), stat('dmgSummon', 0.25, true), stat('cdr', 0.15), onKill({ do: 'cooldowns', seconds: 1 })],
    },
  ],
};
