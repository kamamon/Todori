// 会社経営モード：ライバル会社と季節の出来事を確かめる
//   node test/run_rival.js [-v]
//   ・事業ごとに主なライバルがいて、ときどき値下げをする（期間と深さがおかしくない）。値下げの月は需要が減る
//   ・季節の出来事（猛暑・長梅雨・暖冬…）は、同じ会社・同じ年ならいつも同じ。夏に売れる事業は猛暑の夏に需要が増える
//   ・何年進めても帳簿の整合性が崩れない
const { loadKaisha } = require('./load_kaisha');
const E = loadKaisha();
const api = E.__api;
const verbose = process.argv.includes('-v');
let bad = 0;
const ng = m => { bad++; console.log('  NG', m); };
const advance = n => {
  const G = api.G;
  for (let i = 0; i < n && !G.over; i++) {
    for (const u of E.ksActiveUnits()) { G.curU = u.id; E.KS_ENGINE[E.ksS(u).eng].auto(u); G.curU = null; }
    E.ksAutoFinance();
    E.ksAdvance();
    if (G.closing) E.ksAutoClose();
    G.pendingModals = [];
  }
};
function start(ind, seed) {
  const units = E.KS_LEGACY_TYPE[ind] ? null : [{ type: ind, sc: 1 }];
  E.ksNewGame({ ind: units ? undefined : ind, units, coName: 'テスト', ceo: 'テスト', seed, cond: 'normal' });
  return api.G;
}
const inds = ['ret', 'mfg', 'アイスクリーム製造業（カップ・バー）', '海の家（夏の海水浴場）', 'con', 'スキー場（リフト3基・中規模）'];
let saleNews = 0, wxNews = 0;
for (const ind of inds) {
  if (!E.KS_LEGACY_TYPE[ind] && !E.KS_TYPES[ind]) { console.log(`（業種「${ind}」が見つからないので飛ばす）`); continue; }
  for (const seed of [3, 11]) {
    const G = start(ind, seed);
    const y0 = E.ymOf(G.m).y;
    const wx1 = JSON.stringify([0, 1, 2, 3].map(k => E.ksWxYear(y0 + k)));
    advance(60);
    const e = E.ksCheck();
    if (e.length) ng(`${ind} seed${seed}：整合性 ${e.slice(0, 2).join(' / ')}`);
    // 季節の出来事は、同じ会社・同じ年ならいつ見ても同じ
    const wx2 = JSON.stringify([0, 1, 2, 3].map(k => E.ksWxYear(y0 + k)));
    if (wx1 !== wx2) ng(`${ind} seed${seed}：季節の出来事が途中で変わった`);
    // ライバル
    const rv = (G.rv && G.rv.list) || [];
    for (const u of E.ksActiveUnits()) if (!rv.some(v => v.u === u.id && v.main)) ng(`${ind}：${E.ksUName(u)}に主なライバルがいない`);
    for (const v of rv) {
      if (!v.n || !v.kind) ng(`${ind}：ライバルの名前か型がない ${JSON.stringify(v)}`);
      if (v.sale && !(v.sale.m1 > v.sale.m0 && v.sale.d >= 0.03 && v.sale.d <= 0.08)) ng(`${ind}：値下げの期間か深さがおかしい ${JSON.stringify(v.sale)}`);
    }
    if (new Set(rv.map(v => v.n)).size !== rv.length) ng(`${ind}：同じ名前のライバルがいる`);
    // 需要への掛け算
    for (const u of E.ksActiveUnits()) for (let m = G.m - 60; m < G.m + 12; m++) {
      const f = E.ksDemandAdj(u, m);
      if (!(f > 0.6 && f < 1.4)) ng(`${ind}：需要への掛け算がおかしい ${E.ymLabel(m)} ${f}`);
    }
    saleNews += G.news.filter(n => /値下げを始めます/.test(n.t)).length;
    wxNews += G.news.filter(n => /季節の見通し/.test(n.t)).length;
    if (verbose) console.log(`${ind} seed${seed}: rivals ${rv.map(v => `${v.n}[${v.kind}]${v.sale ? '値下げ中' : ''}`).join('・')} / ${G.news.filter(n => /値下げ|季節の見通し|競合店/.test(n.t)).slice(0, 4).map(n => n.t).join(' | ')}`);
  }
}
// 値下げの月は需要が減る（ライバルの値下げを入れて確かめる）
{
  const G = start('ret', 5);
  advance(2);
  E.ksRivalEnsure();
  const u = E.ksActiveUnits()[0];
  const v = G.rv.list.find(x => x.u === u.id && x.main);
  const f0 = E.ksRivalAdj(u, G.m);
  v.sale = { m0: G.m, m1: G.m + 2, d: 0.06 };
  const f1 = E.ksRivalAdj(u, G.m), f2 = E.ksRivalAdj(u, G.m + 2);
  if (!(f0 === 1 && f1 < 1 && f1 > 0.9 && f2 === 1)) ng(`値下げの需要への効き方がおかしい ${f0} ${f1} ${f2}`);
  advance(3);
  if (E.ksCheck().length) ng('値下げのあとの整合性');
}
// 夏に売れる事業：猛暑の年の8月は需要が増え、冷夏なら減る
{
  const ind = 'アイスクリーム製造業（カップ・バー）';
  if (E.KS_TYPES[ind]) {
    let hot = 0, cool = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const G = start(ind, seed);
      const u = E.ksActiveUnits()[0];
      const y = E.ymOf(G.m).y;
      const W = E.ksWxYear(y + 1);
      const aug = G.m + ((8 - E.calMonth(G.m)) + 12) % 12 + 12; // 来年の8月
      if (E.ymOf(aug).y !== y + 1 || E.calMonth(aug) !== 8) { ng('8月の計算がおかしい'); break; }
      const f = E.ksWxAdj(u, aug);
      if (W.summer === 'hot') { hot++; if (!(f > 1.05)) ng(`猛暑なのにアイスの需要が増えない ${f}`); }
      if (W.summer === 'cool') { cool++; if (!(f < 0.95)) ng(`冷夏なのにアイスの需要が減らない ${f}`); }
      if (!W.summer && Math.abs(f - 1) > 1e-9) ng(`ふつうの夏なのに需要が変わる ${f}`);
    }
    if (!hot || !cool) ng(`40社で猛暑と冷夏の両方が出ない（猛暑${hot}・冷夏${cool}）`);
    console.log(`夏の出来事（40社の来年）：猛暑 ${hot}・冷夏 ${cool}`);
  }
}
if (!saleNews) ng('5年進めても、ライバルの値下げが一度もない');
if (!wxNews) ng('5年進めても、季節の見通しのニュースが一度もない');
console.log(`ライバルの値下げのニュース ${saleNews}件・季節の見通し ${wxNews}件`);
console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
