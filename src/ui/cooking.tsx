import { Panel } from './components';
import { getGame, ui } from './store';
import { DISH, DISHES, INGREDIENT_IDS, MAX_ACTIVE_DISHES, formatDishDuration, type DishDef } from '../game/content/cooking';
import { MATERIAL } from '../game/content/items';
import { canCookDish, effectiveDishDuration } from '../game/rules/cooking';
import { materialCount } from '../game/rules/inventory';
import { lang, t } from '../i18n';
import { trMaterialName } from '../i18n/content';

const ING_SOURCE_ZH: Record<string, string> = {
  ing_greens: '嫩芽怪',
  ing_shroom: '孢子菇',
  ing_pork: '剛毛野豬',
  ing_crab: '鐵甲蟹',
  ing_spice: '幽光火靈',
  ing_salt: '碎岩怪',
  ing_dragon_chili: '菁英／頭目／寶箱',
};

const ING_SOURCE_EN: Record<string, string> = {
  ing_greens: 'Sproutling',
  ing_shroom: 'Puffcap',
  ing_pork: 'Bristlehog',
  ing_crab: 'Shellsnap',
  ing_spice: 'Wisp',
  ing_salt: 'Cragling',
  ing_dragon_chili: 'Elite / Boss / Chest',
};

export function CookingPanel() {
  ui.frame.value;
  ui.rev.value;
  lang.value;
  const g = getGame();
  const c = g.player.char;
  const isZh = lang.value === 'zh';
  const active = c.cookedBuffs ?? [];
  const burstDishes = DISHES.filter((d) => d.tier === 'burst');
  const feastDishes = DISHES.filter((d) => d.tier === 'feast');

  const renderRecipe = (dish: DishDef) => {
    const ready = canCookDish(c, dish.id);
    const effDur = effectiveDishDuration(c, dish);
    const activeEntry = active.find((b) => b.id === dish.id);
    const nm = isZh ? dish.nameZh : dish.name;
    const ds = isZh ? dish.descZh : dish.desc;
    return (
      <div key={dish.id} class={`dish-card ${ready ? 'ready' : ''} ${activeEntry ? 'active' : ''}`}>
        <div class="dish-head">
          <strong class="dish-title">{dish.icon} {nm}</strong>
          <div class="dish-tags">
            <span class={`dish-dur ${dish.tier}`}>{formatDishDuration(effDur, isZh)}</span>
            {dish.aura && <span class="dish-tag aura">{t('✨ 光環', '✨ Aura')}</span>}
            {dish.elemMagic && <span class="dish-tag elem">{t('⚡ 元素魔法', '⚡ Magic')}</span>}
          </div>
        </div>
        <p class="dish-desc">{ds}</p>
        <div class="dish-ings">
          {dish.ingredients.map(([id, need]) => {
            const have = materialCount(c, id);
            const ok = have >= need;
            const mName = trMaterialName(id, MATERIAL[id]?.name ?? id);
            return (
              <span key={id} class={`ing-req ${ok ? 'ok' : 'low'}`}>
                {mName} {have}/{need}
              </span>
            );
          })}
        </div>
        <div class="dish-foot">
          {activeEntry && (
            <span class="dish-active-left">
              {t(`生效中：${formatDishDuration(activeEntry.left, isZh)}`, `Active: ${formatDishDuration(activeEntry.left, isZh)}`)}
            </span>
          )}
          <button
            type="button"
            class={`btn sm ${ready ? 'primary' : ''}`}
            disabled={!ready}
            onClick={() => g.cooking.cook(dish.id)}
          >
            {activeEntry ? t('🍳 重新烹製續時', '🍳 Refresh Dish') : t('🍳 烹飪並享用', '🍳 Cook & Eat')}
          </button>
        </div>
      </div>
    );
  };

  return (
    <Panel id="cooking" title={t('🍳 隨身料理鍋', '🍳 Cooking Pot')} side="left" wide>
      <div class="cooking-panel">
        <div class="cook-section">
          <h3>{t(`目前生效料理（${active.length} / ${MAX_ACTIVE_DISHES}）`, `Active Dishes (${active.length} / ${MAX_ACTIVE_DISHES})`)}</h3>
          {active.length === 0 ? (
            <p class="dim">{t('尚未享用料理。打怪收集食材，即可隨時下廚獲得加攻、加防、加速、光環或身邊自動湧現的元素魔法！', 'No active dishes yet. Defeat monsters for ingredients and cook dishes for buffs, auras, or ambient elemental magic!')}</p>
          ) : (
            <div class="active-dishes">
              {active.map((b) => {
                const d = DISH[b.id];
                if (!d) return null;
                const frac = Math.max(0, Math.min(1, b.left / Math.max(1, b.dur)));
                return (
                  <div key={b.id} class="active-dish-row">
                    <span><strong>{d.icon} {isZh ? d.nameZh : d.name}</strong></span>
                    <span class="active-dish-time">{formatDishDuration(b.left, isZh)}</span>
                    <div class="active-dish-bar"><i style={{ width: `${(frac * 100).toFixed(1)}%` }} /></div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div class="cook-section">
          <h3>{t('🧺 食材庫存（打怪掉落）', '🧺 Ingredient Pantry (Monster Drops)')}</h3>
          <div class="pantry-grid">
            {INGREDIENT_IDS.map((id) => {
              const count = materialCount(c, id);
              const def = MATERIAL[id];
              const col = def ? `rgb(${def.color.join(',')})` : '#c87d32';
              const src = isZh ? ING_SOURCE_ZH[id] : ING_SOURCE_EN[id];
              return (
                <div key={id} class={`pantry-item ${count > 0 ? 'has' : ''}`} title={t(`來源：${src}`, `From: ${src}`)}>
                  <span class="p-dot" style={{ background: col }} />
                  <div class="p-info">
                    <strong>{trMaterialName(id, def?.name ?? id)}</strong>
                    <small class="dim">{src}</small>
                  </div>
                  <b class="p-cnt">×{count}</b>
                </div>
              );
            })}
          </div>
        </div>

        <div class="cook-section">
          <h3>{t('⚡ 短效爆發料理（45–90 秒高威力）', '⚡ Short Burst Dishes (45–90s)')}</h3>
          <div class="dish-list">{burstDishes.map(renderRecipe)}</div>
        </div>

        <div class="cook-section">
          <h3>{t('🍲 長效盛宴・光環與元素魔法（20–35 分鐘）', '🍲 Long Feasts, Auras & Elemental Magic (20–35m)')}</h3>
          <div class="dish-list">{feastDishes.map(renderRecipe)}</div>
        </div>
      </div>
    </Panel>
  );
}
