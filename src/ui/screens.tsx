import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, getGame, closePanel, openPanel, closeAll } from './store';
import { Choice, Icon, Painting, confirmThen } from './components';
import { skillIcon } from './icons';
import { classArt } from './art';
import { bindingLabel } from './hud';
import { CLASS_LIST, CLASSES, skillDef } from '../game/content/classes';
import { DIFFICULTY } from '../game/content/monsters';
import type { ClassId, Difficulty } from '../game/types';
import type { HeroSummary } from '../game/save/store';
import { HAIRS, TUNICS, type Look } from '../game/content/looks';
import { ATTR_NAME, DIFFICULTY_NAME, LABELS, lang, t } from '../i18n';
import { updateSettings } from '../settings/apply';
import { authPopupFallbackUrl, cloudAuthReady, cloudError, cloudSyncState, cloudUser, signInWithGoogle, signOutGoogle } from '../cloud/firebase';

const DEFAULT_LOOK: Record<ClassId, Look> = {
  swordsman: { tunic: 0, hair: 0 },
  elementalist: { tunic: 1, hair: 1 },
  cleric: { tunic: 3, hair: 3 },
  necromancer: { tunic: 5, hair: 2 },
  chef: { tunic: 0, hair: 4 },
  merchant: { tunic: 3, hair: 0 },
  starknight: { tunic: 1, hair: 4 },
};

const clsName = (id: ClassId) => lang.value === 'zh' ? (CLASSES[id].nameZh ?? CLASSES[id].name) : CLASSES[id].name;
const clsTag = (id: ClassId) => lang.value === 'zh' ? (CLASSES[id].taglineZh ?? CLASSES[id].tagline) : CLASSES[id].tagline;
const clsAbout = (id: ClassId) => lang.value === 'zh' ? (CLASSES[id].aboutZh ?? CLASSES[id].about) : CLASSES[id].about;
const resName = (id: ClassId) => lang.value === 'zh' ? (CLASSES[id].resource.nameZh ?? CLASSES[id].resource.name) : CLASSES[id].resource.name;

function LangToggle() {
  const cur = lang.value;
  return (
    <button type="button" class="btn small lang-btn" onClick={() => updateSettings({ language: cur === 'zh' ? 'en' : 'zh' })}>
      {cur === 'zh' ? 'EN / English' : '繁體中文'}
    </button>
  );
}

export function AccountBar({ session }: { session: Session }) {
  lang.value;
  const user = cloudUser.value;
  const ready = cloudAuthReady.value;
  const state = cloudSyncState.value;
  const fallback = authPopupFallbackUrl.value;
  const err = cloudError.value;
  if (!ready) return null;
  return (
    <div class="cloud-bar">
      {user ? (
        <div class="cloud-signed">
          <span class="cloud-who">
            <strong>{user.displayName || user.email?.split('@')[0] || t('冒險者', 'Hero')}</strong>
            <small class={`cloud-badge s-${state}`}>
              {state === 'syncing' ? t('☁️ 同步中…', '☁️ Syncing…')
                : state === 'error' ? t('⚠ 同步異常', '⚠ Sync error')
                  : t('☁️ 雲端已同步', '☁️ Cloud synced')}
            </small>
          </span>
          <div class="cloud-actions">
            <button type="button" class="btn small" onClick={() => session.syncCloud()}>{t('立即同步', 'Sync')}</button>
            <button type="button" class="btn small" onClick={() => signOutGoogle()}>{t('登出', 'Sign out')}</button>
          </div>
        </div>
      ) : (
        <div class="cloud-guest">
          <button type="button" class="btn small primary" onClick={() => signInWithGoogle()}>
            {t('G Google 登入（雲端存檔 ＋ 連線組隊）', 'G Sign in with Google (Cloud Save & Co-op)')}
          </button>
          {fallback && (
            <a class="btn small" href={fallback} target="_blank" rel="noopener noreferrer">
              {t('在新瀏覽器分頁開啟登入', 'Open in Browser to Sign In')}
            </a>
          )}
          {err && !fallback && <span class="bad small">{t(`登入失敗：${err}`, `Sign-in error: ${err}`)}</span>}
        </div>
      )}
    </div>
  );
}

export interface Session {
  heroes(): HeroSummary[];
  play(id: string): void;
  create(classId: ClassId, name: string, difficulty: Difficulty, look: Look): void;
  preview(classId: ClassId, look: Look): void;
  endPreview(): void;
  remove(id: string): void;
  quitToTitle(): void;
  syncCloud(): Promise<void>;
}

export function Title({ session }: { session: Session }) {
  ui.heroes.value;
  lang.value;
  const heroes = session.heroes();
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  const last = heroes[0];
  return (
    <div id="title">
      <div class="title-card">
        <div class="title-top"><LangToggle /></div>
        <h1>{LABELS.gameTitle()}</h1>
        <p class="tag">{LABELS.gameTag()}</p>
        <AccountBar session={session} />
        <div class="title-actions">
          {last ? <button ref={first} type="button" class="primary" onClick={() => session.play(last.id)}>{LABELS.continueBtn(last.name, last.level, clsName(last.classId))}</button>
            : <button ref={first} type="button" class="primary" onClick={() => (ui.screen.value = 'create')}>{LABELS.beginJourney()}</button>}
          {heroes.length > 0 && <button type="button" onClick={() => (ui.screen.value = 'heroes')}>{LABELS.chooseHero()}</button>}
          {heroes.length > 0 && <button type="button" onClick={() => (ui.screen.value = 'create')}>{LABELS.newHero()}</button>}
          <button type="button" onClick={() => openPanel('settings')}>{LABELS.settings()}</button>
        </div>
        <p class="keys">{getGame().touch
          ? t('點擊地面移動或戰鬥・左搖桿移動・拖曳畫面旋轉視角', 'Tap to move and fight · the stick walks · drag the picture to turn the view')
          : t('左鍵移動／攻擊・WASD 行走・Space 閃避・1–6 與右鍵施放技能・K 開副職技能樹・C 自由配點', 'Click to move & fight · WASD to walk · Space to evade · 1–6 & RMB for skills · K skill tree · C free stats')}</p>
      </div>
    </div>
  );
}

export function Heroes({ session }: { session: Session }) {
  ui.heroes.value;
  lang.value;
  const heroes = session.heroes();
  return (
    <div id="title">
      <section class="title-card heroes" role="dialog" aria-label={LABELS.chooseHero()}>
        <h2>{LABELS.yourHeroes()}</h2>
        <ul class="hero-list">
          {heroes.map((h) => {
            const dn = DIFFICULTY_NAME[h.difficulty];
            const baseDiff = dn ? t(dn[0], dn[1]) : (DIFFICULTY[h.difficulty as Difficulty]?.name ?? 'Normal');
            const diffTxt = h.difficulty === 'hell' ? `🔥 ${baseDiff} Lv.${Math.max(1, Math.floor(h.hellLevel || 1))}` : baseDiff;
            return (
              <li class="hero">
                <button type="button" class="hero-play" onClick={() => session.play(h.id)}>
                  <strong>{h.name}</strong><span>Lv.{h.level} {clsName(h.classId)} · {diffTxt} · {Math.floor(h.played / 3600)}h {Math.floor(h.played / 60) % 60}m</span>
                </button>
                <button type="button" class="btn danger small" aria-label={`Delete ${h.name}`} onClick={() => confirmThen(
                  t(`確定刪除「${h.name}」？`, `Delete ${h.name}?`),
                  t(`Lv.${h.level} ${h.name} 與其身上物品將會永久刪除（共享倉庫會保留）。`, `${h.name}, level ${h.level}, and everything carried will be deleted. The shared stash is kept.`),
                  LABELS.letGo(), () => session.remove(h.id), true,
                )}>{LABELS.letGo()}</button>
              </li>
            );
          })}
        </ul>
        <div class="pair">
          <button type="button" class="btn" onClick={() => (ui.screen.value = 'title')}>{LABELS.back()}</button>
          <button type="button" class="btn primary" onClick={() => (ui.screen.value = 'create')}>{LABELS.newHero()}</button>
        </div>
      </section>
    </div>
  );
}

export function Create({ session }: { session: Session }) {
  lang.value;
  const [cls, setCls] = useState<ClassId>('swordsman');
  const [look, setLook] = useState<Look>(DEFAULT_LOOK.swordsman);
  const [name, setName] = useState('');
  const [diff, setDiff] = useState<Difficulty>('normal');
  const c = CLASSES[cls];
  useEffect(() => { session.preview(cls, look); }, [cls, look.tunic, look.hair]);
  useEffect(() => () => session.endPreview(), []);
  const pick = (k: ClassId) => { setCls(k); setLook(DEFAULT_LOOK[k]); };
  const back = () => { ui.screen.value = session.heroes().length ? 'heroes' : 'title'; };
  const attrPair = ATTR_NAME[c.primary];
  const diffPair = DIFFICULTY_NAME[diff];
  return (
    <div id="title" class="side">
      <section class="title-card create" role="dialog" aria-label={LABELS.newHero()}>
        <div class="row"><h2>{LABELS.newHero()}</h2><LangToggle /></div>
        <div class="classes" role="radiogroup" aria-label="Class">
          {CLASS_LIST.map((k) => (
            <button type="button" role="radio" aria-checked={k.id === cls} class={`class-card ${k.id === cls ? 'on' : ''}`} onClick={() => pick(k.id)}>
              <Painting class="class-art" deps={k.id} paint={(px) => classArt(k.id, px)} />
              <strong>{clsName(k.id)}</strong><small>{clsTag(k.id)}</small>
              <span class="class-skills">{k.start.map((id) => { const d = skillDef(id)!; return <Icon svg={skillIcon(d.icon, d.element)} />; })}</span>
            </button>
          ))}
        </div>
        <p class="about">{clsAbout(cls)}</p>
        <div class="sheet">
          <div><span>{LABELS.primaryAttr()}</span>{attrPair ? t(attrPair[0], attrPair[1]) : c.primary}</div>
          <div><span>{LABELS.resourceLabel()}</span>{resName(cls)}</div>
          <div><span>{LABELS.weaponsLabel()}</span>{c.weapons.join(', ')}</div>
          <div><span>{LABELS.startsWith()}</span>{c.start.map((id) => { const d = skillDef(id)!; return lang.value === 'zh' ? (d.nameZh ?? d.name) : d.name; }).join(' · ')}</div>
        </div>
        <p class="dim small" style={{ margin: '0.25rem 0 0.5rem' }}>{t('提示：進入遊戲後可隨時按 K 跨修其他三個職業的副職技能，並按 C 自由分配屬性點！', 'Tip: Press K anytime in-game to cross-train skills from the other 3 classes, and C to spend free stat points!')}</p>
        <Swatches label={LABELS.clothColor()} list={TUNICS} value={look.tunic} onPick={(i) => setLook({ ...look, tunic: i })} />
        <Swatches label={LABELS.hairColor()} list={HAIRS} value={look.hair} onPick={(i) => setLook({ ...look, hair: i })} />
        <label class="name-field"><span>{LABELS.nameLabel()}</span><input type="text" maxLength={20} value={name} placeholder={clsName(cls)} onInput={(e) => setName((e.currentTarget as HTMLInputElement).value)} /></label>
        <Choice
          label={LABELS.difficulty()}
          hint={(diffPair ? t(diffPair[2], diffPair[3]) : DIFFICULTY[diff].desc) + t('（之後可在城鎮隨時更改，含夢魘與無上限地獄難度）', ' (Can be changed later in town, including Nightmare & uncapped Hell.)')}
          value={diff}
          options={Object.entries(DIFFICULTY).filter(([k]) => k !== 'nightmare' && k !== 'hell').map(([k, v]) => [k, DIFFICULTY_NAME[k] ? t(DIFFICULTY_NAME[k][0], DIFFICULTY_NAME[k][1]) : v.name]) as [Difficulty, string][]}
          onChange={setDiff}
        />
        <div class="pair">
          <button type="button" class="btn" onClick={back}>{LABELS.back()}</button>
          <button type="button" class="btn primary" onClick={() => session.create(cls, name || clsName(cls), diff, look)}>{LABELS.begin()}</button>
        </div>
      </section>
    </div>
  );
}

function Swatches({ label, list, value, onPick }: { label: string; list: { name: string; rgb: [number, number, number] }[]; value: number; onPick: (i: number) => void }) {
  return (
    <div class="swatches" role="radiogroup" aria-label={label}>
      <span>{label}</span>
      {list.map((p, i) => (
        <button type="button" role="radio" aria-checked={i === value} aria-label={p.name} title={p.name} class={`swatch ${i === value ? 'on' : ''}`}
          style={{ background: `rgb(${p.rgb.join(',')})` }} onClick={() => onPick(i)} />
      ))}
    </div>
  );
}

export function PauseMenu({ session }: { session: Session }) {
  lang.value;
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => { first.current?.focus(); }, []);
  return (
    <section class="overlay plate menu" role="dialog" aria-label={LABELS.menu()}>
      <div class="row"><h2>{LABELS.paused()}</h2><LangToggle /></div>
      <AccountBar session={session} />
      <button ref={first} type="button" class="btn primary" onClick={() => closeAll()}>{LABELS.resume()}</button>
      <button type="button" class="btn" onClick={() => openPanel('cooking')}>{t('🍳 隨身料理鍋', '🍳 Cooking Pot')}</button>
      <button type="button" class="btn" onClick={() => openPanel('tower')}>{t('🗼 無盡高塔與排行榜', '🗼 Endless Spire & Board')}</button>
      <button type="button" class="btn" onClick={() => openPanel('party')}>{t('👥 多人派對房間', '👥 Party Room')}</button>
      <button type="button" class="btn" onClick={() => openPanel('skills')}>{LABELS.skillTree()}</button>
      <button type="button" class="btn" onClick={() => openPanel('character')}>{LABELS.character()}</button>
      <button type="button" class="btn" onClick={() => openPanel('pet')}>{LABELS.pet()}</button>
      <button type="button" class="btn" onClick={() => openPanel('view')}>{t('🎥 視角設定', '🎥 View Settings')}</button>
      <button type="button" class="btn" onClick={() => openPanel('settings')}>{LABELS.settings()}</button>
      <button type="button" class="btn" onClick={() => openPanel('help')}>{LABELS.howToPlay()}</button>
      <button type="button" class="btn" onClick={() => { closeAll(); getGame().bus.emit('guide:restart'); }}>{LABELS.guideRestart()}</button>
      <button type="button" class="btn" onClick={() => session.quitToTitle()}>{LABELS.saveAndTitle()}</button>
    </section>
  );
}

export function Help() {
  lang.value;
  const g = getGame();
  const k = bindingLabel;
  const rows: [string, string][] = g.touch ? [
    [t('左搖桿', 'Stick'), t('控制角色移動。', 'Your left thumb walks.')],
    [t('點擊畫面', 'Tap'), t('點擊地面走路、點擊怪物攻擊或與 NPC 對話。', 'Tap to walk, attack, or talk to townsfolk.')],
    [t('大攻擊鍵', 'Big button'), t('施放第一招攻擊最近敵人、對話或進地城。', 'Uses your first skill on the nearest foe, talks, or uses a door.')],
    [t('技能圓鍵', 'Round buttons'), t('施放其他技能、喝藥水與閃避。', 'Your other skills, tonic and Evade.')],
    [t('拖曳／雙指', 'Drag / pinch'), t('旋轉視角與縮放鏡頭。', 'Turn, tilt and zoom the view.')],
  ] : [
    [t('左鍵點擊', 'Left click'), t(`移動；點擊敵人施放第一招（${k('slot1')}）。`, `Walk; click a creature to attack with skill 1 (${k('slot1')}).`)],
    [`${k('slot2')}, ${k('slot3')}–${k('slot6')}`, t('施放快捷列 2–6 號技能（包含召喚、補血、加攻與副職技）。', 'Cast skills in slots 2–6 (including summons, heals, buffs & sub-class skills).')],
    [k('evade'), t('翻滾閃避（短暫無敵），避開地上黃色警戒區。', 'Evade roll with brief invulnerability.')],
    [k('potion'), t('喝治療藥水，在傳送石可免費補滿。', 'Drink a tonic. Waystones refill them.')],
    ['W A S D', t('手動方向行走。', 'Walk manually.')],
    [t('右鍵拖曳 / Q E / 滾輪', 'Right drag / Q E / wheel'), t('旋轉、俯仰與縮放視角。', 'Turn, tilt and zoom the camera.')],
    [`${k('inventory')} · ${k('character')} · ${k('skills')} · ${k('pet')}`, t('開啟背包裝備、角色自由配點、主副職技能樹、寵物自動拾取與分解。', 'Inventory, character stats, skill tree, and pet auto-loot / auto-salvage.')],
    [`${k('map')} · ${k('journal')} · Esc`, t('世界地圖傳送、冒險日誌、主選單。', 'Map & waystones, journal, menu.')],
  ];
  return (
    <section class="overlay plate help" role="dialog" aria-label={LABELS.howToPlay()}>
      <header><h2>{LABELS.howToPlay()}</h2><div class="head-actions"><button type="button" class="x" aria-label="Close" onClick={() => closePanel('help')}>×</button></div></header>
      <div class="body">
        <div class="keys-list">{rows.map(([a, b]) => <><kbd>{a}</kbd><span>{b}</span></>)}</div>
        <p class="dim">{t('每次升級獲得 1 點技能點與 3 點自由屬性點！你可以按 K 在「主職業」與「副職跨修」之間自由混搭任何職業技能（例如劍士配骷髏召喚、死術法師配補師加攻），並隨時免費洗點！', 'Each level grants 1 skill point and 3 free attribute points! Press K to freely mix skills from your Primary Class and any Sub-Class (e.g., Spellblade + Skeletons, Necromancer + Cleric buffs), with free respec anytime!')}</p>
        <p class="dim">{t('地上的芥末黃色排線代表怪物即將出招的範圍，走開或按 Space 閃避即可無傷。離起始城鎮越遠怪物等級越高，路邊的地城門內藏有頭目與大量傳說戰利品！', 'Mustard hatching on the ground warns of an incoming monster attack—step out or Evade. The farther from town you explore, the higher the level and loot quality; dungeons hold Inkbound bosses and hoards.')}</p>
      </div>
    </section>
  );
}
