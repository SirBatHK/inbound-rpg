import type { ClassDef } from '../skills';
import { barrier, gain, heal, onCast, onHitDo, onKill, param, selfStatus, stat } from './helpers';

export const CHEF: ClassDef = {
  id: 'chef',
  name: 'Iron Chef',
  nameZh: '廚師',
  tagline: 'Razor cleavers, wok fire & mystic feasts',
  taglineZh: '快刀斬擊為主・烈火烹調與魔力料理',
  about: 'A swift blade master of the culinary arts who carves foes with rapid knife combos and wok flames, harvests fresh ingredients from slain monsters, and cooks potent dishes granting short bursts or long-lasting buffs, auras, and ambient elemental magic.',
  aboutZh: '以俐落刀法與猛火炒技見長的戰鬥廚師。擊敗怪物可採集各式新鮮食材，隨時下廚烹製數十秒爆發或數十分鐘長效料理，獲得加攻、加防、加速、治療光環與身邊自動湧現的元素魔法！',
  primary: 'grace',
  resource: { name: 'Heat', nameZh: '火候', max: 100, regen: 2.5, startFull: false, onHurt: 0.8, decay: [10, 2.5], color: '#e25a24' },
  weapons: ['cleaver', 'dagger', 'sword'],
  offhands: ['focus', 'shield'],
  kit: 0,
  pencils: [[224 / 255, 86 / 255, 48 / 255], [244 / 255, 236 / 255, 220 / 255], [176 / 255, 92 / 255, 42 / 255]],
  start: ['ch_dice', 'ch_julienne', 'ch_wok_flare'],
  gear: ['cleaver', 'jerkin'],

  skills: [
    {
      id: 'ch_dice', name: 'Rapid Dice', nameZh: '快刀切丁', category: 'basic', tags: ['basic', 'melee', 'physical'], element: 'physical', icon: 'slash',
      behavior: 'melee', anim: 'swing', targeting: 'enemy', range: 1.8,
      params: { coef: 0.56, generate: 14, castTime: 0.34, reach: 2.0, arc: 0.25, targets: 2, hits: 2 },
      desc: 'Two lightning-fast knife chops for {coef} weapon damage each. Generates {generate} Heat.',
      descZh: '雙手飛刀疾斬兩下，每擊造成 {coef} 武器物理傷害，並累積 {generate} 點火候。',
      enhance: { desc: 'Generates 5 more Heat and heals 1.5% HP on hit.', descZh: '額外獲得 5 點火候，命中回復 1.5% 生命。', effects: [param('ch_dice', 'generate', 'add', 5), onHitDo('ch_dice', heal(0.015))] },
      upgrades: [
        { name: 'Master Butcher', nameZh: '庖丁解牛', desc: 'Applies Sunder for 5s, shredding enemy armor.', descZh: '命中附加 5 秒破甲，精準切開敵人防禦。', effects: [param('ch_dice', 'sunder', 'set', 0.18), param('ch_dice', 'sunderDur', 'set', 5)] },
        { name: 'Triple Mince', nameZh: '三段極速切', desc: 'Strikes 3 times per swing for 78% each hit.', descZh: '每次揮刀連切 3 下，每擊 78% 威力。', effects: [param('ch_dice', 'hits', 'set', 3), param('ch_dice', 'coef', 'mul', 0.78)] },
      ],
    },
    {
      id: 'ch_sear_slice', name: 'Searing Slice', nameZh: '炙刃滑切', category: 'basic', tags: ['basic', 'melee', 'fire'], element: 'fire', icon: 'flame',
      behavior: 'melee', anim: 'swing', targeting: 'enemy', range: 1.9,
      params: { coef: 0.95, generate: 13, castTime: 0.38, reach: 2.1, arc: 0.2, targets: 3, hits: 1, burn: 0.45, burnDur: 3.5 },
      desc: 'Slice with a red-hot cleaver for {coef} fire damage, Burning foes. Generates {generate} Heat.',
      descZh: '揮舞炙熱菜刀橫切，造成 {coef} 火焰傷害並點燃敵人，累積 {generate} 點火候。',
      enhance: { desc: 'Burn damage +40% and crit chance +10%.', descZh: '燃燒傷害提高 40%，暴擊率額外 +10%。', effects: [param('ch_sear_slice', 'burn', 'mul', 1.4), param('ch_sear_slice', 'crit', 'add', 0.1)] },
      upgrades: [
        { name: 'Caramelize', nameZh: '焦香烙印', desc: 'Makes foes Vulnerable for 4s.', descZh: '命中附加 4 秒易傷，大幅提高後續輸出。', effects: [param('ch_sear_slice', 'vuln', 'set', 4)] },
        { name: 'Sizzling Oil', nameZh: '滾油濺火', desc: 'Also bursts nearby foes in a 2.2m radius.', descZh: '斬擊時爆出熱油濺射 2.2 米範圍敵人。', effects: [param('ch_sear_slice', 'reach', 'add', 0.7), param('ch_sear_slice', 'targets', 'set', 6)] },
      ],
    },
    {
      id: 'ch_julienne', name: 'Julienne Flurry', nameZh: '千絲亂舞', category: 'core', tags: ['core', 'melee', 'area', 'physical'], element: 'physical', icon: 'cleave',
      behavior: 'melee', anim: 'swing', targeting: 'direction', range: 2.6,
      params: { coef: 0.68, cost: 24, castTime: 0.42, hitAt: 0.45, reach: 2.9, arc: 0, targets: 10, hits: 3, crit: 0.08, heavy: 1 },
      desc: 'Unleash a 3-hit razor flurry in front of you for {coef} weapon damage per cut.',
      descZh: '向前高速連斬 3 刀將敵人切絲，每刀造成 {coef} 物理範圍傷害並附帶高暴擊率。',
      enhance: { desc: 'Applies heavy Bleed for 70% damage over 4s.', descZh: '命中附加 4 秒深層流血（額外 70% 傷害）。', effects: [param('ch_julienne', 'bleed', 'set', 0.7), param('ch_julienne', 'bleedDur', 'set', 4)] },
      upgrades: [
        { name: 'Echoing Cleave', nameZh: '殘影刀風', desc: 'Triggers a delayed echo slash for 55% damage.', descZh: '延遲觸發一道殘影刀風，追加 55% 傷害。', effects: [param('ch_julienne', 'echo', 'set', 0.55)] },
        { name: 'Tenderize', nameZh: '拍肉破防', desc: 'Shreds armor (Sunder) and knocks foes back.', descZh: '附加破甲並震退前方敵人。', effects: [param('ch_julienne', 'sunder', 'set', 0.22), param('ch_julienne', 'sunderDur', 'set', 5), param('ch_julienne', 'knock', 'set', 2.2)] },
      ],
    },
    {
      id: 'ch_wok_flare', name: 'Wok Flare', nameZh: '猛火爆炒', category: 'core', tags: ['core', 'ranged', 'projectile', 'fire'], element: 'fire', icon: 'fire',
      behavior: 'projectile', anim: 'cast', targeting: 'direction', range: 8.5,
      params: { coef: 1.28, cost: 22, castTime: 0.38, speed: 17, life: 0.6, radius: 0.75, pierce: 2, burn: 0.5, burnDur: 3.5 },
      desc: 'Toss a roaring wave of wok fire forward for {coef} fire damage, piercing and Burning enemies.',
      descZh: '顛鍋揮出熊熊猛火，穿透敵人造成 {coef} 火焰傷害並持續燃燒目標。',
      enhance: { desc: 'Launches 2 wide flame waves at once.', descZh: '同時揮出 2 道猛火火浪。', effects: [param('ch_wok_flare', 'count', 'set', 2), param('ch_wok_flare', 'spread', 'set', 0.25)] },
      upgrades: [
        { name: 'Dragon Wok Breath', nameZh: '龍焰爆鍋', desc: 'Explodes on impact in a 2.8m radius for 70% fire damage.', descZh: '命中引發 2.8 米火焰爆燃，造成 70% 範圍傷害。', effects: [param('ch_wok_flare', 'explode', 'set', 2.8), param('ch_wok_flare', 'explodeCoef', 'set', 0.7)] },
        { name: 'Pepper Smoke', nameZh: '嗆鍋椒煙', desc: 'Slows struck enemies by 40% for 4s.', descZh: '辛香辣煙使敵人緩速 40%，持續 4 秒。', effects: [param('ch_wok_flare', 'slow', 'set', 0.4), param('ch_wok_flare', 'slowDur', 'set', 4)] },
      ],
    },
    {
      id: 'ch_iron_lid', name: 'Iron Lid Guard', nameZh: '鐵鍋護盾', category: 'defensive', tags: ['defensive', 'buff'], element: 'physical', icon: 'shield',
      behavior: 'barrier', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 13, castTime: 0.28, pct: 0.32, duration: 5.5 },
      desc: 'Block incoming danger with a heavy iron wok lid, gaining a {pct} max HP barrier for {duration}s.',
      descZh: '舉起厚重鐵鍋蓋抵擋攻勢，獲得 {pct} 最大生命的護盾，持續 {duration} 秒。',
      enhance: { desc: 'Barrier +10% and grants Unstoppable for 4s.', descZh: '護盾量 +10% 並獲得 4 秒不可阻擋。', effects: [param('ch_iron_lid', 'pct', 'add', 0.1), onCast('ch_iron_lid', selfStatus('unstoppable', 4))] },
      upgrades: [
        { name: 'Clang Counter', nameZh: '鐵鍋震盪', desc: 'Blasts nearby foes for 125% physical damage on cast.', descZh: '敲擊鍋蓋震退周圍敵人並造成 125% 傷害。', effects: [param('ch_iron_lid', 'coef', 'set', 1.25), param('ch_iron_lid', 'radius', 'set', 3.4)] },
        { name: 'Hot Oil Splash', nameZh: '熱油反傷', desc: 'Reflects 65% of damage taken for 5s.', descZh: '5 秒內反彈 65% 傷害給攻擊者。', effects: [onCast('ch_iron_lid', selfStatus('thorns', 5, 0.65))] },
      ],
    },
    {
      id: 'ch_warm_broth', name: 'Hearty Broth', nameZh: '暖胃高湯', category: 'defensive', tags: ['defensive', 'heal', 'buff'], element: 'holy', icon: 'heart',
      behavior: 'heal', anim: 'cast', targeting: 'self', range: 0,
      params: { cooldown: 14, castTime: 0.3, healPct: 0.24, radius: 7.5 },
      desc: 'Sip and share steaming broth, healing {healPct} max HP and granting Mending regeneration.',
      descZh: '喝下熱騰騰秘製高湯，立即回復 {healPct} 最大生命並附帶持續回血（多人組隊亦會治療身邊隊友）。',
      enhance: { desc: 'Also grants Rally (+20% damage reduction) for 6s.', descZh: '額外獲得 6 秒振奮減傷 20%。', effects: [onCast('ch_warm_broth', selfStatus('rally', 6, 0.2))] },
      upgrades: [
        { name: 'Spicy Broth', nameZh: '辛香提神湯', desc: 'Grants +22% Haste for 6s.', descZh: '同時賦予 6 秒疾速（攻速與移速提升）。', effects: [onCast('ch_warm_broth', selfStatus('haste', 6, 0.22))] },
        { name: 'Stoked Stove', nameZh: '旺火添柴', desc: 'Restores 35 Heat immediately.', descZh: '立即回復 35 點火候。', effects: [onCast('ch_warm_broth', gain(35))] },
      ],
    },
    {
      id: 'ch_kitchen_dash', name: 'Kitchen Dash', nameZh: '廚房閃步', category: 'mobility', tags: ['mobility', 'movement', 'physical'], element: 'physical', icon: 'charge',
      behavior: 'dash', anim: 'lunge', targeting: 'direction', range: 9.5,
      params: { cooldown: 7, distance: 9.5, speed: 30, width: 1.5, coef: 1.1, knock: 1.5, invuln: 0.35 },
      desc: 'Zip {distance}m across the battlefield with chef agility, slicing everything in your path for {coef} damage.',
      descZh: '以穿梭廚房般的俐落步伐閃衝 {distance} 米，斬過沿途敵人造成 {coef} 物理傷害並短暫無敵。',
      enhance: { desc: 'Cooldown 1.5s shorter and restores 18 Heat.', descZh: '冷卻縮短 1.5 秒並獲得 18 點火候。', effects: [param('ch_kitchen_dash', 'cooldown', 'add', -1.5), param('ch_kitchen_dash', 'generate', 'add', 18)] },
      upgrades: [
        { name: 'Fire Trail', nameZh: '火油滑步', desc: 'Ignites enemies passed through with heavy Burn.', descZh: '經過敵人時附加持續燃燒傷害。', effects: [param('ch_kitchen_dash', 'burn', 'set', 0.6), param('ch_kitchen_dash', 'burnDur', 'set', 4)] },
        { name: 'Ambush Cut', nameZh: '偷襲背切', desc: 'Makes struck foes Vulnerable for 3.5s and deals +45% damage.', descZh: '傷害 +45% 並附加 3.5 秒易傷。', effects: [param('ch_kitchen_dash', 'coef', 'mul', 1.45), param('ch_kitchen_dash', 'vuln', 'set', 3.5)] },
      ],
    },
    {
      id: 'ch_ember_hop', name: 'Ember Toss', nameZh: '烈火翻鍋', category: 'mobility', tags: ['mobility', 'movement', 'area', 'fire'], element: 'fire', icon: 'leap',
      behavior: 'leap', anim: 'lunge', targeting: 'ground', range: 8.5,
      params: { cooldown: 10, castTime: 0.45, distance: 8.5, radius: 3.1, coef: 1.35, knock: 2.2, zoneDur: 3.5, zoneCoef: 0.42 },
      desc: 'Vault through the air and slam down in a burst of wok fire for {coef} fire damage, leaving a sizzling zone.',
      descZh: '翻騰躍向目標地點並重砸出烈火衝擊，造成 {coef} 火焰範圍傷害並留下 3.5 秒炙熱火場。',
      enhance: { desc: 'Stuns foes caught in the landing blast for 1.3s.', descZh: '落地震波暈眩敵人 1.3 秒。', effects: [param('ch_ember_hop', 'stun', 'set', 1.3)] },
      upgrades: [
        { name: 'Scorching Pan', nameZh: '焦鍋擴焰', desc: 'Landing radius +30% and burning zone lasts 2s longer.', descZh: '衝擊範圍 +30%，燃燒地面延長 2 秒。', effects: [param('ch_ember_hop', 'radius', 'mul', 1.3), param('ch_ember_hop', 'zoneDur', 'add', 2)] },
        { name: 'Smoky Escape', nameZh: '油煙護體', desc: 'Grants a 15% HP barrier for 4s on landing.', descZh: '落地時獲得 15% 最大生命護盾，持續 4 秒。', effects: [onCast('ch_ember_hop', barrier(0.15, 4))] },
      ],
    },
    {
      id: 'ch_flambe', name: 'Flambé Nova', nameZh: '烈酒火焰燒', category: 'mastery', tags: ['mastery', 'area', 'fire'], element: 'fire', icon: 'sun',
      behavior: 'nova', anim: 'cast', targeting: 'self', range: 0,
      params: { coef: 1.85, cost: 28, castTime: 0.42, hitAt: 0.4, radius: 3.8, burn: 0.65, burnDur: 4, heavy: 1 },
      desc: 'Ignite high-proof spirits all around you in a blazing Flambé blast for {coef} fire damage and intense Burn.',
      descZh: '向四周潑灑烈酒並瞬間點燃，引爆 {coef} 火焰範圍傷害並造成強烈燃燒。',
      enhance: { desc: 'Triggers a second flame eruption for 60% damage.', descZh: '追加第二次火環爆燃，造成 60% 傷害。', effects: [param('ch_flambe', 'echo', 'set', 0.6)] },
      upgrades: [
        { name: 'Pull the Aroma', nameZh: '聚香收汁', desc: 'Draws nearby enemies inward into the flames.', descZh: '將周圍敵人拉入烈焰中心。', effects: [param('ch_flambe', 'pull', 'set', 1)] },
        { name: 'Simmer Return', nameZh: '餘溫回火', desc: 'Each enemy hit restores 6 Heat.', descZh: '每命中一名敵人回復 6 點火候。', effects: [param('ch_flambe', 'genPerHit', 'add', 6)] },
      ],
    },
    {
      id: 'ch_chef_focus', name: 'Michelin Focus', nameZh: '主廚極致專注', category: 'mastery', tags: ['mastery', 'buff', 'physical'], element: 'physical', icon: 'star',
      behavior: 'buff', anim: 'cast', targeting: 'self', range: 0, status: 'haste',
      params: { cooldown: 15, castTime: 0.28, duration: 8, potency: 0.28 },
      desc: 'Enter culinary flow for {duration}s: +{potency} Attack & Move Speed, plus +18% Crit Chance.',
      descZh: '進入心流烹飪境界 {duration} 秒：攻速與移速 +{potency}，並同時提升 18% 暴擊率！',
      enhance: { desc: 'Lasts 3s longer and also grants +25% Crit Chance via Hawkeye.', descZh: '持續時間延長 3 秒並獲得 8 秒暴擊專注。', effects: [param('ch_chef_focus', 'duration', 'add', 3), onCast('ch_chef_focus', selfStatus('hawkeye', 8, 0.25))] },
      upgrades: [
        { name: 'Blazing Blades', nameZh: '炙熱刀鋒', desc: 'Also activates Elemental Imbue for 8s (+30% damage).', descZh: '同時賦予 8 秒火焰附魔（傷害 +30%）。', effects: [onCast('ch_chef_focus', selfStatus('elem_blade', 8, 0.3))] },
        { name: 'Chef Stamina', nameZh: '精力充沛', desc: 'Restores 18% HP and 30 Heat on cast.', descZh: '施放時回復 18% 生命並獲得 30 點火候。', effects: [onCast('ch_chef_focus', heal(0.18), gain(30))] },
      ],
    },
    {
      id: 'ch_grand_banquet', name: 'Grand Banquet Finisher', nameZh: '滿漢烈焰斬', category: 'ultimate', tags: ['ultimate', 'melee', 'area', 'fire'], element: 'fire', icon: 'burst',
      behavior: 'nova', anim: 'swing', targeting: 'self', range: 0,
      params: { cooldown: 26, castTime: 0.48, hitAt: 0.42, radius: 5.0, coef: 3.3, burn: 0.9, burnDur: 5, stun: 1.8, heavy: 1, echo: 0.65 },
      desc: 'Carve a blinding storm of razor slashes and roaring wok fire around you for {coef} damage, echoing once and Stunning for {stun}s.',
      descZh: '釋放主廚奧義！以狂風暴雨般的刀光與烈焰席捲周圍，造成 {coef} 巨額傷害並觸發二次餘震，暈眩敵人 {stun} 秒。',
      enhance: { desc: 'Restores 35% health and grants Last Stand for 6s.', descZh: '立即回復 35% 生命並進入 6 秒背水一戰狀態。', effects: [onCast('ch_grand_banquet', heal(0.35), selfStatus('laststand', 6))] },
      upgrades: [
        { name: 'Imperial Platter', nameZh: '御膳盛宴', desc: 'Area +30% and damage +35%.', descZh: '範圍擴大 30%，奧義傷害提高 35%。', effects: [param('ch_grand_banquet', 'radius', 'mul', 1.3), param('ch_grand_banquet', 'coef', 'mul', 1.35)] },
        { name: 'Encore Service', nameZh: '再上一道', desc: 'Cooldown 7s shorter and refills 60 Heat.', descZh: '冷卻縮短 7 秒並回復 60 點火候。', effects: [param('ch_grand_banquet', 'cooldown', 'add', -7), onCast('ch_grand_banquet', gain(60))] },
      ],
    },
  ],

  passives: [
    { id: 'ch_p_knife', name: 'Razor Knife Work', nameZh: '神乎其刀', cluster: 'basic', max: 3, icon: 'sword', desc: '+9% physical damage and +7% attack speed per rank.', descZh: '每級提高 9% 物理傷害與 7% 攻擊速度。', effects: [stat('dmgPhysical', 0.09), stat('attackSpeed', 0.07)] },
    { id: 'ch_p_flame', name: 'Wok Mastery', nameZh: '火候掌控', cluster: 'core', max: 3, icon: 'flame', desc: '+12% fire damage and +10% status duration per rank.', descZh: '每級提高 12% 火焰傷害與 10% 狀態持續時間。', effects: [stat('dmgFire', 0.12), stat('statusDuration', 0.1)] },
    { id: 'ch_p_gourmet', name: 'Iron Stomach', nameZh: '食神體質', cluster: 'defensive', max: 3, icon: 'heart', desc: '+12% max health and +25% cooked dish duration per rank.', descZh: '每級提高 12% 最大生命，且料理 Buff 持續時間延長 25%。', effects: [stat('lifePct', 0.12), stat('armorPct', 0.08)] },
    { id: 'ch_p_forage', name: 'Forager’s Eye', nameZh: '頂級食材眼', cluster: 'mobility', max: 3, icon: 'boot', desc: '+6% move speed, +15% magic find & higher monster ingredient drops per rank.', descZh: '每級提高 6% 移動速度、15% 掉寶率，並大幅提高打怪獲得食材機率。', effects: [stat('moveSpeed', 0.06), stat('magicFind', 0.15), stat('goldFind', 0.1)] },
    { id: 'ch_p_spice', name: 'Five-Spice Balance', nameZh: '五味調和', cluster: 'mastery', max: 3, icon: 'star', desc: '+8% crit chance and +15% crit damage per rank; kills heal 4% HP.', descZh: '每級提高 8% 暴擊率與 15% 暴擊傷害，擊殺回復 4% 生命。', effects: [stat('critChance', 0.08), stat('critDamage', 0.15), onKill(heal(0.04))] },
  ],

  keys: [
    {
      id: 'ch_k_iron_chef', name: 'Grand Iron Chef', nameZh: '中華一番・鐵廚神', icon: 'cleave',
      desc: 'Melee damage +25% (×), Fire damage +20% (×), and all cooked dish stat bonuses are 35% stronger!',
      descZh: '近戰傷害獨立 +25%（×）、火焰傷害獨立 +20%（×），且所有料理提供的屬性加成額外提高 35%！',
      effects: [stat('dmgMelee', 0.25, true), stat('dmgFire', 0.2, true), stat('attackSpeed', 0.12)],
    },
    {
      id: 'ch_k_element_feast', name: 'Elemental Gourmet', nameZh: '元素食神', icon: 'sun',
      desc: '+15% All Resistances, +20% Elemental Damage (×), and elemental magic dishes trigger 35% faster with +30% power!',
      descZh: '全元素抗性 +15%、火／冰／雷元素傷害提高 20%，且身邊自動產生元素魔法的料理觸發加快 35%、威力提升 30%！',
      effects: [stat('resistAll', 0.15), stat('dmgFire', 0.2, true), stat('dmgFrost', 0.2, true), stat('dmgStorm', 0.2, true)],
    },
  ],
};
