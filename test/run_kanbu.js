// 会社経営モード：幹部人事・取締役会・新規事業開発を確かめる
//   node test/run_kanbu.js [-v]
//   ・幹部人事：ポストは一人に一つ。背伸びは一つ上まで。抜擢・出向・呼び戻し。力のある人を就けると事業の需要が上がる
//   ・取締役会：議案が上がる。質問は2つまで。差し戻しは1回。承認すると支出が仕訳され、案件が動き出す
//   ・新規事業開発：開発室をつくると種が見つかる。調査 → 実証 → 取締役会に提案 → 承認で事業（または子会社）が始まる
//   ・何年進めても帳簿と名簿の整合性が崩れない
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
};
const start = (ind, seed) => { E.ksNewGame({ ind, coName: 'テスト株式会社', ceo: 'テスト', seed, cond: 'normal' }); return api.G; };
const checks = label => {
  const e = E.ksCheck().concat(E.ksKanbuCheck());
  if (e.length) ng(`${label}：整合性 ${e.slice(0, 2).join(' / ')}`);
};

/* 1. 幹部人事 */
{
  const G = start('mfg', 3);
  E.ksKanbuEnsure();
  const list = E.ksKanbuList(), posts = E.ksKanbuPosts();
  if (list.length < 5) ng(`名簿が少ない（${list.length}人）`);
  if (!posts.length) ng('ポストがない');
  // 同じ会社・同じシードなら、同じ名簿
  const names1 = list.map(p => p.name).join();
  start('mfg', 3); E.ksKanbuEnsure();
  if (E.ksKanbuList().map(p => p.name).join() !== names1) ng('同じシードなのに名簿が違う');
  // 力のある人を事業の課長に就けると、需要の倍率が上がる（弱い人だと下がる）。替えると、前の人はポストを外れる
  const u = E.ksActiveUnits()[0];
  const key = `sec:${u.id}:0`;
  if (E.ksKanbuPost(key)) {
    const ps = E.ksKanbuList().slice().sort((a, b) => E.ksKanbuScore(b, 'sec') - E.ksKanbuScore(a, 'sec'));
    const best = ps[0], worst = ps[ps.length - 1];
    const r1 = E.ksKanbuAssign(best.id, key);
    if (!r1.ok) ng('ポストに就けられない：' + r1.why);
    const a1 = E.ksKanbuAdj(u);
    E.ksKanbuAssign(worst.id, key);
    const a2 = E.ksKanbuAdj(u);
    if (E.ksKanbuHolder(key).id !== worst.id) ng('替えたのに、ポストの人が替わっていない');
    if (best.post && best.post.key === key) ng('前の人がポストに残っている');
    if (!(a1 > a2)) ng(`力のある人を就けても需要が上がらない（${a1} と ${a2}）`);
    if (verbose) console.log(`  課長の効き目：いちばんの人 ×${a1.toFixed(3)}・いちばん下の人 ×${a2.toFixed(3)}`);
  } else ng('事業の課長のポストがない');
  // 早すぎるポストには就けられない（2つ以上、上のポスト）
  const low = E.ksKanbuList().find(p => p.rk === 0);
  const high = E.ksKanbuPosts().find(P => P.need >= 2);
  if (low && high) { const r = E.ksKanbuAssign(low.id, high.key); if (r.ok) ng('課長を、2つ上のポストに就けられた'); }
  // 抜擢：在級の年数が足りなくても昇格できて、よく伸びる期間がつく
  const cand = E.ksKanbuList().find(p => { const I = E.ksKanbuPromoInfo(p); return I.can && I.fast; });
  if (cand) {
    const rk0 = cand.rk;
    const r = E.ksKanbuPromote(cand.id);
    if (!r.ok || !r.fast || cand.rk !== rk0 + 1) ng('抜擢できない');
    if (!(cand.boostM > G.m)) ng('抜擢のあとの、よく伸びる期間がない');
    if (E.ksKanbuPromote(cand.id).ok) ng('昇格してすぐ、また昇格できた');
  } else if (verbose) console.log('  （抜擢できる人がいない）');
  // 出向と呼び戻し
  const lo = E.ksKanbuList().find(p => !p.loan && !p.post) || E.ksKanbuList().find(p => !p.loan);
  const r3 = E.ksKanbuLoanOut(lo.id, 2);
  if (!r3.ok || !lo.loan || lo.post) ng('社外へ出向させられない');
  if (E.ksKanbuLoanOut(lo.id, 1).ok) ng('出向中の人を、また出向させられた');
  if (E.ksKanbuAssign(lo.id, E.ksKanbuPosts()[0].key).ok) ng('社外へ出向中の人を、ポストに就けられた');
  if (!E.ksKanbuRecall(lo.id).ok || lo.loan) ng('出向から呼び戻せない');
  checks('幹部人事の操作のあと');
}

/* 2. 取締役会 */
{
  const G = start('whl', 5);
  let seen = 0, okN = 0, backN = 0, paidSum = 0;
  for (let i = 0; i < 60 && !G.over; i++) {
    for (const it of E.ksBoardOpen()) {
      seen++;
      const a1 = E.ksBoardAsk(it.id, 'num'), a2 = E.ksBoardAsk(it.id, 'risk'), a3 = E.ksBoardAsk(it.id, 'cash');
      if (it.kind !== 'subaid' && it.kind !== 'nbd') {
        if (!a1.ok || !a2.ok) ng('質問できない');
        if (a3.ok) ng('質問を3つできた（2つまで）');
      }
      const ops = E.ksBoardOpinions(it);
      if (ops.length !== E.KS_BOARD_MEMBERS.length) ng('取締役の意見の数が合わない');
      if (seen === 2 && it.back === 0) {
        const r = E.ksBoardDecide(it.id, 'back');
        if (!r.ok) ng('差し戻せない');
        if (E.ksBoardOpen().some(x => x.id === it.id)) ng('差し戻した議案が、同じ月にまた決められる');
        if (E.ksBoardDecide(it.id, 'back').ok) ng('2回、差し戻せた');
        backN++;
        continue;
      }
      const cash0 = E.ksB('cash');
      const good = !it.trapSeen && (it.seen ?? 1) >= 0.9 && cash0 > it.amt * 3;
      const r = E.ksBoardDecide(it.id, good ? 'ok' : 'no');
      if (!r.ok) { ng('決裁できない：' + r.why); continue; }
      if (good) {
        okN++; paidSum += it.paid || 0;
        if (it.kind !== 'nbd' && !(E.ksB('cash') < cash0)) ng('承認したのに、お金が出ていない');
      }
      if (E.ksBoardItem(it.id).status === 'open') ng('決裁したのに、議案が残っている');
    }
    step();
    if (i % 12 === 11) checks(`取締役会 ${i + 1}か月`);
  }
  const B = E.ksBoardBook();
  if (!seen) ng('5年で議案が一つも上がらない');
  if (!(B.trust >= 0 && B.trust <= 100)) ng('取締役会の信任が範囲の外');
  if (B.hist.length < okN) ng('決裁の記録が足りない');
  // 承認した案件は、需要の倍率に効く
  const G2 = start('whl', 5);
  const u = E.ksActiveUnits()[0];
  const before = E.ksDemandAdj(u, G2.m + 6);
  const it = E.ksBoardPropose('tieup', { uid: u.id, f: 0.08, dur: 24, ramp: 6, amt: 300e4, q: 1.1, trap: false });
  E.ksBoardDecide(it.id, 'ok');
  const after = E.ksDemandAdj(u, G2.m + 12);
  if (!(after > before)) ng(`承認した案件が需要に効いていない（${before} → ${after}）`);
  if (!(E.ksDemandAdj(u, G2.m + 40) < after)) ng('案件の期間が終わっても、需要が上がったまま');
  // 半分の規模で承認すると、支出も半分
  const it2 = E.ksBoardPropose('campaign', { uid: u.id, f: 0.06, dur: 6, amt: 200e4, q: 1, trap: false });
  const c0 = E.ksB('cash');
  E.ksBoardDecide(it2.id, 'half');
  const out = c0 - E.ksB('cash');
  if (!(out > 0 && out < 200e4 * 0.75)) ng(`半分の規模の支出がおかしい（${out}）`);
  checks('案件を承認したあと');
  console.log(`取締役会：5年で議案 ${seen}件・承認 ${okN}件・差し戻し ${backN}件・信任 ${Math.round(B.trust)}`);
}

/* 3. 新規事業開発：種 → 調査 → 実証 → 提案 → 承認 → 事業（社内）・子会社 */
for (const form of ['in', 'sub']) {
  let done = null, seedsAll = 0;
  for (const [ind, seed] of [['mfg', 3], ['whl', 4], ['it', 6], ['ret', 7], ['mfg', 12], ['whl', 9]]) {
    const G = start(ind, seed);
    if (!E.ksNbdSet(1).ok || !G.nbd.on) ng('開発室をつくれない');
    if (!(E.ksNbdCost(1) > 0 && E.ksNbdCost(3) > E.ksNbdCost(1))) ng('開発室の費用がおかしい');
    if (!E.ksKanbuPosts().some(P => P.key === 'nbd')) ng('開発室長のポストができない');
    const head = E.ksKanbuList().filter(p => p.rk >= 0 && !p.loan && !p.post).sort((a, b) => E.ksKanbuScore(b, 'nbd') - E.ksKanbuScore(a, 'nbd'))[0];
    if (head) E.ksKanbuAssign(head.id, 'nbd');
    let launched = null;
    const units0 = G.units.length, subs0 = E.ksCSubs(G).length;
    for (let i = 0; i < 96 && !G.over && !launched; i++) {
      for (const s of E.ksNbdActive()) {
        if (s.st === 'idea') E.ksNbdStudy(s.id);
        else if (s.st === 'studied') { if (E.ksNbdGrade(s) <= 'C') E.ksNbdPilot(s.id); else E.ksNbdDrop(s.id); }
        else if (s.st === 'piloted') E.ksNbdPropose(s.id, form, 0.5);
      }
      for (const it of E.ksBoardOpen()) {
        if (it.kind !== 'nbd' || E.ksB('cash') < it.amt * 1.3) { E.ksBoardDecide(it.id, 'no'); continue; }
        if (E.ksBoardDecide(it.id, 'ok').ok) launched = E.ksNbdSeed(it.seed);
      }
      step();
    }
    seedsAll += G.nbd.seeds.length;
    if (launched) {
      if (launched.st !== 'launched') ng(`${form}：承認したのに、種が「事業化」になっていない（${launched.st}）`);
      if (form === 'in' && !(G.units.length > units0)) ng('社内の事業として始めたのに、事業が増えていない');
      if (form === 'sub' && !(E.ksCSubs(G).length > subs0)) ng('子会社として始めたのに、子会社が増えていない');
      for (let i = 0; i < 24 && !G.over; i++) step();
      checks(`新規事業（${form}・${ind}）を始めて2年`);
      if (!done) done = `「${launched.type}」（${ind}・開発室の費用の累計 ${Math.round(G.nbd.spent / 1e4)}万円）`;
    }
    // 開発室を解散すると、室長はポストを外れる
    E.ksNbdSet(0);
    if (G.nbd.on || E.ksKanbuHolder('nbd')) ng('開発室を解散しても、室長がポストに残っている');
    checks(`新規事業（${form}・${ind}）`);
    if (done && !verbose) break;
  }
  if (!seedsAll) ng(`${form}：種が一つも見つからない`);
  if (!done) ng(`${form}：どの会社でも、8年のあいだに事業化まで進まなかった`);
  else console.log(`新規事業（${form === 'in' ? '社内の事業' : '子会社'}）：${done}`);
}

/* 4. 何年進めても整合性が崩れない（人事は自動で動く：退職・定年・新しい課長） */
for (const ind of ['mfg', 'con', 'it', 'food']) {
  const G = start(ind, 11);
  E.ksKanbuEnsure();
  for (let i = 0; i < 96 && !G.over; i++) {
    // 空いたポストは、いちばん合う人で埋める
    if (i % 6 === 0) for (const P of E.ksKanbuPosts()) if (!E.ksKanbuHolder(P.key)) {
      const c = E.ksKanbuList().filter(p => !p.post && !p.loan && p.rk >= P.need - 1).sort((a, b) => E.ksKanbuScore(b, P.t) - E.ksKanbuScore(a, P.t))[0];
      if (c) E.ksKanbuAssign(c.id, P.key);
    }
    for (const it of E.ksBoardOpen()) E.ksBoardDecide(it.id, i % 3 ? 'no' : 'ok');
    step();
  }
  checks(`${ind} 8年`);
  const list = E.ksKanbuList();
  if (!G.over && list.length < 3) ng(`${ind}：8年たつと名簿がほとんど空（${list.length}人）`);
  if (list.some(p => E.ksKanbuAge(p) > 61)) ng(`${ind}：定年を過ぎた人が名簿に残っている`);
  if (verbose) console.log(`  ${ind}：8年後の名簿 ${list.length}人・ポスト ${E.ksKanbuPosts().length}・信任 ${Math.round(E.ksBoardBook().trust)}${G.over ? '（経営破綻）' : ''}`);
}

console.log(bad ? `\n問題 ${bad}件` : '\nOK：幹部人事・取締役会・新規事業開発は正しく動いています');
process.exit(bad ? 1 : 0);
