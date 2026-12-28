import { useEffect, useState } from 'preact/hooks';
import { getGame, closePanel, log, toast } from './store';
import { Tabs, Toggle, Slider, Choice, confirmThen } from './components';
import { settings, updateSettings } from '../settings/apply';
import { DEFAULT_KEYS, DEFAULT_PAD, ACTIONS, ACTION_IDS, keyName, padName, type ActionId, type PadButton } from '../engine/bindings';
import { RARITY_COLORS, type Settings } from '../settings/settings';
import type { SaveStore, Account } from '../game/save/store';
import type { Rarity } from '../game/types';
import { lang, t, trRarity } from '../i18n';

type Tab = 'gameplay' | 'access' | 'audio' | 'controls' | 'graphics' | 'data';

const GROUP_ZH: Record<'Movement' | 'Combat' | 'Camera' | 'Interface', string> = {
  Movement: '移動',
  Combat: '戰鬥',
  Camera: '視角',
  Interface: '介面',
};

const ACTION_ZH: Record<ActionId, string> = {
  moveUp: '向前移動',
  moveDown: '向後移動',
  moveLeft: '向左移動',
  moveRight: '向右移動',
  evade: '閃避翻滾',
  interact: '攻擊最近目標／對話／互動',
  slot1: '技能槽 1（主要）',
  slot2: '技能槽 2',
  slot3: '技能槽 3',
  slot4: '技能槽 4',
  slot5: '技能槽 5',
  slot6: '技能槽 6',
  potion: '飲用藥水',
  nextTarget: '切換下一個目標',
  standStill: '原地站立攻擊',
  camLeft: '視角左轉',
  camRight: '視角右轉',
  camUp: '視角仰起',
  camDown: '視角俯看',
  zoomIn: '拉近鏡頭',
  zoomOut: '拉遠鏡頭',
  inventory: '背包與裝備',
  character: '角色屬性',
  skills: '技能樹',
  pet: '寵物夥伴',
  map: '地圖與傳送點',
  journal: '任務日誌',
  view: '鏡頭模式',
  showLabels: '顯示地面掉落標籤（按住）',
  menu: '選單／關閉視窗',
};

const KEY_ZH: Record<string, string> = {
  'Left click': '滑鼠左鍵',
  'Middle click': '滑鼠中鍵',
  'Right click': '滑鼠右鍵',
  Space: '空白鍵',
  'Right Shift': '右 Shift',
  'Right Ctrl': '右 Ctrl',
  'Right Alt': '右 Alt',
};

const displayKey = (code: string | null): string => {
  const n = keyName(code);
  if (!n) return '';
  return lang.value === 'zh' ? (KEY_ZH[n] ?? n) : n;
};

const actionLabel = (id: ActionId): string => (lang.value === 'zh' ? ACTION_ZH[id] : ACTIONS[id].label);

export interface SettingsProps { store?: SaveStore; account?: Account; onClose?: () => void }

export function SettingsScreen(props: SettingsProps) {
  lang.value;
  const s = settings.value!;
  const [tab, setTab] = useState<Tab>('gameplay');
  const set = (patch: Partial<Settings>) => updateSettings(patch);
  const close = () => (props.onClose ? props.onClose() : closePanel('settings'));
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const tabs: [Tab, string][] = [
    ['gameplay', t('遊戲玩法', 'Gameplay')],
    ['access', t('無障礙與顯示', 'Accessibility')],
    ['audio', t('音效', 'Audio')],
    ['controls', t('操作與按鍵', 'Controls')],
    ['graphics', t('畫面品質', 'Graphics')],
    ['data', t('存檔管理', 'Saves')],
  ];
  return (
    <section class="overlay plate settings" role="dialog" aria-label={t('設定', 'Settings')}>
      <header>
        <h2>{t('設定', 'Settings')}</h2>
        <div class="head-actions">
          <button type="button" class="btn settings-close-btn" aria-label={t('關閉設定', 'Close settings')} onClick={close}>
            {t('✕ 返回', '✕ Back')}
          </button>
        </div>
      </header>
      <div class="settings-layout">
        <Tabs tabs={tabs} value={tab} onChange={setTab} label={t('設定分頁', 'Settings sections')} />
        <div class="settings-body" role="tabpanel">
          {tab === 'gameplay' && <>
            <Choice label="語言 / Language" hint={t('切換繁體中文或英文介面。', 'Switch between Traditional Chinese and English.')} value={s.language} options={[['zh', '繁體中文'], ['en', 'English']]} onChange={(v) => set({ language: v })} />
            <Toggle label={t('自動施放技能（自動戰鬥）', 'Auto-cast skills in combat')} hint={t('戰鬥中自動優先施放補血／護盾、維持召喚物並循環施放冷卻完畢的技能（亦可於 HUD 一鍵開關）。', 'Automatically casts heals/barriers, maintains summons, and cycles off-cooldown skills in combat (also toggleable on the HUD).')} value={s.autoSkill} onChange={(v) => set({ autoSkill: v })} />
            <Choice label={t('單手操作模式', 'One-handed control mode')} hint={t('將搖桿與技能按鍵集中於單側拇指可及範圍，單手即可輕鬆移動與戰鬥（亦可於 HUD 一鍵切換）。', 'Clusters joystick and skill buttons into a single thumb arc for effortless one-handed play (also toggleable on the HUD).')} value={s.oneHanded} options={[['off', t('關閉（雙手）', 'Off (Two-hand)')], ['right', t('右手單手', 'Right hand')], ['left', t('左手單手', 'Left hand')]]} onChange={(v) => set({ oneHanded: v })} />
            <Toggle label={t('走過裝備時自動拾取', 'Pick up gear by walking over it')} hint={t('關閉時需點擊裝備才會拾取；金幣、藥水與材料一律自動拾取。', 'Off: click gear to pick it up. Glint, tonics and materials are always picked up.')} value={s.autoPickup} onChange={(v) => set({ autoPickup: v })} />
            <Toggle label={t('背包自動按裝備強度排序', 'Auto-sort bag by item power')} hint={t('獲得、強化、卸下或交易裝備後自動由強至弱排列背包（亦可於背包介面一鍵開關）。', 'Automatically orders backpack gear from highest to lowest item power whenever your bag changes (also toggleable in Inventory).')} value={s.autoSortBag} onChange={(v) => set({ autoSortBag: v })} />
            <Choice label={t('視角角度', 'Camera angle')} hint={t('選擇鏡頭高低角度：高角度（俯瞰視野）、中角度（標準平衡）、低角度（貼身背後）。', 'Choose camera pitch: High (top-down), Medium (balanced), or Low (behind the hero).')} value={s.cameraAngle} options={[['high', t('高角度', 'High')], ['mid', t('中角度', 'Medium')], ['low', t('低角度', 'Low')]]} onChange={(v) => set({ cameraAngle: v })} />
            <Choice label={t('視角視距', 'Camera distance')} hint={t('選擇鏡頭遠近距離：遠視距（開闊戰場）、中視距（標準）、近視距（近距離動作）。', 'Choose camera distance: Far (wide view), Medium (standard), or Near (close-up).')} value={s.cameraDistance} options={[['far', t('遠視距', 'Far')], ['mid', t('中視距', 'Medium')], ['near', t('近視距', 'Near')]]} onChange={(v) => set({ cameraDistance: v })} />
            <Toggle label={t('點擊怪物後持續自動攻擊', 'Keep attacking a clicked creature')} hint={t('關閉時每次點擊只會攻擊一次。', 'Off: one attack for each click.')} value={s.autoAttack} onChange={(v) => set({ autoAttack: v })} />
            <Toggle label={t('開啟介面選單時暫停遊戲', 'Menus pause the game')} hint={t('暫停選單與設定畫面永遠會暫停遊戲。', 'The pause menu and Settings always pause.')} value={s.pauseOnMenu} onChange={(v) => set({ pauseOnMenu: v })} />
            <Toggle label={t('出售或丟棄高稀有裝備前先確認', 'Ask before selling or dropping fine things')} value={s.confirmValuable} onChange={(v) => set({ confirmValuable: v })} />
            <Choice label={t('傷害數字顯示', 'Damage numbers')} value={s.damageNumbers} options={[['all', t('全部顯示', 'All')], ['crits', t('僅顯示暴擊', 'Critical hits only')], ['off', t('關閉', 'Off')]]} onChange={(v) => set({ damageNumbers: v })} />
            <Slider label={t('傷害數字大小', 'Damage number size')} value={s.damageNumberScale} min={0.75} max={1.6} step={0.05} onChange={(v) => set({ damageNumberScale: v })} />
            <Choice label={t('怪物頭頂血條', 'Creature health slips')} hint={t('決定何時在怪物上方顯示名稱與血量。', "When a creature's name and health show over it.")} value={s.enemyBars} options={[['always', t('永遠顯示', 'Always')], ['combat', t('戰鬥中顯示', 'In a fight')], ['off', t('僅菁英／頭目', 'Elites only')]]} onChange={(v) => set({ enemyBars: v })} />
            <Choice label={t('地面掉落物標籤', 'Label loot on the ground')} hint={t('按住 Alt 鍵（或手把右蘑菇頭）可隨時顯示全部掉落標籤。', 'Hold Alt (or the right stick) to label everything.')} value={s.lootLabels} options={[['all', t('全部顯示', 'Everything')], ['magic', t('魔法以上', 'Magic and finer')], ['rare', t('稀有以上', 'Rare and finer')], ['legendary', t('僅傳說／獨特', 'Legendary only')]]} onChange={(v) => set({ lootLabels: v })} />
            <Slider label={t('技能輔助瞄準強度', 'Aim assist')} hint={t('未使用游標指定目標時，技能自動轉向面朝敵人的輔助程度。', 'How strongly skills used without a cursor turn toward the creature you face.')} value={s.aimAssist} min={0} max={1} step={0.05} onChange={(v) => set({ aimAssist: v })} />
          </>}
          {tab === 'access' && <>
            <h3>{t('視覺顯示', 'Seeing')}</h3>
            <Slider label={t('介面縮放比例', 'Interface size')} value={s.uiScale} min={0.8} max={1.5} step={0.05} onChange={(v) => set({ uiScale: v })} />
            <Slider label={t('文字大小', 'Text size')} hint={t('調整面板、裝備提示框與系統訊息的文字大小。', 'Lettering in panels, tooltips and messages.')} value={s.textScale} min={0.9} max={1.6} step={0.05} onChange={(v) => set({ textScale: v })} />
            <Choice label={t('字體風格', 'Lettering')} hint={t('清晰易讀字體專為提升辨識度設計。', 'Atkinson Hyperlegible is drawn to be easy to tell apart at a glance.')} value={s.font} options={[['hand', t('手繪墨跡字體', 'Hand-lettered')], ['legible', t('清晰易讀字體', 'Atkinson Hyperlegible')]]} onChange={(v) => set({ font: v })} />
            <Toggle label={t('高對比介面', 'High contrast interface')} hint={t('以純白底板搭配高對比黑字顯示介面。', 'Plain white plates and black lettering.')} value={s.highContrast} onChange={(v) => set({ highContrast: v })} />
            <Choice label={t('色覺輔助模式', 'Colour vision')} hint={t('調整裝備稀有度與地面警告的配色，同時稀有度亦會以文字標示。', 'Changes the colours of rarity and warnings. Rarity is always written out too.')} value={s.colorVision} options={[['none', t('標準色彩', 'Typical')], ['protanopia', t('紅色盲', 'Protanopia')], ['deuteranopia', t('綠色盲', 'Deuteranopia')], ['tritanopia', t('藍色盲', 'Tritanopia')]]} onChange={(v) => set({ colorVision: v })} />
            <div class="rarity-key">{Object.entries(RARITY_COLORS[s.colorVision]).map(([r, c]) => <span style={{ color: c }}>{trRarity(r as Rarity)}</span>)}</div>
            <Choice label={t('地面危險預警顏色', 'Colour of warnings on the ground')} value={s.dangerColor} options={[['mustard', t('芥末黃', 'Mustard')], ['magenta', t('洋紅色', 'Magenta')], ['white', t('純白色', 'White')]]} onChange={(v) => set({ dangerColor: v })} />
            <Slider label={t('介面不透明度', 'Interface opacity')} value={s.hudOpacity} min={0.5} max={1} step={0.05} onChange={(v) => set({ hudOpacity: v })} />
            <h3>{t('動態與閃爍', 'Motion and flashing')}</h3>
            <Choice label={t('減少動態效果', 'Reduce motion')} hint={t('預設跟隨裝置系統的減少動態設定。', 'Follows your device unless you choose.')} value={s.reducedMotion} options={[['system', t('跟隨系統', 'As my device')], ['on', t('開啟', 'On')], ['off', t('關閉', 'Off')]]} onChange={(v) => set({ reducedMotion: v })} />
            <Slider label={t('畫面震動強度', 'Screen shake')} value={s.screenShake} min={0} max={1} step={0.05} onChange={(v) => set({ screenShake: v })} />
            <Toggle label={t('命中停頓感（Hit-Stop）', 'Hold the world when a blow lands')} hint={t('重擊命中時極短暫定格數百分之一秒以增強打擊感。', 'A hit-stop of a few hundredths of a second.')} value={s.hitStop} onChange={(v) => set({ hitStop: v })} />
            <Toggle label={t('怪物受擊閃白', 'Flash creatures when hit')} value={s.flashes} onChange={(v) => set({ flashes: v })} />
            <Toggle label={t('固定鉛筆筆觸線條', 'Steady pencil lines')} hint={t('預設如手繪動畫般每秒重繪六次筆觸；開啟後線條將保持靜止。', 'The hatching is normally laid afresh six times a second, like a hand-drawn film. This holds it still.')} value={s.steadyLines} onChange={(v) => set({ steadyLines: v })} />
            <Toggle label={t('流暢角色幀率', 'Smooth figures')} hint={t('預設如手繪動畫般每秒 12 幀；開啟後角色每幀流暢補間。', 'Figures are normally drawn twelve times a second, like hand animation. This draws them every frame.')} value={s.smoothFigures} onChange={(v) => set({ smoothFigures: v })} />
            <h3>{t('聽覺輔助', 'Hearing')}</h3>
            <Toggle label={t('音效文字字幕', 'Captions for sounds')} hint={t('重要音效與方位會以文字顯示在左下角訊息列。', 'Important sounds are written in the message log, with where they come from.')} value={s.captions} onChange={(v) => set({ captions: v })} />
            <Toggle label={t('畫面外攻擊方向箭頭', 'Arrows for blows from off screen')} value={s.threatIndicators} onChange={(v) => set({ threatIndicators: v })} />
            <Toggle label={t('單聲道輸出', 'Mono sound')} value={s.monoAudio} onChange={(v) => set({ monoAudio: v })} />
            <h3>{t('節奏與時間', 'Timing')}</h3>
            <Slider label={t('遊戲整體速度', 'Game speed')} hint={t('放慢包含戰鬥在內的所有遊戲節奏。', 'Slows everything down, the fights included.')} value={s.gameSpeed} min={0.5} max={1} step={0.05} onChange={(v) => set({ gameSpeed: v })} />
            <Slider label={t('延長敵人招式預警時間', 'Longer warnings')} hint={t('拉長怪物蓄力施放重擊前的反應時間。', 'How long creatures wind up before a blow lands.')} value={s.telegraphScale} min={1} max={1.8} step={0.05} onChange={(v) => set({ telegraphScale: v })} fmt={(v) => `×${v.toFixed(2)}`} />
            <Slider label={t('橫幅提示停留時間', 'Messages stay up')} value={s.toastSeconds} min={1} max={3} step={0.25} onChange={(v) => set({ toastSeconds: v })} fmt={(v) => `×${v.toFixed(2)}`} />
          </>}
          {tab === 'audio' && <>
            <Slider label={t('主音量', 'Everything')} value={s.volMaster} min={0} max={1} step={0.05} onChange={(v) => set({ volMaster: v })} />
            <Slider label={t('背景音樂', 'Music')} value={s.volMusic} min={0} max={1} step={0.05} onChange={(v) => set({ volMusic: v })} />
            <Slider label={t('戰鬥與技能音效', 'Effects')} value={s.volSfx} min={0} max={1} step={0.05} onChange={(v) => set({ volSfx: v })} />
            <Slider label={t('環境聲景', 'Ambience')} hint={t('微風、水流、鳥鳴與蟲聲。', 'Wind, water, birds and crickets.')} value={s.volAmbience} min={0} max={1} step={0.05} onChange={(v) => set({ volAmbience: v })} />
            <Slider label={t('介面互動音效', 'Interface')} value={s.volUi} min={0} max={1} step={0.05} onChange={(v) => set({ volUi: v })} />
            <Toggle label={t('切換至背景分頁時靜音', 'Silent when the game is hidden')} value={s.muteUnfocused} onChange={(v) => set({ muteUnfocused: v })} />
          </>}
          {tab === 'controls' && <Controls />}
          {tab === 'graphics' && <>
            <Choice label={t('手繪渲染品質', 'Drawing quality')} hint={t('自動模式會依裝置效能動態維持流暢畫質。', 'Auto draws as finely as your machine keeps a smooth frame.')} value={s.quality} options={[['auto', t('自動', 'Auto')], ['high', t('高畫質', 'High')], ['low', t('流暢省電', 'Light')]]} onChange={(v) => set({ quality: v })} />
            <Choice label={t('幀率上限（FPS）', 'Frame rate limit')} value={s.fpsCap} options={[[0, t('無上限', 'None')], [60, '60'], [30, '30']]} onChange={(v) => set({ fpsCap: v })} />
            <Toggle label={t('顯示即時幀率（FPS）', 'Show frame rate')} value={s.showFps} onChange={(v) => set({ showFps: v })} />
          </>}
          {tab === 'data' && <SaveData store={props.store} account={props.account} />}
        </div>
      </div>
      <footer class="settings-footer">
        <button type="button" class="btn primary" onClick={close}>
          {t('✓ 完成並返回', '✓ Done & Back')}
        </button>
      </footer>
    </section>
  );
}

function Controls() {
  lang.value;
  const s = settings.value!;
  const g = getGame();
  const [wait, setWait] = useState<string | null>(null);
  const rebind = (action: ActionId, which: 0 | 1 | 'pad') => {
    setWait(`${action}:${which}`);
    g.input.captureNext((code, device) => {
      setWait(null);
      if (code === 'Escape') return;
      const keys = { ...s.keys }, pad = { ...s.pad };
      if (which === 'pad') {
        if (device !== 'pad') { log(t('請按下手把上的按鍵。', 'Press a button on the gamepad.')); return; }
        for (const id of ACTION_IDS) if (pad[id] === code && id !== action && ACTIONS[id].group !== 'Interface') pad[id] = null;
        pad[action] = code as PadButton;
      } else {
        if (device !== 'key') { log(t('請按下鍵盤或滑鼠按鍵。', 'Press a key or a mouse button.')); return; }
        if (code.startsWith('Mouse') && !('mouse' in ACTIONS[action])) { log(t('此動作僅支援鍵盤按鍵。', 'That action needs a key.')); return; }
        for (const id of ACTION_IDS) {
          const b = keys[id];
          if (id !== action && (b[0] === code || b[1] === code)) {
            keys[id] = [b[0] === code ? null : b[0], b[1] === code ? null : b[1]];
            toast(
              t('已替換按鍵', 'Moved'),
              t(`${displayKey(code)} 不再綁定於「${actionLabel(id)}」。`, `${keyName(code)} no longer does “${ACTIONS[id].label}”.`),
            );
          }
        }
        const cur = keys[action];
        keys[action] = which === 0 ? [code, cur[1]] : [cur[0], code];
      }
      updateSettings({ keys, pad });
    });
  };
  const groups = ['Movement', 'Combat', 'Camera', 'Interface'] as const;
  return (
    <>
      <p class="dim">{t('點擊下方格子後，按下要綁定的鍵盤、滑鼠或手把按鍵；按 Esc 可取消修改。', 'Choose a box, then press the key, mouse button or pad button for it. Esc leaves it as it was.')}</p>
      {groups.map((grp) => (
        <div class="bindings">
          <h3>{lang.value === 'zh' ? GROUP_ZH[grp] : grp}</h3>
          {ACTION_IDS.filter((id) => ACTIONS[id].group === grp).map((id) => (
            <div class="binding">
              <span>{actionLabel(id)}</span>
              {([0, 1] as const).map((w) => (
                <button
                  type="button"
                  class={`key ${wait === `${id}:${w}` ? 'wait' : ''}`}
                  onClick={() => rebind(id, w)}
                  aria-label={t(`${actionLabel(id)}，第 ${w + 1} 組按鍵：${displayKey(s.keys[id][w]) || '無'}`, `${ACTIONS[id].label}, ${w ? 'second' : 'first'} key: ${keyName(s.keys[id][w]) || 'none'}`)}
                >
                  {wait === `${id}:${w}` ? t('請按鍵…', 'Press…') : displayKey(s.keys[id][w]) || '—'}
                </button>
              ))}
              <button
                type="button"
                class={`key pad ${wait === `${id}:pad` ? 'wait' : ''}`}
                onClick={() => rebind(id, 'pad')}
                aria-label={t(`${actionLabel(id)}，手把按鍵：${padName(s.pad[id]) || '無'}`, `${ACTIONS[id].label}, gamepad: ${padName(s.pad[id]) || 'none'}`)}
              >
                {wait === `${id}:pad` ? t('請按鍵…', 'Press…') : padName(s.pad[id]) || '—'}
              </button>
            </div>
          ))}
        </div>
      ))}
      <div class="row"><button type="button" class="btn" onClick={() => updateSettings({ keys: DEFAULT_KEYS, pad: DEFAULT_PAD })}>{t('恢復所有預設按鍵', 'Put every control back')}</button></div>
      <h3>{t('視角與手把', 'Camera')}</h3>
      <Choice label={t('視角角度', 'Camera angle')} value={s.cameraAngle} options={[['high', t('高角度', 'High')], ['mid', t('中角度', 'Medium')], ['low', t('低角度', 'Low')]]} onChange={(v) => updateSettings({ cameraAngle: v })} />
      <Choice label={t('視角視距', 'Camera distance')} value={s.cameraDistance} options={[['far', t('遠視距', 'Far')], ['mid', t('中視距', 'Medium')], ['near', t('近視距', 'Near')]]} onChange={(v) => updateSettings({ cameraDistance: v })} />
      <Slider label={t('鏡頭旋轉靈敏度', 'Turning speed')} value={s.camSensitivity} min={0.3} max={2.5} step={0.05} onChange={(v) => updateSettings({ camSensitivity: v })} fmt={(v) => `×${v.toFixed(2)}`} />
      <Toggle label={t('反轉水平視角旋轉', 'Turn the other way')} value={s.invertCamX} onChange={(v) => updateSettings({ invertCamX: v })} />
      <Toggle label={t('反轉垂直視角俯仰', 'Tilt the other way')} value={s.invertCamY} onChange={(v) => updateSettings({ invertCamY: v })} />
      <Toggle label={t('手把震動回饋', 'Gamepad rumble')} value={s.vibration} onChange={(v) => updateSettings({ vibration: v })} />
    </>
  );
}

function SaveData({ store, account }: { store?: SaveStore; account?: Account }) {
  lang.value;
  if (!store || !account) return <p class="dim">{t('存檔匯出與匯入請於標題畫面中管理。', 'Saves can be managed from the title screen.')}</p>;
  const download = () => {
    const blob = new Blob([store.exportAll(account)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pencil-forest-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const upload = (e: Event) => {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    file.text().then((text) => {
      confirmThen(
        t('確定覆蓋目前存檔？', 'Replace your saves?'),
        t('目前所有角色與共享倉庫資料都將被此檔案內容取代。', 'Every hero and the stash here will be replaced by the ones in the file.'),
        t('覆蓋存檔', 'Replace'),
        () => {
          if (store.importAll(text)) {
            toast(t('存檔已匯入', 'Saves loaded'), t('正在重新載入…', 'Reloading…'));
            setTimeout(() => location.reload(), 900);
          } else {
            log(t('此檔案並非有效的鉛筆森林存檔。', 'That file is not a valid Pencil Forest save.'));
          }
        },
        true,
      );
    });
  };
  return (
    <>
      <p>{t('你的所有角色與共享倉庫都儲存在目前瀏覽器中。你可以隨時匯出備份，或將進度轉移到其他瀏覽器與裝置。', 'Your heroes and stash are kept in this browser. Keep a copy, or move them to another browser or device.')}</p>
      <div class="pair">
        <button type="button" class="btn" onClick={download}>{t('匯出存檔備份（JSON）', 'Save a copy to a file')}</button>
        <label class="btn file">{t('從檔案匯入存檔', 'Load from a file')}<input type="file" accept="application/json,.json" onChange={upload} /></label>
      </div>
      {store.failed && <p class="bad">{t('目前瀏覽器拒絕寫入存檔（可能是無痕模式或儲存空間已滿），建議先匯出存檔檔案備份。', 'This browser is refusing to save (a private window, or storage is full). Keep a copy in a file.')}</p>}
    </>
  );
}
