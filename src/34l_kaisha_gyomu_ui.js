'use strict';
/* =========================================================
 *  34l_kaisha_gyomu_ui.js : 会社経営モードの業務の画面（タブ「業務」・社長室の今月やること・タブの数字）
 *   仕組みは 34j_kaisha_gyomu.js、業務票は 34k_gyomu_ui.js
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_ops'), 0, ['k_gyo', '業務']);
{ const g = KS_TAB_GROUPS.find(x => x[0] === '現場'); if (g && !g[1].includes('k_gyo')) g[1].unshift('k_gyo'); }

const ksTabBadgeGy0 = ksTabBadge;
ksTabBadge = id => {
  if (id !== 'k_gyo') return ksTabBadgeGy0(id);
  if (!ksGyOn() || G.over) return '';
  ksGyEnsure();
  const n = ksGyPending().length;
  return n ? `<span class="badge">${n}</span>` : '';
};
const ksInboxGy0 = ksInbox;
ksInbox = () => {
  const out = ksInboxGy0();
  if (!ksGyOn() || G.over || G.closing) return out;
  ksGyEnsure();
  const pend = ksGyPending();
  if (pend.length) out.push({ ico: '業', t1: `今月の業務が${pend.length}件あります`, t2: `${pend.slice(0, 3).map(t => t.t).join('・')}${pend.length > 3 ? ' など' : ''}。月末までに判断しなければ、事業の責任者に任せたことになります`, act: btn('業務へ', 'tab', { tab: 'k_gyo' }, 'sm') });
  return out;
};

KS_SCREENS.k_gyo = () => {
  if (G.isSub) return '<h1 class="h1">業務</h1><div class="empty">業務は、親会社の画面で開きます。</div>';
  const g = ksGyEnsure();
  if (!g) return '<h1 class="h1">業務</h1><div class="empty">まだ開けません。</div>';
  const pend = g.list.filter(t => !t.done), done = g.list.filter(t => t.done);
  const S = g.stat, avg = S.self ? S.sumSelf / S.self : null;
  const stt = gyStats();
  const vol = `<div class="seg" role="radiogroup" aria-label="業務の量">${Object.entries(KS_GY_VOL).map(([k, [, n]]) => `<button type="button" data-act="kGyVol" data-v="${k}" aria-pressed="${String(g.vol) === k}">${esc(n)}</button>`).join('')}</div>`;
  const sum3 = `<div class="kb-sum gy-sum"><div><span>今月の未決</span><b>${pend.length}件</b></div><div><span>自分で判断した業務</span><b>${S.self}件</b></div><div><span>自分の判断の出来（平均）</span><b>${avg === null ? '―' : `${Math.round(avg * 100)}点`}</b></div><div><span>任せた業務</span><b>${S.deleg}件</b></div><div><span>業務の種類</span><b>${stt.fam}種類</b></div></div>`;
  const mods = g.mods.filter(m => m.until > G.m && !m.sub);
  const modTxt = mods.length ? (() => { const by = {}; for (const m of mods) { const k = `${m.u}|${m.k}`; by[k] = (by[k] || 0) + m.r; } return `<ul class="gy-fx">${Object.entries(by).map(([k, r]) => { const [uid, kk] = k.split('|'); const u = ksUnit(uid); const n = { dem: '需要', price: '売上（値段）', cogs: '原価', shrink: '棚卸減耗', energy: '光熱費', fuel: '燃料費', acc: '事故', food: '食中毒', leak: '情報漏えい', quit: '離職' }[kk] || kk; const good = r > 0; const v = kk === 'dem' || kk === 'price' ? r : -r; return `<li><span>${esc(u ? ksUName(u) : '')}の${esc(n)}</span><b class="${good ? 'pos' : 'neg'}">${esc(fmtPct(v * 100, 1, { sign: true }))}</b></li>`; }).join('')}</ul>`; })() : '<div class="empty">いま効いているものはありません</div>';
  return `<h1 class="h1">業務</h1><p class="lead">毎月、事業の責任者や部門から、判断を求める業務が上がってきます。読んで、調べて、決める。決めた中身が良ければ、需要・値段・原価・評判・事故の起きやすさなどに効きます。月末までに判断しなかった業務は、事業の責任者に任せたことになります。</p>
    ${sum3}
    <div class="grid g2"><div class="stack">
      ${panel(`今月の業務（${ymLabel(G.m)}）`, gyListHtml(g.list, { empty: '今月の業務は、すべて片づきました' }) + (pend.length ? `<div class="row" style="margin-top:10px">${btn('残りを全部任せる', 'kGyDelegAll', {}, 'sm ghost')}</div>` : ''), { aside: pend.length ? `未決${pend.length}件` : '片づいた' })}
      ${panel('業務の量', `${vol}<p class="small muted" style="margin-top:8px">月に回ってくる業務の数です。多めにすると、判断する場面が増えます（来月から。自分で判断すると、${esc(typeof ksCeoCall === 'function' && G.ceoP ? ksCeoCall() : '社長')}の疲れが少しずつたまります）。</p>`)}
    </div><div class="stack">
      ${panel('いま効いている業務の効き目', modTxt + '<p class="small muted" style="margin-top:8px">同じ事業に重ねられる効き目には上限があります（需要±5%・値段±1%・原価±1.5%）。</p>')}
      ${panel('業務の記録', gyLogHtml(g.log, 14))}
    </div></div>`;
};
Object.assign(ACTIONS, {
  kGyVol: d => { const g = ksGy(); if (g) { g.vol = +d.v; render(); } },
  kGyDelegAll: () => { const g = ksGy(); if (!g) return; let n = 0; for (const t of ksGyPending()) { ksGyDelegateDo(t, false); n++; } toast(`${n}件を任せました`); render(); },
});

if (typeof HELP_K !== 'undefined') HELP_K.push(['業務', `<p>「現場」の「業務」は、毎月上がってくる仕事を、社長が自分で判断する画面です。業務は${GY_ENGS.length}つの事業の型（店・飲食・ものづくり・工事・卸・専門サービス・会員サービス・施設・運輸）と、業種ごとの品・客・現場の人の言葉でつくられ、どの業種でも出ます。</p>
  <ul><li><b>9つの型</b>：比べて選ぶ（仕入先・採用・保険…）／数字を決める（値付け・発注量・見積の利幅・入札・借入れの額・予約の受けすぎ…）／提案を組み立てる（客の求めに合う提案・販促・研修…）／優先順位をつける（回る客・直すところ・開発のテーマ…）／おかしな所を見抜く（請求書・経費・契約書・仕訳・安全の点検・衛生の記録・不良の原因…）／交渉する（値上げ・仕入値・支払いの条件・金利…）／対応を決める（クレーム・トラブル・内部通報…）／配分する（営業の人手・広告の予算・シフト…）／順番を組む（納期の調整・配送）。</li>
  <li><b>調べる</b>：評判を聞く・もう一度ヒアリングする・相手の事情を探る、などで、隠れた数字や求めが分かります。調べられる数には限りがあり、どれを調べるかも判断のうちです。</li>
  <li><b>出来</b>：決めた中身を条件と照らして「判断の出来」を計算し、社長の能力と特殊能力による「実行の出来」と合わせて出来が決まります。決めたあとに、いちばん良かった案と理由（ふり返り）が出ます。</li>
  <li><b>効き目</b>：出来が真ん中より上なら、その事業の需要・値段（同じ数量で売上が増える）・原価（仕入れ・外注の値引き）・評判・事故や食中毒や情報漏えいの起きやすさ・満足度・臨時の収入・取締役会の信任・銀行との関係に良く効き、下なら悪く効きます。同じ事業に重ねられる効き目には上限があります。</li>
  <li><b>任せる</b>：月末までに判断しなかった業務は、事業の責任者（幹部）に任せたことになります。出来は真ん中あたりで、幹部の力で少し上下します。業務の量（月2・4・6件）は「業務」の画面で選べます。</li></ul>`]);
