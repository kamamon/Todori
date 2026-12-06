'use strict';
/* =========================================================
 *  29z_kaisha_cal.js : 予定（月のカレンダー。会社経営モード）
 *   ・給料日・税金と社会保険料の納付・借入の返済・賞与・決算・株主総会・法人税の申告・労働保険の年度更新・最低賃金の改定
 *   ・法令の手続きの期限、借入の最終返済、工事の完成・開店、社長の任期、季節の出来事（猛暑・長梅雨…）、繁忙期、ライバルの値下げ
 *   ・曜日はほんとうの暦。土日に当たる支払いは、前の平日（給料）・次の平日（納付）にずらす
 *   ・社長室に「近いうちの予定」、専務のひとことにも大きな支払いを出す
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_dash') + 1, 0, ['k_cal', '予定']);
Object.assign(UI, { kCalOff: 0 });
const KS_CAL_CLS = { pay: ['支払', 'pay'], tax: ['税・保険', 'tax'], fy: ['決算', 'fy'], law: ['法令', 'law'], work: ['工事・開店', 'work'], season: ['季節', 'season'], rival: ['ライバル', 'rival'] };
const KS_WEEK = ['日', '月', '火', '水', '木', '金', '土'];

/* 暦：月 m の年・月・日数・1日の曜日 */
function ksCalMonthInfo(m) { const { y, mo } = ymOf(m); return { y, mo, days: new Date(y, mo, 0).getDate(), dow1: new Date(y, mo - 1, 1).getDay() }; }
/* 土日なら平日にずらす（dir -1 前の平日・+1 次の平日）。月をまたがない */
function ksCalBizDay(y, mo, d, dir) {
  const last = new Date(y, mo, 0).getDate();
  let x = Math.min(d, last);
  for (let i = 0; i < 4; i++) { const w = new Date(y, mo - 1, x).getDay(); if (w !== 0 && w !== 6) break; const nx = x + dir; if (nx < 1 || nx > last) { dir = -dir; } x += dir; }
  return x;
}
/* 月 m0〜m1 の予定 [{ m, d 日, k 種類, t 名前, sub 説明, amt 金額, big 大きな支払い, tip, act ボタン }] */
function ksCalEvents(m0, m1) {
  const out = [];
  if (!G || G.mode !== 'kaisha') return out;
  const head = typeof ksHeadcount === 'function' ? ksHeadcount() : 0;
  const pp = typeof ksPayParts === 'function' ? ksPayParts() : { base: 0, bonus: 0, wf: 0 };
  const owns = ksB('land') > 0 || ksB('bldg') > 0;
  const lastFy = typeof ksLastFY === 'function' ? ksLastFY() : null;
  const add = (m, d, k, t, o = {}) => out.push(Object.assign({ m, d, k, t }, o));
  for (let m = m0; m <= m1; m++) {
    const I = ksCalMonthInfo(m), mo = I.mo, end = ksCalBizDay(I.y, mo, I.days, -1);
    if (head > 0) {
      add(m, ksCalBizDay(I.y, mo, 10, 1), 'tax', '源泉所得税・住民税の納付', { sub: '先月の給料から預かった所得税と住民税を納めます' });
      add(m, ksCalBizDay(I.y, mo, 25, -1), 'pay', '給料日', { amt: Math.round(pp.base), sub: '毎月の給料（社会保険料・税金を引いて振り込み）' });
      add(m, end, 'tax', '社会保険料の納付', { amt: Math.round(pp.wf * 2), sub: '先月分の健康保険・厚生年金（会社と本人の分）' });
    }
    if ((mo === 6 || mo === 12) && head > 0 && (G.bonusLv ?? 1) > 0) add(m, ksCalBizDay(I.y, mo, 10, -1), 'pay', '賞与の支給', { amt: Math.round(pp.bonus), big: true, tip: '賞与の月は、利益より先にお金が出ていきます。資金繰り表で確かめておきましょう。' });
    // 借入の返済（今月の元金と利息）
    const loans = G.loans.filter(L => L.bal > 0 && L.kind !== 'od' && m < L.matM + 1);
    const rep = sum(loans, L => (m >= L.matM ? L.bal : L.prin || 0) + L.bal * (L.rate || 0) / 1200);
    if (rep > 0) add(m, end, 'pay', '借入金の返済', { amt: Math.round(rep), sub: `${[...new Set(loans.map(L => KS_BANKS[L.bank] ? KS_BANKS[L.bank].short : ''))].filter(Boolean).join('・')}（元金と利息）` });
    for (const L of G.loans) if (L.bal > 0 && L.kind !== 'od' && L.matM === m) add(m, end, 'pay', `${KS_BANKS[L.bank] ? KS_BANKS[L.bank].short : '銀行'}の借入の最終返済`, { amt: Math.round(L.bal), big: L.bal >= 1e7, tip: L.termM <= 12 ? '手形貸付は期日に一括で返します。折り返し（借り直し）の相談は早めに。' : '' });
    add(m, I.days, 'fy', '月末の締め（月次決算）', { sub: '「月末を締めて翌月へ」で、その月の成績が出ます' });
    // 年の予定
    if (mo === 3) add(m, I.days, 'fy', '決算日', { sub: '今期の最後の日。締めたあと、棚卸・減価償却などの決算整理をして決算書を作ります' });
    if (mo === 4) add(m, 1, 'fy', '新しい期の始まり・予算を決める', { act: ['予算と実績へ', 'tab', { tab: 'k_budget' }] });
    if (mo === 5) add(m, ksCalBizDay(I.y, mo, I.days, 1), 'tax', '法人税・住民税・事業税の申告と納付（期限）', { amt: m === G.m || (m > G.m && ksB('taxPay') > 0 && m - G.m < 12) ? Math.round(ksB('taxPay')) : 0, big: ksB('taxPay') > 0, tip: '決算で計算した税金（未払法人税等）を、決算日から2か月以内に納めます。' });
    if (mo === 6) add(m, ksCalBizDay(I.y, mo, 26, -1), 'fy', '定時株主総会', { sub: '決算書を株主に報告し、配当と役員を決めます' });
    if (mo === 7 && head > 0) { add(m, ksCalBizDay(I.y, mo, 10, 1), 'law', '労働保険の年度更新・社会保険の算定基礎届（期限）', { sub: '6月1日〜7月10日。前の年度の賃金で、労働保険料を申告して納めます' }); }
    if (mo === 10) add(m, 1, 'law', '最低賃金の改定', { sub: 'パート・アルバイトの時給が、新しい最低賃金を下回っていないか確かめます', act: ['方針と人事へ', 'tab', { tab: 'k_hr' }] });
    if (mo === 12 && head > 0) add(m, ksCalBizDay(I.y, mo, 25, -1), 'tax', '年末調整', { sub: '1年分の所得税を計算し直して、払いすぎ・足りない分を12月の給料で調整します' });
    if (mo === 1) add(m, ksCalBizDay(I.y, mo, 31, 1), 'tax', '源泉徴収票・給与支払報告書・償却資産の申告（期限）', { sub: '1月31日まで' });
    if (owns && [4, 7, 12, 2].includes(mo)) add(m, end, 'tax', `固定資産税（第${[4, 7, 12, 2].indexOf(mo) + 1}期）`, { amt: Math.round(((ksB('land') || 0) * 0.7 + (ksB('bldg') || 0)) * 0.014 / 4), sub: '土地と建物にかかる市町村の税金（年4回）' });
    // 社長の任期
    if (G.termYears && m === KS_START_M + G.termYears * 12 && !G.termEnded) add(m, 1, 'fy', '社長の任期満了', { sub: `就任から${G.termYears}年`, big: true });
    // 季節の出来事と、繁忙期・閑散期
    if (typeof ksWxAt === 'function') for (const e of ksWxAt(m)) {
      if ((e.s === 'sakura' && mo !== 3) || (e.s === 'tsuyu' && mo !== 6) || (e.s === 'summer' && mo !== 7) || (e.s === 'winter' && mo !== 12)) continue;
      const hits = ksActiveUnits().map(u => { let best = 0; for (let k = 0; k < 3; k++) { const a = ksWxAdjOf(u, m + k); for (const p of a.parts) if (p.e.s === e.s && Math.abs(p.x) > Math.abs(best)) best = p.x; } return Math.abs(best) >= 0.01 ? `${ksUName(u)} ${best > 0 ? '+' : '−'}${Math.round(Math.abs(best) * 100)}%` : ''; }).filter(Boolean);
      add(m, 1, 'season', `${e.n}（${KS_WX_EV[e.s][e.v][2]}）の見込み`, { sub: `${KS_WX_EV[e.s][e.v][1]}${hits.length ? `。需要：${hits.slice(0, 3).join('・')}` : ''}` });
    }
    for (const u of ksActiveUnits()) {
      const S = ksS(u), si = ksMonthIndex(m), v = S.season[si], pv = S.season[(si + 11) % 12];
      if (v >= 1.15 && pv < 1.15) add(m, 1, 'season', `繁忙期のはじまり（${ksUName(u)}）`, { sub: `需要がふだんの${fmtNum(v * 100, 0)}%ほど。人手と仕入を早めに` });
      if (v <= 0.85 && pv > 0.85) add(m, 1, 'season', `閑散期のはじまり（${ksUName(u)}）`, { sub: `需要がふだんの${fmtNum(v * 100, 0)}%ほど。休みや設備の手入れに` });
    }
    // ライバルの値下げ
    if (G.rv) for (const v of G.rv.list) if (v.sale && v.sale.m0 === m) { const u = ksUnit(v.u); if (u) add(m, 1, 'rival', `${v.n}の値下げ（${ymOf(v.sale.m1 - 1).mo}月まで）`, { sub: `${ksUName(u)}の${ksRivalWord(u)}が${Math.max(1, Math.round(v.sale.d * ksRivalWeight(v, u) * 100))}%ほど減りそう`, act: ['現場へ', 'kGoUnit', { u: u.id }] }); }
  }
  // 法令の手続きの期限
  if (G.law && typeof ksLawTasks === 'function') for (const x of ksLawTasks()) {
    if (x.st === 'ok') continue;
    // 期限の月は、状態の文（「2027年4月までに」など）から。期限切れは今月に
    const mm = /(\d{4})年(\d{1,2})月/.exec(x.next || ''), y0 = ymOf(G.m);
    let dm = mm ? G.m + (+mm[1] - y0.y) * 12 + (+mm[2] - y0.mo) : G.m;
    if (x.st === 'over' || dm < G.m) dm = G.m;
    if (dm < m0 || dm > m1) continue;
    const I = ksCalMonthInfo(dm);
    add(dm, I.days, 'law', `${x.name}${x.st === 'over' ? '（期限切れ）' : '（期限）'}`, { sub: x.next || '', over: x.st === 'over', act: ['法令と安全へ', 'kGo', { tab: 'k_law' }] });
  }
  // 工事の完成・開店
  const bw = typeof ksBw === 'function' ? ksBw() : null;
  if (bw) for (const w of bw.works.filter(w => !w.done && w.m1 >= m0 && w.m1 <= m1)) add(w.m1, 1, 'work', `${w.kind === 'rebuild' ? '建て替え' : '改修'}の完成（${w.n || ''}）`, { act: ['3Dマップへ', 'k3dGo', { v: w.fid }] });
  if (G.loc) for (const L of G.loc.lands) if (L.bldg && L.bldg.openM >= m0 && L.bldg.openM <= m1 && L.bldg.openM > G.m - 1) add(L.bldg.openM, 1, 'work', `自社の建物の竣工（${ksPrefName(L.pref)}）`, {});
  for (const u of ksActiveUnits()) for (const s of (u.op && (u.op.stores || u.op.shops)) || []) if (s.openM >= m0 && s.openM <= m1 && s.openM > G.m - 1 && s.openM > 0) add(s.openM, 1, 'work', `${s.n}の開店`, {});
  return out.sort((a, b) => a.m - b.m || a.d - b.d || (b.big ? 1 : 0) - (a.big ? 1 : 0));
}
function ksCalChip(e, short) {
  const C = KS_CAL_CLS[e.k] || KS_CAL_CLS.fy;
  return `<span class="cal-ev c-${C[1]}${e.big ? ' big' : ''}${e.over ? ' over' : ''}" title="${esc(e.t)}${e.amt ? `（${fmtYen(e.amt)}）` : ''}">${esc(short ? e.t.replace(/（.*$/, '') : e.t)}</span>`;
}
KS_SCREENS.k_cal = () => {
  const off = clamp(UI.kCalOff | 0, -1, 11);
  const m = G.m + off;
  const I = ksCalMonthInfo(m);
  const evs = ksCalEvents(m, m);
  const byDay = {};
  for (const e of evs) (byDay[e.d] = byDay[e.d] || []).push(e);
  // 月の表（日曜はじまり）
  let cells = '';
  for (let i = 0; i < I.dow1; i++) cells += '<div class="cal-d pad" aria-hidden="true"></div>';
  for (let d = 1; d <= I.days; d++) {
    const w = (I.dow1 + d - 1) % 7, list = byDay[d] || [];
    cells += `<div class="cal-d${w === 0 ? ' sun' : w === 6 ? ' sat' : ''}${list.length ? ' has' : ''}"><span class="cal-n">${d}</span>${list.slice(0, 3).map(e => ksCalChip(e, true)).join('')}${list.length > 3 ? `<span class="cal-more">ほか${list.length - 3}件</span>` : ''}<span class="cal-dots" aria-hidden="true">${list.map(e => `<i class="c-${(KS_CAL_CLS[e.k] || KS_CAL_CLS.fy)[1]}"></i>`).join('')}</span></div>`;
  }
  const tot = (I.dow1 + I.days) % 7;
  if (tot) for (let i = tot; i < 7; i++) cells += '<div class="cal-d pad" aria-hidden="true"></div>';
  const nav = `<div class="cal-nav">${btn('‹ 前の月', 'kCalOff', { v: off - 1 }, 'sm ghost', off <= -1 ? { disabled: '' } : {})}<b>${I.y}年${I.mo}月${off === 0 ? '<span class="tag brass">今月</span>' : ''}</b>${btn('次の月 ›', 'kCalOff', { v: off + 1 }, 'sm ghost', off >= 11 ? { disabled: '' } : {})}${off ? btn('今月へ', 'kCalOff', { v: 0 }, 'sm') : ''}</div>`;
  const legend = `<div class="cal-legend">${Object.values(KS_CAL_CLS).map(([n, c]) => `<span><i class="c-${c}"></i>${n}</span>`).join('')}</div>`;
  const grid = `<div class="cal-grid" role="table" aria-label="${I.y}年${I.mo}月の予定"><div class="cal-hd" role="row">${KS_WEEK.map((w, i) => `<div role="columnheader" class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</div>`).join('')}</div><div class="cal-body">${cells}</div></div>`;
  const pays = evs.filter(e => e.amt > 0 && (e.k === 'pay' || e.k === 'tax'));
  const list = evs.length ? `<ul class="plain cal-list">${evs.map(e => `<li class="${e.over ? 'over' : ''}"><span class="cal-when">${I.mo}/${e.d}（${KS_WEEK[(I.dow1 + e.d - 1) % 7]}）</span><span class="cal-what">${ksCalChip(e)}${e.amt ? ` <b class="cal-amt">${fmtYen(e.amt)}</b>` : ''}${e.sub ? `<span class="small muted">${esc(e.sub)}</span>` : ''}${e.tip ? `<span class="small">${esc(e.tip)}</span>` : ''}</span>${e.act ? btn(e.act[0], e.act[1], e.act[2], 'sm ghost') : ''}</li>`).join('')}</ul>` : '<div class="empty">この月の予定はありません</div>';
  // これからの12か月（大きなもの・年の予定・季節）
  const year = ksCalEvents(G.m, G.m + 11).filter(e => e.big || e.k === 'season' || e.k === 'rival' || e.k === 'work' || (e.k === 'fy' && !/月末の締め/.test(e.t)) || (e.k === 'law' && !/源泉/.test(e.t)) || (e.k === 'tax' && /法人税|年末調整|固定資産税/.test(e.t)));
  const byM = new Map();
  for (const e of year) { if (!byM.has(e.m)) byM.set(e.m, []); byM.get(e.m).push(e); }
  const yearH = `<ol class="plain cal-year">${[...byM.entries()].map(([mm, es]) => `<li><button type="button" class="linkish" data-act="kCalOff" data-v="${mm - G.m}">${ymOf(mm).mo}月</button><div>${es.map(e => ksCalChip(e)).join('')}</div></li>`).join('')}</ol>`;
  const sumH = pays.length ? `<p class="small" style="margin:0 0 8px">この月の主な支払い：<b>${fmtYen(sum(pays, e => e.amt))}</b>（${pays.length}件）${btn('資金繰り表へ', 'tab', { tab: 'k_bank' }, 'sm ghost')}</p>` : '';
  return `<h1 class="h1">予定</h1><p class="lead">給料日や税金の納付、賞与・決算・株主総会、法令の期限、工事の完成、季節の出来事を月のカレンダーで。土日に当たる支払いは平日にずらしています。</p>
    ${typeof ksSay === 'function' && off === 0 ? ksSay('somu', ksCalSayText(evs), { mood: evs.some(e => e.over) ? 'worry' : 'smile', cls: 'sm' }) : ''}
    <div class="grid g-side"><div class="stack">${panel('月のカレンダー', `${nav}${grid}${legend}`, { flush: false })}${panel(`${I.mo}月の予定`, `${sumH}${list}`)}</div>
    <div class="stack">${panel('これからの12か月', yearH)}</div></div>`;
};
function ksCalSayText(evs) {
  const big = evs.filter(e => e.big);
  const over = evs.filter(e => e.over);
  if (over.length) return `期限を過ぎた手続きがあります（${esc(over[0].t.replace(/（.*$/, ''))}など）。早めに済ませましょう。`;
  if (big.length) return `今月は${big.map(e => esc(e.t)).slice(0, 2).join('と')}があります。${big[0].amt ? `${fmtYen(big[0].amt)}ほどの支払いです。` : ''}資金繰り表で確かめておきましょう。`;
  return '今月は大きな支払いはありません。給料日と納付の日だけ確かめておきましょう。';
}
ACTIONS.kCalOff = d => { UI.kCalOff = clamp(+d.v || 0, -1, 11); render(); };
/* 社長室：近いうちの予定 */
function ksCalDashCard() {
  const evs = ksCalEvents(G.m, G.m + 1).filter(e => !/月末の締め/.test(e.t));
  if (!evs.length) return '';
  const pick = evs.filter(e => e.big || e.over || ['fy', 'law', 'work', 'season', 'rival'].includes(e.k)).concat(evs.filter(e => e.k === 'pay')).filter((e, i, a) => a.indexOf(e) === i).slice(0, 5);
  return panel('近いうちの予定', `<ul class="plain cal-mini">${pick.map(e => `<li><span class="cal-when">${ymOf(e.m).mo}/${e.d}</span>${ksCalChip(e)}${e.amt ? ` <span class="small muted">${fmtYen(e.amt)}</span>` : ''}</li>`).join('')}</ul>`, { aside: btn('予定を見る', 'tab', { tab: 'k_cal' }, 'ghost sm') });
}
