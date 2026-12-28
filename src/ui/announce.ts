import type { Game } from '../game/game';
import { log, toast } from './store';
import { RARITY_COLORS } from '../settings/settings';
import { formatClearTime } from '../game/rules/tower';
import { t } from '../i18n';
import { trBoonDesc, trBoonName, trGlint, trSiteName } from '../i18n/content';

const SITE_WORDS: Record<string, [string, string]> = {
  town: ['安全的城鎮與避風港（商人、煉金師、鐵匠、賞金官、倉庫管理員）', 'A safe hearth with merchant, alchemist, smith, warden and stash'],
  market: ['安全城鎮（商人、煉金師、鐵匠、賞金官、倉庫管理員）', 'A safe town with merchant, alchemist, smith, warden and stash'],
  shrine: ['此處矗立著一座傳送石', 'A waystone rests here'],
  camp: ['營火旁有商人正在交易', 'A merchant trades by the fire'],
  ruin: ['古老而危險的存在盤踞於此', 'Something old lives here'],
  farm: ['寧靜的田野與農舍', 'Fields and quiet'],
  dungeon: ['通往幽暗地底的入口', 'A way down into the dark'],
};

export function announce(g: Game): void {
  const bus = g.bus;
  bus.on('log', (d) => (d.big ? toast(t('賞金任務完成', 'Bounty complete'), t('請回城找賞金官領取獎勵。', 'Return to any warden for your pay.')) : log(d.text)));
  bus.on('pickup', (d) => {
    if (d.item === 'gold' || d.item === 'potion') return;
    const color = d.rarity ? RARITY_COLORS[g.settings.colorVision][d.rarity] : '';
    log(t(
      `拾獲 <em${color ? ` style="color:${color}"` : ''}>${d.name ?? d.item}</em>`,
      `Picked up <em${color ? ` style="color:${color}"` : ''}>${d.name ?? d.item}</em>`,
    ));
  });
  bus.on('levelup', (d) => toast(t(`升至 Lv.${d.level}！`, `Level ${d.level}`), t('獲得技能點與 3 點自由屬性點！', 'A skill point and 3 stat points to spend.'), 3.6));
  bus.on('site:enter', (s) => {
    const pair = SITE_WORDS[s.kind];
    toast(trSiteName(s.name), pair ? t(pair[0], pair[1]) : '');
  });
  bus.on('attune', (d) => log(t(
    `已與 <em>${trSiteName(d.name)}</em> 傳送石共鳴，並自動補滿藥水。`,
    `Attuned to <em>${d.name}</em>. You will return here, and its waystone refills your tonics.`,
  )));
  bus.on('fallen', (d) => toast(
    t('你倒下了', 'You were overcome'),
    d.lost
      ? t(`${d.lost} 金幣遺落在倒下處，再次倒下前可回去拾回。`, `${d.lost} glint lies where you fell. Go back for it before you fall again.`)
      : t(`正在返回 ${trSiteName(g.player.char.journey.waystone.name)}…`, `Returning to ${g.player.char.journey.waystone.name}…`),
    4,
  ));
  bus.on('recovered', (d) => log(t(`已拾回遺失的 <em>${d.n} 金幣</em>。`, `You have your <em>${d.n} glint</em> back.`)));
  bus.on('nightfall', () => toast(t('夜幕降臨', 'Night falls'), t('夜晚荒野的怪物更加兇猛，但掉寶也更豐厚。', 'The wilds grow bolder after dark, and richer.'), 4));
  bus.on('daybreak', () => log(t('天色微亮，荒野恢復平靜。', 'Day breaks. The wilds settle.')));
  bus.on('trade', (d) => { if (d.total) log(t(`售出獲得 <em>${trGlint(d.total)}</em>。`, `Sold for <em>${d.total} glint</em>.`)); });
  bus.on('bounty:claimed', (b) => toast(t('賞金已領取', 'Bounty paid'), t(`+${b.xp} 經驗 · +${b.glint} 金幣`, `+${b.xp} xp · +${b.glint} glint`)));
  bus.on('monster:died', (m) => { if (m.elite) log(t(`你擊敗了 <em>${m.name}</em>！`, `You felled <em>${m.name}</em>.`)); });
  bus.on('boon', (d) => toast(trBoonName(d.id, d.name), t(`${trBoonDesc(d.id, d.desc)} 石碑賜予你數分鐘的祝福。`, `${d.desc} The stones lend it for a few minutes.`), 3.6));
  bus.on('travel:arrive', (d) => log(t(`已傳送至 <em>${trSiteName(d.name)}</em>。`, `Travelled to <em>${d.name}</em>.`)));
  bus.on('zone:enter', (d) => {
    if (d.zone.kind === 'dungeon') {
      const tw = g.zones.tower;
      if (tw) {
        toast(
          t(`🗼 無盡高塔 · 地獄 Lv.${tw.hellLevel}`, `🗼 Endless Spire · Hell Lv.${tw.hellLevel}`),
          t('擊殺怪物與精英累積高塔經驗至 100%，召喚高塔層主！', 'Slay monsters & elites to hit 100% Tower XP and summon the Spire Guardian!'),
          4,
        );
      } else {
        toast(trSiteName(d.name), t('地城頭目正在最深處等待挑戰。', 'A dungeon boss waits in the deepest hall.'), 3.6);
      }
    }
  });
  bus.on('boss:spawn', (m) => {
    const tw = g.zones.tower;
    if (tw) {
      toast(
        t('🔥 高塔層主降臨！', '🔥 Spire Guardian Appeared!'),
        t(`${m.name}（地獄 Lv.${tw.hellLevel + 10} 精英級）`, `${m.name} (Hell Lv.${tw.hellLevel + 10} Elite-tier)`),
        4.2,
      );
    }
  });
  bus.on('tower:cleared', (d) => toast(
    t(`🏆 高塔通關！地獄 Lv.${d.hellLevel}`, `🏆 Spire Cleared! Hell Lv.${d.hellLevel}`),
    t(`通關時間 ${formatClearTime(d.clearMs)}，紀錄已公開至高塔排行榜！`, `Clear time ${formatClearTime(d.clearMs)} posted to the leaderboard!`),
    5,
  ));
  bus.on('dungeon:cleared', (d) => toast(
    t('地城通關！', 'Dungeon cleared'),
    d.first
      ? t('地城寶箱已解鎖，你可以隨時離開地城。', 'The hoard is yours, and you may leave from anywhere here.')
      : t('再次通關地城！你可以隨時離開。', 'Cleared again. Leave from anywhere here.'),
    4,
  ));
  bus.on('found', (d) => {
    if (d.kind === 'cache') toast(trSiteName(d.name), t('某位冒險者遺留在石堆下的寶藏。', 'Left under a cairn by someone who never came back for it.'), 3.2);
    else if (d.kind === 'beacon') toast(trSiteName(d.name), d.shown ? t(`已在世界地圖標記周圍 ${d.shown} 處新地點。`, `${d.shown} places round about are marked on your map.`) : t('附近已沒有尚未發現的新地點。', 'Nothing new can be seen from here.'), 3.6);
    else if (d.kind === 'stones') log(t(`發現祝福石碑：<em>${trSiteName(d.name)}</em>。`, `Found <em>${d.name}</em>.`));
    else log(t(`發現新地點：<em>${trSiteName(d.name)}</em>（累計 ${d.count} 處）。`, `Found <em>${d.name}</em>. ${d.count} ${d.count === 1 ? 'place' : 'places'} so far.`));
  });
  bus.on('land', (d) => {
    if (d.all) toast(t('長途跋涉完成！', 'The Long Walk is done'), t('你已踏遍這片世界的每個角落，獲得最後 1 點獎勵技能點！', 'You have set foot in every country. The road teaches one last skill point.'), 5);
    else if (d.mark) toast(t(`已踏足 ${d.count} 個地區`, `${d.count} countries walked`), t('旅途見聞讓你獲得 1 點獎勵技能點！', 'The road teaches a skill point.'), 4);
    else log(t(`踏入新地區：<em>${d.name}</em>（${d.count} / ${d.total}）。`, `New country: <em>${d.name}</em>. ${d.count} of ${d.total} walked.`));
  });
}
