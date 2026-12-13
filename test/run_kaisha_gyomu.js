// 会社経営モードの業務：すべての事業の型で、毎月の業務を判断して進める
//   node test/run_kaisha_gyomu.js [月数]
//   ・毎月、業務が回ってくる（量の設定どおり）。判断しなかった業務は月末に任せたことになる
//   ・いちばん良い判断を続けた会社は、任せきりの会社より利益が多く、いちばん悪い判断を続けた会社より多い
//   ・値段・原価の効き目が仕訳になる。上限を超えない。帳簿・名簿・業務の整合性が崩れない
//   ・持株会社（自分の事業がない）でも、子会社の事業の業務が回ってくる
const { loadKaisha } = require('./load_kaisha');
const { solveBest, solveWorst } = require('./gy_solve');
const E = loadKaisha();
const api = E.__api;
const MONTHS = +process.argv[2] || 18;
let bad = 0;
const ng = m => { bad++; if (bad <= 30) console.log('  NG', m); };
const step = () => {
  const G = api.G;
  for (const u of E.ksActiveUnits()) { G.curU = u.id; E.KS_ENGINE[E.ksS(u).eng].auto(u); G.curU = null; }
  E.ksAutoFinance();
  E.ksAdvance();
  if (G.closing) E.ksAutoClose();
  G.pendingModals = [];
};
const checks = label => {
  const e = E.ksCheck().concat(E.ksGyCheck());
  if (e.length) ng(`${label}：整合性 ${e.slice(0, 2).join(' / ')}`);
};
// 事業の型ごとに、業種を1つずつ
const byEng = {};
for (const [k, S] of Object.entries(E.KS_TYPES)) if (!byEng[S.eng] && !S.legacy) byEng[S.eng] = k;
const types = Object.values(byEng);
console.log('業種：', types.join('・'));

function run(type, seed, policy, vol = 2) {
  E.ksNewGameCustom({ units: [{ type, sc: 1 }], coName: '株式会社テスト', ceo: 'テスト 太郎', seed, cond: 'normal', term: 10 });
  const G = api.G;
  E.ksGy().vol = vol;
  let n = 0, self = 0, sumQ = 0, posted = 0;
  const p0 = [];
  for (let i = 0; i < MONTHS && !G.over; i++) {
    const g = E.ksGyEnsure();
    const pend = E.ksGyPending();
    if (pend.length !== E.KS_GY_VOL[vol][0] && i > 0) ng(`${type}：業務の数が${pend.length}（${E.KS_GY_VOL[vol][0]}のはず）`);
    n += pend.length;
    for (const t of pend) {
      if (policy === 'deleg') continue;
      if (policy === 'best') solveBest(E, t); else solveWorst(E, t);
      const r = E.ksGyDecide(t.id);
      if (!r.ok) { ng(`${type}/${t.fid}：決められない（${r.why}）`); continue; }
      self++; sumQ += r.q;
      if (!Array.isArray(r.fx)) ng(`${t.fid}：効き目の一覧がない`);
    }
    step();
    checks(`${type} ${policy} ${i}か月目`);
    const j = G.journal[G.journal.length - 1];
    if (j && j.e.some(x => x.code === 'gyPrice' || x.code === 'gyCogs')) posted++;
  }
  if (G.gy.list.some(t => t.done)) ng(`${type}：終わった業務が一覧に残っている`);
  const fy = sum(G.months.slice(-12), x => (x.mg && x.mg.ord) || 0);
  return { n, self, q: self ? sumQ / self : null, op: fy, cash: E.ksB('cash'), posted, log: G.gy.log.length };
}
const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
let wins = 0, tot = 0;
for (const type of types) {
  for (const seed of [11, 23]) {
    const b = run(type, seed, 'best'), d = run(type, seed, 'deleg'), w = run(type, seed, 'worst');
    tot++;
    if (b.op > d.op && d.op > w.op) wins++;
    console.log(`${type.slice(0, 18).padEnd(18, '　')} 種${seed}：業務${b.n}件 良い判断の出来${b.q.toFixed(2)} 悪い判断${w.q.toFixed(2)}｜1年の経常利益 良い${fmtM(b.op)} 任せ${fmtM(d.op)} 悪い${fmtM(w.op)}｜値段・原価の仕訳の月${b.posted}`);
    if (!(b.q > 0.8)) ng(`${type}：良い判断の出来が低い`);
    if (!(w.q < 0.35)) ng(`${type}：悪い判断の出来が高い`);
    if (!(b.op >= w.op)) ng(`${type}：良い判断の会社の利益が、悪い判断の会社より少ない`);
  }
}
function fmtM(x) { return `${(x / 1e6).toFixed(1)}百万`; }
console.log(`良い＞任せ＞悪い の順になった組：${wins}/${tot}`);
if (wins < tot * 0.6) ng('判断の良し悪しが、利益にあまり効いていない');

/* 量の設定 */
{
  const r = run(types[0], 5, 'deleg', 3);
  if (r.n < 6 * (MONTHS - 1)) ng(`多めにしても、業務が増えない（${r.n}）`);
  const r1 = run(types[0], 5, 'deleg', 1);
  if (r1.n > 2 * MONTHS + 2) ng(`少なめにしても、業務が減らない（${r1.n}）`);
}

/* 持株会社（自分の事業がない）：子会社の事業の業務 */
{
  E.ksNewGameCustom({ units: [{ type: types[2], sc: 2 }, { type: types[0], sc: 1 }], coName: '株式会社テスト', ceo: 'テスト 太郎', seed: 7, cond: 'normal', term: 10, custom: { on: true, form: 'hd', pref: 13 } });
  const G = api.G;
  if (E.ksActiveUnits().length) console.log('  （持株会社でも自分の事業がある形）');
  let got = 0;
  for (let i = 0; i < 6; i++) {
    E.ksGyEnsure();
    const pend = E.ksGyPending();
    got += pend.length;
    for (const t of pend.slice(0, 2)) { solveBest(E, t); const r = E.ksGyDecide(t.id); if (!r.ok) ng(`持株会社：決められない ${r.why}`); }
    step();
    checks(`持株会社 ${i}か月目`);
  }
  if (!got) ng('持株会社で、業務が回ってこない');
  else console.log(`持株会社：6か月で業務${got}件（${G.gy.log.slice(0, 2).map(x => x.un).join('・')}）`);
}

/* 保存して読み込んでも残る */
{
  E.ksNewGameCustom({ units: [{ type: types[1], sc: 1 }], coName: '株式会社テスト', ceo: 'テスト 太郎', seed: 9, cond: 'normal', term: 10 });
  E.ksGyEnsure();
  const t = E.ksGyPending()[0];
  solveBest(E, t);
  const s = JSON.stringify(api.G);
  api.G = JSON.parse(s);
  const t2 = E.ksGyFind(t.id);
  if (!t2) ng('保存して読み込むと、業務が消える');
  else { const r = E.ksGyDecide(t2.id); if (!r.ok || !(r.dq > 0.9)) ng('保存して読み込んだ業務で、判断の出来が変わる'); }
}
console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
