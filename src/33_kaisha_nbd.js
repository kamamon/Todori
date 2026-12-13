'use strict';
/* =========================================================
 *  33_kaisha_nbd.js : 新規事業開発の部門（会社経営モード。画面は 33b_kaisha_nbd_ui.js）
 *   ・新規事業開発室をつくる（3つの大きさ。毎月の費用は研究開発費）。室長に幹部（32_kaisha_kanbu.js）を就けると、よい種が見つかりやすい
 *   ・探す：毎月、いまの事業に近い業種を中心に、新しい事業の種（業種）が見つかる。種には本当の筋のよさ（見込みに対する出来）があり、
 *     初めはぼんやりとしか分からない
 *   ・調べる（調査・2か月）→ 試す（実証・5か月）と進めるほど、見込みがはっきりする。実証を経た事業は立ち上がりがよい
 *   ・提案：取締役会（34_kaisha_board.js）に「事業化」の議案として出す。社内の事業として始めるか、100%子会社として設立するかを選ぶ
 *   ・運営：始めた事業は、開発室があるあいだ3年間は伴走の支援を受ける（需要が少し上がる）。社内で始めた事業は、あとで分社化（子会社化）もできる
 *  乱数は拡張の並び（rand2）
 * ========================================================= */

const KS_NBD_LV = [null, { n: '兼務の小さなチーム（2人）', cost: 80e4, p: 0.11 }, { n: '専任のチーム（5人）', cost: 250e4, p: 0.2 }, { n: '本格的な開発室（10人）', cost: 600e4, p: 0.3 }];
/* 投資に対する年商の目安（事業の型ごと。見込みの説明に使う） */
const KS_NBD_TURN = { shop: 3, rest: 2.2, mfg: 1.2, build: 4, trade: 5, pro: 6, subs: 2, cap: 0.6, trans: 1.5 };
const KS_NBD_ST = { idea: 'アイデア', study: '調査中', studied: '調査ずみ', pilot: '実証中', piloted: '実証ずみ', proposed: '取締役会に提案中', launched: '事業化', dropped: '見送り' };

function ksNbdBook() { if (!G.nbd) G.nbd = { on: false, lv: 0, seeds: [], seq: 0, spent: 0, since: null }; return G.nbd; }
function ksNbdSizeF() { return clamp(Math.sqrt(Math.max(1, ksAnnualSales()) / 10e8), 0.35, 3); }
function ksNbdCost(lv) { return lv ? niceAmount(KS_NBD_LV[lv].cost * ksNbdSizeF()) : 0; }
function ksNbdSeed(id) { return G.nbd ? G.nbd.seeds.find(s => s.id === id) || null : null; }
function ksNbdActive() { return G.nbd ? G.nbd.seeds.filter(s => !['launched', 'dropped'].includes(s.st)) : []; }
/* 開発室の大きさを決める（0 で解散） */
function ksNbdSet(lv) {
  const N = ksNbdBook();
  lv = clamp(Math.round(+lv || 0), 0, 3);
  if (lv === N.lv) return { ok: true };
  const was = N.on;
  N.lv = lv; N.on = lv > 0;
  if (N.on && !was) { N.since = G.m; ksNews(`新規事業開発室をつくりました（${KS_NBD_LV[lv].n}・毎月${fmtYen(ksNbdCost(lv))}）。新しい事業の種を探します`, 'good'); if (typeof ksHistAdd === 'function') ksHistAdd('note', '新規事業開発室をつくる', KS_NBD_LV[lv].n); }
  if (!N.on && was) {
    ksNews('新規事業開発室を解散しました。調査・実証の途中の種は止まります', 'info');
    const p = typeof ksKanbuHolder === 'function' ? ksKanbuHolder('nbd') : null;
    if (p) ksKanbuVacate(p, '新規事業開発室の解散', -6);
  }
  return { ok: true };
}
/* 室長の出来（いなければ低め） */
function ksNbdLeadScore() { const p = typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder('nbd') : null; return p ? ksKanbuScore(p, 'nbd') : 38; }
/* いまの見込み（本当の筋のよさに、段階ごとのぶれを足したもの） */
function ksNbdEst(s) { const k = s.st === 'idea' || s.st === 'study' ? 1 : s.piloted ? 0.12 : 0.42; return clamp(s.q + s.noise * k, 0.4, 1.6); }
function ksNbdGrade(s) { const e = ksNbdEst(s); return e >= 1.15 ? 'A' : e >= 1.0 ? 'B' : e >= 0.85 ? 'C' : e >= 0.7 ? 'D' : 'E'; }
/* 立ち上げの計画（投資・運転資金・年商の目安）。sc：規模 */
function ksNbdPlan(s, sc = 0.5) {
  const key = String(sc);
  s.plans = s.plans || {};
  if (!s.plans[key]) {
    const pl = ksSubStartPlan(s.type, sc);
    if (!pl) return null;
    const S = KS_TYPES[s.type];
    s.plans[key] = { capex: pl.capex, work: pl.work, need: pl.need, base: Math.round(pl.capex * (KS_NBD_TURN[S.eng] || 2)) };
  }
  const P = s.plans[key];
  return Object.assign({}, P, { annual: Math.round(P.base * ksNbdEst(s)) });
}
/* 種を探す（毎月）。いまの事業と同じ産業・同じ型の業種が見つかりやすい */
function ksNbdFind() {
  const N = G.nbd;
  const us = ksActiveUnits();
  const have = new Set(us.map(u => u.type).concat(N.seeds.filter(s => G.m - s.m < 36).map(s => s.type)));
  const secs = new Set(us.map(u => ksS(u).sec)), engs = new Set(us.map(u => ksS(u).eng));
  const cap = Math.max(ksAnnualSales() * 0.4, 3000e4); // 身の丈：小さく始める投資と運転資金が、年商の4割まで
  const lead = ksNbdLeadScore();
  for (let tries = 0; tries < 6; tries++) {
    const r = rand2();
    const open = KS_TYPE_LIST.filter(S => ksTypeOpen(S)); // まだ生まれていない先進事業・終わった業種は除く
    const pool = r < 0.55 ? open.filter(S => secs.has(S.sec)) : r < 0.8 ? open.filter(S => engs.has(S.eng)) : open;
    const S = pool[Math.floor(rand2() * pool.length)];
    if (!S || have.has(S.name)) continue;
    const fit = secs.has(S.sec) ? 0.8 : engs.has(S.eng) ? 0.5 : 0.2;
    const s = { id: 'N' + (++N.seq), type: S.name, m: G.m, st: 'idea', fit, q: Math.round(clamp(0.92 + (rand2() - 0.5) * 0.6 + fit * 0.12 + (lead - 50) / 300, 0.5, 1.45) * 100) / 100, noise: Math.round((rand2() - 0.5) * 0.5 * 100) / 100 };
    const pl = ksNbdPlan(s, 0.5);
    if (!pl || pl.need > cap) { N.seq--; continue; } // 身の丈に合わない事業は見送る
    N.seeds.push(s);
    ksNews(`新規事業開発室：新しい事業の種「${S.name}」を見つけました（${fit >= 0.8 ? 'いまの事業に近い' : fit >= 0.5 ? '事業の進め方が似ている' : '飛び地の'}分野）。調べるかどうかを決めましょう`, 'info');
    return s;
  }
  return null;
}
function ksNbdStudyCost(s) { return niceAmount(clamp(ksNbdPlan(s, 0.5).need * 0.006, 40e4, 300e4)); }
/* 調べる（調査・2か月） */
function ksNbdStudy(id) {
  const s = ksNbdSeed(id);
  if (!s || s.st !== 'idea') return { ok: false, why: 'アイデアの段階の種だけ調べられます' };
  if (!G.nbd.on) return { ok: false, why: '新規事業開発室がありません' };
  const pl = ksNbdPlan(s, 0.5);
  const cost = ksNbdStudyCost(s);
  if (ksB('cash') < cost) return { ok: false, why: '調査の費用が足りません' };
  ksPost('nbdStudy', [['rnd', cost, 0], ['cash', 0, cost]], { cf: 'exp', u: 'HQ', desc: `新規事業の調査（${s.type}）`, key: s.id });
  G.nbd.spent += cost;
  s.st = 'study'; s.m1 = G.m + 2;
  return { ok: true, cost };
}
function ksNbdPilotCost(s) { return niceAmount(clamp(ksNbdPlan(s, 0.5).need * 0.004, 30e4, 300e4)); }
/* 試す（実証・5か月。毎月の費用がかかる） */
function ksNbdPilot(id) {
  const s = ksNbdSeed(id);
  if (!s || s.st !== 'studied') return { ok: false, why: '調査ずみの種だけ実証できます' };
  if (!G.nbd.on) return { ok: false, why: '新規事業開発室がありません' };
  s.st = 'pilot'; s.m1 = G.m + 5;
  return { ok: true };
}
function ksNbdDrop(id) {
  const s = ksNbdSeed(id);
  if (!s || ['launched', 'dropped', 'proposed'].includes(s.st)) return { ok: false, why: '見送れません' };
  s.st = 'dropped'; s.endM = G.m;
  return { ok: true };
}
/* 取締役会に事業化を提案する。form：in 社内の事業・sub 100%子会社。sc：規模（0.5・1・2） */
function ksNbdPropose(id, form, sc) {
  const s = ksNbdSeed(id);
  if (!s || !['studied', 'piloted'].includes(s.st)) return { ok: false, why: '調査か実証を終えた種だけ提案できます' };
  if (typeof ksBoardPropose !== 'function') return { ok: false, why: '取締役会がありません' };
  if (form === 'sub' && typeof ksGroupFound !== 'function') return { ok: false, why: '子会社はつくれません' };
  const pl = ksNbdPlan(s, sc);
  if (!pl) return { ok: false, why: '計画がつくれません' };
  const amt = form === 'sub' ? pl.need : pl.capex;
  const it = ksBoardPropose('nbd', { type: s.type, amt, seed: s.id, form, sc, q: s.q, annual: pl.annual, pay: Math.round(amt / Math.max(1, pl.annual * 0.08 / 12)) });
  s.prev = s.st; s.st = 'proposed'; s.item = it.id;
  ksNews(`新規事業開発室：「${s.type}」の事業化を取締役会に提案しました（${form === 'sub' ? '子会社を設立' : '社内の事業'}・${fmtYen(amt)}）`, 'info');
  return { ok: true, it };
}
/* 取締役会で否決・取り下げ */
function ksNbdBoardResult(it, ok) {
  const s = ksNbdSeed(it.seed);
  if (!s || s.st !== 'proposed') return;
  if (!ok) { s.st = s.prev || 'studied'; delete s.item; }
}
/* 取締役会で承認：事業を始める */
function ksNbdLaunch(it) {
  const s = ksNbdSeed(it.seed);
  if (!s) return { ok: false, why: '種が見つかりません' };
  const f = Math.round(clamp(0.7 + 0.3 * s.q, 0.82, 1.15) * (s.piloted ? 1.03 : 1) * 1000) / 1000;
  if (it.form === 'sub') {
    const r = ksGroupFound({ type: s.type, sc: it.sc, own: 1, cash: it.amt });
    if (!r.ok) return r;
    const u = r.s.st.units[r.s.st.units.length - 1];
    if (u) { u.nbdF = f; u.nbdM0 = G.m; }
    s.subId = r.s.id;
  } else {
    if (ksB('cash') < it.amt) return { ok: false, why: '立ち上げの設備を買うお金が足りません' };
    const r = ksSubStartUnit(s.type, it.sc);
    r.u.nbdF = f; r.u.nbdM0 = G.m;
    s.uid = r.u.id;
    ksNews(`新規事業「${s.type}」を社内の事業として始めました（立ち上げの投資 ${fmtYen(r.cost)}）。現場の画面で、値段・人員を決めましょう`, 'good');
  }
  s.st = 'launched'; s.endM = G.m; s.form = it.form;
  G.nbd.launched = (G.nbd.launched || 0) + 1;
  if (typeof ksHistAdd === 'function') ksHistAdd('unit', `新規事業「${s.type}」を始める`, it.form === 'sub' ? '子会社を設立して事業化' : '社内の事業として事業化');
  return { ok: true, seed: s };
}
/* 事業の需要への掛け算：新規事業の筋のよさ（始めたときに決まる）と、開発室の伴走（3年） */
function ksNbdAdj(u, m = G.m) {
  if (!u.nbdF) return 1;
  return u.nbdF * (G.nbd && G.nbd.on && m - u.nbdM0 < 36 ? 1.03 : 1);
}
/* 毎月（月末を締めたあと）：費用・探す・調査と実証の進み */
function ksNbdMonth() {
  if (G.hist || G.isSub || !G.nbd) return;
  const N = G.nbd;
  if (N.on) {
    const cost = ksNbdCost(N.lv);
    if (ksB('cash') >= cost) { ksPost('nbdRun', [['rnd', cost, 0], ['cash', 0, cost]], { cf: 'exp', u: 'HQ', desc: '新規事業開発室の費用' }); N.spent += cost; N.paused = false; }
    else { if (!N.paused) ksNews('新規事業開発室：費用が払えず、今月の活動を止めました', 'bad'); N.paused = true; }
    if (!N.paused) {
      for (const s of N.seeds) {
        if (s.st === 'pilot') { const c = ksNbdPilotCost(s); if (ksB('cash') >= c) { ksPost('nbdPilot', [['rnd', c, 0], ['cash', 0, c]], { cf: 'exp', u: 'HQ', desc: `新規事業の実証（${s.type}）`, key: s.id }); N.spent += c; } else s.m1++; }
        if (s.st === 'study' && G.m + 1 >= s.m1) { s.st = 'studied'; ksNews(`新規事業開発室：「${s.type}」の調査が終わりました。見込みは${ksNbdGrade(s)}（A〜E）。実証に進むか、取締役会に提案できます`, 'info'); }
        if (s.st === 'pilot' && G.m + 1 >= s.m1) { s.st = 'piloted'; s.piloted = true; ksNews(`新規事業開発室：「${s.type}」の実証が終わりました。手ごたえは${ksNbdGrade(s)}（A〜E）。${ksNbdEst(s) >= 0.95 ? '事業化を提案できます' : '見込みは厳しめです。見送るのも判断です'}`, ksNbdEst(s) >= 0.95 ? 'good' : 'info'); }
        if (s.st === 'idea' && G.m - s.m >= 12) { s.st = 'dropped'; s.endM = G.m; }
      }
      if (ksNbdActive().length < 5 && chance2(KS_NBD_LV[N.lv].p * (0.6 + ksNbdLeadScore() / 100) * (typeof ksCeoF === 'function' ? ksCeoF('nbd') : 1))) ksNbdFind();
    }
  }
  N.seeds = N.seeds.filter(s => s.st !== 'dropped' || G.m - (s.endM ?? G.m) < 24);
}
