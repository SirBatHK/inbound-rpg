import { useEffect, useState } from 'preact/hooks';
import { ui, getGame, log, toast } from './store';
import { bindingLabel } from './hud';
import { skillDef } from '../game/content/classes';
import { lang, t } from '../i18n';

function words(id: string): string {
  const g = getGame(), c = g.player.char, touch = g.touch, pad = g.input.lastDevice === 'pad';
  const s0 = skillDef(c.bar[0] ?? '');
  const s1 = skillDef(c.bar[1] ?? '');
  const basic = s0 ? (lang.value === 'zh' ? (s0.nameZh ?? s0.name) : s0.name) : t('基礎技能', 'your first skill');
  const second = s1 ? (lang.value === 'zh' ? (s1.nameZh ?? s1.name) : s1.name) : t('核心技能', 'your second skill');
  const k = bindingLabel;
  switch (id) {
    case 'walk':
      return touch
        ? t('推動搖桿走向光環，或直接點擊該處地面移動。', 'Push the stick to walk to the ring, or tap the ground there.')
        : pad
          ? t('推動左搖桿走向光環。', 'Push the left stick to walk to the ring.')
          : t('點擊地面走到光環處，亦可使用 W A S D 移動。', 'Click the ground to walk to the ring. W A S D walk too.');
    case 'look':
      return touch
        ? t('拖曳畫面旋轉視角，雙指縮放鏡頭。', 'Drag the picture to turn the view. Pinch to zoom.')
        : pad
          ? t('推動右搖桿旋轉視角。', 'Push the right stick to turn the view.')
          : t('按住滑鼠右鍵拖曳旋轉視角，滾輪可縮放遠近。', 'Hold the right mouse button and drag to turn the view. The wheel zooms.');
    case 'fight':
      return touch
        ? t(`點擊大攻擊鍵，以「${basic}」攻擊嫩芽怪。`, `Tap the big button to attack the Sproutling with ${basic}.`)
        : pad
          ? t(`按 ${k('interact')} 以「${basic}」攻擊嫩芽怪。`, `Press ${k('interact')} to attack the Sproutling with ${basic}.`)
          : t(`點擊嫩芽怪，以「${basic}」發動攻擊。`, `Click the Sproutling to attack it with ${basic}.`);
    case 'skill':
      return touch
        ? t(`點擊發光的技能按鈕施放「${second}」。`, `Tap the ringed button: ${second}.`)
        : t(`按下 ${k('slot2')} 施放「${second}」。`, `Press ${k('slot2')} for ${second}.`);
    case 'bounty':
      return touch
        ? t('點擊賞金官，從佈告欄接取一個賞金任務。', 'Tap the warden and take a bounty from their board.')
        : t('點擊城鎮裡的賞金官，從佈告欄接取一個賞金任務。', 'Click the warden and take a bounty from their board.');
    case 'tip:dodge':
      return t(
        `地面出現斜線預警代表敵人即將發動重擊，請走位閃開或按 ${touch ? '閃避鍵' : k('evade')} 翻滾閃避。`,
        `Hatching on the ground means a blow is coming there. Step out of it, or press ${touch ? 'the Evade button' : k('evade')} to roll through.`,
      );
    case 'tip:tonic':
      return touch
        ? t('生命偏低：點擊紅色藥水瓶回復血量。', 'Low on health: tap the red flask.')
        : t(`生命偏低：按 ${k('potion')} 喝下紅藥水回復血量。`, `Low on health: press ${k('potion')} to drink a tonic.`);
    case 'tip:points':
      return touch
        ? t('獲得技能點：打開技能樹強化或跨修副職技能！', 'A skill point to spend: open the skill tree.')
        : t(`獲得技能點：按 ${k('skills')} 打開技能樹強化或跨修副職技能！`, `A skill point to spend: press ${k('skills')} for the skill tree.`);
    case 'tip:loot':
      return touch
        ? t('拾獲新裝備：打開背包比較並穿戴。', 'You found gear: open your inventory to wear it.')
        : t(`拾獲新裝備：按 ${k('inventory')} 打開背包比較數值並穿戴。`, `You found gear: press ${k('inventory')} to compare it and wear it.`);
    default: return '';
  }
}
const HINTS: Record<string, [string | null, string | null]> = {
  fight: [null, '.slot.act'],
  skill: ['.slot.s1', '.slot.s0'],
  'tip:tonic': ['.slot.d0', '.slot.d0'],
  'tip:dodge': ['.slot.d1', '.slot.d1'],
  'tip:points': ['#menu button:nth-child(3)', '#menu button:nth-child(3)'],
  'tip:loot': ['#menu button:nth-child(2)', '#menu button:nth-child(2)'],
};

export function GuidePlate() {
  lang.value;
  const g = getGame();
  const msg = ui.guide.value;
  useEffect(() => {
    document.body.classList.toggle('guiding', !!msg);
    const sel = msg && HINTS[msg.id] && HINTS[msg.id][g.touch ? 1 : 0];
    const el = sel ? document.querySelector(sel) : null;
    el?.setAttribute('data-hint', '1');
    return () => el?.removeAttribute('data-hint');
  }, [msg]);
  useEffect(() => g.bus.on('guide:done', (d) => {
    if (d.quiet) return;
    if (d.skipped) log(t('已略過新手引導，隨時可在選單中重新檢視。', 'First steps skipped. The menu has them.'));
    else toast(t('你已掌握基本操作！', 'You know the way now'), t('按 Esc 開啟選單與玩法說明。', 'Esc opens the menu, and How to Play.'), 4);
  }), []);
  if (!msg) return null;
  return (
    <section id="guide" class={`plate ${msg.tip ? 'tip' : ''}`} aria-label={t('新手引導', 'What to try next')}>
      <div class="words">
        {!msg.tip && <div class="label">{t(`新手引導 · 第 ${(msg.index ?? 0) + 1} / ${msg.total} 步`, `First steps · ${(msg.index ?? 0) + 1} of ${msg.total}`)}</div>}
        <p role="status" aria-live="polite">{words(msg.id)}</p>
      </div>
      {!msg.tip && <button type="button" class="btn" aria-label={t('略過新手引導', 'Skip the first steps')} onClick={() => g.bus.emit('guide:skip')}>{t('略過', 'Skip')}</button>}
    </section>
  );
}

export function GuideArrow() {
  const g = getGame();
  const [arrow, setArrow] = useState<string | null>(null);
  useEffect(() => g.bus.on('frame', () => {
    const d = ui.guide.value;
    const goal = d && (d.entity || d.at);
    if (!goal) { if (arrowRef.current) setArrow((arrowRef.current = null)); return; }
    const cam = g.camera, W = g.renderer.size.cssW, H = g.renderer.size.cssH;
    const s = cam.project(goal.x, goal.y + ((goal as { height?: number }).height || 0) * 0.6, goal.z);
    if (s && s.x > 0.07 && s.x < 0.93 && s.y > 0.12 && s.y < 0.9) { if (arrowRef.current) setArrow((arrowRef.current = null)); return; }
    let dx: number, dy: number;
    if (s) { dx = (s.x - 0.5) * W; dy = (s.y - 0.5) * H; }
    else {
      const p = g.player, x = goal.x - p.x, z = goal.z - p.z, f = cam.fwd, fl = Math.hypot(f[0], f[2]) || 1;
      dx = x * cam.right[0] + z * cam.right[2]; dy = -(x * f[0] + z * f[2]) / fl;
    }
    const l = Math.hypot(dx, dy) || 1, k = Math.min((W / 2 - 46) / Math.abs(dx / l || 1e-6), (H / 2 - 46) / Math.abs(dy / l || 1e-6));
    const t = `translate(${(W / 2 + dx / l * k).toFixed(1)}px, ${(H / 2 + dy / l * k).toFixed(1)}px) translate(-50%, -50%) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
    if (t !== arrowRef.current) setArrow((arrowRef.current = t));
  }), []);
  if (!arrow) return null;
  return <div id="guide-arrow" aria-hidden="true" style={{ transform: arrow }}><svg viewBox="0 0 44 44"><path d="M6 22h26M22 10l12 12-12 12" fill="none" stroke="#f1ebdc" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" /><path d="M6 22h26M22 10l12 12-12 12" fill="none" stroke="#d64634" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" /></svg></div>;
}
const arrowRef: { current: string | null } = { current: null };
