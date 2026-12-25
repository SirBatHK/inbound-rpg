import { useState } from 'preact/hooks';
import { ui, getGame, closePanel, log } from './store';
import { Icon, confirmThen } from './components';
import { skillIcon, glyph } from './icons';
import { bindingLabel } from './hud';
import { CLUSTERS, SKILL_MAX_RANK, type SkillDef } from '../game/content/skills';
import { buildTree, canAllocate, canRefund, clusterOpen, clusterReq, lockedNodes, pointsAbove, pointsEarned, pointsSpent, rankOf, type TreeNode } from '../game/rules/tree';
import { CLASS_LIST, CLASSES, skillDef } from '../game/content/classes';
import { BAR_SIZE } from '../game/state/character';
import type { ActionId } from '../engine/bindings';
import type { ClassId } from '../game/types';
import { LABELS, lang, t, trCluster, trElement } from '../i18n';

const SLOT_ACTIONS: ActionId[] = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6'];
const PCT_KEYS = new Set(['stunChance', 'sunderChance', 'potency', 'pct', 'healPct', 'barrierPct', 'chill', 'slow', 'burn', 'bleed', 'poison', 'explodeCoef', 'zoneCoef', 'novaCoef', 'echo', 'crit', 'vulnChance', 'hasteSelf', 'falloff', 'implodeCoef', 'frenzyPot', 'tauntPotency']);
const SEC_KEYS = new Set(['duration', 'cooldown', 'stun', 'freeze', 'delay', 'vuln', 'sunderDur', 'burnDur', 'bleedDur', 'poisonDur', 'zoneDur', 'arm', 'barrierDur', 'slowDur', 'frenzyDur', 'taunt', 'tauntHit']);

export function skillText(def: SkillDef, params: Record<string, number> | null): string {
  const P = params ?? def.params;
  const tpl = lang.value === 'zh' ? (def.descZh ?? def.desc) : def.desc;
  return tpl.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = P[k];
    if (v === undefined) return '?';
    if (k.startsWith('coef')) return `${Math.round(v * 100)}%`;
    if (PCT_KEYS.has(k)) return `${Math.round(v * 100)}%`;
    if (SEC_KEYS.has(k)) return `${+v.toFixed(1)}`;
    return `${+v.toFixed(1)}`;
  });
}

const nodeName = (n: TreeNode) => (lang.value === 'zh' ? (n.nameZh ?? n.name) : n.name);
const nodeDesc = (n: TreeNode) => (lang.value === 'zh' ? (n.descZh ?? n.desc) : n.desc);
const clsLabel = (id: ClassId) => (lang.value === 'zh' ? (CLASSES[id].nameZh ?? CLASSES[id].name) : CLASSES[id].name);

export function SkillTree() {
  ui.rev.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char, primaryCls = p.build.cls;
  const [viewClass, setViewClass] = useState<ClassId>(primaryCls.id);
  const activeCls = CLASSES[viewClass] ?? primaryCls;
  const isSub = activeCls.id !== primaryCls.id;
  const tree = buildTree(activeCls);
  const primaryTree = buildTree(primaryCls);
  const a = c.tree;
  const spent = pointsSpent(a), earned = pointsEarned(c.level, c.bonusPoints), left = earned - spent;
  const defaultSel = activeCls.start[0] ?? activeCls.skills[0].id;
  const [sel, setSel] = useState<string>(c.bar[0] ?? defaultSel);
  const node = tree.nodes.get(sel) ?? tree.nodes.get(defaultSel)!;
  const locked = isSub ? [] : lockedNodes(primaryTree, a);

  const switchTab = (cid: ClassId) => {
    setViewClass(cid);
    const firstSkill = CLASSES[cid].skills[0]?.id;
    if (firstSkill) setSel(firstSkill);
  };

  const changed = () => { p.dirty = true; g.playerSystem.recompile(true); g.bus.emit('tree:changed'); };
  const learn = (id: string) => {
    const v = canAllocate(tree, a, id, left, isSub);
    if (!v.ok) { log(v.reason!); g.bus.emit('deny'); return; }
    a[id] = rankOf(a, id) + 1;
    const n = tree.nodes.get(id)!;
    if (n.kind === 'skill' && a[id] === 1 && !c.bar.includes(id)) {
      const free = c.bar.indexOf(null);
      if (free >= 0) c.bar[free] = id;
    }
    g.bus.emit('ui:click');
    changed();
  };
  const refund = (id: string) => {
    const v = canRefund(tree, a, id, locked, isSub);
    if (!v.ok) { log(v.reason!); g.bus.emit('deny'); return; }
    a[id] = rankOf(a, id) - 1;
    if (a[id] <= 0) { delete a[id]; c.bar = c.bar.map((s) => (s === id ? null : s)); }
    changed();
  };
  const resetAll = () => {
    confirmThen(
      t('免費重設全部技能點？', 'Free reset all skill points?'),
      t('所有主職業與副職業技能點都會免費退還（保留起始技能），方便自由測試流派！', 'All Primary and Sub-Class points will be refunded for free (keeping starting skills).'),
      LABELS.refundAll(),
      () => {
        for (const k of Object.keys(a)) delete a[k];
        for (const id of primaryCls.start) a[id] = 1;
        c.bar = c.bar.map((s) => (s && (a[s] || p.build.skills.get(s)?.granted) ? s : null));
        primaryCls.start.forEach((id, i) => { if (!c.bar.includes(id) && i < BAR_SIZE && !c.bar[i]) c.bar[i] = id; });
        changed();
      },
    );
  };
  const assign = (slot: number, id: string) => {
    if (!rankOf(a, id) && !p.build.skills.has(id)) { log(t('請先學習該技能。', 'Learn the skill first.')); g.bus.emit('deny'); return; }
    const was = c.bar.indexOf(id);
    if (was >= 0) c.bar[was] = c.bar[slot];
    c.bar[slot] = id;
    changed();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') return;
    if (e.key === 'Backspace' || e.key === '-') { e.preventDefault(); refund(node.id); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); learn(node.id); }
    else if (/^[1-6]$/.test(e.key) && node.kind === 'skill') { e.preventDefault(); assign(+e.key - 1, node.id); }
  };

  const orderedClasses = [primaryCls, ...CLASS_LIST.filter((cl) => cl.id !== primaryCls.id)];
  const grantedSkills = [...p.build.skills.values()].filter((s) => s.granted);
  const resNm = lang.value === 'zh' ? (p.build.cls.resource.nameZh ?? p.build.cls.resource.name) : p.build.cls.resource.name;
  const [uniqueOpen, setUniqueOpen] = useState(false);

  return (
    <section class="overlay plate skilltree" role="dialog" aria-label={LABELS.skillTree()} onKeyDown={onKey}>
      <header>
        <h2>{LABELS.skillTree()}</h2>
        <div class="head-actions">
          <button type="button" class="btn small" onClick={resetAll}>{LABELS.refundAll()}</button>
          <button type="button" class="x" aria-label="Close" onClick={() => closePanel('skills')}>×</button>
        </div>
      </header>
      <div class="skill-points-bar" aria-live="polite">
        <span class={`sp-badge ${left > 0 ? 'has' : ''}`}>
          {left > 0
            ? t(`✨ 剩餘技能點：${left}`, `✨ Skill Points: ${left}`)
            : t('技能點：0', 'Skill Points: 0')}
        </span>
        <span class="sp-meta dim">
          {t(`已分配 ${spent} / 共 ${earned} 點`, `Spent ${spent} / ${earned}`)}
        </span>
        {grantedSkills.length > 0 && (
          <button
            type="button"
            class={`btn xs sp-unique-btn ${uniqueOpen ? 'primary' : ''}`}
            aria-expanded={uniqueOpen}
            onClick={() => setUniqueOpen((v) => !v)}
          >
            {t(`★ 獨特技 (${grantedSkills.length}) ${uniqueOpen ? '▲' : '▼'}`, `★ Unique (${grantedSkills.length}) ${uniqueOpen ? '▲' : '▼'}`)}
          </button>
        )}
      </div>
      <div class="class-tabs" role="tablist" aria-label="Class trees">
        {orderedClasses.map((cl) => {
          const isMain = cl.id === primaryCls.id;
          const subPts = [...buildTree(cl).nodes.keys()].reduce((acc, k) => acc + rankOf(a, k), 0);
          return (
            <button
              type="button" role="tab" aria-selected={viewClass === cl.id}
              class={`btn small tab-btn ${viewClass === cl.id ? 'primary' : ''}`}
              onClick={() => switchTab(cl.id)}
            >
              {isMain ? `★ ${clsLabel(cl.id)}` : clsLabel(cl.id)}
              {subPts > 0 ? ` (${subPts})` : ''}
            </button>
          );
        })}
      </div>
      <div class="tree-layout">
        <div class="branches">
          {isSub && <p class="dim small sub-banner">{LABELS.subClassHint()}</p>}
          {grantedSkills.length > 0 && uniqueOpen && (
            <section class="unique-skills-bar" aria-label={t('獨特裝備技能', 'Unique Gear Skills')}>
              <div class="label">{t('★ 獨特裝備賦予主動技（點擊按鈕直接配置至快捷列 1–6）', '★ Unique Gear Active Skills (click a slot to equip on hotbar)')}</div>
              <div class="unique-skills-grid">
                {grantedSkills.map((gs) => {
                  const nm = lang.value === 'zh' ? (gs.def.nameZh ?? gs.def.name) : gs.def.name;
                  return (
                    <div class="unique-skill-card" key={gs.def.id}>
                      <div class="usk-top">
                        <Icon svg={skillIcon(gs.def.icon, gs.def.element)} class="usk-ico" />
                        <div>
                          <strong>{nm}</strong>
                          <div class="dim small">
                            {trElement(gs.def.element)}
                            {gs.params.cooldown ? ` · ${t(`冷卻 ${gs.params.cooldown.toFixed(1)}s`, `CD ${gs.params.cooldown.toFixed(1)}s`)}` : ''}
                            {gs.params.cost ? ` · ${gs.params.cost} ${resNm}` : ''}
                          </div>
                        </div>
                      </div>
                      <p class="small">{skillText(gs.def, gs.params)}</p>
                      <div class="usk-slots">
                        {Array.from({ length: BAR_SIZE }, (_, i) => (
                          <button
                            type="button"
                            class={`btn small ${c.bar[i] === gs.def.id ? 'primary' : ''}`}
                            onClick={() => assign(i, gs.def.id)}
                          >
                            {bindingLabel(SLOT_ACTIONS[i])}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          {CLUSTERS.map((cl) => {
            const req = clusterReq(cl.id, isSub);
            if (isSub && req >= 999) return null;
            const open = clusterOpen(tree, a, cl.id, isSub);
            const ids = tree.byCluster.get(cl.id) ?? [];
            const skills = ids.filter((id) => tree.nodes.get(id)!.kind === 'skill');
            const passives = ids.filter((id) => ['passive', 'key'].includes(tree.nodes.get(id)!.kind));
            if (!skills.length && !passives.length) return null;
            const needMore = Math.max(0, req - pointsAbove(tree, a, cl.id, isSub));
            return (
              <section class={`branch ${open ? 'open' : 'shut'}`} aria-label={trCluster(cl.id)}>
                <h3>
                  {trCluster(cl.id)}
                  {!open && <small> · {t(`需再投入 ${needMore} 點解鎖`, `${needMore} more points to open`)}</small>}
                </h3>
                <div class="nodes">
                  {skills.map((id) => (
                    <div class="skill-group">
                      <NodeButton node={tree.nodes.get(id)!} tree={tree} isSub={isSub} sel={node.id} onSel={setSel} onLearn={learn} big />
                      <div class="subs">
                        <NodeButton node={tree.nodes.get(`${id}+`)!} tree={tree} isSub={isSub} sel={node.id} onSel={setSel} onLearn={learn} />
                        <NodeButton node={tree.nodes.get(`${id}:a`)!} tree={tree} isSub={isSub} sel={node.id} onSel={setSel} onLearn={learn} />
                        <NodeButton node={tree.nodes.get(`${id}:b`)!} tree={tree} isSub={isSub} sel={node.id} onSel={setSel} onLearn={learn} />
                      </div>
                    </div>
                  ))}
                  {passives.map((id) => <NodeButton node={tree.nodes.get(id)!} tree={tree} isSub={isSub} sel={node.id} onSel={setSel} onLearn={learn} />)}
                </div>
              </section>
            );
          })}
        </div>
        <aside class="detail" aria-live="polite">
          <NodeDetail node={node} tree={tree} isSub={isSub} onLearn={learn} onRefund={refund} onAssign={assign} left={left} />
        </aside>
      </div>
    </section>
  );
}

function NodeButton({ node, tree, isSub, sel, onSel, onLearn, big = false }: {
  node: TreeNode; tree: ReturnType<typeof buildTree>; isSub: boolean; sel: string; onSel: (id: string) => void; onLearn: (id: string) => void; big?: boolean;
}) {
  ui.rev.value;
  lang.value;
  const g = getGame(), c = g.player.char;
  const r = rankOf(c.tree, node.id);
  const can = canAllocate(tree, c.tree, node.id, pointsEarned(c.level, c.bonusPoints) - pointsSpent(c.tree), isSub).ok;
  const def = node.skill ? skillDef(node.skill) : null;
  const icon = def ? skillIcon(def.icon, def.element) : glyph(node.icon, node.kind === 'key' ? '#d64634' : '#e2bc82');
  const kind = node.kind === 'enhance' ? '+' : node.kind === 'upgrade' ? (node.id.endsWith(':a') ? 'A' : 'B') : '';
  const unlimited = !Number.isFinite(node.max);
  const rankLabel = unlimited ? `Lv.${r}` : `${r}/${node.max}`;
  return (
    <button
      type="button"
      class={`node k-${node.kind} ${big ? 'big' : ''} ${r > 0 ? 'has' : ''} ${can ? 'can' : ''} ${sel === node.id ? 'sel' : ''}`}
      aria-label={`${nodeName(node)} (${rankLabel})`}
      aria-pressed={sel === node.id}
      onClick={() => { if (sel === node.id && can) onLearn(node.id); else onSel(node.id); }}
      onDblClick={() => onLearn(node.id)}
      onFocus={() => onSel(node.id)}
    >
      <Icon svg={icon} />
      {kind && <span class="tag">{kind}</span>}
      {(unlimited || node.max > 1) && <span class="rank">{rankLabel}</span>}
    </button>
  );
}

function NodeDetail({ node, tree, isSub, onLearn, onRefund, onAssign, left }: {
  node: TreeNode; tree: ReturnType<typeof buildTree>; isSub: boolean; onLearn: (id: string) => void; onRefund: (id: string) => void; onAssign: (slot: number, id: string) => void; left: number;
}) {
  ui.rev.value;
  lang.value;
  const g = getGame(), p = g.player, c = p.char;
  const r = rankOf(c.tree, node.id);
  const def = node.skill ? skillDef(node.skill) : null;
  const state = node.skill ? p.build.skills.get(node.skill) : null;
  const can = canAllocate(tree, c.tree, node.id, left, isSub);
  const back = canRefund(tree, c.tree, node.id, isSub ? [] : lockedNodes(tree, c.tree), isSub);
  const resNm = lang.value === 'zh' ? (p.build.cls.resource.nameZh ?? p.build.cls.resource.name) : p.build.cls.resource.name;
  const unlimited = !Number.isFinite(node.max);
  return (
    <div class="node-detail">
      <div class="node-detail-head">
        <div>
          <h3>{nodeName(node)}</h3>
          <div class="dim small">
            {node.kind === 'skill' && def
              ? `${trCluster(def.category)} · ${trElement(def.element)}`
              : node.kind === 'enhance' ? t('技能強化', 'Enhancement')
                : node.kind === 'upgrade' ? t('分支升級（二選一）', 'Upgrade (choose 1 of 2)')
                  : node.kind === 'key' ? t('終極核心被動（二選一）', 'Key passive (choose 1)')
                    : t('被動天賦', 'Passive')}
            {unlimited ? t(` · Lv.${r}（無上限）`, ` · Lv.${r} (Uncapped)`) : node.max > 1 ? ` · ${r}/${node.max}` : r ? t(' · 已習得', ' · learned') : ''}
          </div>
        </div>
      </div>
      <div class="pair">
        <button type="button" class="btn small primary" disabled={!can.ok} onClick={() => onLearn(node.id)}>{r ? LABELS.addPoint() : LABELS.learn()}</button>
        <button type="button" class="btn small" disabled={!back.ok} onClick={() => onRefund(node.id)}>{LABELS.refund()}</button>
      </div>
      {!can.ok && <p class="dim small">{can.reason}</p>}
      {def && node.kind === 'skill' ? <>
        <p>{skillText(def, state?.params ?? null)}</p>
        <div class="sheet small">
          {state?.params.cost || def.params.cost ? <div><span>{t('消耗', 'Costs')}</span>{state?.params.cost ?? def.params.cost} {resNm}</div> : null}
          {(state ? g.skills.goldCostOf(state) : def.params.goldCost) ? <div><span>{t('金幣花費', 'Gold Cost')}</span>💰 {state ? g.skills.goldCostOf(state) : def.params.goldCost}</div> : null}
          {state?.params.generate || def.params.generate ? <div><span>{t('回復', 'Generates')}</span>{state?.params.generate ?? def.params.generate} {resNm}</div> : null}
          {(state?.params.goldGain ?? def.params.goldGain) ? <div><span>{t('獲得金幣', 'Gold Gain')}</span>💰 +{state?.params.goldGain ?? def.params.goldGain}</div> : null}
          {(state?.params.cooldown ?? def.params.cooldown) ? <div><span>{t('冷卻', 'Cooldown')}</span>{(state?.params.cooldown ?? def.params.cooldown).toFixed(1)}s</div> : null}
          {state && state.rank > r ? <div><span>{t('有效等級', 'Rank')}</span>{state.rank} (+{state.rank - r})</div> : null}
        </div>
        {r < SKILL_MAX_RANK && <p class="dim small">{t('每提升 1 級：傷害／效果係數 +10%（等級無上限）。', 'Each rank: +10% damage / scaling (uncapped).')}</p>}
      </> : <p>{nodeDesc(node)}</p>}
      {node.kind === 'skill' && r > 0 && <>
        <div class="label">{LABELS.putOnBar()}</div>
        <div class="bar-slots">
          {Array.from({ length: BAR_SIZE }, (_, i) => {
            const id = c.bar[i], d = id ? skillDef(id) : null;
            const dName = d ? (lang.value === 'zh' ? (d.nameZh ?? d.name) : d.name) : '—';
            return (
              <button type="button" class={`btn slotpick ${id === node.id ? 'on' : ''}`} aria-label={`Slot ${i + 1}: ${dName}`} onClick={() => onAssign(i, node.id)}>
                <b>{bindingLabel(SLOT_ACTIONS[i])}</b><span>{dName}</span>
              </button>
            );
          })}
        </div>
      </>}
    </div>
  );
}
