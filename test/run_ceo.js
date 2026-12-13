// 会社経営モード：社長の手帳（社長本人・社長の時間・社長の一手・社長の出来事・会長とホールディングス・人脈・能力の効き目）と、出世モードからの引き継ぎを確かめる
//   node test/run_ceo.js [-v]
//   ・出来事のデータが正しい。どの出来事のどの選択肢を選んでも、帳簿と名簿の整合性が崩れない
//   ・社長の時間・社長の一手が効く（満足度・銀行との関係と金利・幹部のやる気・取締役会の信任・需要）
//   ・後継の社長を立てて会長になる。持株会社ではホールディングスの社長・会長。子会社の事業にも効く
//   ・出世モードで社長になった本人と同期・前の社長・恩師が、そのまま会社経営モードに引き継がれる
//   ・社長の12の能力が、需要・離職・労災・金利・幹部の伸びなど、経営そのものに効く（会長は6割・子会社には届く強さの分）
//   ・何年進めても整合性が崩れない
const { loadKaisha } = require('./load_kaisha');
const { loadShusse } = require('./load_shusse');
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
};
const start = (ind, seed, o = {}) => { E.ksNewGame(Object.assign({ ind, coName: 'テスト株式会社', ceo: 'テスト 太郎', seed, cond: 'normal' }, o)); return api.G; };
const checks = label => {
  const e = E.ksCheck().concat(E.ksKanbuCheck(), E.ksCeoCheck());
  if (e.length) ng(`${label}：整合性 ${e.slice(0, 2).join(' / ')}`);
  return e.length === 0;
};
const AB = Object.keys(E.KS_CEO_AB);

/* 1. データ */
{
  const FX = new Set(['t', 'cost', 'dem', 'es', 'esM', 'trust', 'rep', 'fat', 'bank', 'mot', 'motK', 'boost', 'wage', 'nbd', 'rel', 'ally', 'out', 'xp', 'do', 'inc', 'sScore', 'sRel', 'hon']);
  for (const [id, ev] of Object.entries(E.KS_CEO_EV)) {
    if (!ev.t || !ev.d || !ev.ch || ev.ch.length < 2) ng(`${id}：見出し・説明・選択肢が足りない`);
    for (const ch of ev.ch || []) {
      if (!ch.l || !ch.ok || !ch.ok.t) ng(`${id}：選択肢に見出しか結果がない`);
      if (ch.ck) {
        const w = Object.values(ch.ck).reduce((a, b) => a + b, 0);
        if (Math.abs(w - 1) > 0.01) ng(`${id}：判定の重みの合計が1でない（${w}）`);
        for (const k of Object.keys(ch.ck)) if (!AB.includes(k)) ng(`${id}：知らない能力 ${k}`);
        if (!(ch.df > 0) || !ch.ng || !ch.ng.t) ng(`${id}：むずかしさか、失敗したときの結果がない`);
      }
      for (const fx of [ch.ok, ch.ng]) for (const k of Object.keys(fx || {})) if (!FX.has(k)) ng(`${id}：知らない結果の項目 ${k}`);
    }
  }
  for (const [id, A] of Object.entries(E.KS_CEO_ACT)) { const w = Object.values(A.w).reduce((a, b) => a + b, 0); if (id !== 'rest' && Math.abs(w - 1) > 0.01) ng(`社長の時間 ${id}：重みの合計が1でない`); }
  const cnt = o => Object.values(E.KS_CEO_EV).filter(e => (e.only || '') === o).length;
  if (Object.keys(E.KS_CEO_EV).length < 160) ng(`社長の出来事が少ない（${Object.keys(E.KS_CEO_EV).length}件）`);
  console.log(`データ：社長の出来事 ${Object.keys(E.KS_CEO_EV).length}件（社長のとき ${cnt('pres')}・会長のとき ${cnt('chair')}・持株会社 ${cnt('hd')}・どちらでも ${cnt('')}）・社長の一手 ${Object.keys(E.KS_CEO_MOVE).length}・社長の時間 ${Object.keys(E.KS_CEO_ACT).length}`);
}

/* 引き継ぎの荷物（出世モードのエンジンで、能力の高い人を社長まで進めてつくる） */
function careerPack(seed) {
  const S = loadShusse(), sa = S.__api;
  const cu = Object.fromEntries(Object.keys(S.SH_AB).map(k => [k, 88]));
  for (let s = seed; s < seed + 30; s++) {
    S.shNewGame({ name: '汐見 花子', origin: 'univ', custom: cu, ind: 'whl', size: 'm', org: 'parent', seed: s, face: 3 });
    const G = sa.G;
    // 恩師と、関係のよい上司を確かにつくる
    G.flags.mentor = true; G.flags.mentorName = '大河内 正';
    let n = 0;
    while (!G.over && n++ < 260) { if (G.boss) G.boss.rel = Math.max(G.boss.rel, 62); S.shBotTurn(); }
    if (G.over && G.over.kind === 'president') {
      // 同期：一人は味方、一人は部長級、一人は社長の座を争った役員（反対派）
      G.rivals[0].ally = true; G.rivals[0].rank = 2; G.rivals[1].rank = Math.max(G.rivals[1].rank, 5); G.rivals[1].ally = false; G.rivals[2].rank = 9; G.rivals[2].ally = false; G.flags.raceRival = G.rivals[2].name;
      return JSON.parse(JSON.stringify(S.shCareerPack()));
    }
  }
  return null;
}

/* 2. 出世モードからの引き継ぎ */
{
  const pack = careerPack(1);
  if (!pack) ng('能力の高い人でも、30回で一度も社長になれない');
  else {
    const kinds = pack.people.map(x => x.kind).join(',');
    if (!/doki.*doki.*doki/.test(kinds) || !kinds.includes('pred') || !kinds.includes('mentor')) ng(`引き継ぐ人がそろっていない（${kinds}）`);
    if (!pack.path.length || pack.path[pack.path.length - 1][0] !== '社長') ng('歩みの最後が社長になっていない');
    const G = start('whl', pack.seed, { coName: `株式会社${pack.coName}`, ceo: pack.name });
    const P = E.ksCeoAdopt(pack);
    if (!P || P.name !== pack.name) ng('本人が引き継がれていない');
    for (const k of AB) if (Math.abs(P.ab[k] - pack.ab[k]) > 0.11) ng(`能力 ${k} が引き継がれていない（${pack.ab[k]} → ${P.ab[k]}）`);
    if (!P.career || P.career.ach.length !== pack.ach.length || P.career.path.length !== pack.path.length) ng('経歴（実績・歩み）が引き継がれていない');
    if (P.age0 !== pack.age) ng('年齢が引き継がれていない');
    const doki = E.ksCeoPeople('doki');
    if (doki.length !== 3) ng(`同期が3人いない（${doki.length}）`);
    for (const x of doki) {
      const r = pack.people.find(y => y.name === x.name);
      const want = r.rank >= 8 ? 'board' : r.rank >= 3 ? 'kanbu' : 'staff';
      if (x.seat !== want) ng(`${x.name}（${r.rankN}）の席が ${x.seat}（${want} のはず）`);
      if (x.seat === 'kanbu' && !E.ksKanbuList().some(p => p.id === x.kid && p.doki === x.id && p.name === x.name)) ng(`${x.name}が幹部の名簿にいない`);
      if (r.ally !== x.ally) ng(`${x.name}の味方かどうかが引き継がれていない`);
    }
    if (!E.ksCeoPeople('pred').some(x => x.seat === 'chair')) ng('前の社長が会長の席にいない');
    // 取締役会：会長（と役員の同期）が意見を言う
    const it = E.ksBoardPropose('tieup', { uid: E.ksActiveUnits()[0].id, f: 0.05, dur: 12, amt: 100e4, q: 1, trap: false });
    const ops = E.ksBoardOpinions(it);
    const extra = ops.filter(o => o.pid);
    if (extra.length !== E.ksCeoPeople().filter(x => x.seat === 'board' || x.seat === 'chair').length) ng('取締役会の席にいる人の意見の数が合わない');
    // 就任の所信表明は、初めの月に来る
    step();
    const pend = P.ev.pend;
    if (!pend || pend.id !== 'shoshin') ng(`初めの月に所信表明が来ない（${pend && pend.id}）`);
    else E.ksCeoEvChoose(1);
    for (let i = 0; i < 36 && !G.over; i++) { step(); if (P.ev.pend) E.ksCeoEvChoose(i % E.KS_CEO_EV[P.ev.pend.id].ch.length); }
    checks('引き継いで3年');
    console.log(`引き継ぎ：${pack.name}（${pack.originN}・${pack.age}歳で社長）・実績${pack.ach.length}件・同期 ${doki.map(x => `${x.name}（${x.seat}${x.ally ? '・味方' : ''}）`).join('・')}・会長 ${E.ksCeoPeople('pred').map(x => x.name).join('')}`);
  }
}

/* 3. 社長の時間と社長の一手 */
{
  const G = start('mfg', 21);
  const P = E.ksCeoEnsure();
  E.ksKanbuEnsure();
  // 現場を回ると、満足度の内訳に足される
  E.ksCeoSetPlan(0, 'genba'); E.ksCeoSetPlan(1, 'genba');
  if (!E.ksHrEsParts().some(p => /現場を回って/.test(p[0]) && p[1] > 0)) ng('現場を回っても、満足度の内訳に出ない');
  // 銀行と会うと、関係がよくなり、新しい借入の金利が下がる
  const r0 = E.ksLoanRate('mirai', 5, 60);
  E.ksCeoSetPlan(0, 'bank'); E.ksCeoSetPlan(1, 'bank');
  for (let i = 0; i < 18; i++) { step(); P.fat = 20; if (P.ev.pend) E.ksCeoEvChoose(0); }
  const r1 = E.ksLoanRate('mirai', G.grade || 5, 60), r1b = E.ksLoanRateCeo0 ? null : null;
  if (!(G.banks.mirai.rel > 60)) ng('銀行と会っても、関係がよくならない');
  if (verbose) console.log(`  銀行：関係 ${Math.round(G.banks.mirai.rel)}・金利 ${r0}% → ${r1}%（格付 ${G.grade}）`);
  // トップ営業は、選んだ事業の需要を上げる
  const u = E.ksActiveUnits()[0];
  E.ksCeoSetPlan(0, 'desk'); E.ksCeoSetPlan(1, 'desk');
  const a0 = E.ksCeoAdj(u);
  E.ksCeoSetPlan(0, 'sales'); E.ksCeoSetSalesU(u.id);
  const a1 = E.ksCeoAdj(u);
  if (!(a1 > a0)) ng(`トップ営業が需要に効いていない（${a0} → ${a1}）`);
  // 疲れ：休まずに動き続けると、いつか倒れる
  E.ksCeoSetPlan(0, 'sales'); E.ksCeoSetPlan(1, 'gaibu');
  let sick = false;
  for (let i = 0; i < 24 && !sick; i++) { step(); if (P.sickM === G.m) sick = true; } // 出来事には答えない（休む選択肢で疲れが取れてしまうので）
  if (!sick) ng('休まずに動き続けても、倒れない');
  E.ksCeoSetPlan(0, 'rest'); E.ksCeoSetPlan(1, 'desk');
  const f0 = P.fat; step(); if (P.ev.pend) E.ksCeoEvChoose(0);
  if (!(P.fat < f0)) ng('休んでも疲れが取れない');
  // 社長の一手：全社集会は満足度、幹部合宿はやる気。間をあけないと、もう一度はできない
  const mot0 = E.ksKanbuList().reduce((a, p) => a + p.mot, 0);
  const r = E.ksCeoMove('camp');
  if (!r.ok) ng('幹部合宿ができない：' + r.why);
  if (!(E.ksKanbuList().reduce((a, p) => a + p.mot, 0) > mot0)) ng('幹部合宿で、やる気が上がらない');
  if (E.ksCeoMove('camp').ok) ng('幹部合宿を、すぐにもう一度できた');
  if (!E.ksCeoMove('rally').ok || !E.ksHrEsParts().some(p => p[0] === '全社集会')) ng('全社集会が満足度の内訳に出ない');
  if (E.ksCeoMove('doki').ok) ng('同期がいないのに、同期と飲めた');
  checks('社長の時間と一手');
}

/* 4. どの出来事・どの選択肢でも、整合性が崩れない（社長・会長・持株会社の社長・持株会社の会長の4つの会社で試す） */
{
  const pack = careerPack(40);
  const prep = G => {
    const P = E.ksCeoEnsure();
    if (pack) E.ksCeoAdopt(JSON.parse(JSON.stringify(pack)));
    const P2 = E.ksCeoEnsure();
    for (let i = 0; i < 30; i++) { step(); if (P2.ev.pend) E.ksCeoEvChoose(0); }
    P2.m0 = G.m - 12 * 8; P2.age0 = 62; P2.rep = 70; P2.fat = 50;
    E.ksBoardBook().trust = 62;
    E.ksKanbuEnsure();
    if (!E.ksCeoSuccCands().length) { const p = E.ksKanbuMake(G.kanbu, 3, k => E.ksRvHash(`c|${k}`)); G.kanbu.list.push(p); }
    return JSON.stringify(api.G);
  };
  const toChair = b => { api.G = JSON.parse(b); const c = E.ksCeoSuccCands()[0]; const r = E.ksCeoAppoint(c.key); if (!r.ok) ng('試験の会社で会長になれない：' + r.why); return JSON.stringify(api.G); };
  const bases = {};
  start('whl', 33); bases.pres = prep(api.G);
  start('food', 35); bases.presC = prep(api.G); // お客さま相手の事業
  bases.chair = toChair(bases.pres);
  E.ksNewGameCustom({ units: [{ type: E.KS_LEGACY_TYPE.mfg, sc: 3 }, { type: E.KS_LEGACY_TYPE.whl, sc: 2 }, { type: E.KS_LEGACY_TYPE.food, sc: 2 }], coName: '株式会社テスト', ceo: 'テスト 太郎', cond: 'normal', seed: 34, custom: { form: 'hd' } });
  bases.hd = prep(api.G);
  bases.hdChair = toChair(bases.hd);
  // 会社の大きさ（年商10億円・20人）と上場の条件は、試すあいだだけ満たしたことにする
  const orig = { sales: E.ksCeoSales, head: E.ksCeoHead, listed: E.ksListed };
  const stub = ev => { E.ksCeoSales = () => Math.max(orig.sales(), 12e8); E.ksCeoHead = () => Math.max(orig.head(), 40); if ((ev.need || []).includes('listed') || ev === E.KS_CEO_EV.kabunushi) E.ksListed = () => true; };
  const unstub = () => { E.ksCeoSales = orig.sales; E.ksCeoHead = orig.head; E.ksListed = orig.listed; };
  // 立場の違う出来事は起きない
  for (const [bk, bad] of [['pres', 'chair'], ['chair', 'pres'], ['pres', 'hd'], ['chair', 'hd']]) {
    api.G = JSON.parse(bases[bk]); stub({});
    const wrong = Object.entries(E.KS_CEO_EV).filter(([, e]) => e.only === bad && e.cond()).map(([id]) => id);
    unstub();
    if (wrong.length) ng(`${bk}の会社で、${bad}の出来事が起きうる（${wrong.slice(0, 4).join('・')}）`);
  }
  const SETUP = {
    kainin: () => { E.ksBoardBook().trust = 25; },
    dokirev: () => { for (const x of E.ksCeoPeople('doki')) if (x.seat === 'board') { x.ally = false; x.rel = 40; } },
    dokihelp: () => { const x = E.ksCeoPeople('doki').find(q => q.seat === 'board' || q.seat === 'kanbu'); if (x) x.ally = true; },
    c_hokoku: () => { api.G.ceoP.succ.rel = 40; },
    c_kaicho_kenko: () => { api.G.ceoP.fat = 60; },
  };
  // 設備投資の出来事：稼働の高い事業・完成した設備・埋まらない設備
  const cxU = () => { const u = E.ksActiveUnits()[0]; if (u.kpi) { u.kpi.util = 0.95; u.kpi.capF = 0.9; } else u.kpi = { util: 0.95, capF: 0.9 }; if (!E.ksCapexHead(u)) { const p = E.ksKanbuList().find(x => !x.loan); E.ksKanbuAssign(p.id, `unit:${u.id}`); } return u; };
  SETUP.cx_soudan = () => { cxU(); };
  SETUP.cx_kansei = () => { const u = cxU(); E.ksBoardBook().deals.push({ id: 'BX1', kind: 'capex', uid: u.id, t: 'テストの設備', m0: api.G.m, dur: 36, ramp: 6, f: 0.03, q: 1, st: 'run', told: false, amt: 1e7, mode: 'eq' }); };
  SETUP.cx_teitai = () => { const u = cxU(); E.ksBoardBook().deals.push({ id: 'BX2', kind: 'capex', uid: u.id, t: 'テストの設備', m0: api.G.m - 7, dur: 36, ramp: 6, f: 0.03, q: 0.6, st: 'run', told: true, amt: 1e7, mode: 'eq' }); };
  // 特殊能力の S の出来事：条件をそろえる
  for (const t of E.TK_LIST.filter(x => x.r === 3)) SETUP[`tkS_${t.id}`] = () => {
    const P = api.G.ceoP, T = E.ksCeoTk();
    if (t.line) { E.tkGive(T, `${t.line}3`, api.G.m, ''); P.ab[t.line] = 90; T.cnt[t.line] = 50; }
    else if (t.id === 'tenun') { E.tkGive(T, 'kyoun', api.G.m, ''); T.low = 20; }
    else { for (const id of ['nego3', 'pres3', 'lead3']) E.tkGive(T, id, api.G.m, ''); P.m0 = api.G.m - 12 * 8; P.rep = 80; E.ksCeoTkState(T); }
  };
  // 能力の上限の壁：能力を上限まで上げておく
  for (const k of Object.keys(E.KS_CEO_AB)) {
    SETUP[`abcap_${k}_1`] = () => { const P = api.G.ceoP; P.abCap = Object.assign({}, P.abCap); delete P.abCap[k]; P.abCapTry = {}; P.ab[k] = 99; };
    SETUP[`abcap_${k}_2`] = () => { const P = api.G.ceoP; P.abCap = Object.assign({}, P.abCap, { [k]: 110 }); P.abCapTry = {}; P.ab[k] = 110; };
  }
  let tried = 0, skipped = [];
  const used = { pres: 0, presC: 0, chair: 0, hd: 0, hdChair: 0 };
  for (const [id, ev] of Object.entries(E.KS_CEO_EV)) {
    const order = ev.only === 'chair' ? ['chair', 'hdChair'] : ev.only === 'hd' ? ['hd', 'hdChair'] : ['pres', 'presC', 'chair', 'hd'];
    let bk = null;
    for (const k of order) {
      api.G = JSON.parse(bases[k]); (SETUP[id] || (() => 0))(); stub(ev);
      const okc = id === 'hikinuki' || !ev.cond || ev.cond();
      unstub();
      if (okc) { bk = k; break; }
    }
    if (!bk) { skipped.push(id); continue; }
    used[bk]++;
    for (let i = 0; i < ev.ch.length; i++) {
      api.G = JSON.parse(bases[bk]);
      (SETUP[id] || (() => 0))();
      delete api.G.ceoP.ev.cnt[id];
      stub(ev);
      if (!E.ksCeoEvStart(id)) { unstub(); ng(`${id}：始められない`); break; }
      const pend = api.G.ceoP.ev.pend;
      const d = E.ksCeoEvCtxText(ev.d, pend.ctx);
      const res = E.ksCeoEvChoose(i);
      unstub();
      if (/\{/.test(d)) ng(`${id}：説明の文に置き換わらない名前がある（${d}）`);
      if (api.G.ceoP.succ && d.includes(api.G.ceoP.succ.name + '会長')) ng(`${id}：社長を「会長」と呼んでいる（${d}）`);
      if (!res || !res.text || /\{/.test(res.text + res.label)) ng(`${id}#${i}：結果の文がおかしい（${res && res.text}）`);
      if (!checks(`${id}#${i}`)) break;
      tried++;
      for (let k = 0; k < 2; k++) step();
      checks(`${id}#${i} のあと2か月`);
    }
  }
  console.log(`出来事：${tried}通りの選択を試した（社長 ${used.pres + used.presC}件・会長 ${used.chair}件・持株会社 ${used.hd}件・持株会社の会長 ${used.hdChair}件）${skipped.length ? `（条件がそろわず試せなかった：${skipped.join('・')}）` : ''}`);
  const okSkip = new Set(['hdka']); // 持株会社でない会社に、子会社が2社あるときだけ起きる
  const miss = skipped.filter(id => !okSkip.has(id));
  if (miss.length) ng(`試せなかった出来事がある（${miss.join('・')}）`);
}

/* 5. 会長・ホールディングス */
{
  const G = start('it', 51);
  const P = E.ksCeoEnsure();
  E.ksKanbuEnsure();
  if (E.ksCeoStage() !== 1 || E.ksCeoTitle() !== '代表取締役社長') ng('初めの肩書きが社長でない');
  if (E.ksCeoChairInfo().can) ng('就任したばかりなのに、会長になれる');
  P.m0 = G.m - 60;
  let I = E.ksCeoChairInfo();
  if (!I.cands.length) { const B = G.kanbu; const p = E.ksKanbuMake(B, 3, k => E.ksRvHash(`t|${k}`)); B.list.push(p); I = E.ksCeoChairInfo(); }
  if (!I.can) ng('条件がそろっているのに、会長になれない：' + I.reqs.filter(r => !r.ok).map(r => r.k).join('・'));
  const c = I.cands[0];
  const r = E.ksCeoAppoint(c.key);
  if (!r.ok || E.ksCeoStage() !== 2 || E.ksCeoTitle() !== '代表取締役会長') ng('会長になれない');
  if (c.kanbu && E.ksKanbuList().some(p => p.id === c.kanbu.id)) ng('社長になった人が、幹部の名簿に残っている');
  if (E.ksCeoAppoint(E.ksCeoSuccCands()[0] ? E.ksCeoSuccCands()[0].key : 'x').ok) ng('就任したばかりの社長を、すぐに替えられた');
  const s0 = P.succ.score;
  for (let i = 0; i < 24; i++) { step(); if (P.ev.pend) E.ksCeoEvChoose(0); }
  if (!(P.succ.score > s0)) ng('後継の社長が、仕事を覚えない');
  checks('会長になって2年');
  // 持株会社：子会社の事業にも、社長の采配が届く
  E.ksNewGameCustom({ units: [{ type: E.KS_LEGACY_TYPE.mfg, sc: 4 }, { type: E.KS_LEGACY_TYPE.whl, sc: 2 }], coName: '株式会社テスト', ceo: 'テスト 太郎', cond: 'normal', seed: 52, custom: { form: 'hd' } });
  const H = api.G, PH = E.ksCeoEnsure();
  if (E.ksCeoStage() !== 3 || !/グループCEO/.test(E.ksCeoTitle())) ng(`持株会社なのに、ホールディングスの社長になっていない（${E.ksCeoTitle()}）`);
  E.ksKanbuEnsure();
  PH.m0 = H.m - 60;
  let IH = E.ksCeoChairInfo();
  if (!IH.cands.length) { const p = E.ksKanbuMake(H.kanbu, 3, k => E.ksRvHash(`h|${k}`)); H.kanbu.list.push(p); IH = E.ksCeoChairInfo(); }
  const ch = IH.cands[0];
  E.ksCeoAppoint(ch.key);
  if (E.ksCeoStage() !== 4) ng('ホールディングスの会長になれない');
  PH.succ.score = 90; PH.succ.base = 90;
  E.ksCeoSetPlan(0, 'sales'); E.ksCeoSetPlan(1, 'desk');
  step(); if (PH.ev.pend) E.ksCeoEvChoose(0);
  const sub = E.ksCSubs(H)[0];
  const f = sub && sub.st ? sub.st.ceoF : null;
  if (!(f > 1)) ng(`子会社の事業に、社長の采配が届いていない（${f}）`);
  const fu = sub && sub.st ? E.ksWith(sub.st, () => E.ksCeoAdj(E.ksActiveUnits()[0])) : 1;
  if (!(fu > 1)) ng('子会社の需要の倍率に、社長の采配が入っていない');
  for (let i = 0; i < 24; i++) { step(); if (PH.ev.pend) E.ksCeoEvChoose(i % 2); }
  checks('ホールディングスの会長で2年');
  console.log(`会長・ホールディングス：社長 → 会長、ホールディングスの社長 → 会長（子会社の需要 ×${(f || 1).toFixed(3)}）`);
}

/* 6b. 能力が経営に効く（出世モードから引き継いだ能力も、就任のときに決めた能力も） */
{
  const make = (lv, ind = 'mfg', seed = 71) => { const G = start(ind, seed); const P = E.ksCeoEnsure(); E.ksKanbuEnsure(); for (const k of AB) P.ab[k] = lv; return { G, P }; };
  const val = lv => {
    make(lv);
    const u = E.ksActiveUnits()[0];
    const r = { adj: E.ksCeoAdj(u), rate: E.ksLoanRate('mirai', 5, 60), nbd: E.ksCeoF('nbd'), es: E.ksCeoEsParts().filter(p => /人柄/.test(p[0])).reduce((a, p) => a + p[1], 0), val: E.ksValuation().v };
    for (const k of ['quit', 'hire', 'acc', 'shrink', 'food', 'leak', 'viol', 'bcp', 'ot']) r[k] = E.ksHrF(u, k);
    return r;
  };
  const lo = val(25), mid = val(50), hi = val(85);
  for (const k of ['adj', 'nbd', 'es', 'val']) if (!(hi[k] > mid[k] && mid[k] > lo[k])) ng(`能力が高いほど ${k} が上がるはず（${lo[k]} → ${mid[k]} → ${hi[k]}）`);
  for (const k of ['rate', 'quit', 'hire', 'acc', 'shrink', 'food', 'leak', 'viol', 'bcp', 'ot']) if (!(hi[k] < mid[k] && mid[k] < lo[k])) ng(`能力が高いほど ${k} が下がるはず（${lo[k]} → ${mid[k]} → ${hi[k]}）`);
  // 一つの能力だけ上げると、その能力が効くところだけが動く（交渉 → 取引先相手の需要と金利。お客さま相手の需要は動かない）
  {
    const { P } = make(50, 'whl');
    const u = E.ksActiveUnits()[0];
    const a0 = E.ksCeoAdj(u), r0 = E.ksLoanRate('mirai', 5, 60), q0 = E.ksHrF(u, 'quit');
    P.ab.nego = 90;
    if (!(E.ksCeoAdj(u) > a0) || !(E.ksLoanRate('mirai', 5, 60) < r0)) ng('交渉を上げても、取引先相手の需要と金利が動かない');
    if (Math.abs(E.ksHrF(u, 'quit') - q0) > 1e-9) ng('交渉を上げると、離職まで動いてしまう');
    const b2c = E.ksCeoTraitCalc(P.ab, 'b2c', 'pres');
    if (Math.abs(b2c - 1) > 1e-9) ng('交渉を上げると、お客さま相手の需要まで動いてしまう');
  }
  // 悪い出来事の傷：胆力・実行が高いほど浅い（よい出来事はそのまま）
  {
    const { G, P } = make(90);
    const u = E.ksActiveUnits()[0];
    E.ksEvtMod(u, 'demand', 0.9, 3); E.ksEvtMod(u, 'demand', 1.05, 3);
    const ms = G.evt.mods.slice(-2);
    if (!(ms[0].f > 0.9 && ms[0].f < 1) || ms[1].f !== 1.05) ng(`悪い出来事の傷が浅くならない、またはよい出来事まで変わる（${ms[0].f}・${ms[1].f}）`);
  }
  // 幹部：育成が高いほど伸び、統率と人望が高いほどやる気が高く落ち着く
  {
    const grow = lv => { const { G } = make(lv); const list = E.ksKanbuList(); const s0 = list.reduce((a, p) => a + E.ksKanbuAvg(p), 0); const m0 = list.reduce((a, p) => a + p.mot, 0); for (let i = 0; i < 12; i++) step(); const l2 = E.ksKanbuList().filter(p => list.includes(p)); return { g: l2.reduce((a, p) => a + E.ksKanbuAvg(p), 0) / Math.max(1, l2.length) - s0 / list.length, mot: l2.reduce((a, p) => a + p.mot, 0) / Math.max(1, l2.length) }; };
    const gl = grow(25), gh = grow(85);
    if (!(gh.g > gl.g)) ng(`育成が高いのに、幹部が伸びない（${gl.g.toFixed(2)} → ${gh.g.toFixed(2)}）`);
    if (!(gh.mot > gl.mot)) ng(`統率・人望が高いのに、幹部のやる気が上がらない（${gl.mot.toFixed(1)} → ${gh.mot.toFixed(1)}）`);
    if (verbose) console.log(`  幹部：1年の伸び ${gl.g.toFixed(2)} → ${gh.g.toFixed(2)}・やる気 ${gl.mot.toFixed(1)} → ${gh.mot.toFixed(1)}`);
  }
  // 会長のときは、社内の日々のこと（inner）が6割になる。外のこと（金利）はそのまま
  {
    const ab = Object.fromEntries(AB.map(k => [k, 90]));
    const q = E.ksCeoTraitCalc(ab, 'quit', 'pres'), qc = E.ksCeoTraitCalc(ab, 'quit', 'chair');
    if (!(Math.abs((1 - qc) / (1 - q) - 0.6) < 1e-6)) ng('会長のとき、離職の効き目が6割にならない');
    if (E.ksCeoTraitCalc(ab, 'rate', 'pres') !== E.ksCeoTraitCalc(ab, 'rate', 'chair')) ng('会長のとき、金利の効き目まで変わる');
  }
  // 経歴のひな形：能力の合計はどれも660。就任のときに選ぶと、その能力と年齢になる
  for (const [id, B] of Object.entries(E.KS_CEO_BG)) { const t = AB.reduce((a, k) => a + B.ab[k], 0); if (t !== 660) ng(`経歴「${B.n}」の能力の合計が660でない（${t}）`); }
  {
    start('ret', 72);
    const P = E.ksCeoSetup({ bg: 'genba' });
    if (P.ab.exec !== 74 || P.age0 !== 57 || P.bg !== 'genba') ng('経歴「現場のたたき上げ」を選んでも、能力と年齢がそうならない');
    const P2 = E.ksCeoSetup({ ab: Object.fromEntries(AB.map(k => [k, 99])), age: 45 });
    if (P2.ab.plan !== 99 || P2.age0 !== 45 || P2.bg !== 'custom') ng('自分で決めた能力が入らない');
    checks('就任のときの能力');
  }
  // 持株会社：子会社には「子会社に届く強さ」の分だけ届く
  {
    E.ksNewGameCustom({ units: [{ type: E.KS_LEGACY_TYPE.mfg, sc: 3 }, { type: E.KS_LEGACY_TYPE.ret, sc: 2 }], coName: '株式会社テスト', ceo: 'テスト 太郎', cond: 'normal', seed: 73, custom: { form: 'hd' } });
    const H = api.G, P = E.ksCeoEnsure();
    for (const k of AB) P.ab[k] = 85;
    step(); if (P.ev.pend) E.ksCeoEvChoose(0);
    const sub = E.ksCSubs(H).find(x => x.st);
    const q = sub ? E.ksWith(sub.st, () => E.ksHrF(null, 'quit')) : 1;
    const qa = sub && sub.st.ceoAb ? sub.st.ceoAb.quit : 1;
    const full = E.ksCeoTraitCalc(P.ab, 'quit', 'pres');
    if (!(qa < 1 && qa > full)) ng(`子会社に、離職の効き目が弱めて届いていない（${qa}・親会社 ${full}）`);
    if (!(sub && sub.st.ceoF > 1)) ng(`子会社の需要に、社長の能力が届いていない（${sub && sub.st.ceoF}）`);
    if (verbose) console.log(`  子会社：離職 ×${q.toFixed(3)}（能力の分 ×${qa}）・需要 ×${sub && sub.st.ceoF}`);
    checks('持株会社で能力が子会社に届く');
  }
  console.log(`能力の効き目：需要 ×${lo.adj.toFixed(3)}（能力25）→ ×${hi.adj.toFixed(3)}（85）・離職 ×${(lo.quit / mid.quit).toFixed(2)} → ×${(hi.quit / mid.quit).toFixed(2)}・金利 ${lo.rate}% → ${hi.rate}%・満足度 ${lo.es} → +${hi.es}`);
}

/* 6c. 特殊能力（社長・会長） */
{
  start('whl', 91);
  const P = E.ksCeoEnsure(), T = E.ksCeoTk();
  for (const k of AB) P.ab[k] = 55;
  // 判定・経営への効き目・疲れ・痛手・費用
  const ev = Object.values(E.KS_CEO_EV).find(e => e.ch.some(c => c.ck && c.ck.nego >= 0.5));
  const ch = ev.ch.find(c => c.ck && c.ck.nego >= 0.5);
  const p0 = E.ksCeoCheckOf(ch).p, b0 = E.ksCeoTraitCalc(P.ab, 'b2b', 'pres', T), r0 = E.ksCeoTraitCalc(P.ab, 'rate', 'pres', T);
  E.tkGive(T, 'nego4', api.G.m, '');
  const p1 = E.ksCeoCheckOf(ch).p, b1 = E.ksCeoTraitCalc(P.ab, 'b2b', 'pres', T), r1 = E.ksCeoTraitCalc(P.ab, 'rate', 'pres', T);
  if (!(p1 > p0 + 0.2)) ng(`神の交渉術なのに、交渉の判定があまり上がらない（${p0} → ${p1}）`);
  if (!(b1 > b0 + 0.05)) ng(`神の交渉術なのに、取引先相手の需要がとんでもなく上がらない（${b0} → ${b1}）`);
  if (!(r1 < r0 - 0.2)) ng(`神の交渉術なのに、金利が下がらない（${r0} → ${r1}）`);
  P.plan = ['sales', 'genba']; P.fat = 30;
  const f0 = E.ksCeoFatNext();
  E.tkGive(T, 'stam4', api.G.m, '');
  const f1 = E.ksCeoFatNext();
  if (!(f1 < f0 - 3)) ng(`不死身なのに、疲れがたまる（${f0} → ${f1}）`);
  const tr0 = E.ksBoardBook().trust;
  E.ksCeoFx({ trust: -10 }, {});
  const d0 = tr0 - E.ksBoardBook().trust;
  E.tkGive(T, 'guts4', api.G.m, '');
  const tr1 = E.ksBoardBook().trust;
  E.ksCeoFx({ trust: -10 }, {});
  const d1 = tr1 - E.ksBoardBook().trust;
  if (!(d1 < d0 * 0.6)) ng(`不沈艦なのに、悪い結果の痛手が小さくならない（${d0} → ${d1}）`);
  // 経験で身につく（社長の時間）・お祝いの画面
  start('whl', 92);
  const P2 = E.ksCeoEnsure(), T2 = E.ksCeoTk();
  P2.ab.coach = 70; T2.cnt.coach = 20.9; P2.plan = ['kanbu', 'kanbu'];
  for (let i = 0; i < 3; i++) step();
  if (!T2.have.includes('coach2')) ng(`幹部と語る時間を続けても、育て上手（B）が身につかない（経験 ${T2.cnt.coach}・${T2.have.join()}）`);
  // 引き継ぎとカスタム
  const pk = careerPack(40);
  if (pk) {
    start('whl', 93); pk.toku = { have: ['pres4', 'kyoun'], cnt: { pres: 50 }, low: 7, fail: 3, act: {}, ban: [], log: [] };
    E.ksCeoAdopt(JSON.parse(JSON.stringify(pk)));
    if (!E.ksCeoTk().have.includes('pres4')) ng('出世モードの特殊能力が、社長に引き継がれない');
  }
  start('whl', 94);
  E.ksCeoSetup({ ab: Object.fromEntries(AB.map(k => [k, 60])), toku: ['kami', 'trust2'] });
  if (E.ksCeoTk().have.sort().join() !== 'kami,trust2') ng('就任のときに選んだ特殊能力が入らない');
  E.ksCeoTkEdit(null, ['trust2']);
  if (E.ksCeoTk().have.includes('kami') || !E.ksCeoTk().ban.includes('kami')) ng('外した特殊能力が外れない');
  for (let i = 0; i < 12; i++) step();
  checks('特殊能力');
  console.log(`特殊能力：神の交渉術で 交渉の判定 ${Math.round(p0 * 100)}% → ${Math.round(p1 * 100)}%・取引先相手の需要 ×${b0.toFixed(3)} → ×${b1.toFixed(3)}・金利 ${r0.toFixed(2)} → ${r1.toFixed(2)}・不死身で疲れ ${f0.toFixed(0)} → ${f1.toFixed(0)}・不沈艦で痛手 ${d0} → ${d1.toFixed(1)}`);
}

/* 6. 何年進めても崩れない（ふつうの遊び方：動き方を替え、一手を打ち、出来事に答える） */
for (const ind of ['mfg', 'con', 'food', 'whl']) {
  const G = start(ind, 61);
  const P = E.ksCeoEnsure();
  const acts = Object.keys(E.KS_CEO_ACT), moves = Object.keys(E.KS_CEO_MOVE);
  const seen = new Set();
  for (let i = 0; i < 120 && !G.over; i++) {
    if (i % 3 === 0) { E.ksCeoSetPlan(0, acts[(i / 3) % acts.length]); E.ksCeoSetPlan(1, P.fat > 70 ? 'rest' : acts[(i * 7) % acts.length]); }
    if (i % 5 === 0) for (const mv of moves) if (E.ksCeoMoveInfo(mv).can && E.ksCeoMoveInfo(mv).cost < E.ksB('cash') * 0.05) { E.ksCeoMove(mv); break; }
    step();
    if (P.ev.pend) { seen.add(P.ev.pend.id); E.ksCeoEvChoose(i % E.KS_CEO_EV[P.ev.pend.id].ch.length); }
    if (i % 12 === 11 && !checks(`${ind} ${i + 1}か月`)) break;
  }
  const months = G.over ? Math.max(1, G.m - 9) : 120;
  if (seen.size < Math.min(8, months / 8)) ng(`${ind}：${Math.round(months / 12)}年で社長の出来事が${seen.size}種類しか来ない`);
  if (verbose || ind === 'mfg') console.log(`${ind} 10年：社長の出来事 ${seen.size}種類・評判 ${Math.round(P.rep)}・信任 ${Math.round(E.ksBoardBook().trust)}・疲れ ${Math.round(P.fat)}${G.over ? '（経営破綻）' : ''}`);
}

console.log(bad ? `\n問題 ${bad}件` : '\nOK：社長の手帳・会長とホールディングス・出世モードからの引き継ぎは正しく動いています');
process.exit(bad ? 1 : 0);
