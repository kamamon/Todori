'use strict';
/* =========================================================
 *  35g_shusse_gyomu.js : 出世モードの業務（画面に依存しない。画面は 36c_shusse_gyomu_ui.js、業務票は 34k_gyomu_ui.js）
 *   四半期ごとに、部門（営業・企画・現場・管理・開発。役員からは経営）と職位に合った業務が2〜3件回ってくる。
 *   業務は会社の事業の型と業種（会社の概要をくわしく決めたときは、その業種の品・客・現場の人）の言葉でつくられる。
 *   自分で判断すると、判断の出来（8割）と能力・特殊能力による実行の出来（2割）で、今期の成果・関係・評判が動き、使った能力が少し伸びる。
 *   四半期を進めるまでに判断しなかった業務は、そつなく片づけたことになる（出来はちょうど真ん中で、効き目はない）。
 *   乱数は業務ごとの種。本体の乱数の並びは変えない
 * ========================================================= */

/* 職位ごとの、案件の大きさの目安（円。中堅企業。中小は0.4倍、大企業は2.5倍） */
const SH_GY_DEAL = [3e6, 4e6, 6e6, 2e7, 3.5e7, 6e7, 2e8, 4e8, 8e8, 1.2e9, 1.5e9, 2e9];
const SH_GY_SIZE = { s: 0.4, m: 1, l: 2.5 };
const SH_GY_ENG = { mfg: 'mfg', ret: 'shop', whl: 'trade', con: 'build', it: 'pro', food: 'rest', subs: 'subs', cap: 'cap', trans: 'trans' };
function shGy() {
  if (!G || G.mode !== 'shusse') return null;
  if (!G.gy) G.gy = { list: [], log: [], n: 0, recent: {}, gen: null, stat: { self: 0, auto: 0, sumSelf: 0 } };
  return G.gy;
}
/* 会社の事業の型と業種（くわしく決めた会社なら、その主な事業） */
function shGyEng() {
  const ty = (G.co.types && G.co.types[0]) || G.co.type0;
  if (ty && typeof KS_TYPES !== 'undefined' && KS_TYPES[ty]) return { eng: KS_TYPES[ty].eng, S: KS_TYPES[ty] };
  return { eng: SH_GY_ENG[G.co.ind] || 'mfg', S: null };
}
function shGyDept() { return G.rank >= 8 || (G.org === 'sub' && G.rank >= 6) ? 'exec' : G.dept; }
function shGyHash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 2147483647; }
/* 今期の業務をそろえる（まだなら、つくる） */
function shGyEnsure() {
  const g = shGy();
  if (!g || G.over) return g;
  if (g.gen === G.m) return g;
  g.gen = G.m;
  const { eng, S } = shGyEng();
  const n = G.rank < 3 ? 2 : 3;
  const R = seeded(shGyHash(`shgy|${G.seed}|${G.m}`));
  const used = new Set(g.list.map(t => t.fid)), depts = [];
  const deal = SH_GY_DEAL[clamp(G.rank, 0, 11)] * (SH_GY_SIZE[G.co.size] || 1);
  for (let i = 0; i < n; i++) {
    const cand = gyCandidates({ mode: 's', eng, dept: shGyDept(), rank: G.rank, recent: g.recent, now: G.m, cd: 9 }).filter(F => !used.has(F.id));
    const F = gyPickFam(cand, R, depts);
    if (!F) break;
    used.add(F.id); depts.push(F.dept);
    const env = { mode: 's', eng, S, co: shCoName(), amt: deal * 5, deal, lv: G.rank < 3 ? 0 : G.rank < 5 ? 2 : 3 };
    let t;
    try { t = gyMake(F.id, env, shGyHash(`shgyt|${G.seed}|${G.m}|${i}|${F.id}`), `s${++g.n}`); } catch (e) { console.error('業務をつくれない', F.id, e); continue; }
    t.mo = G.m;
    t.who = shGyWho(F, R);
    g.recent[F.id] = G.m;
    g.list.push(t);
  }
  return g;
}
/* 業務を持ってくる人 */
function shGyWho(F, R) {
  if (G.rank >= 10) return '社長';
  if (G.rank >= 8) return R() < 0.5 ? '社長' : `${GY_DEPT[F.dept]}の部長`;
  if (G.rank >= 3 && R() < 0.45) return `部下の${FAMILY_NAMES[Math.floor(R() * FAMILY_NAMES.length)]}さん`;
  return `上司の${G.boss.name}さん`;
}
/* その種類の業務を1つ足す（テスト・確かめ用） */
function shGyAdd(fid) {
  const g = shGyEnsure(), F = GY_F[fid];
  if (!g || !F) return null;
  const { eng, S } = shGyEng();
  const use = F.engs.includes(eng) ? eng : F.engs[0];
  const deal = SH_GY_DEAL[clamp(G.rank, 0, 11)] * (SH_GY_SIZE[G.co.size] || 1);
  const t = gyMake(fid, { mode: 's', eng: use, S: use === eng ? S : null, co: shCoName(), amt: deal * 5, deal, lv: 2 }, shGyHash(`shgyadd|${G.seed}|${G.m}|${g.n}|${fid}`), `s${++g.n}`);
  t.mo = G.m; t.who = `上司の${G.boss.name}さん`;
  g.list.push(t);
  return t.id;
}
function shGyFind(id) { const g = shGy(); return g ? g.list.find(t => t.id === id) : null; }
function shGyPending() { const g = shGy(); return g ? g.list.filter(t => !t.done) : []; }
function shGyAbMix(w) { const tot = sum(Object.keys(w), k => w[k]) || 1; return sum(Object.keys(w), k => w[k] * (G.ab[k] || 50)) / tot; }
/* 自分で決める */
function shGyDecide(id) {
  const t = shGyFind(id);
  if (!t || t.done) return { ok: false, why: 'その業務はありません' };
  if (G.over) return { ok: false, why: '会社員としての物語は終わっています' };
  const why = gyReady(t);
  if (why) return { ok: false, why };
  const F = GY_F[t.fid];
  const J = gyJudge(t);
  const T = G.toku && typeof shTk === 'function' ? shTk() : null;
  const abMix = shGyAbMix(F.ab) + (T && typeof tkCkBonus === 'function' ? tkCkBonus(T, F.ab, typeof SH_TK_LOW !== 'undefined' ? SH_TK_LOW : 1) : 0);
  const ex = gyExec(t, abMix);
  const q = gyQ(J.dq, ex);
  const fx = shGyApply(t, q, J.dq);
  t.done = { q, dq: J.dq, ex, fb: J.fb, fx, by: 'self', m: G.m };
  const g = shGy();
  g.stat.self++; g.stat.sumSelf += q;
  G.fatigue = clamp(G.fatigue + 1, 0, 100);
  if (T && typeof tkAfterCheck === 'function') tkAfterCheck(T, F.ab, q >= 0.6);
  shGyLog(t);
  if (q >= 0.85 && F.imp >= 2) shHist(`業務「${t.t}」を見事にこなす`, 'ach');
  return Object.assign({ ok: true }, t.done);
}
/* 判断しなかった業務：自分の力でそつなく片づける（出来は真ん中あたり） */
function shGyAuto(t) {
  if (t.done) return t.done;
  const F = GY_F[t.fid];
  // ちょうど真ん中（効き目なし）。業務に手をつけなくても、これまでの出世の釣り合いは変わらない
  void F;
  const q = 0.5;
  const fx = shGyApply(t, q, null);
  t.done = { q, dq: null, ex: null, fb: [], fx, by: 'auto', who: '自分（そつなく）', m: G.m };
  shGy().stat.auto++;
  shGyLog(t);
  return t.done;
}
function shGyLog(t) {
  const g = shGy();
  g.log.unshift({ m: G.m, id: t.id, fid: t.fid, t: t.t, q: Math.round(t.done.q * 100) / 100, by: t.done.by === 'self' ? 'self' : 'deleg', who: t.done.who || '' });
  if (g.log.length > 60) g.log.length = 60;
}
/* 効き目：今期の成果・関係・評判・能力の伸び（役員の大きな業務は会社の業績にも） */
function shGyApply(t, q, dq) {
  const F = GY_F[t.fid], v = gyV(q), out = [];
  G.q.gy = G.q.gy || 0;
  const res = v * (1 + F.imp);
  G.q.gy += res;
  if (Math.abs(res) >= 0.05) out.push(['今期の成果', Math.round(res * 10) / 10, res > 0]);
  const rel = (key, x) => { if (Math.abs(x) < 0.05) return; if (key === 'boss') shAdd(G.boss, 'rel', x); else if (key === 'team') shAdd(G, 'team', x); else if (key === 'rep') shAdd(G, 'rep', x); else shAdd(G.rel, key, x); out.push([SH_FX_N[key], Math.round(x * 10) / 10, x > 0]); };
  const dept = F.dept;
  if (dept === 'sales') rel('cli', v * 3);
  else if (dept === 'exec') rel('top', v * 2);
  else rel('boss', v * 2.5);
  if (F.any && G.rank >= 3) rel('team', v * 3);
  if (F.imp >= 2) rel('rep', v * 1.5);
  if (F.imp >= 3 && G.rank >= 4 && dept !== 'exec') rel('top', v * 1.5);
  if (F.imp >= 3 && G.rank >= 6) { const d = v * 4; G.co.perf = clamp(G.co.perf + d, -100, 100); if (Math.abs(d) >= 0.1) out.push(['会社の業績', Math.round(d * 10) / 10, d > 0]); }
  // 自分で判断すると、使った能力が少し伸びる（任せる・そつなく済ませると、伸びは小さい）
  const tot = sum(Object.keys(F.ab), k => F.ab[k]) || 1;
  for (const k of Object.keys(F.ab)) {
    const g = (dq === null ? 0 : 0.16 * (0.5 + dq)) * F.ab[k] / tot * shG(G.ab[k]);
    G.ab[k] = Math.min(shCap(k), G.ab[k] + g);
    if (dq !== null && g >= 0.05) out.push([`${SH_AB[k].n}の力`, Math.round(g * 10) / 10, true]);
  }
  return out;
}

/* ---------- 四半期を進めるときに、残った業務を片づけ、成果に入れる ---------- */
const shExpectGy0 = shExpect;
shExpect = function () {
  const r = shExpectGy0();
  const v = G && G.q && G.q.gy ? G.q.gy : 0;
  if (v) { r.parts.push(['業務の出来', v]); r.total += v; }
  return r;
};
const shAdvanceGy0 = shAdvance;
shAdvance = function () {
  if (!G || G.over || G.pend) return shAdvanceGy0();
  const g = shGyEnsure();
  const pend = g ? g.list.filter(t => !t.done) : [];
  for (const t of pend) shGyAuto(t);
  const self = g ? g.list.filter(t => t.done && t.done.by === 'self') : [];
  const rep = shAdvanceGy0();
  if (rep && g) {
    rep.gy = { self: self.length, auto: pend.length, avg: self.length ? sum(self, t => t.done.q) / self.length : null, res: Math.round((G.q.gy || 0) * 10) / 10 };
    G.q.gy = 0;
    g.list = []; g.gen = null;
    for (const k of Object.keys(g.recent)) if (G.m - g.recent[k] > 36) delete g.recent[k];
  }
  return rep;
};
/* 整合性（テスト用） */
function shGyCheck() {
  const e = [], g = G && G.gy;
  if (!g) return e;
  for (const t of g.list) { if (!GY_F[t.fid]) e.push(`知らない業務 ${t.fid}`); if (t.done && !(t.done.q >= 0 && t.done.q <= 1)) e.push(`業務の出来が範囲の外 ${t.id}`); }
  if (G.q && G.q.gy && !isFinite(G.q.gy)) e.push('業務の成果が数でない');
  return e;
}
