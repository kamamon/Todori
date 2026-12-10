// 会社経営モード：事業の責任者の設備投資計画（取締役会の議案）と、幹部の力のカスタム編集
//   node test/run_capex.js [-v]
//   ・店の事業は新しい店、設備で能力が決まる事業は設備の増設、ほかの事業は仕組みの刷新の計画が立つ
//   ・承認すると、設備は固定資産（工事中は建設仮勘定）になり、完成すると能力（店・設備）が増える。半分の規模・否決・差し戻し・期限切れ
//   ・計画の出来は立てた人の力で変わる。社長が幹部に計画を立てさせると、翌月の取締役会に上がる
//   ・幹部の名前・力・伸びしろ・やる気・年齢を書き換えられる
//   ・何年進めても整合性が崩れない
const { loadKaisha } = require('./load_kaisha');
const E = loadKaisha();
const api = E.__api;
const verbose = process.argv.includes('-v');
let bad = 0;
const ng = m => { bad++; console.log('  NG', m); };
const step = () => {
  const G = api.G;
  for (const u of E.ksActiveUnits()) { G.curU = u.id; E.KS_ENGINE[E.ksS(u).eng].auto(u); G.curU = null; }
  E.ksAutoFinance();
  E.ksAdvance();
  if (G.closing) E.ksAutoClose();
  G.pendingModals = [];
  if (G.ceoP && G.ceoP.ev.pend) E.ksCeoEvChoose(0);
};
const start = (ind, seed) => { E.ksNewGame({ ind, coName: 'テスト株式会社', ceo: 'テスト 太郎', seed, cond: 'normal' }); E.ksKanbuEnsure(); return api.G; };
const checks = label => {
  const e = E.ksCheck().concat(E.ksKanbuCheck(), E.ksCeoCheck ? E.ksCeoCheck() : []);
  if (e.length) ng(`${label}：整合性 ${e.slice(0, 2).join(' / ')}`);
  return e.length === 0;
};
/* 事業の責任者を決めておく */
const head = u => {
  let p = E.ksCapexHead(u);
  if (!p) { const free = E.ksKanbuList().filter(x => !x.loan).sort((a, b) => b.rk - a.rk)[0]; if (free) { const r = E.ksKanbuAssign(free.id, `unit:${u.id}`); if (!r.ok) ng(`責任者を決められない：${r.why}`); p = E.ksCapexHead(u); } }
  return p;
};
const FA = ['bldg', 'mach', 'veh', 'equip', 'sw', 'land'];
const addCash = amt => E.ksPost('testCash', [['cash', amt, 0], ['miscInc', 0, amt]], { u: 'HQ', cf: 'other', desc: 'テストの資金' });
const capOf = u => {
  const eng = E.ksS(u).eng;
  if (eng === 'shop') return E.ksStoresN(u.op.stores.filter(s => !s.closed));
  if (eng === 'rest') return E.ksStoresN(u.op.shops.filter(s => !s.closed));
  return E.ksEqN(E.ksUA(u).filter(a => E.KS_EQ[a.eq]));
};

/* 1. 事業の型ごとに、計画を立てて承認する */
const modes = {};
const ENG_TYPE = {};
for (const [k, t] of Object.entries(E.KS_TYPES)) if (['cap', 'subs', 'trans'].includes(t.eng) && !ENG_TYPE[t.eng]) ENG_TYPE[t.eng] = k;
const CASES = [['mfg', 11], ['ret', 12], ['food', 13], ['it', 14], ['whl', 15], ['con', 16]].concat(Object.values(ENG_TYPE).map((k, i) => [k, 17 + i, true]));
for (const [ind, seed, custom] of CASES) {
  if (custom) { E.ksNewGameCustom({ units: [{ type: ind, sc: 2 }], coName: 'テスト株式会社', ceo: 'テスト 太郎', cond: 'normal', seed }); E.ksKanbuEnsure(); } else start(ind, seed);
  const G = api.G;
  for (let i = 0; i < 3; i++) step();
  const u = E.ksActiveUnits()[0];
  const p = head(u);
  if (!p) { ng(`${ind}：事業の責任者がいない`); continue; }
  const cap0 = capOf(u), fa0 = E.ksB('cip') + FA.reduce((a, k) => a + E.ksB(k), 0);
  const it = E.ksCapexItemOf(u.id) || E.ksCapexPropose(u, p);
  if (!it) { ng(`${ind}：計画が立たない`); continue; }
  modes[it.plan.mode] = (modes[it.plan.mode] || 0) + 1;
  if (!(it.amt > 0) || !it.plan.items.length) ng(`${ind}：計画の金額か中身がない`);
  if (/\{|undefined|NaN/.test(it.t)) ng(`${ind}：議案の題がおかしい（${it.t}）`);
  // 質問と意見
  for (const q of ['num', 'risk']) { const r = E.ksBoardAsk(it.id, q); if (!r.ok) ng(`${ind}：質問できない ${q}`); }
  if (E.ksBoardOpinions(it).length < 5) ng(`${ind}：取締役の意見がない`);
  // お金を足して承認
  if (E.ksB('cash') < it.amt * 1.3) addCash(it.amt * 2);
  const r = E.ksBoardDecide(it.id, 'ok', null);
  if (!r.ok) { ng(`${ind}：承認できない（${r.why}）`); continue; }
  const fa1 = E.ksB('cip') + FA.reduce((a, k) => a + E.ksB(k), 0);
  if (!(fa1 - fa0 > it.amt * 0.5)) ng(`${ind}：設備が資産にならない（${fa0} → ${fa1}）`);
  if (!G.board.deals.some(d => d.id === it.id && d.kind === 'capex')) ng(`${ind}：進行中の案件にならない`);
  checks(`${ind} 承認の直後`);
  for (let i = 0; i < 14; i++) step();
  const cap1 = capOf(u);
  if (it.plan.mode !== 'sys' && !(cap1 > cap0)) ng(`${ind}：能力（店・設備）が増えない（${cap0} → ${cap1}）`);
  checks(`${ind} 14か月後`);
  if (verbose) console.log(`  ${ind}：${it.t}・${E.fmtYen(it.amt)}・能力 ${cap0} → ${cap1}・出来 ${Math.round(it.q * 100)}%${it.trap ? `・難点 ${it.trapK}` : ''}`);
}
for (const m of ['store', 'eq', 'sys']) if (!modes[m]) ng(`計画の型「${m}」が一度も立たない`);
console.log(`計画の型：${Object.entries(modes).map(([k, v]) => `${k} ${v}`).join('・')}`);

/* 2. 半分の規模・否決・差し戻し・期限切れ・頼んだ計画 */
{
  start('mfg', 21);
  const G = api.G;
  for (let i = 0; i < 3; i++) step();
  const u = E.ksActiveUnits()[0], p = head(u);
  addCash(50e8);
  let it = E.ksCapexPropose(u, p);
  const full = it.amt;
  const mot0 = p.mot;
  let r = E.ksBoardDecide(it.id, 'half', null);
  if (!r.ok) ng(`半分の規模で承認できない（${r.why}）`);
  else if (!(it.paid < full * 0.75)) ng(`半分の規模なのに、金額が減らない（${full} → ${it.paid}）`);
  if (!(p.mot > mot0)) ng('承認されても、立てた人のやる気が上がらない');
  checks('半分の規模');
  it = E.ksCapexPropose(u, p);
  if (it) ng('工事中の事業に、次の計画が立ってしまう');
  // 別の事業・否決
  E.ksNewGame({ ind: 'ret', coName: 'テスト株式会社', ceo: 'テスト 太郎', seed: 22, cond: 'normal' }); E.ksKanbuEnsure();
  for (let i = 0; i < 2; i++) step();
  const u2 = E.ksActiveUnits()[0], p2 = head(u2);
  it = E.ksCapexPropose(u2, p2);
  const m1 = p2.mot;
  r = E.ksBoardDecide(it.id, 'half', null);
  if (r.ok) ng('店の計画を、半分の規模で承認できてしまう');
  r = E.ksBoardDecide(it.id, 'back', null);
  if (!r.ok || !r.back) ng('差し戻せない');
  step();
  r = E.ksBoardDecide(it.id, 'no', null);
  if (!r.ok) ng('否決できない');
  if (!(p2.mot < m1)) ng('否決されても、立てた人のやる気が下がらない');
  // 頼んだ計画は翌月に上がる
  const o = E.ksCapexOrder(p2.id);
  if (!o.ok) ng(`計画を頼めない（${o.why}）`);
  if (E.ksCapexOrder(p2.id).ok) ng('同じ事業に、計画を二度頼めてしまう');
  step();
  const it2 = E.ksCapexItemOf(u2.id);
  if (!it2) ng('頼んだ計画が、翌月の取締役会に上がらない');
  // 期限切れ
  for (let i = 0; i < 4; i++) step();
  if (it2 && it2.status !== 'lapse') ng(`決裁しない計画が期限切れにならない（${it2.status}）`);
  // 事業の責任者でない人には頼めない
  const idle = E.ksKanbuList().find(x => !x.post);
  if (idle && E.ksCapexOrder(idle.id).ok) ng('ポストのない人に、計画を頼めてしまう');
  checks('否決・差し戻し・期限切れ');
}

/* 3. 計画の出来は、立てた人の力で変わる（同じ事業で、力の高い人と低い人） */
{
  start('mfg', 31);
  for (let i = 0; i < 2; i++) step();
  const u = E.ksActiveUnits()[0], p = head(u);
  const q = lv => { for (const k of Object.keys(p.ab)) p.ab[k] = lv; let s = 0, t = 0; for (let i = 0; i < 60; i++) { const d = E.ksCapexDraft(u, p); s += d.q; t += d.trap ? 1 : 0; } return { q: s / 60, trap: t / 60 }; };
  const lo = q(25), hi = q(90);
  if (!(hi.q > lo.q + 0.2)) ng(`力の高い人の計画のほうが、出来がよいはず（${lo.q.toFixed(2)} → ${hi.q.toFixed(2)}）`);
  if (!(hi.trap < lo.trap)) ng(`力の高い人の計画のほうが、難点が少ないはず（${lo.trap.toFixed(2)} → ${hi.trap.toFixed(2)}）`);
  console.log(`計画の出来：力25 ${Math.round(lo.q * 100)}%（難点 ${Math.round(lo.trap * 100)}%）→ 力90 ${Math.round(hi.q * 100)}%（難点 ${Math.round(hi.trap * 100)}%）`);
}

/* 4. 幹部のカスタム編集 */
{
  start('whl', 41);
  const p = E.ksKanbuList()[0];
  let r = E.ksKanbuEdit(p.id, { name: '編集 太郎', ab: { lead: 99, plan: 1, sales: 70, ops: 70, people: 70 }, pot: 1.6, mot: 90, age: 35 });
  if (!r.ok) ng(`幹部を書き換えられない（${r.why}）`);
  if (p.name !== '編集 太郎' || p.ab.lead !== 99 || p.ab.plan !== 1 || p.pot !== 1.6 || p.mot !== 90 || E.ksKanbuAge(p) !== 35) ng(`書き換えが入らない（${JSON.stringify({ n: p.name, ab: p.ab, pot: p.pot, mot: p.mot, age: E.ksKanbuAge(p) })}）`);
  const other = E.ksKanbuList()[1];
  r = E.ksKanbuEdit(other.id, { name: '編集 太郎' });
  if (r.ok) ng('同じ名前に書き換えられてしまう');
  r = E.ksKanbuEdit(other.id, { name: '  ' });
  if (r.ok) ng('名前を空にできてしまう');
  for (let i = 0; i < 12; i++) step();
  checks('幹部のカスタム編集');
}

/* 5. 何年進めても崩れない（ひとりでに上がる計画を承認し続ける） */
for (const [ind, seed] of [['mfg', 51], ['ret', 52]]) {
  start(ind, seed);
  const G = api.G;
  let ok = 0;
  for (let m = 0; m < 60 && !G.over; m++) {
    step();
    for (const it of E.ksBoardOpen()) {
      if (it.kind === 'capex') { if (E.ksB('cash') > it.amt * 1.5 && E.ksBoardDecide(it.id, 'ok', null).ok) ok++; }
      else E.ksBoardDecide(it.id, 'no', null);
    }
    if (!checks(`${ind} ${m}か月`)) break;
  }
  console.log(`${ind} 5年：設備投資計画を${ok}件承認・${G.over ? '破綻' : '続いている'}`);
}

console.log(bad ? `\n${bad}件の問題` : '\nOK：設備投資計画と幹部のカスタム編集は正しく動いています');
process.exit(bad ? 1 : 0);
