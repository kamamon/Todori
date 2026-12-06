'use strict';
/* =========================================================
 *  23c_kaisha_trend.js : 表の行から推移のグラフへ（会社経営モード）
 *   ・決算書（損益計算書・貸借対照表・月次推移）、帳簿（試算表）、資金繰り表、予算と実績の行を押すと、
 *     その科目の「月ごと（直近12か月）」と「期ごと（直近5期）」の推移をグラフと表で見られる
 *   ・月ごとの数字は月次決算（速報）、期ごとの数字は決算書から
 * ========================================================= */

/* 決算書の行（科目の取り出し方）を、行の名前で覚えておく（画面を描くたびに入れ直す） */
const KS_TREND = new Map();
function ksTrendReg(src, r) { const k = `${src}|${r.label}`; KS_TREND.set(k, { label: r.label, src, f: r.f, mk: r.mk, eq: r.eq, tk: r.tk }); return k; }
/* 行に付ける印（押すと推移。キーボードでも押せる小さなボタン） */
function ksTrendBtn(k, label) { return `<button type="button" class="trend-b" data-act="kTrend" data-k="${esc(k)}" aria-label="${esc(label)}の推移を見る" title="推移を見る"><svg viewBox="0 0 16 12" aria-hidden="true"><path d="M1 10L5.5 5.5L8.5 8L15 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>`; }
function ksTrendRow(k) { return ` data-act="kTrend" data-k="${esc(k)}"`; }

/* 月次の損益（mg）の科目 → 決算書の数字 */
const KS_TREND_MG_FY = { sales: p => p.sales, cogs: p => p.cogs, gp: p => p.gp, opi: p => p.opi, ord: p => p.ord };
function ksTrendMgVal(mg, k) { return k === 'sga' ? mg.people + mg.rent + mg.depS + mg.sgaOther : k === 'nonop' ? mg.noi - mg.noe : mg[k]; }
/* 損益計算書の科目 k の、期の金額（販管費・営業外・特別の明細から） */
function ksTrendPlAcct(pl, k) {
  for (const key of ['sgaItems', 'noiItems', 'noeItems', 'exgItems', 'exlItems']) { const e = (pl[key] || []).find(x => x[0] === k); if (e) return e[1]; }
  return null;
}
/* 推移の数字をそろえる → { name, kind: 'flow'|'bal', months: [{ m, v, b? }], fys: [{ fy, v }], note, two } */
function ksTrendData(key) {
  const [src, ...rest] = String(key).split('|');
  const id = rest.join('|');
  const ms = G.months.slice(-12);
  const fyl = ksFYList().slice(-5);
  const out = { name: id, kind: 'flow', months: [], fys: [], note: '' };
  if (src === 'pl' || src === 'bs') {
    const R = KS_TREND.get(key);
    if (!R) return null;
    out.name = R.label.replace(/^[ⅠⅡⅢⅣⅤⅥⅦ]\s*/, '');
    out.kind = src === 'bs' ? 'bal' : 'flow';
    out.fys = fyl.map(fy => ({ fy, v: R.f(src === 'bs' ? G.fys[fy].bs : G.fys[fy].pl) }));
    if (src === 'bs') {
      // 月末の残高（期の途中は、その期の経常利益（月次）を純資産に足した見込み）
      out.months = ms.map(x => { let v = R.f(x.bal); if (R.eq) v += sum(G.months.filter(y => fyOf(y.m) === fyOf(x.m) && y.m <= x.m), y => y.mg.ord); return { m: x.m, v }; });
      if (R.eq) out.note = '期の途中の純資産は、その期の月次の経常利益を足した見込みです（税金と決算整理の前）。';
    } else if (R.mk) {
      const [t, k] = R.mk.split(':');
      out.months = ms.map(x => ({ m: x.m, v: t === 'mg' ? ksTrendMgVal(x.mg, k) : (x.flow[k] || 0) }));
    }
  } else if (src === 'mg') {
    const nm = (KS_MG_ROWS.find(r => r[0] === id) || [])[1];
    out.name = id === 'sales' ? ksSalesName() : nm || id;
    out.months = ms.map(x => ({ m: x.m, v: ksTrendMgVal(x.mg, id) }));
    if (KS_TREND_MG_FY[id]) out.fys = fyl.map(fy => ({ fy, v: KS_TREND_MG_FY[id](G.fys[fy].pl) }));
    else out.note = 'この行は月次の管理の数字なので、期ごとの推移は決算書の科目の行で見られます。';
  } else if (src === 'cf') {
    const row = KS_CF_ROWS.find(r => r[0] === id);
    out.name = row ? row[1] : id;
    out.months = ms.map(x => ({ m: x.m, v: x.cf[id] || 0 }));
    // 期ごとは、残っている月次の記録の合計（記録のある期だけ）
    const by = new Map();
    for (const x of G.months) { const fy = fyOf(x.m); by.set(fy, (by.get(fy) || { v: 0, n: 0 })); const o = by.get(fy); o.v += x.cf[id] || 0; o.n++; }
    out.fys = [...by.entries()].filter(([fy, o]) => o.n === 12 && G.fys[fy]).slice(-5).map(([fy, o]) => ({ fy, v: o.v }));
    out.note = '資金繰りは、お金の出入りの実績（月ごと）です。期ごとは、12か月分の記録がそろっている期の合計です。';
  } else if (src === 'bud') {
    const bud = G.budget || G.budgetLast;
    const line = KS_BUD_LINES.find(r => r[0] === id);
    out.name = id === 'sales' ? ksSalesName() : line ? line[1] : id;
    const mk = { dep: 'depS', other: 'sgaOther' }[id] || id;
    if (bud) {
      out.two = true;
      for (let i = 0; i < 12; i++) { const m = bud.fy * 12 + i; const x = G.months.find(y => y.m === m); out.months.push({ m, v: x ? ksTrendMgVal(x.mg, mk) : null, b: ksBudgetMonth(bud, id, i) }); }
    }
    if (KS_TREND_MG_FY[id]) out.fys = fyl.map(fy => ({ fy, v: KS_TREND_MG_FY[id](G.fys[fy].pl) }));
  } else if (src === 'acct') {
    const k = id, A = KS_ACCT[k];
    if (!A) return null;
    out.name = ksAcctName(k, A.t === 'R' || A.t === 'X' ? 'pl' : 'bs');
    const pl = A.t === 'R' || A.t === 'X';
    out.kind = pl ? 'flow' : 'bal';
    out.months = ms.map(x => ({ m: x.m, v: pl ? (x.flow[k] || 0) : (A.t === 'C' ? -x.bal[k] : x.bal[k]) }));
    out.fys = fyl.map(fy => ({ fy, v: pl ? ksTrendPlAcct(G.fys[fy].pl, k) : (A.t === 'C' ? -G.fys[fy].bs[k] : G.fys[fy].bs[k]) })).filter(x => x.v !== null && x.v !== undefined);
  } else return null;
  return out;
}
/* 増減の文（直近と、その前） */
function ksTrendSummary(D) {
  const vs = D.months.filter(x => x.v !== null && x.v !== undefined);
  if (!vs.length) return '';
  if (D.kind === 'bal') {
    const a = vs[vs.length - 1], b = vs[0];
    return `${ymOf(a.m).mo}月末は<b>${fmtYen(a.v)}</b>${vs.length > 1 ? `（${ymOf(b.m).mo}月末から${a.v >= b.v ? '+' : '−'}${fmtYen(Math.abs(a.v - b.v))}）` : ''}。`;
  }
  const tot = sum(vs, x => x.v), mx = vs.reduce((p, x) => (x.v > p.v ? x : p)), mn = vs.reduce((p, x) => (x.v < p.v ? x : p));
  return `直近${vs.length}か月の合計は<b>${fmtYen(tot)}</b>（月の平均 ${fmtYen(tot / vs.length)}）。いちばん多い月は${ymOf(mx.m).mo}月（${fmtYen(mx.v)}）、少ない月は${ymOf(mn.m).mo}月（${fmtYen(mn.v)}）。`;
}
MODALS.kTrend = a => {
  const D = ksTrendData(a.k);
  if (!D) return modalFrame('推移', '<div class="empty">この行の推移は見られません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const labels = D.months.map(x => `${ymOf(x.m).mo}月`);
  let mChart;
  if (!D.months.length) mChart = '<div class="empty">月次の記録はまだありません</div>';
  else if (D.two) mChart = lineChart({ labels, height: 190, series: [{ name: '予算', color: 'ink-3', dash: true, values: D.months.map(x => x.b) }, { name: '実績', color: 's1', values: D.months.map(x => x.v) }], title: `${D.name}の予算と実績（月ごと）` });
  else if (D.kind === 'bal') mChart = lineChart({ labels, height: 190, series: [{ name: D.name, color: 's2', values: D.months.map(x => x.v) }], title: `${D.name}の月末の残高` });
  else mChart = barChart({ labels, values: D.months.map(x => x.v), name: D.name, color: 's1', height: 180, title: `${D.name}（月ごと）` });
  const fChart = D.fys.length ? barChart({ labels: D.fys.map(x => ksFyLabel(x.fy)), values: D.fys.map(x => x.v), name: D.name, color: 's2', height: 170, title: `${D.name}（期ごと）` }) : '<div class="empty">決算はまだありません（最初の決算のあとに出ます）</div>';
  const fyTxt = D.fys.length >= 2 ? (() => { const a = D.fys[D.fys.length - 1].v, b = D.fys[D.fys.length - 2].v; return `<p class="small" style="margin:6px 0 0">${ksFyLabel(D.fys[D.fys.length - 1].fy)}は${fmtYen(a)}、前期より${a >= b ? '+' : '−'}${fmtYen(Math.abs(a - b))}${b ? `（${a >= b ? '+' : '−'}${fmtPct(Math.abs(a - b) / Math.abs(b) * 100, 1)}）` : ''}。</p>`; })() : '';
  const tbl = `<details class="trend-tbl"><summary>数字の表</summary><div class="tbl-wrap"><table class="t compact"><thead><tr><th>月</th>${D.two ? '<th class="n">予算</th>' : ''}<th class="n">${D.two ? '実績' : D.kind === 'bal' ? '月末の残高' : '金額'}</th></tr></thead><tbody>${D.months.map(x => `<tr><td>${ymLabel(x.m)}</td>${D.two ? `<td class="n">${fmtYen(x.b)}</td>` : ''}<td class="n ${x.v < 0 ? 'neg' : ''}">${x.v === null || x.v === undefined ? '―' : fmtYen(x.v)}</td></tr>`).join('')}${D.fys.map(x => `<tr><td>${ksFyLabel(x.fy)}（${ksFyYear(x.fy)}）</td>${D.two ? '<td></td>' : ''}<td class="n ${x.v < 0 ? 'neg' : ''}">${fmtYen(x.v)}</td></tr>`).join('')}</tbody></table></div></details>`;
  const body = `<p style="margin:0 0 8px">${ksTrendSummary(D)}</p><h3 class="fsh">${D.two ? '予算と実績（今期の月ごと）' : D.kind === 'bal' ? '月末の残高（直近12か月）' : '月ごと（直近12か月）'}</h3>${mChart}
    <h3 class="fsh" style="margin-top:12px">期ごと（直近${Math.min(5, D.fys.length) || 5}期の決算）</h3>${fChart}${fyTxt}${tbl}${D.note ? `<p class="note">${esc(D.note)}</p>` : ''}`;
  return modalFrame(`${esc(D.name)}の推移`, body, btn('閉じる', 'closeModal', {}, 'primary'), { size: 'wide', sub: '月ごとは月次決算（速報）、期ごとは決算書の数字' });
};
ACTIONS.kTrend = d => showModal('kTrend', { k: d.k });
