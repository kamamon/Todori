// 出世モードの業務：四半期ごとの業務を、良い判断・悪い判断・手をつけない、で進めて比べる
//   node test/run_shusse_gyomu.js [人数]
//   ・四半期ごとに、部門と職位に合った業務が回ってくる（担当〜係長は2件、課長からは3件）。部門が変われば業務も変わる
//   ・良い判断を続けた人は、手をつけない人より出世しやすく、悪い判断を続けた人は出世しにくい
//   ・手をつけない（そつなく片づける）と、効き目はない（これまでの出世の釣り合いは変わらない）
//   ・会社の概要をくわしく決めたときは、その業種の言葉で業務がつくられる。保存して読み込んでも業務は残る
const { loadShusse } = require('./load_shusse');
const { solveBest, solveWorst } = require('./gy_solve');
const E = loadShusse();
const api = E.__api;
const N = +process.argv[2] || 30;
let bad = 0;
const ng = m => { bad++; if (bad <= 30) console.log('  NG', m); };
function career(seed, policy, o = {}) {
  E.shNewGame(Object.assign({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'univ', seed }, o));
  const G = api.G;
  let n = 0, tasks = 0, depts = new Set(), sumQ = 0, cnt = 0;
  while (!G.over && n++ < 260) {
    const g = E.shGyEnsure();
    const pend = E.shGyPending();
    const want = G.rank < 3 ? 2 : 3;
    if (pend.length && pend.length !== want && pend.length < 2) ng(`業務の数が${pend.length}件（${want}件のはず）`);
    tasks += pend.length;
    for (const t of pend) {
      depts.add(E.GY_F[t.fid].dept);
      if (policy === 'none') continue;
      if (policy === 'best') solveBest(E, t); else solveWorst(E, t);
      const r = E.shGyDecide(t.id);
      if (!r.ok) { ng(`決められない ${t.fid}：${r.why}`); continue; }
      sumQ += r.q; cnt++;
    }
    E.shBotTurn();
    const c = E.shCheck();
    if (c.length) { ng(`整合性：${c[0]}`); break; }
  }
  return { pres: G.over && G.over.kind === 'president', dir: G.rank >= 8, rank: G.rank, tasks, depts: depts.size, q: cnt ? sumQ / cnt : null };
}
const res = {};
for (const pol of ['best', 'none', 'worst']) {
  const r = { pres: 0, dir: 0, q: 0, tasks: 0, depts: 0 };
  for (let i = 0; i < N; i++) { const x = career(500 + i, pol); r.pres += x.pres ? 1 : 0; r.dir += x.dir ? 1 : 0; r.q += x.q || 0; r.tasks += x.tasks; r.depts += x.depts; }
  res[pol] = r;
  console.log(`${{ best: '良い判断', none: '手をつけない', worst: '悪い判断' }[pol]}：社長 ${Math.round(r.pres / N * 100)}%・取締役 ${Math.round(r.dir / N * 100)}%・一生の業務 平均${Math.round(r.tasks / N)}件・部門の種類 ${(r.depts / N).toFixed(1)}${pol !== 'none' ? `・判断の出来 ${(r.q / N).toFixed(2)}` : ''}`);
}
if (!(res.best.dir > res.none.dir)) ng('良い判断を続けても、取締役になりやすくならない');
if (!(res.worst.dir < res.none.dir)) ng('悪い判断を続けても、取締役になりにくくならない');
if (!(res.best.tasks / N > 200)) ng('一生の業務が少なすぎる');

/* 手をつけないと効き目はない（業務がない場合と、同じ展開になる） */
{
  const sig = () => JSON.stringify([api.G.m, api.G.rank, Math.round(api.G.pts * 1000), Math.round(api.G.rep * 1000), api.G.over && api.G.over.kind]);
  career(901, 'none'); const a = sig();
  const adv = E.shAdvance, ex = E.shExpect;
  E.shAdvance = E.shAdvanceGy0; E.shExpect = E.shExpectGy0;
  E.shNewGame({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'univ', seed: 901 });
  let n = 0; while (!api.G.over && n++ < 260) E.shBotTurn();
  const b = sig();
  E.shAdvance = adv; E.shExpect = ex;
  if (a !== b) ng('業務に手をつけないのに、業務がない場合と展開が変わる');
}

/* 部門ごと・職位ごとの業務 */
{
  E.shNewGame({ name: 'テスト 太郎', ind: 'it', size: 'm', org: 'parent', origin: 'univ', seed: 3 });
  const G = api.G;
  E.shGyEnsure();
  for (const dept of Object.keys(E.SH_DEPT)) {
    G.dept = dept; G.gy.list = []; G.gy.gen = null; G.gy.recent = {};
    E.shGyEnsure();
    for (const t of G.gy.list) { const F = E.GY_F[t.fid]; if (F.dept !== dept && !F.any) ng(`${dept}部門に、${F.dept}の業務「${t.t}」が来た`); }
  }
  G.rank = 9; G.gy.list = []; G.gy.gen = null; G.gy.recent = {};
  E.shGyEnsure();
  if (!G.gy.list.some(t => E.GY_F[t.fid].dept === 'exec')) ng('役員なのに、経営の業務が来ない');
  G.rank = 0; G.gy.list = []; G.gy.gen = null; G.gy.recent = {};
  E.shGyEnsure();
  for (const t of G.gy.list) if (E.GY_F[t.fid].lv[0] > 0) ng(`担当に、職位の高い人の業務「${t.t}」が来た`);
  // 保存して読み込む
  const t0 = G.gy.list[0];
  solveBest(E, t0);
  E.shDeserialize(JSON.parse(JSON.stringify(G)));
  const r = E.shGyDecide(t0.id);
  if (!r.ok || !(r.dq > 0.9)) ng('保存して読み込むと、業務の判断の出来が変わる');
  if (!(api.G.q.gy > 0)) ng('良い判断なのに、今期の成果に入らない');
  const ex = E.shExpect();
  if (!ex.parts.some(p => p[0] === '業務の出来')) ng('成果の見込みに、業務の出来が出ない');
}
console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
