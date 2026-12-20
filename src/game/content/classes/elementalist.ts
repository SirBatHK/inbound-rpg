import type { ClassDef } from '../skills';
import { barrier, gain, onCast, onCastTag, onKill, param, selfStatus, stat } from './helpers';

export const ELEMENTALIST: ClassDef = {
  id: 'elementalist',
  name: 'Elementalist',
  nameZh: '元素法師',
  tagline: 'High-damage elemental devastation',
  taglineZh: '元素法術為主・高爆發大範圍轟炸',
  about: 'A master of Fire, Frost and Storm. Fragile up close, unmatched at obliterating packs of monsters with meteors, blizzards and chain lightning.',
  aboutZh: '精通火、冰、雷三系元素的高攻法師，擅長以隕石、暴風雪與連鎖閃電進行毀滅性的大範圍清場。',
  primary: 'mind',
  resource: { name: 'Mana', nameZh: '魔力', max: 120, regen: 14, startFull: true, color: '#48608f' },
  weapons: ['staff', 'wand'],
  offhands: ['focus'],
  kit: 2,
  pencils: [[76 / 255, 114 / 255, 174 / 255], [240 / 255, 158 / 255, 74 / 255], [226 / 255, 198 / 255, 128 / 255]],
  start: ['el_ember_bolt', 'el_meteor', 'el_frost_nova'],
  gear: ['staff', 'robe'],

  skills: [
    {
      id: 'el_ember_bolt', name: 'Ember Bolt', nameZh: '熾焰火球', category: 'basic', tags: ['basic', 'ranged', 'projectile', 'fire'], element: 'fire', icon: 'bolt',
      behavior: 'projectile', anim: 'cast', targeting: 'enemy', range: 13,
      params: { coef: 0.95, generate: 10, castTime: 0.38, speed: 20, life: 0.85, radius: 0.45, explode: 2.0, explodeCoef: 0.55, burn: 0.35, burnDur: 3 },
      desc: 'Hurl a blazing firebolt for {coef} fire damage that splashes in a small blast and Burns foes. Restores {generate} Mana.',
      descZh: '發射炙熱火球造成 {coef} 火焰傷害，命中時小範圍爆燃並附加燃燒，回復 {generate} 點魔力。',
      enhance: { desc: 'Blast radius +40% and deals 20% more damage to Burning foes.', descZh: '爆燃範圍擴大 40%，對燃燒目標傷害 +20%。', effects: [param('el_ember_bolt', 'explode', 'mul', 1.4), param('el_ember_bolt', 'moreVsBurning', 'set', 0.2)] },
      upgrades: [
        { name: 'Triple Volley', nameZh: '三連火球', desc: 'Launches 3 firebolts in a fan.', descZh: '一次扇形發射 3 顆火球。', effects: [param('el_ember_bolt', 'count', 'set', 3), param('el_ember_bolt', 'spread', 'set', 0.18)] },
        { name: 'Inferno Core', nameZh: '烈炎穿透', desc: 'Pierces 2 foes and explodes on each hit.', descZh: '火球可穿透 2 名敵人並逐一引爆。', effects: [param('el_ember_bolt', 'pierce', 'set', 2)] },
      ],
    },
    {
      id: 'el_arc_spark', name: 'Arc Spark', nameZh: '電弧脈衝', category: 'basic', tags: ['basic', 'ranged', 'projectile', 'storm'], element: 'storm', icon: 'spark',
      behavior: 'projectile', anim: 'cast', targeting: 'enemy', range: 13,
      params: { coef: 0.85, generate: 12, castTime: 0.34, speed: 25, life: 0.75, radius: 0.4, chain: 2 },
      desc: 'Fire a fast lightning bolt for {coef} storm damage that jumps to {chain} nearby foes. Restores {generate} Mana.',
      descZh: '射出高速雷電球造成 {coef} 雷電傷害，命中後彈射至 {chain} 名附近敵人，回復 {generate} 點魔力。',
      enhance: { desc: 'Jumps to 2 additional targets and +10% crit chance.', descZh: '額外彈射 2 次並提高 10% 暴擊率。', effects: [param('el_arc_spark', 'chain', 'add', 2), param('el_arc_spark', 'crit', 'add', 0.1)] },
      upgrades: [
        { name: 'Static Shock', nameZh: '感電易傷', desc: 'Applies Vulnerable for 3s on hit.', descZh: '命中附加 3 秒易傷。', effects: [param('el_arc_spark', 'vuln', 'set', 3)] },
        { name: 'Twin Sparks', nameZh: '雙重電弧', desc: 'Fires 2 lightning bolts at once.', descZh: '同時發射 2 發電弧。', effects: [param('el_arc_spark', 'count', 'set', 2), param('el_arc_spark', 'spread', 'set', 0.2)] },
      ],
    },
    {
      id: 'el_meteor', name: 'Meteor Strike', nameZh: '隕石墜擊', category: 'core', tags: ['core', 'ranged', 'area', 'fire'], element: 'fire', icon: 'meteor',
      behavior: 'blast', anim: 'cast', targeting: 'ground', range: 12,
      params: { coef: 2.35, cost: 30, castTime: 0.44, radius: 3.6, delay: 0.48, heavy: 1, burn: 0.55, burnDur: 4, zoneDur: 3.5, zoneCoef: 0.45, zoneFire: 1 },
      desc: 'Call a flaming meteor onto the target area for {coef} fire damage, leaving a scorched zone that burns foes.',
      descZh: '召喚巨型隕石砸向目標區域，造成 {coef} 高額火焰範圍傷害，並留下持續燃燒的火海。',
      enhance: { desc: 'Blast radius +25% and Stuns foes for 1.2s.', descZh: '隕石範圍擴大 25% 並暈眩敵人 1.2 秒。', effects: [param('el_meteor', 'radius', 'mul', 1.25), param('el_meteor', 'stun', 'set', 1.2)] },
      upgrades: [
        { name: 'Meteor Shower', nameZh: '流星群墜', desc: 'Drops 3 staggered meteors across the target area.', descZh: '連續墜落 3 顆隕石覆蓋大片區域。', effects: [param('el_meteor', 'count', 'set', 3), param('el_meteor', 'scatter', 'set', 3.4), param('el_meteor', 'stagger', 'set', 0.22), param('el_meteor', 'coef', 'mul', 0.72)] },
        { name: 'Solar Impact', nameZh: '紅蓮爆裂', desc: 'Deals 40% more damage and echoes a second blast.', descZh: '主衝擊傷害提高 40% 並引發二次爆炸。', effects: [param('el_meteor', 'coef', 'mul', 1.4), param('el_meteor', 'echo', 'set', 0.5)] },
      ],
    },
    {
      id: 'el_blizzard', name: 'Blizzard', nameZh: '極寒暴風雪', category: 'core', tags: ['core', 'ranged', 'area', 'frost'], element: 'frost', icon: 'snow',
      behavior: 'zone', anim: 'cast', targeting: 'ground', range: 12,
      params: { coef: 0.75, cost: 28, castTime: 0.42, radius: 4.5, duration: 4.5, tick: 0.45, chill: 0.4, freezeChilled: 2.0 },
      desc: 'Conjure a raging snowstorm for {duration}s dealing {coef} frost damage per pulse, Chilling and Freezing foes inside.',
      descZh: '在目標區域召喚 {duration} 秒暴風雪，持續造成 {coef} 寒冰範圍傷害並冰緩、凍結敵人。',
      enhance: { desc: 'Storm is 25% wider and lasts 1.5s longer.', descZh: '暴風雪半徑擴大 25%，持續時間延長 1.5 秒。', effects: [param('el_blizzard', 'radius', 'mul', 1.25), param('el_blizzard', 'duration', 'add', 1.5)] },
      upgrades: [
        { name: 'Deep Freeze', nameZh: '絕對零度', desc: 'Deals 35% more damage to Chilled or Frozen foes.', descZh: '對冰緩或凍結敵人傷害提高 35%。', effects: [param('el_blizzard', 'moreVsChilled', 'set', 0.35)] },
        { name: 'Permafrost Implosion', nameZh: '冰晶爆破', desc: 'Explodes when it ends for 180% frost damage.', descZh: '風雪結束時爆發，造成 180% 寒冰傷害。', effects: [param('el_blizzard', 'implode', 'set', 1), param('el_blizzard', 'implodeCoef', 'set', 1.8)] },
      ],
    },
    {
      id: 'el_frost_nova', name: 'Frost Nova', nameZh: '冰霜新星', category: 'defensive', tags: ['defensive', 'area', 'frost'], element: 'frost', icon: 'snow',
      behavior: 'nova', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 11, castTime: 0.3, radius: 4.5, coef: 1.35, freeze: 2.5, barrierPct: 0.22, barrierDur: 4.5 },
      desc: 'Blast a ring of ice around you for {coef} frost damage, Freezing enemies for {freeze}s and granting a {barrierPct} barrier.',
      descZh: '向四周釋放寒冰衝擊波，造成 {coef} 寒冰傷害、凍結周圍敵人 {freeze} 秒並獲得 {barrierPct} 護盾。',
      enhance: { desc: 'Cooldown 2.5s shorter and makes Frozen foes Vulnerable for 4s.', descZh: '冷卻減少 2.5 秒，並使敵人易傷 4 秒。', effects: [param('el_frost_nova', 'cooldown', 'add', -2.5), param('el_frost_nova', 'vuln', 'set', 4)] },
      upgrades: [
        { name: 'Shatter Ring', nameZh: '碎冰連鎖', desc: 'Pulses a second frost wave for 75% damage.', descZh: '追加第二次冰霜新星爆發，造成 75% 傷害。', effects: [param('el_frost_nova', 'echo', 'set', 0.75)] },
        { name: 'Icy Haste', nameZh: '寒流加速', desc: 'Grants +30% Haste for 3.5s.', descZh: '同時獲得 3.5 秒疾速（移速 +30%）。', effects: [param('el_frost_nova', 'hasteSelf', 'set', 0.3), param('el_frost_nova', 'hasteDur', 'set', 3.5)] },
      ],
    },
    {
      id: 'el_mana_ward', name: 'Arcane Barrier', nameZh: '秘法護盾', category: 'defensive', tags: ['defensive', 'buff', 'storm'], element: 'storm', icon: 'orb',
      behavior: 'barrier', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 14, castTime: 0.3, pct: 0.35, duration: 6, coef: 1.1, radius: 3.5 },
      desc: 'Wrap yourself in an arcane barrier of {pct} max health for {duration}s, shocking nearby enemies for {coef} damage.',
      descZh: '展開 {pct} 最大生命的秘法護盾（持續 {duration} 秒），並電擊周圍敵人造成 {coef} 傷害。',
      enhance: { desc: 'Restores 35 Mana on cast.', descZh: '施放時立即回復 35 點魔力。', effects: [onCast('el_mana_ward', gain(35))] },
      upgrades: [
        { name: 'Aegis Surge', nameZh: '超載魔盾', desc: 'Grants Elemental Surge (+35% damage on your next Core skill).', descZh: '獲得元素湧動，下個核心法術傷害 +35%。', effects: [onCast('el_mana_ward', selfStatus('overflow', 6))] },
        { name: 'Fortified Ward', nameZh: '厚重結界', desc: 'Barrier absorbs +15% more max health.', descZh: '護盾吸收量額外提高 15% 最大生命。', effects: [param('el_mana_ward', 'pct', 'add', 0.15)] },
      ],
    },
    {
      id: 'el_blink', name: 'Arcane Blink', nameZh: '元素閃現', category: 'mobility', tags: ['mobility', 'movement', 'storm'], element: 'storm', icon: 'step',
      behavior: 'dash', anim: 'cast', targeting: 'direction', range: 10,
      params: { cooldown: 7, distance: 10, speed: 42, width: 1.4, coef: 0.9, invuln: 0.4, zoneDur: 3, zoneSlow: 0.5, radius: 2.6 },
      desc: 'Flash {distance}m instantly, damaging foes passed through for {coef} storm damage and leaving a slowing frost mist.',
      descZh: '瞬間元素閃現 {distance} 米，對路徑敵人造成 {coef} 雷電傷害並在原地留下減速冰霧。',
      enhance: { desc: 'Cooldown 1.8s shorter.', descZh: '冷卻縮短 1.8 秒。', effects: [param('el_blink', 'cooldown', 'add', -1.8)] },
      upgrades: [
        { name: 'Shimmer Shield', nameZh: '幻影護盾', desc: 'Grants a 15% max health barrier for 3.5s.', descZh: '閃現後獲得 15% 最大生命護盾 3.5 秒。', effects: [onCast('el_blink', barrier(0.15, 3.5))] },
        { name: 'Volatile Blink', nameZh: '雷爆閃現', desc: 'Deals double damage and Stuns for 1s.', descZh: '路徑傷害翻倍並暈眩敵人 1 秒。', effects: [param('el_blink', 'coef', 'mul', 2), param('el_blink', 'stun', 'set', 1)] },
      ],
    },
    {
      id: 'el_chain_lightning', name: 'Chain Lightning', nameZh: '連鎖閃電', category: 'mastery', tags: ['mastery', 'ranged', 'area', 'storm'], element: 'storm', icon: 'chain',
      behavior: 'chain', anim: 'cast', targeting: 'enemy', range: 13,
      params: { coef: 1.9, cost: 26, cooldown: 4.5, castTime: 0.36, jumps: 6, jumpRange: 7.5, falloff: 0.92, crit: 0.12 },
      desc: 'Strike an enemy with blazing lightning for {coef} storm damage, leaping across {jumps} foes with high crit chance.',
      descZh: '釋放高壓閃電造成 {coef} 雷電傷害，並在 {jumps} 名敵人間高速彈射！',
      enhance: { desc: 'Leaps 3 more times and costs 8 less Mana.', descZh: '額外彈射 3 次，魔力消耗減少 8 點。', effects: [param('el_chain_lightning', 'jumps', 'add', 3), param('el_chain_lightning', 'cost', 'add', -8)] },
      upgrades: [
        { name: 'Thunderclap', nameZh: '雷鳴暈眩', desc: '35% chance to Stun each struck enemy for 1.5s.', descZh: '每次彈射有 35% 機率暈眩敵人 1.5 秒。', effects: [param('el_chain_lightning', 'stun', 'set', 1.5), param('el_chain_lightning', 'stunChance', 'set', 0.35)] },
        { name: 'Overcharged Arc', nameZh: '超導增幅', desc: 'No damage falloff between jumps and +25% crit chance.', descZh: '彈射傷害不再衰減，暴擊率再 +25%。', effects: [param('el_chain_lightning', 'falloff', 'set', 1), param('el_chain_lightning', 'crit', 'add', 0.25)] },
      ],
    },
    {
      id: 'el_arcane_storm', name: 'Elemental Vortex', nameZh: '元素風暴渦流', category: 'mastery', tags: ['mastery', 'ranged', 'area', 'storm'], element: 'storm', icon: 'cloud',
      behavior: 'zone', anim: 'cast', targeting: 'ground', range: 12,
      params: { coef: 0.95, cooldown: 11, cost: 24, castTime: 0.42, radius: 4.8, duration: 4.2, tick: 0.4, pull: 4.5, implode: 1, implodeCoef: 2.4 },
      desc: 'Open a massive elemental vortex pulling enemies inward and dealing {coef} damage every tick before imploding for {implodeCoef}!',
      descZh: '開啟巨型元素渦流，將敵人吸向中心持續造成 {coef} 傷害，結束時猛烈坍縮引爆造成 {implodeCoef} 傷害！',
      enhance: { desc: 'Vortex radius +25% and cooldown -2s.', descZh: '渦流範圍擴大 25%，冷卻縮短 2 秒。', effects: [param('el_arcane_storm', 'radius', 'mul', 1.25), param('el_arcane_storm', 'cooldown', 'add', -2)] },
      upgrades: [
        { name: 'Singularity Core', nameZh: '奇點坍縮', desc: 'Implosion deals 50% more damage and Stuns for 2s.', descZh: '結束引爆傷害提高 50% 並暈眩 2 秒。', effects: [param('el_arcane_storm', 'implodeCoef', 'mul', 1.5), param('el_arcane_storm', 'stun', 'set', 2)] },
        { name: 'Maelstrom', nameZh: '持續風暴', desc: 'Lasts 2s longer and pulls 40% harder.', descZh: '持續時間延長 2 秒，牽引力提升 40%。', effects: [param('el_arcane_storm', 'duration', 'add', 2), param('el_arcane_storm', 'pull', 'mul', 1.4)] },
      ],
    },
    {
      id: 'el_cataclysm', name: 'Elemental Cataclysm', nameZh: '元素天災', category: 'ultimate', tags: ['ultimate', 'area', 'fire'], element: 'fire', icon: 'meteor',
      behavior: 'blast', anim: 'cast', targeting: 'ground', range: 13,
      params: { cooldown: 26, castTime: 0.5, count: 6, scatter: 5.5, stagger: 0.18, radius: 3.4, delay: 0.45, coef: 2.6, heavy: 1, burn: 0.7, burnDur: 4, zoneDur: 4, zoneCoef: 0.55, zoneFire: 1 },
      desc: 'Rain {count} cataclysmic meteors across the battlefield, each exploding for {coef} fire damage and scorching the earth.',
      descZh: '向戰場連續降下 {count} 顆滅世隕石，每顆造成 {coef} 毀滅性火焰範圍傷害並焚燒大地。',
      enhance: { desc: 'Drops 3 additional meteors and refills 60 Mana.', descZh: '額外追加 3 顆隕石，並立即回復 60 點魔力。', effects: [param('el_cataclysm', 'count', 'add', 3), onCast('el_cataclysm', gain(60))] },
      upgrades: [
        { name: 'Armageddon', nameZh: '末日焦土', desc: 'Each meteor is 30% larger and deals 30% more damage.', descZh: '每顆隕石範圍 +30%、傷害 +30%。', effects: [param('el_cataclysm', 'radius', 'mul', 1.3), param('el_cataclysm', 'coef', 'mul', 1.3)] },
        { name: 'Arcane Overdrive', nameZh: '法力超頻', desc: 'Cooldown 7s shorter and grants Arcane Sight (+35% crit) for 7s.', descZh: '冷卻縮短 7 秒並獲得 7 秒魔力洞察（暴擊 +35%）。', effects: [param('el_cataclysm', 'cooldown', 'add', -7), onCast('el_cataclysm', selfStatus('hawkeye', 7, 0.35))] },
      ],
    },
  ],

  passives: [
    { id: 'el_p_power', name: 'Arcane Potency', nameZh: '魔力增幅', cluster: 'basic', max: 3, icon: 'orb', desc: '+10% Fire, Frost & Storm damage per rank.', descZh: '每級提高 10% 火、冰、雷元素傷害。', effects: [stat('dmgFire', 0.1), stat('dmgFrost', 0.1), stat('dmgStorm', 0.1)] },
    { id: 'el_p_area', name: 'Cataclysmic Reach', nameZh: '廣域爆破', cluster: 'core', max: 3, icon: 'burst', desc: '+12% Area damage and +5% crit chance per rank.', descZh: '每級提高 12% 範圍技能傷害與 5% 暴擊率。', effects: [stat('dmgArea', 0.12), stat('critChance', 0.05)] },
    { id: 'el_p_mana', name: 'Deep Well', nameZh: '無盡魔泉', cluster: 'defensive', max: 3, icon: 'gem', desc: '+20 Max Mana and +20% Mana regen per rank.', descZh: '每級提高 20 點魔力上限與 20% 魔力回復速度。', effects: [stat('resourceMax', 20), stat('resourceRegen', 0.2)] },
    { id: 'el_p_swift', name: 'Tempest Flow', nameZh: '疾風詠唱', cluster: 'mobility', max: 3, icon: 'spark', desc: '+8% cast/attack speed and +6% cooldown reduction per rank.', descZh: '每級提高 8% 施法速度與 6% 冷卻縮減。', effects: [stat('attackSpeed', 0.08), stat('cdr', 0.06)] },
    { id: 'el_p_surge', name: 'Elemental Surge', nameZh: '元素過載', cluster: 'mastery', max: 3, icon: 'star', desc: 'Casting Basic skills has a 30% chance to empower your next Core skill by +35%. +15% crit damage per rank.', descZh: '施放基礎技能有 30% 機率令下個核心法術增傷 35%；每級暴擊傷害 +15%。', effects: [onCastTag('basic', 0.3, selfStatus('overflow', 6)), stat('critDamage', 0.15)] },
  ],

  keys: [
    {
      id: 'el_k_glass', name: 'Archmage of Ruin', nameZh: '毀滅大魔導', icon: 'meteor',
      desc: '+35% more Area damage (×), +12% crit chance, and kills restore 15 Mana.',
      descZh: '範圍技能傷害獨立提高 35%（×）、暴擊率 +12%，且擊殺敵人回復 15 點魔力。',
      effects: [stat('dmgArea', 0.35, true), stat('critChance', 0.12), onKill(gain(15))],
    },
    {
      id: 'el_k_prism', name: 'Tri-Elemental Mastery', nameZh: '三系元素主宰', icon: 'star',
      desc: '+25% more Fire, Frost & Storm damage (×) and -20% Mana costs.',
      descZh: '火、冰、雷傷害全面獨立提高 25%（×），且所有技能魔力消耗減少 20%。',
      effects: [stat('dmgFire', 0.25, true), stat('dmgFrost', 0.25, true), stat('dmgStorm', 0.25, true), stat('costReduction', 0.2)],
    },
  ],
};
