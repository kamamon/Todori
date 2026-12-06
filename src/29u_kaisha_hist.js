'use strict';
/* =========================================================
 *  29u_kaisha_hist.js : 社史（会社経営モード）
 *   会社の節目（就任・決算・はじめての黒字・過去最高・格付・竣工・出店・新しい事業・本社の移転・海外進出・
 *   子会社・上場・社員の数・大きな災害）を年表に残す。建物にかかわる節目と決算には、その都道府県の施設の
 *   姿（3Dマップで描き直せる小さな記録）を付ける。画面は 29v_kaisha_hist_ui.js
 *   G.shashi = { list: [{ id, m, k, t, d, pref, snap, wx }], st: 前の月の様子, seq }
 * ========================================================= */

const KS_HIST_MAX = 240;
const KS_HIST_KIND = {
  start: { ico: '就', n: '就任' }, fy: { ico: '決', n: '決算' }, best: { ico: '冠', n: '記録' }, grade: { ico: '格', n: '格付' },
  build: { ico: '建', n: '建物' }, store: { ico: '店', n: '店舗' }, unit: { ico: '業', n: '事業' }, hq: { ico: '本', n: '本社' },
  abroad: { ico: '海', n: '海外' }, group: { ico: '社', n: 'グループ' }, ipo: { ico: '上', n: '上場' }, head: { ico: '人', n: '社員' },
  disaster: { ico: '災', n: '災害' }, note: { ico: '記', n: '記録' },
};
const KS_HIST_STORES = [10, 30, 50, 100, 300, 500, 1000, 3000, 5000, 10000, 30000];
const KS_HIST_HEAD = [30, 50, 100, 300, 500, 1000, 3000, 5000, 10000, 30000, 100000];

function ksHistBook() { return G.shashi || (G.shashi = { list: [], st: null, seq: 0 }); }
/* その都道府県の施設の姿（3Dマップで描き直すための小さな記録。30か所まで） */
function ksHistSnap(pref) {
  if (typeof ksFacilities !== 'function') return null;
  const fs = ksFacilities().filter(f => f.cc === 'jp' && f.pref === pref && f.kind !== 'land').slice(0, 30);
  if (!fs.length) return null;
  return fs.map(f => ({ i: f.id, k: f.kind, s: +(f.scale || 1).toFixed(2), n: f.k || 1, st: f.stage, w: f.work ? f.work.kind : 0, h: f.hq ? 1 : 0, o: f.since > f.life ? 1 : 0, c: +(f.cond ?? 1).toFixed(2), a: +(f.act ?? 0.7).toFixed(2), nm: f.store ? f.n : '', v: f.veh || 0, b: f.builtM ?? 0 }));
}
function ksHistAdd(k, t, d, o = {}) {
  const H = ksHistBook();
  const e = { id: ++H.seq, m: o.m ?? G.m, k, t, d: d || '' };
  if (o.pref) { e.pref = o.pref; const sn = o.snap === false ? null : ksHistSnap(o.pref); if (sn) e.snap = sn; }
  if (o.fid) e.fid = o.fid;
  if (o.wx) e.wx = o.wx;
  H.list.push(e);
  if (H.list.length > KS_HIST_MAX) H.list.splice(1, H.list.length - KS_HIST_MAX); // 最初（就任）は残す
  return e;
}
function ksHistById(id) { return G && G.shashi ? G.shashi.list.find(e => e.id === +id) || null : null; }
/* いまの様子のまとめ（前の月と比べて節目を見つける） */
function ksHistState(fs0) {
  const fs = fs0 || (typeof ksFacilities === 'function' ? ksFacilities() : []);
  const storeF = fs.filter(f => f.store && f.stage === 'ok');
  return {
    units: ksActiveUnits().map(u => u.id),
    stores: sum(storeF, f => f.k || 1),
    storePrefs: [...new Set(storeF.filter(f => f.cc === 'jp').map(f => f.pref))],
    foreign: typeof ksForeignSites === 'function' ? ksForeignSites().map(x => `${x.kind}:${x.cc}:${x.n}`) : [],
    subs: G.group ? G.group.subs.filter(s => !s.gone).map(s => s.id) : [],
    listed: !!(G.grow && G.grow.ipo && G.grow.ipo.st === 'listed'),
    hq: G.loc ? G.loc.hq : null,
    head: ksHeadcount(),
    lands: G.loc ? G.loc.lands.filter(L => L.bldg && L.bldg.openM <= G.m).map(L => L.id) : [],
  };
}
function ksHistHqPref() { return G.loc ? G.loc.hq : (typeof KS_HOME_PREF !== 'undefined' ? KS_HOME_PREF : 22); }
/* はじめて社史を開いたとき・会社を始めたとき：就任の記録と、比べる元の様子 */
function ksHistEnsure() {
  if (!G || G.mode !== 'kaisha' || G.hist || G.isSub || G.over) return;
  const H = ksHistBook();
  if (H.list.length) { if (!H.st) H.st = ksHistState(); return; }
  const hq = ksHistHqPref();
  const sub = G.isSub ? '社長' : '代表取締役社長';
  ksHistAdd('start', `${G.ceo}が${G.coName}の${sub}に就任`, `${G.founded}年創業。${typeof ksCompanyDesc === 'function' ? ksCompanyDesc(ksActiveUnits()) : ''}`, { m: Math.min(G.m, KS_START_M), pref: hq, snap: G.m <= KS_START_M });
  if (G.m > KS_START_M) ksHistAdd('note', 'この月から社史を記録しています', '前のセーブの続きから。ここから先の節目を残します', { pref: hq });
  H.st = ksHistState();
}
/* 毎月（月末の締めの中で）：前の月と比べて節目を残す */
function ksHistMonth() {
  if (!G || G.hist || G.isSub) return;
  ksHistEnsure();
  const H = ksHistBook();
  const fs = ksFacilities();
  const was = H.st, now = ksHistState(fs);
  H.st = now;
  if (!was) return;
  // 建物の改修・建て替えの完成
  for (const x of (G.bw && G.bw.log || []).filter(y => y.m === G.m)) {
    const f = fs.find(y => y.id === x.fid);
    if (f) ksHistAdd('build', `${f.store ? f.n : f.hq ? '本社' : f.n}の${x.kind === 'rebuild' ? '建て替えが完成' : '改修が完了'}`, x.kind === 'rebuild' ? '新しい建物を使い始めました' : '建物の古さが改まりました', { pref: f.pref, fid: f.id });
  }
  // 自社の土地に建てた建物の竣工
  for (const id of now.lands) if (!was.lands.includes(id)) {
    const L = G.loc.lands.find(l => l.id === id);
    const K = typeof KS_BLDG_KIND !== 'undefined' ? KS_BLDG_KIND[L.bldg.kind] : null;
    ksHistAdd('build', `${ksPrefName(L.pref)}に${K ? K.n : '自社の建物'}が竣工`, `延床面積 約${fmtNum(L.bldg.floor || 0, 0)}㎡（自社の土地 ${fmtNum(L.area, 0)}㎡）`, { pref: L.pref, fid: 'L:' + L.id });
  }
  // 新しい事業・撤退
  for (const id of now.units) if (!was.units.includes(id)) { const u = ksUnit(id); if (u) ksHistAdd('unit', `新しい事業「${ksUName(u)}」を始めた`, KS_ENG_INFO[ksS(u).eng] ? KS_ENG_INFO[ksS(u).eng].n : '', { pref: typeof ksUnitPref === 'function' ? ksUnitPref(u) : ksHistHqPref() }); }
  for (const id of was.units) if (!now.units.includes(id)) { const u = ksUnit(id); if (u) ksHistAdd('unit', `「${ksUName(u)}」から撤退`, '', {}); }
  // 店舗の数の節目・はじめての都道府県への出店
  const hit = KS_HIST_STORES.filter(n => was.stores < n && now.stores >= n).pop();
  if (hit) ksHistAdd('store', `店舗が${fmtNum(hit, 0)}店を超えた`, `いま ${fmtNum(now.stores, 0)}店`, { pref: now.storePrefs.length === 1 ? now.storePrefs[0] : undefined });
  const newPrefs = now.storePrefs.filter(p => !was.storePrefs.includes(p));
  if (newPrefs.length && was.storePrefs.length) for (const p of newPrefs.slice(0, 3)) ksHistAdd('store', `${ksPrefName(p)}に初めて出店`, '', { pref: p });
  // 本社の移転
  if (was.hq && now.hq && was.hq !== now.hq) ksHistAdd('hq', `本社を${ksPrefName(now.hq)}へ移転`, `${ksPrefName(was.hq)}から`, { pref: now.hq });
  // 海外・子会社・上場
  const fx = now.foreign.filter(x => !was.foreign.includes(x));
  for (const x of fx.slice(0, 2)) { const [, cc, n] = x.split(':'); ksHistAdd('abroad', `海外へ：${typeof KS_COUNTRIES !== 'undefined' && KS_COUNTRIES[cc] ? KS_COUNTRIES[cc].n : cc}`, n || '', {}); }
  for (const id of now.subs) if (!was.subs.includes(id)) { const s = G.group.subs.find(x => x.id === id); if (s) ksHistAdd('group', `${s.aff ? '関連会社' : '子会社'}「${s.name}」がグループに`, '', {}); }
  if (!was.listed && now.listed) ksHistAdd('ipo', `株式を上場（${typeof KS_MARKETS !== 'undefined' && G.grow.ipo.market && KS_MARKETS[G.grow.ipo.market] ? KS_MARKETS[G.grow.ipo.market].s : '証券取引所'}）`, '', { pref: ksHistHqPref() });
  // 社員の数の節目
  const hh = KS_HIST_HEAD.filter(n => was.head < n && now.head >= n).pop();
  if (hh) ksHistAdd('head', `社員が${fmtNum(hh, 0)}人を超えた`, `いま ${fmtNum(now.head, 0)}人`, {});
  // 大きな災害（年商の1%以上か1,000万円以上の被害）
  const big = Math.max(1e7, (typeof ksAnnualSales === 'function' ? ksAnnualSales() : 0) * 0.01);
  for (const x of (G.loc && G.loc.dis || []).filter(y => y.m === G.m && y.loss >= big)) {
    const D = typeof KS_DIS !== 'undefined' ? KS_DIS[x.k] : null;
    ksHistAdd('disaster', `${ksPrefName(x.pref)}で${D ? D.n : '災害'}の被害`, `復旧に${fmtYen(x.loss)}${x.ins ? `（保険金 ${fmtYen(x.ins)}）` : ''}`, { pref: x.pref, wx: { sn: 'snow', ty: 'storm', fl: 'rain', eq: 'quake' }[x.k] || null });
  }
}
/* 決算のあと：決算の数字と、はじめての黒字・過去最高・格付の節目 */
function ksHistFy(fy) {
  if (!G || G.hist || G.isSub) return;
  ksHistEnsure();
  const st = G.fys[fy];
  if (!st) return;
  const pl = st.pl || {};
  const fys = ksFYList().filter(x => x < fy).map(x => G.fys[x]);
  const startFy = fyOf(KS_START_M);
  const mine = ksFYList().filter(x => x >= startFy && x < fy).map(x => G.fys[x]);
  const hq = ksHistHqPref();
  ksHistAdd('fy', `${ksFyLabel(fy)}の決算`, `${typeof ksSalesName === 'function' ? ksSalesName() : '売上高'} ${fmtYen(pl.sales || 0)}・当期純利益 ${fmtYen(pl.ni || 0)}・格付 ${st.grade || '―'}`, { pref: hq });
  if (pl.ni > 0 && mine.length && mine.every(x => !(x.pl && x.pl.ni > 0)) && fys.some(x => x.pl && x.pl.ni <= 0)) ksHistAdd('best', '就任してはじめての黒字', `当期純利益 ${fmtYen(pl.ni)}`, { snap: false });
  if (fys.length && pl.sales > Math.max(...fys.map(x => (x.pl && x.pl.sales) || 0))) ksHistAdd('best', `過去最高の${typeof ksSalesName === 'function' ? ksSalesName() : '売上高'}`, fmtYen(pl.sales), { snap: false });
  if (fys.length && pl.ord > 0 && pl.ord > Math.max(...fys.map(x => (x.pl && x.pl.ord) || 0))) ksHistAdd('best', '過去最高の経常利益', fmtYen(pl.ord), { snap: false });
  const gh = G.gradeHist || [];
  const prev = gh.length > 1 ? gh[gh.length - 2].g : null;
  if (prev && st.grade && st.grade !== prev) {
    const best = Math.min(...gh.slice(0, -1).map(x => x.g));
    if (st.grade < best) ksHistAdd('grade', `銀行の格付が${st.grade}に（就任してからいちばん良い）`, `${prev}から上がりました`, { snap: false });
    else if (st.grade >= 7 && prev < 7) ksHistAdd('grade', `銀行の格付が${st.grade}に下がった（要注意先）`, '新しい融資は慎重に審査されます', { snap: false });
  }
}
/* 記録した姿を、3Dマップの施設の形に戻す */
function ksHistFacs(e) {
  return (e.snap || []).map(x => ({ id: x.i, kind: x.k, scale: x.s, k: x.n, stage: x.st, work: x.w ? { kind: x.w } : null, hq: !!x.h, store: x.nm || null, n: x.nm || (KS_FAC_KINDS[x.k] ? KS_FAC_KINDS[x.k].n : '施設'), since: x.o ? 11 : Math.max(0, (1 - x.c) * 10), life: 10, cond: x.c, act: x.a, mine: true, co: G.coName, cc: 'jp', pref: e.pref, value: x.s, veh: x.v || null, owned: false, builtM: x.b }));
}
