// 会社経営モード：時代の流れ（先進事業の実用化・衰えていく業種）を確かめる
//   node test/run_era.js [all]
//   ・先進事業は100以上。受け継ぐ業種・設備・名前に不備がない。実用化の年は2027年より後で、どの会社でも同じ
//   ・就任の時点（2027年1月）では、先進事業は選べず、M&A・子会社・新規事業の種の候補にも出ない
//   ・実用化の月になると選べるようになり、知らせが出る。生まれたばかりの市場は小さく（0.8倍）、10年ほどで育つ
//   ・衰える業種は、減り始めの年から需要が減り、終わりの年には新しく始められなくなる。発電所は利用率が下がる
//   ・先進事業をそれぞれ始めて動かしても、帳簿の整合性が崩れず、売上が立つ（all：全部。ふだんは4つに1つ）
//   ・カスタムスタートで先取り：開始の画面で選べる・始めたときの市場は約1.02倍で育つ・別の会社には残らない・持株会社の子会社でも効く
const { loadKaisha } = require('./load_kaisha');
const E = loadKaisha();
const api = E.__api;
const all = process.argv.includes('all');
let bad = 0;
const ng = m => { bad++; if (bad <= 40) console.log('  NG', m); };
const step = () => {
  const G = api.G;
  for (const u of E.ksActiveUnits()) { G.curU = u.id; E.KS_ENGINE[E.ksS(u).eng].auto(u); G.curU = null; }
  E.ksAutoFinance();
  E.ksAdvance();
  if (G.closing) E.ksAutoClose();
  G.pendingModals = [];
};
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
const start = (type, seed = 5, sc = 1) => { E.ksNewGameCustom({ units: [{ type, sc }], coName: 'テスト株式会社', ceo: 'テスト 太郎', seed, cond: 'normal', term: 10 }); return api.G; };

/* 1. データ */
{
  start('食品スーパー');
  const e = E.ksEraCheck();
  if (e.length) ng('データの不備：' + e.slice(0, 4).join(' / '));
  const L = E.KS_ERA_LIST;
  if (L.length < 2320) ng(`先進事業が2,320（116の20倍）に足りない（${L.length}）`);
  if (L.some(S => !S.era.tech)) ng('技術に結びついていない先進事業がある');
  if (!(Math.max(...Object.values(E.KS_ERA_TECHS).map(t => t.y)) >= 2950)) ng('3000年ごろまでの技術がない');
  const fields = {};
  for (const S of L) fields[S.era.f] = (fields[S.era.f] || 0) + 1;
  for (const [f, n] of Object.entries(fields)) if (n < 8) ng(`分野 ${f} の先進事業が少ない（${n}）`);
  for (const S of L) {
    if (!(S.d && S.d.length > 30)) ng(`説明が短い ${S.name}`);
    if (!S.prod.length || !S.cust.length) ng(`商品かお客さまがない ${S.name}`);
    if (!S.roles.length) ng(`職種がない ${S.name}`);
    if (E.ksEraBornM(S) < 1) ng(`開始の前に実用化される ${S.name}`);
  }
  for (const k of ['核融合発電所の運営（商用炉）', '誤り耐性量子コンピューターの計算サービス（実用の大規模機）', '量子コンピューターの量産（企業向けの汎用機）']) if (!E.KS_TYPES[k] || !E.KS_TYPES[k].era) ng(`先進事業がない ${k}`);
  const fadeN = sum(E.KS_ERA_FADE, D => D.names.length);
  if (fadeN < 40) ng(`衰える業種が少ない（${fadeN}）`);
  console.log(`先進事業 ${L.length}（${Object.entries(fields).map(([f, n]) => `${E.KS_ERA_FIELDS[f].n}${n}`).join('・')}）・衰える業種 ${fadeN}（${E.KS_ERA_FADE.length}のまとまり）・実用化 ${E.ymLabel(E.ksEraBornM(L[0]))}〜${E.ymLabel(E.ksEraBornM(L[L.length - 1]))}`);
}

/* 2. 就任の時点（2027年1月）：先進事業は選べず、候補にも出ない。まだ衰えていない */
{
  const G = start('食品スーパー', 9);
  const base = E.KS_TYPE_LIST.filter(S => !S.era).length;
  if (E.KS_TYPE_LIST.filter(S => E.ksTypeOpen(S)).length !== base) ng('開始の時点で、先進事業が始められる');
  const sk = E.ksEraSkip('st', null), sk2 = E.ksEraSkip('nu', null);
  for (const S of E.KS_ERA_LIST) { if (!sk.has(S.name)) ng(`開始の画面で先進事業が出る ${S.name}`); if (!sk2.has(S.name)) ng(`新しい事業の画面で、まだ生まれていない先進事業が出る ${S.name}`); }
  const r = E.ksTypeFind('核融合', { skip: sk });
  if (r.list.some(S => S.era)) ng('探しても、まだ生まれていない先進事業が出る');
  // M&A・新規事業の種の候補
  E.ksGrowEnsure && E.ksGrowEnsure();
  for (let i = 0; i < 8; i++) {
    if (typeof E.ksMaFind === 'function' && G.grow) { const L = E.ksMaFind(); if (L.some(c => E.KS_TYPES[c.type].era)) ng('M&Aの候補に、まだ生まれていない先進事業'); }
  }
  // 時代の流れの数（2026年）
  const C = E.ksEraCounts();
  if (C.born || C.fading || C.gone) ng(`就任の時点なのに、実用化・衰えがある ${JSON.stringify(C)}`);
  // 開始の時点のグループ（就任の時点の業種）にも出ない
  if (E.KS_TYPE_LIST.filter(S => !S.era).length !== E.KS_TYPE_LIST.length - E.KS_ERA_LIST.length) ng('先進事業の数が合わない');
}

/* 3. 年が進むと：実用化・知らせ・市場の育ち・衰え */
{
  const G = start('食品スーパー', 11);
  E.ksEraEnsure();
  const L = E.KS_ERA_LIST;
  // 月だけを進めて、知らせを確かめる（事業は動かさない）
  const S0 = L.find(S => S.era.form === 'op'), bm = E.ksEraBornM(S0), T0 = E.KS_ERA_TECHS[S0.era.tech];
  if (E.ksTypeOpen(S0)) ng('実用化の前に始められる');
  const seenNews = [];
  while (G.m < bm) { E.ksEraMonth(); seenNews.push(...G.news.filter(n => n.m === G.m)); G.m++; }
  if (!E.ksTypeOpen(S0)) ng('実用化の月なのに始められない');
  if (!G.news.some(n => n.t.includes(S0.name) && n.t.includes(T0.n) && n.t.includes('実用化'))) ng('実用化の知らせが出ない');
  if (E.ksEraSkip('nu', null).has(S0.name)) ng('実用化されたのに、新しい事業の一覧に出ない');
  // 市場の育ち：0.8倍から、技術の大きさで決まる行き着く先（1.2〜2.6倍）へ。10年で半分を超え、行き着く先を超えない
  for (const S of [S0, E.KS_TYPES['核融合発電所の運営（商用炉）']]) {
    const b = E.ksEraBornM(S), pk = E.KS_ERA_PEAK[S.era.imp];
    const f0 = E.ksEraAdvF(S, b), f10 = E.ksEraAdvF(S, b + 120), f40 = E.ksEraAdvF(S, b + 480);
    if (Math.abs(f0 - 0.8) > 1e-9 || !(f10 > 0.8 + (pk - 0.8) * 0.5) || !(f40 <= pk + 1e-9) || (S.era.sup && 0)) ng(`市場の育ちがおかしい ${S.name} ${f0} ${f10} ${f40}`);
  }
  if (E.KS_TYPES['核融合発電所の運営（商用炉）'].era.imp !== 4) ng('核融合が文明を変える転換になっていない');
  // 衰える業種：減り始めの前は1、途中で下がり、終わりの年に fl、そのあとも fl の6割を下回らない
  for (const D of E.KS_ERA_FADE) {
    const { m0, m1 } = E.ksEraFadeM(D);
    const a = E.ksEraFadeF(D, m0 - 1), b = E.ksEraFadeF(D, Math.round((m0 + m1) / 2)), c = E.ksEraFadeF(D, m1), d = E.ksEraFadeF(D, m1 + 600);
    if (a !== 1 || !(b < 1 && b > D.fl) || Math.abs(c - D.fl) > 0.02 || d < D.fl * 0.6 - 1e-9) ng(`衰えの曲線がおかしい ${D.id} ${a} ${b} ${c} ${d}`);
  }
  // 2045年まで月を進める：知らせ・数・終わった業種は始められない
  const end = E.ksEraMOfYear(2046);
  while (G.m < end) { E.ksEraMonth(); seenNews.push(...G.news.filter(n => n.m === G.m)); G.m++; }
  const C = E.ksEraCounts();
  const expBorn = L.filter(S => E.ksEraBornM(S) <= G.m).length;
  if (C.born !== expBorn) ng(`実用化の数が合わない ${C.born} ${expBorn}`);
  if (!(G.era.annM >= G.m)) ng(`実用化の記録が足りない ${G.era.annM} ${G.m}`);
  const techBorn = Object.values(E.KS_ERA_TECHS).filter(t => E.ksEraBornM(t.opType) <= G.m && E.ksEraBornM(t.opType) > 11);
  const miss = techBorn.filter(t => !seenNews.some(n => n.t.includes(`「${t.n}」`)));
  if (miss.length) ng(`実用化の知らせが出ない技術 ${miss.slice(0, 3).map(t => t.n).join('、')}（${miss.length}）`);
  console.log(`知らせ（〜2046年）：時代の流れ ${seenNews.length}件`);
  if (seenNews.length > 400) ng(`時代の流れの知らせが多すぎる（${seenNews.length}）`);
  const hanko = E.KS_TYPES['印章店（はんこ屋）'];
  if (E.ksTypeOpen(hanko)) ng('終わった業種（はんこ）が始められる');
  if (!E.ksEraSkip('nu', null).has('印章店（はんこ屋）')) ng('終わった業種が新しい事業の一覧に出る');
  if (E.ksEraSkip('st', null).has('印章店（はんこ屋）')) ng('開始の画面で、衰える業種が消えている（就任の時点の姿のはず）');
  console.log(`2046年1月：実用化 ${C.born}／${C.all}・衰退期 ${C.fadeTypes}業種・終わった ${C.goneTypes}業種・新しく始められる業種 ${E.ksEraOpenCount()}`);
  // 同じ年なら、どの会社でも同じ実用化の月
  const g2 = start('ソフトウェア受託開発', 999);
  if (L.some(S => E.ksEraBornM(S) !== E.ksEraBornM(E.KS_TYPES[S.name]))) ng('実用化の月が会社で違う');
  void g2;
}

/* 4. 衰える業種を続けると需要が減る（ガソリンスタンド・2031年〜）。同じ種の、時代の流れなしとくらべる */
{
  const run = era => {
    const G = start('ガソリンスタンド（セルフ式）', 21);
    const save = E.ksEraF;
    if (!era) E.ksEraF = () => 1;
    try {
      const end = E.ksEraMOfYear(2041) + 3;
      while (G.m < end && !G.over) step();
      const e = E.ksCheck();
      if (e.length) ng(`ガソリンスタンド：整合性 ${e.slice(0, 2).join(' / ')}`);
      return sum(G.months.slice(-12), x => x.mg.sales);
    } finally { E.ksEraF = save; }
  };
  const a = run(true), b = run(false);
  console.log(`ガソリンスタンド 2040年度の売上：時代の流れあり ${Math.round(a / 1e4)}万円・なし ${Math.round(b / 1e4)}万円（${(a / b * 100).toFixed(0)}%）`);
  if (!(a < b * 0.9)) ng('衰える業種なのに、売上が減らない');
  // 発電所：ガス火力は2040年から利用率が下がる（ksEraGridF）
  const G = start('ガス火力発電事業（IPP）', 3);
  const u = E.ksActiveUnits()[0];
  G.m = E.ksEraMOfYear(2050);
  if (!(E.ksEraGridF(u) < 0.8)) ng('ガス火力の利用率が下がらない');
  G.m = 0;
}

/* 5. 先進事業を始めて動かす（途中から始める事業と同じ：キャリブレーション → 立ち上げの投資 → 24か月）
      売上が立たないときは、受け継いだ業種を同じ手順で動かしてくらべる（人の採用や広告が要る型は、どちらも0のことがある） */
{
  const runUnit = type => {
    const S = E.KS_TYPES[type];
    const G = start('食品スーパー', 31);
    const u = { id: 'U' + (G.useq + 1), type, n: null, sc: 1, op: {}, staff: {}, invB: {}, kpi: {}, startM: G.m };
    E.KS_ENGINE[S.eng].fresh(u);
    E.ksCalibFresh(u);
    const pl = E.KS_ENGINE[S.eng].plan(u);
    if (!pl || !Array.isArray(pl.items)) return { err: '立ち上げの計画がない' };
    G.useq++;
    G.units.push(u);
    if (typeof E.ksLawAddUnit === 'function') E.ksLawAddUnit(u);
    // 立ち上げの投資（足りない分は増資で入れる）。新しい事業の画面の「投資を実行する」と同じ
    const need = sum(pl.items, x => x.cost) + (pl.deposit || 0);
    if (E.ksB('cash') < need * 1.5) { const add = Math.round(need * 1.5 - E.ksB('cash')); E.ksPost('test', [['cash', add, 0], ['capital', 0, add]], { u: 'HQ', cf: 'equity', desc: 'テストの増資' }); }
    pl.items.forEach((x, i) => E.ksBuyAsset(Object.assign({}, x, { u: u.id }, i === 0 && pl.deposit ? { deposit: pl.deposit } : {})));
    if (!pl.items.length && pl.deposit) E.ksPost('deposit', [['deposit', pl.deposit, 0], ['cash', 0, pl.deposit]], { cf: 'capex', u: u.id });
    const f0 = E.ksEraF(u);
    let sales = 0;
    for (let i = 0; i < 24 && !G.over; i++) { step(); const x = G.months[G.months.length - 1]; sales += ((x.flowU || {})[u.id] || {}).sales || 0; }
    const e = E.ksCheck();
    if (e.length) return { err: '整合性 ' + e.slice(0, 2).join(' / ') };
    const cur = E.ksUnit(u.id);
    if (!cur || cur.closedM) return { err: '事業がなくなった' };
    if (Object.values(cur.kpi || {}).some(v => typeof v === 'number' && Number.isNaN(v))) return { err: '数字が壊れている（NaN）' };
    return { sales, f0 };
  };
  // 受け継ぐ業種と型が同じ事業は、同じ動き方をする：組み合わせごとに一つ（all のときはすべて）
  const seen = new Set();
  const L = E.KS_ERA_LIST.filter(S => { const k = S.era.base + '|' + S.eng; if (!all && seen.has(k)) return false; seen.add(k); return true; });
  let ok = 0, wait = 0;
  const t0 = Date.now();
  for (const S of L) {
    try {
      const r = runUnit(S.name);
      if (r.err) { ng(`${S.name}：${r.err}`); continue; }
      if (S.era && Math.abs(r.f0 - 0.8) > 0.01) ng(`${S.name}：始めたときの市場の倍率が0.8でない（${r.f0}）`);
      if (!(r.sales > 0)) {
        const b = runUnit(S.era.base === S.name ? S.name : (E.KS_ERA_FIX[S.name] || {}).base || S.era.base);
        if (b.sales > 0) ng(`${S.name}：売上が立たない（受け継いだ業種は立つ）`); else wait++;
      }
      ok++;
    } catch (err) { ng(`${S.name}：エラー ${err.message}`); }
  }
  console.log(`先進事業を${L.length}業種始めて24か月：${ok}業種が動いた（うち${wait}業種は、人の採用や広告を決めるまで売上が立たない型）・${((Date.now() - t0) / 1000).toFixed(1)}秒`);
}

/* 6. カスタムスタートで時代を先取り：まだ実用化されていない先進事業から始める（ksEraPioneer は開始の画面の「始める」から呼ばれる） */
{
  const T = '核融合発電所の運営（商用炉）', T2 = '誤り耐性量子コンピューターの計算サービス（実用の大規模機）';
  // 開始の画面：先取りを入れたときだけ、先進事業も選べる
  if (!E.ksEraSkip('st', null).has(T)) ng('先取りなしの開始の画面で、先進事業が出る');
  if (E.ksEraSkip('st', null, { adv: true }).has(T)) ng('先取りを入れた開始の画面で、先進事業が出ない');
  if (E.ksEraSkip('st', null, { adv: true }).has('印章店（はんこ屋）')) ng('先取りの開始の画面で、衰える業種が選べない（就任の時点の姿のはず）');
  const G = start(T, 51, 1);
  const u = E.ksActiveUnits()[0];
  // これまでの4年（就任の前）は、時代の流れを掛けない
  const hist = G.months.filter(x => x.m < E.KS_START_M);
  if (!hist.length) ng('就任の前の月がない');
  const before = E.ksEraF(u);
  if (Math.abs(before - 0.8) > 1e-9) ng(`先取りの前の市場の倍率が0.8でない（${before}）`);
  const list = E.ksEraPioneer([T]);
  if (list.length !== 1) ng('先取りできない');
  if (!E.ksEraEarly(E.KS_TYPES[T])) ng('先取りの記録がない');
  if (!E.ksTypeOpen(E.KS_TYPES[T])) ng('先取りしたのに、新しく始められない');
  if (E.ksTypeOpen(E.KS_TYPES[T2])) ng('先取りしていない先進事業まで、始められる');
  const f0 = E.ksEraF(u);
  { const S = E.KS_TYPES[T], pk = E.KS_ERA_PEAK[S.era.imp], ex = 0.8 + (pk - 0.8) * (1 - Math.exp(-4 / E.KS_ERA_TAU[S.era.imp]));
    if (!(f0 > 1 && Math.abs(f0 - ex) < 0.03)) ng(`先取りして始めたときの市場の倍率がおかしい（${f0}・見込み ${ex}）`); }
  if (!G.news.some(n => /時代を先取り/.test(n.t) && n.t.includes(T))) ng('先取りの知らせがない');
  for (let i = 0; i < 36 && !G.over; i++) step();
  { const e = E.ksCheck(); if (e.length) ng('先取り：整合性 ' + e.slice(0, 2).join(' / ')); }
  const f3 = E.ksEraF(u);
  if (!(f3 > f0)) ng(`先取りした市場が育たない（${f0} → ${f3}）`);
  if (G.news.some(n => n.t.includes(T) && /実用化され/.test(n.t))) ng('先取りした業種に、実用化の知らせがまた出た');
  const ord = sum(G.months.slice(-12), x => x.mg.ord);
  console.log(`先取り（${T}）：市場 ${f0.toFixed(3)} → 3年後 ${f3.toFixed(3)}・直近1年の経常利益 ${Math.round(ord / 1e4)}万円`);
  // 保存と読み込み（記録が残る）
  const saved = JSON.parse(JSON.stringify(G));
  if (!saved.era || !saved.era.early || saved.era.early[T] === undefined) ng('先取りの記録が保存されない');
  // 別の会社を始めると、先取りは引き継がない
  start('食品スーパー', 52);
  E.ksEraEnsure();
  if (E.ksEraEarly(E.KS_TYPES[T]) || E.ksTypeOpen(E.KS_TYPES[T])) ng('別の会社なのに、前の会社の先取りが残っている');
  // 持株会社：子会社の事業として先取りしても、子会社の市場が育つ側になる
  E.ksNewGameCustom({ units: [{ type: T2, sc: 1 }, { type: '食品スーパー', sc: 1 }], coName: 'テスト株式会社', ceo: 'テスト 太郎', seed: 53, cond: 'normal', term: 10, custom: { form: 'hd', pref: 13, capital: 0, cash: 0, debt: null, hqLand: false, eco: 'normal', fx: 0, founded: 0 } });
  E.ksEraPioneer([T2]);
  const sub = E.ksSubs().find(s => E.ksWith(s.st, () => E.ksActiveUnits().some(x => x.type === T2)));
  if (!sub) ng('持株会社の子会社が見つからない');
  else {
    const fs = E.ksWith(sub.st, () => E.ksEraF(E.ksActiveUnits().find(x => x.type === T2)));
    if (!(fs > 1)) ng(`子会社の先取りした事業の市場が0.8のまま（${fs}）`);
    for (let i = 0; i < 6; i++) step();
    const e = E.ksCheck(); if (e.length) ng('持株会社の先取り：整合性 ' + e.slice(0, 2).join(' / '));
  }
}

/* 7. 置き換え：核融合が広がると原子力発電が衰え、さらに後の技術が核融合を置き換える */
{
  const G = start('食品スーパー', 61);
  const N = E.KS_TYPES['原子力発電事業（加圧水型・1基）'];
  const Fu = E.KS_TYPES['核融合発電所の運営（商用炉）'];
  const fu = E.KS_ERA_TECHS.fusion;
  if (!fu || fu.opType !== Fu) ng('核融合の技術と本業が結びついていない');
  if (!N.fades || !N.fades.some(D => D.tech === 'fusion')) ng('原子力発電が核融合に置き換えられない');
  const at = y => { G.m = E.ksEraMOfYear(y); return E.ksEraTypeF(N, G.m); };
  const n30 = at(2030), n60 = at(2060), n80 = at(2080);
  const gone80 = E.ksTypeGone(N);
  G.m = E.ksEraMOfYear(2080);
  const fu80 = E.ksEraAdvF(Fu, G.m);
  console.log(`置き換え：原子力発電の需要 2030年 ${n30.toFixed(2)}・2060年 ${n60.toFixed(2)}・2080年 ${n80.toFixed(2)}（新しく始められない：${gone80}）／核融合発電の市場 2080年 ${fu80.toFixed(2)}`);
  if (!(n30 === 1 && n60 < 0.7 && n80 < 0.2 && gone80)) ng('原子力発電が置き換わらない');
  if (!(fu80 > 2)) ng('核融合発電の市場が原子力発電に代わる大きさに育たない');
  if (!E.ksEraSkip('nu', null).has(N.name)) ng('置き換わった原子力発電が、新しい事業の一覧に出る');
  // 前の技術（小型モジュール炉）も、核融合に置き換えられる
  const smr = E.KS_ERA_TECHS.smr;
  if (!smr.sup || smr.sup.tech !== 'fusion') ng('小型モジュール炉が核融合に置き換えられない');
  G.m = E.ksEraMOfYear(2090);
  if (!E.ksTypeGone(smr.opType)) ng('置き換わった小型モジュール炉が、新しく始められる');
  if (E.ksEraInfo(smr.opType).st !== 'gone') ng('置き換わった先進事業の様子がおかしい');
  // 核融合も、後の技術に置き換えられる
  if (!fu.sup) ng('核融合を置き換える後の技術がない');
  else {
    G.m = E.ksEraMOfYear(fu.sup.y0 - 1);
    const a = E.ksEraAdvF(Fu, G.m);
    G.m = E.ksEraMOfYear(fu.sup.y1 + 1);
    const b = E.ksEraAdvF(Fu, G.m);
    console.log(`核融合 → ${E.KS_ERA_TECHS[fu.sup.tech].n}（${fu.sup.y0}〜${fu.sup.y1}年）：核融合発電の市場 ${a.toFixed(2)} → ${b.toFixed(2)}`);
    if (!(b < a * 0.6)) ng('核融合が後の技術に置き換わらない');
  }
  // どの置き換えも、置き換える技術の実用化より後に始まる
  for (const D of E.KS_ERA_FADE) if (D.tech && !(D.y0 > E.KS_ERA_TECHS[D.tech].y)) ng(`置き換えが技術より先に始まる ${D.id}`);
  for (const t of Object.values(E.KS_ERA_TECHS)) if (t.sup && !(t.sup.y0 > E.KS_ERA_TECHS[t.sup.tech].y && E.KS_ERA_TECHS[t.sup.tech].y > t.y)) ng(`前の技術の置き換えの年がおかしい ${t.id}`);
  // 3000年まで月を進めても、壊れない（数と知らせ）
  G.m = E.KS_START_M; G.era = null; E.ksEraEnsure(); G.news = [];
  const t0 = Date.now();
  const end = E.ksEraMOfYear(3000);
  for (; G.m < end; G.m++) E.ksEraMonth();
  const C = E.ksEraCounts();
  console.log(`3000年：実用化 ${C.born}／${C.all}（技術 ${C.techBorn}／${C.techs}）・衰退期 ${C.fadeTypes}・終わった ${C.goneTypes}・知らせ ${G.news.length}件・${((Date.now() - t0) / 1000).toFixed(1)}秒`);
  if (C.born !== C.all || C.techBorn !== C.techs) ng('3000年までに、すべての技術が実用化されない');
  if (E.ksEraOpenCount() < 1000) ng('3000年に始められる業種が少なすぎる');
}

console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
