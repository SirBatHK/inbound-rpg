import type { ClassDef } from '../skills';
import { barrier, gain, heal, onCast, onCastTag, onHitDo, param, selfStatus, stat } from './helpers';

export const CLERIC: ClassDef = {
  id: 'cleric',
  name: 'Cleric',
  nameZh: '補師',
  tagline: 'Healing, buffs, armor shred & auto-smiting light',
  taglineZh: '補血・加攻・減防・神聖攻擊・自帶被動聖光攻擊',
  about: 'A radiant battle-priest who heals wounds, empowers attacks, shreds enemy defenses with sacred seals, and is guarded by orbiting Sacred Orbs that automatically smite nearby foes.',
  aboutZh: '集治療補血、加攻祝禱、破甲減防與神聖攻擊於一身的聖職者，身邊常駐自動索敵的「聖光法球」被動攻擊周圍怪物，受擊時更會觸發聖光反擊。',
  primary: 'mind',
  resource: { name: 'Faith', nameZh: '聖力', max: 110, regen: 12, startFull: true, color: '#c89b2b' },
  weapons: ['mace', 'staff', 'wand'],
  offhands: ['shield', 'focus'],
  kit: 2,
  pencils: [[242 / 255, 224 / 255, 166 / 255], [228 / 255, 178 / 255, 58 / 255], [108 / 255, 134 / 255, 178 / 255]],
  start: ['cl_smite', 'cl_heal', 'cl_sunder_seal'],
  gear: ['mace', 'robe'],
  passiveAttack: { interval: 1.65, range: 9.5, coef: 0.6, element: 'holy', orbs: 2 },

  skills: [
    {
      id: 'cl_smite', name: 'Holy Smite', nameZh: '聖光懲擊', category: 'basic', tags: ['basic', 'ranged', 'projectile', 'holy'], element: 'holy', icon: 'sun',
      behavior: 'projectile', anim: 'cast', targeting: 'enemy', range: 12,
      params: { coef: 0.95, generate: 12, castTime: 0.4, speed: 22, life: 0.8, radius: 0.5, sunder: 0.14, sunderChance: 0.4, sunderDur: 5 },
      desc: 'Launch a bolt of sacred light for {coef} holy damage with a {sunderChance} chance to Sunder enemy defense. Restores {generate} Faith.',
      descZh: '發射神聖光彈造成 {coef} 神聖傷害，有 {sunderChance} 機率附加破甲減防，並回復 {generate} 點聖力。',
      enhance: { desc: 'Each hit heals you for 2% max health and pierces 1 foe.', descZh: '命中回復 2% 最大生命，並可穿透 1 名敵人。', effects: [onHitDo('cl_smite', heal(0.02)), param('cl_smite', 'pierce', 'set', 1)] },
      upgrades: [
        { name: 'Radiant Splash', nameZh: '聖光濺射', desc: 'Explodes on hit in a 2.4m holy burst for 65% damage.', descZh: '命中時引發 2.4 米神聖爆裂，造成 65% 範圍傷害。', effects: [param('cl_smite', 'explode', 'set', 2.4), param('cl_smite', 'explodeCoef', 'set', 0.65)] },
        { name: 'Judgment Chain', nameZh: '連鎖聖罰', desc: 'Jumps to 2 additional nearby foes.', descZh: '聖光命中後額外彈射至 2 名附近敵人。', effects: [param('cl_smite', 'chain', 'set', 2)] },
      ],
    },
    {
      id: 'cl_holy_mace', name: 'Sacred Strike', nameZh: '審判槌擊', category: 'basic', tags: ['basic', 'melee', 'holy'], element: 'holy', icon: 'slash',
      behavior: 'melee', anim: 'swing', targeting: 'enemy', range: 2.0,
      params: { coef: 1.05, generate: 14, castTime: 0.42, reach: 2.2, arc: 0.1, targets: 3, sunder: 0.18, sunderDur: 6 },
      desc: 'Strike nearby foes with holy force for {coef} holy damage, always applying Sunder (DEF down). Generates {generate} Faith.',
      descZh: '以聖光重擊前方敵人，造成 {coef} 神聖傷害並必定施加破甲減防，回復 {generate} 點聖力。',
      enhance: { desc: 'Grants a 5% max health barrier on cast.', descZh: '每次揮擊獲得 5% 最大生命護盾。', effects: [onCast('cl_holy_mace', barrier(0.05, 3))] },
      upgrades: [
        { name: 'Concussive Light', nameZh: '聖光震暈', desc: '35% chance to Stun enemies for 1.2s.', descZh: '35% 機率暈眩敵人 1.2 秒。', effects: [param('cl_holy_mace', 'stun', 'set', 1.2), param('cl_holy_mace', 'stunChance', 'set', 0.35)] },
        { name: 'Mending Blow', nameZh: '療癒聖擊', desc: 'Heals 3% max health on hit.', descZh: '命中時回復 3% 最大生命。', effects: [onHitDo('cl_holy_mace', heal(0.03))] },
      ],
    },
    {
      id: 'cl_sunder_seal', name: 'Seal of Weakness', nameZh: '破防聖印', category: 'core', tags: ['core', 'ranged', 'area', 'holy'], element: 'holy', icon: 'eye',
      behavior: 'debuff', anim: 'cast', targeting: 'ground', range: 11, status: 'sunder',
      params: { coef: 1.45, cost: 22, cooldown: 5, castTime: 0.38, radius: 4.5, duration: 8, potency: 0.25, stacks: 2, vuln: 6 },
      desc: 'Brand an area with holy judgment for {coef} holy damage, stacking heavy Sunder (DEF shred) and Vulnerable for {duration}s.',
      descZh: '在目標區域烙下破防聖印，造成 {coef} 神聖傷害，疊加 2 層強效破甲減防與易傷，持續 {duration} 秒！',
      enhance: { desc: 'Radius +25% and also slows enemies by 40%.', descZh: '聖印範圍擴大 25%，同時減速敵人 40%。', effects: [param('cl_sunder_seal', 'radius', 'mul', 1.25), param('cl_sunder_seal', 'slow', 'set', 0.4)] },
      upgrades: [
        { name: 'Crushing Verdict', nameZh: '極限破甲', desc: 'Applies 3 full stacks of Sunder and deals 35% more damage.', descZh: '一次疊滿 3 層破甲，且傷害提高 35%。', effects: [param('cl_sunder_seal', 'stacks', 'set', 3), param('cl_sunder_seal', 'coef', 'mul', 1.35)] },
        { name: 'Zealotry Seal', nameZh: '聖印鼓舞', desc: 'Casting also grants you & summons +20% Sacred Blessing ATK buff.', descZh: '施放同時賦予自己與召喚物 +20% 神聖加攻！', effects: [param('cl_sunder_seal', 'selfBuff', 'set', 0.2)] },
      ],
    },
    {
      id: 'cl_judgment', name: 'Pillar of Light', nameZh: '天罰聖柱', category: 'core', tags: ['core', 'ranged', 'area', 'holy'], element: 'holy', icon: 'sun',
      behavior: 'blast', anim: 'cast', targeting: 'ground', range: 11,
      params: { coef: 2.05, cost: 26, castTime: 0.42, radius: 3.4, delay: 0.4, heavy: 1, sunder: 0.2, sunderDur: 6 },
      desc: 'Call down a pillar of golden radiance for {coef} holy area damage that Sunders enemy armor.',
      descZh: '召喚金色聖光柱從天而降，造成 {coef} 神聖範圍傷害並削弱敵人護甲。',
      enhance: { desc: 'Leaves a consecrated zone for 3.5s dealing continuous holy damage.', descZh: '落地後留下 3.5 秒聖光淨土，持續灼燒範圍內敵人。', effects: [param('cl_judgment', 'zoneDur', 'set', 3.5), param('cl_judgment', 'zoneCoef', 'set', 0.5)] },
      upgrades: [
        { name: 'Twin Pillars', nameZh: '雙重天罰', desc: 'Echoes a second holy pillar for 65% damage.', descZh: '追加第二道聖柱轟擊，造成 65% 傷害。', effects: [param('cl_judgment', 'echo', 'set', 0.65)] },
        { name: 'Blinding Radiance', nameZh: '致盲聖輝', desc: 'Stuns enemies struck for 1.6s.', descZh: '命中敵人暈眩 1.6 秒。', effects: [param('cl_judgment', 'stun', 'set', 1.6)] },
      ],
    },
    {
      id: 'cl_heal', name: 'Healing Prayer', nameZh: '治癒禱言', category: 'defensive', tags: ['defensive', 'heal', 'holy'], element: 'holy', icon: 'heart',
      behavior: 'heal', anim: 'cast', targeting: 'self', range: 0, status: 'blessing',
      params: { cooldown: 7, cost: 18, castTime: 0.34, pct: 0.42, instant: 0.65, duration: 4 },
      desc: 'Restore {pct} max health to yourself and all active summons (instant burst + regeneration over {duration}s).',
      descZh: '為自己與所有召喚物回復 {pct} 最大生命（立即補血＋持續 {duration} 秒再生）。',
      enhance: { desc: 'Healing +15% and pulses a holy shockwave around you for 130% holy damage.', descZh: '補血量提高 15%，同時向周圍釋放 130% 傷害的聖光衝擊波！', effects: [param('cl_heal', 'pct', 'add', 0.15), param('cl_heal', 'novaCoef', 'set', 1.3), param('cl_heal', 'radius', 'set', 4.5)] },
      upgrades: [
        { name: 'Prayer of Might', nameZh: '戰歌禱言', desc: 'Also grants Sacred Blessing (+25% ATK) for 6s.', descZh: '治療同時賦予 6 秒神聖加攻（攻擊力 +25%）。', effects: [param('cl_heal', 'buffDur', 'set', 6), param('cl_heal', 'potency', 'set', 0.25)] },
        { name: 'Pure Renewal', nameZh: '極速治癒', desc: 'Cooldown 2.5s shorter and restores 25 Faith.', descZh: '冷卻縮短 2.5 秒並回復 25 點聖力。', effects: [param('cl_heal', 'cooldown', 'add', -2.5), onCast('cl_heal', gain(25))] },
      ],
    },
    {
      id: 'cl_sanctuary', name: 'Sanctuary Shield', nameZh: '聖域護盾', category: 'defensive', tags: ['defensive', 'buff', 'aura', 'holy'], element: 'holy', icon: 'shield',
      behavior: 'barrier', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 14, castTime: 0.32, pct: 0.32, duration: 6 },
      desc: 'Surround yourself with a sacred barrier of {pct} max health for {duration}s.',
      descZh: '展開 {pct} 最大生命的聖光護盾，持續 {duration} 秒。',
      enhance: { desc: 'Also grants Sanctuary Aura (-20% damage taken, +25% healing) for 6s.', descZh: '同時開啟 6 秒聖域光環（減傷 20%、治療量 +25%）。', effects: [onCast('cl_sanctuary', selfStatus('sanctuary', 6, 0.2))] },
      upgrades: [
        { name: 'Retribution Ward', nameZh: '天罰聖甲', desc: 'Damages nearby foes for 140% holy damage and Sunders them.', descZh: '施放時對周圍造成 140% 神聖傷害並破甲。', effects: [param('cl_sanctuary', 'coef', 'set', 1.4), param('cl_sanctuary', 'radius', 'set', 4.0), param('cl_sanctuary', 'sunder', 'set', 0.2)] },
        { name: 'Unwavering Faith', nameZh: '堅定信仰', desc: 'Grants Unstoppable for 5s.', descZh: '獲得 5 秒不可阻擋（免疫控制）。', effects: [onCast('cl_sanctuary', selfStatus('unstoppable', 5))] },
      ],
    },
    {
      id: 'cl_light_step', name: 'Radiant Step', nameZh: '光翼疾步', category: 'mobility', tags: ['mobility', 'movement', 'holy'], element: 'holy', icon: 'step',
      behavior: 'dash', anim: 'lunge', targeting: 'direction', range: 8.5,
      params: { cooldown: 8, distance: 8.5, speed: 30, width: 1.5, coef: 0.95, invuln: 0.38 },
      desc: 'Glide {distance}m on wings of light, searing foes in your wake for {coef} holy damage.',
      descZh: '乘著聖光疾步滑行 {distance} 米，灼燒路徑敵人造成 {coef} 神聖傷害。',
      enhance: { desc: 'Grants +25% Haste for 4s after dashing.', descZh: '位移後獲得 4 秒疾速（移速 +25%）。', effects: [onCast('cl_light_step', selfStatus('haste', 4, 0.25))] },
      upgrades: [
        { name: 'Mercy Glide', nameZh: '聖翼回春', desc: 'Heals 12% max health on cast.', descZh: '施放時回復 12% 生命。', effects: [onCast('cl_light_step', heal(0.12))] },
        { name: 'Blinding Wake', nameZh: '耀光眩暈', desc: 'Stuns enemies passed through for 1.2s.', descZh: '經過的敵人暈眩 1.2 秒。', effects: [param('cl_light_step', 'stun', 'set', 1.2)] },
      ],
    },
    {
      id: 'cl_blessing', name: 'Sacred Blessing', nameZh: '神聖加攻祝禱', category: 'mastery', tags: ['mastery', 'buff', 'aura', 'holy'], element: 'holy', icon: 'cross',
      behavior: 'buff', anim: 'cast', targeting: 'self', range: 0, status: 'blessing',
      params: { cooldown: 14, castTime: 0.32, duration: 10, potency: 0.35, healPct: 0.15 },
      desc: 'Bless yourself and all active summons for {duration}s: +{potency} attack power, +8% crit chance, and heals {healPct} HP.',
      descZh: '為自己與所有召喚物施加 {duration} 秒強效加攻祝禱：攻擊力 +{potency}、暴擊率 +8%，並即時回復 {healPct} 生命！',
      enhance: { desc: 'Lasts 4s longer and also grants +20% Haste.', descZh: '持續時間延長 4 秒，同時附帶 20% 疾速。', effects: [param('cl_blessing', 'duration', 'add', 4), onCast('cl_blessing', selfStatus('haste', 8, 0.2))] },
      upgrades: [
        { name: 'Divine Ferocity', nameZh: '戰神聖佑', desc: 'Attack power bonus rises to +55%!', descZh: '加攻幅度大幅提升至 +55%！', effects: [param('cl_blessing', 'potency', 'set', 0.55)] },
        { name: 'Radiant Refill', nameZh: '聖泉祝福', desc: 'Restores 40 Faith and reduces cooldown by 3s.', descZh: '立即回復 40 點聖力，冷卻減少 3 秒。', effects: [param('cl_blessing', 'cooldown', 'add', -3), onCast('cl_blessing', gain(40))] },
      ],
    },
    {
      id: 'cl_holy_beam', name: 'Purifying Beam', nameZh: '淨化聖光束', category: 'mastery', tags: ['mastery', 'ranged', 'area', 'holy'], element: 'holy', icon: 'lance',
      behavior: 'beam', anim: 'cast', targeting: 'direction', range: 13,
      params: { coef: 0.72, cost: 24, cooldown: 6, castTime: 0.42, length: 13, width: 1.1, ticks: 4, gap: 0.1, sunder: 0.16, sunderDur: 6 },
      desc: 'Fire a piercing beam of holy light hitting {ticks} times for {coef} holy damage each, Sundering every foe in line.',
      descZh: '發射貫穿戰場的神聖光束，連續命中 {ticks} 次造成 {coef} 神聖傷害並施加破甲減防。',
      enhance: { desc: 'Beam hits 2 more times and is 30% wider.', descZh: '光束連擊次數 +2，寬度擴大 30%。', effects: [param('cl_holy_beam', 'ticks', 'add', 2), param('cl_holy_beam', 'width', 'mul', 1.3)] },
      upgrades: [
        { name: 'Tri-Beam', nameZh: '三道聖光', desc: 'Fires 3 spreading holy beams at once!', descZh: '同時射出 3 道扇形淨化光束！', effects: [param('cl_holy_beam', 'heads', 'set', 3)] },
        { name: 'Searing Faith', nameZh: '灼魂光柱', desc: 'Deals 35% more damage and Stuns for 1.2s.', descZh: '傷害提高 35% 並暈眩敵人 1.2 秒。', effects: [param('cl_holy_beam', 'coef', 'mul', 1.35), param('cl_holy_beam', 'stun', 'set', 1.2)] },
      ],
    },
    {
      id: 'cl_seraph_wrath', name: 'Seraphic Judgment', nameZh: '熾天使聖裁', category: 'ultimate', tags: ['ultimate', 'area', 'holy'], element: 'holy', icon: 'sun',
      behavior: 'blast', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 26, castTime: 0.48, count: 6, scatter: 6.0, stagger: 0.16, radius: 3.5, delay: 0.35, coef: 2.3, heavy: 1, sunder: 0.28, sunderDur: 8 },
      desc: 'Call down {count} pillars of celestial wrath around you for {coef} holy damage each, heavily Sundering all foes.',
      descZh: '召喚 {count} 道熾天使聖柱轟擊周圍戰場，每道造成 {coef} 神聖傷害並大幅破甲減防！',
      enhance: { desc: 'Heals 35% max health and grants Sacred Blessing (+35% ATK) for 8s.', descZh: '施放同時回復 35% 生命並獲得 8 秒神聖加攻（+35% 攻擊力）。', effects: [onCast('cl_seraph_wrath', heal(0.35), selfStatus('blessing', 8, 0.35))] },
      upgrades: [
        { name: 'Heavenly Chorus', nameZh: '聖詠齊鳴', desc: 'Calls 3 more pillars and leaves burning holy zones.', descZh: '額外降下 3 道聖柱並留下持續灼燒聖土。', effects: [param('cl_seraph_wrath', 'count', 'add', 3), param('cl_seraph_wrath', 'zoneDur', 'set', 4), param('cl_seraph_wrath', 'zoneCoef', 'set', 0.5)] },
        { name: 'Archangel Grace', nameZh: '大天使降臨', desc: 'Cooldown 7s shorter and grants a 40% barrier.', descZh: '冷卻縮短 7 秒並獲得 40% 最大生命護盾。', effects: [param('cl_seraph_wrath', 'cooldown', 'add', -7), onCast('cl_seraph_wrath', barrier(0.4, 6))] },
      ],
    },
  ],

  passives: [
    { id: 'c_radiant_orbs', name: 'Sacred Orbs (Passive Attack)', nameZh: '聖光法球（被動自動攻擊）', cluster: 'basic', max: 3, icon: 'sun', desc: 'Summons/upgrades orbiting Sacred Light Orbs that automatically smite nearby foes with Holy damage & Sunder. Cross-trainable by any class!', descZh: '強化身邊環繞的自動攻擊「聖光法球」：增加法球數、加快自動懲擊頻率與傷害，並附帶破甲！任何職業皆可副職跨修！', effects: [stat('dmgHoly', 0.1)] },
    { id: 'cl_p_heal', name: 'Merciful Hands', nameZh: '慈悲聖手', cluster: 'core', max: 3, icon: 'heart', desc: '+15% healing received & dealt and +8% max health per rank.', descZh: '每級提高 15% 治療效果與 8% 最大生命。', effects: [stat('healing', 0.15), stat('lifePct', 0.08)] },
    { id: 'cl_p_aura', name: 'Lingering Grace', nameZh: '綿長祝福', cluster: 'defensive', max: 3, icon: 'cross', desc: '+15% buff/debuff duration and +8% cooldown reduction per rank.', descZh: '每級延長 15% 增益／減益時間並提高 8% 冷卻縮減。', effects: [stat('statusDuration', 0.15), stat('cdr', 0.08)] },
    { id: 'cl_p_zeal', name: 'Zealous Stride', nameZh: '聖光疾行', cluster: 'mobility', max: 3, icon: 'boot', desc: '+7% move speed and +8% attack/cast speed per rank.', descZh: '每級提高 7% 移速與 8% 施法／攻速。', effects: [stat('moveSpeed', 0.07), stat('attackSpeed', 0.08)] },
    { id: 'cl_p_wrath', name: 'Holy Conviction', nameZh: '神聖信念', cluster: 'mastery', max: 3, icon: 'star', desc: '+12% Holy damage and +6% crit chance per rank.', descZh: '每級提高 12% 神聖傷害與 6% 暴擊率。', effects: [stat('dmgHoly', 0.12), stat('critChance', 0.06)] },
  ],

  keys: [
    {
      id: 'cl_k_battle_saint', name: 'Battle Saint', nameZh: '聖戰大祭司', icon: 'sun',
      desc: '+30% more Holy damage (×), +25% healing, and casting any Heal or Buff grants +15% crit chance for 6s.',
      descZh: '神聖傷害獨立提高 30%（×）、治療量 +25%，施放治療或增益技時獲得 6 秒暴擊率 +15%。',
      effects: [stat('dmgHoly', 0.3, true), stat('healing', 0.25), onCastTag('heal', 1, selfStatus('hawkeye', 6, 0.15))],
    },
    {
      id: 'cl_k_aegis', name: 'Immortal Beacon', nameZh: '不朽聖光燈塔', icon: 'shield',
      desc: '+25% max health, +30% barrier strength, and -15% damage taken (×).',
      descZh: '最大生命 +25%、護盾強度 +30%、所受傷害獨立減免 15%（×）。',
      effects: [stat('lifePct', 0.25), stat('barrierGen', 0.3), stat('damageTaken', -0.15, true)],
    },
  ],
};
