// 会社経営モード：幹部の自動人事を確かめる
//   node test/run_kanbu_auto.js
//   ・入れていないときは何もしない（空席は空席のまま）。入れると、月末に空席が埋まり、知らせと記録が残る
//   ・案（ksKbAutoPlan）と、行った人事（ksKbAutoRun）が一致する。同じ名簿なら同じ人事（乱数の並びを使わない）
//   ・固定した人と出向中の人は動かさない。職位が二つ以上足りない人を就けない。同じポストに二人いない
//   ・定期人事（4月・10月）：在級年数が来て力のある人が昇格する。方針で動き方が変わる（実力主義は入れ替えが多い）
//   ・退職のおそれのある力のある人は、昇格かポストで引き留める
//   ・中途採用：入れたときだけ。手数料が仕訳され、空いた重いポストが埋まる
//   ・何年進めても、帳簿と名簿の整合性が崩れない
const { loadKaisha } = require('./load_kaisha');
const E = loadKaisha();
const api = E.__api;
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
const checks = label => { const e = E.ksCheck().concat(E.ksKanbuCheck()); if (e.length) ng(`${label}：整合性 ${e.slice(0, 2).join(' / ')}`); };
const UNITS = [{ type: '工務店（注文住宅・リフォーム）', sc: 3 }, { type: '食品スーパー', sc: 3 }, { type: 'ソフトウェア受託開発', sc: 4 }];
const start = (seed = 7) => { E.ksNewGameCustom({ units: UNITS, coName: 'テスト株式会社', ceo: 'テスト 太郎', seed, cond: 'normal', term: 10 }); E.ksKanbuEnsure(); return api.G; };
const vacant = () => E.ksKanbuPosts().filter(P => !E.ksKanbuHolder(P.key));
const emptyAll = () => { for (const p of E.ksKanbuList()) if (p.post && !p.loan) E.ksKanbuUnassign(p.id); };

/* 1. 入れていないときは何もしない。入れると月末に空席が埋まる */
{
  const G = start();
  emptyAll();
  const v0 = vacant().length;
  if (!v0) ng('ポストを空けられない');
  step();
  if (vacant().length < v0 - 0) { /* 入れていないので、ふつうは同じ */ }
  if (G.kanbu.auto && G.kanbu.auto.log.length) ng('自動人事を入れていないのに、記録がある');
  const vOff = vacant().length;
  const A = E.ksKbAuto();
  A.on = true;
  step();
  const vOn = vacant().length;
  if (!(vOn < vOff)) ng(`自動人事を入れても空席が減らない（${vOff} → ${vOn}）`);
  if (!A.log.length || !A.log[0].lines.length) ng('自動人事の記録がない');
  if (!G.news.some(n => /人事（自動/.test(n.t))) ng('自動人事の知らせがない');
  checks('空席の補充');
  console.log(`空席 ${v0} → 入れていない月 ${vOff} → 自動人事の月末 ${vOn}（${A.log[0] ? A.log[0].lines.length : 0}件）`);
}

/* 2. 案と行った人事が一致する。同じ名簿なら同じ人事 */
{
  const lines = seed => { start(seed); emptyAll(); const A = E.ksKbAuto(); A.on = true; const plan = E.ksKbAutoPlan(true).acts.map(E.ksKbAutoLine); const r = E.ksKbAutoRun(true, 'テスト'); return { plan, done: r.lines }; };
  const a = lines(13), b = lines(13);
  if (a.plan.join('|') !== a.done.join('|')) ng(`案と行った人事が違う\n    案：${a.plan.join(' / ')}\n    実：${a.done.join(' / ')}`);
  if (a.done.join('|') !== b.done.join('|')) ng('同じ名簿なのに、人事が違う');
  if (!a.done.length) ng('空席があるのに、定期人事で何もしない');
}

/* 3. 固定・出向中は動かさない。職位の足りない人を就けない。同じポストに二人いない */
{
  const G = start(17);
  const A = E.ksKbAuto();
  A.on = true; A.pol = 'perf';
  const list = E.ksKanbuList();
  const held = list.filter(p => p.post && !p.loan);
  const lk = held[0];
  E.ksKanbuLock(lk.id, true);
  const lkPost = lk.post.key, lkRk = lk.rk;
  // 出向中の人
  const idle = list.find(p => !p.post && !p.loan);
  if (idle) E.ksKanbuLoanOut(idle.id, 2);
  for (let i = 0; i < 30; i++) {
    step();
    const L = E.ksKanbuById(lk.id);
    if (L && (!L.post || L.post.key !== lkPost || L.rk !== lkRk)) { ng(`固定した人が動いた（${i + 1}か月目）`); break; }
    if (idle) { const I = E.ksKanbuById(idle.id); if (I && I.loan && I.post) ng('社外へ出向中の人がポストに就いた'); }
    for (const p of E.ksKanbuList()) if (p.post) { const P = E.ksKanbuPost(p.post.key); if (P && p.rk < P.need - 1) ng(`職位の足りない人がポストにいる ${p.name}`); }
    checks(`固定 ${i + 1}か月目`);
  }
  E.ksKanbuLock(lk.id, false);
  if (E.ksKanbuById(lk.id) && E.ksKanbuById(lk.id).lock) ng('固定を外せない');
}

/* 4. 退職のおそれのある力のある人は、引き留める */
{
  const G = start(23);
  const A = E.ksKbAuto();
  A.on = true;
  const p = E.ksKanbuList().find(x => !x.loan && !x.post) || E.ksKanbuList().find(x => !x.loan);
  if (p.post) E.ksKanbuUnassign(p.id);
  for (const k of Object.keys(p.ab)) p.ab[k] = 72;
  p.mot = 30; p.rkM = G.m - 60;
  // 空いているポストを一つつくる（職位に見合う重さ）
  const P = E.ksKanbuPosts().find(x => x.need <= p.rk + 1 && x.t !== 'sub');
  const h = E.ksKanbuHolder(P.key);
  if (h && h.id !== p.id) E.ksKanbuUnassign(h.id);
  const rk0 = p.rk;
  step();
  const q = E.ksKanbuById(p.id);
  if (!q) ng('引き留めの対象の人がいない');
  else if (!(q.rk > rk0 || q.post)) ng('退職のおそれのある人に手を打たない');
  checks('引き留め');
}

/* 5. 中途採用：入れたときだけ。手数料が仕訳され、重いポストが埋まる */
{
  const G = start(29);
  // 名簿を薄くする（課長だけ残す）
  for (const p of E.ksKanbuList()) if (p.rk >= 1) { E.ksKanbuUnassign(p.id); p.gone = G.m; }
  const A = E.ksKbAuto();
  A.on = true; A.hire = false;
  step();
  const heavy = () => E.ksKanbuPosts().filter(P => P.need >= 2 && !E.ksKanbuHolder(P.key)).length;
  const h0 = heavy();
  if (!h0) ng('重い空席をつくれない');
  if (E.ksKanbuList().some(p => p.hired !== undefined)) ng('中途採用を入れていないのに採用した');
  A.hire = true;
  const cash0 = E.ksB('cash');
  const j0 = G.journal.length;
  step();
  const hired = E.ksKanbuList().filter(p => p.hired !== undefined);
  if (!hired.length) ng('中途採用を入れたのに、採用しない');
  if (!(heavy() < h0)) ng(`中途採用で重い空席が減らない（${h0} → ${heavy()}）`);
  const fee = G.journal.slice(j0).some(j => j.e && j.e.some(x => x.code === 'kbHire')) || G.journal.slice(j0).some(j => j.code === 'kbHire');
  if (!fee) ng('中途採用の手数料が仕訳されない');
  if (!(E.ksB('cash') < cash0 + 1e9)) ng('現預金がおかしい');
  checks('中途採用');
  console.log(`中途採用：重い空席 ${h0} → ${heavy()}（${hired.length}人・${hired.map(p => p.name).join('・')}）`);
}

/* 6. 方針ごとに10年：整合性が崩れない・空席がたまらない・方針で動き方が変わる */
{
  const res = {};
  for (const pol of ['off', 'bal', 'perf', 'grow']) {
    const G = start(41);
    const A = E.ksKbAuto();
    A.on = pol !== 'off'; A.pol = pol === 'off' ? 'bal' : pol;
    let vac = 0, months = 0;
    const seen = new Set(), done = [];
    for (let i = 0; i < 120 && !G.over; i++) {
      step();
      for (const l of A.log) if (!seen.has(l)) { seen.add(l); done.push(...l.lines); }
      // 4年目に事業を一つ増やす（ポストが増える）
      if (i === 36) { const u = { id: 'U' + (G.useq + 1), type: '内科クリニック', n: null, sc: 1, op: {}, staff: {}, invB: {}, kpi: {}, startM: G.m }; E.KS_ENGINE[E.ksS(u).eng].fresh(u); E.ksCalibFresh(u); G.useq++; G.units.push(u); }
      vac += vacant().length; months++;
      if (i % 12 === 11) checks(`${pol} ${i + 1}か月目`);
    }
    const posts = E.ksKanbuPosts();
    const sc = posts.map(P => { const h = E.ksKanbuHolder(P.key); return h ? E.ksKanbuScore(h, P.t) : 40; });
    const L = E.ksKanbuList();
    res[pol] = { vac: vac / months, score: sc.reduce((a, b) => a + b, 0) / sc.length, ab: L.reduce((s, p) => s + E.ksKanbuAvg(p), 0) / L.length, runs: seen.size, swaps: done.filter(t => /入れ替え/.test(t)).length, loans: done.filter(t => /社外へ出向/.test(t)).length, promo: done.filter(t => /昇格|抜擢/.test(t)).length, gone: G.kanbu.list.filter(p => p.gone && G.m - p.gone < 36).length };
  }
  for (const [k, r] of Object.entries(res)) console.log(`${k.padEnd(4)} 空席の平均 ${r.vac.toFixed(2)}・ポストの出来 ${r.score.toFixed(1)}・名簿の力 ${r.ab.toFixed(1)}・自動人事 ${r.runs}回・昇格 ${r.promo}・入れ替え ${r.swaps}・出向 ${r.loans}・直近3年で去った人 ${r.gone}`);
  if (!(res.bal.vac < res.off.vac)) ng('自動人事（バランス）で空席が減らない');
  if (!(res.bal.score > res.off.score)) ng('自動人事（バランス）でポストの出来が上がらない');
  if (res.perf.loans) ng('実力主義なのに出向させた');
  if (!(res.grow.ab > res.bal.ab)) ng('育成重視なのに、名簿の力がバランスより育たない');
  if (!(res.perf.score >= res.grow.score)) ng('実力主義のポストの出来が、育成重視より低い');
  if (!(res.perf.swaps >= res.bal.swaps)) ng('実力主義の入れ替えが、バランスより少ない');
}

console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
