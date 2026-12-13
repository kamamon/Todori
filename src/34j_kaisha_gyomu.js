'use strict';
/* =========================================================
 *  34j_kaisha_gyomu.js : 会社経営モードの業務（画面に依存しない。画面は 34l_kaisha_gyomu_ui.js）
 *   毎月、事業ごとに業務が回ってくる（月2・4・6件。量は業務の画面で選べる）。業務は事業の型（店・工場・現場…）と
 *   業種の言葉（その業種の品・客・現場の人）でつくられ、全業種に効く。
 *   社長が自分で判断すると、判断の出来（8割）と社長の能力・特殊能力による実行の出来（2割）で効き目が決まる。疲れが少したまる。
 *   月末までに判断しなかった業務は、事業の責任者（幹部）に任せたことになる（出来は真ん中あたり。幹部の力で少し上下）。
 *   効き目：需要・値段・原価・評判・事故などの起きやすさ（月数つき）・満足度・臨時の収入・あとで出る損・取締役会の信任・銀行・幹部のやる気
 *     値段（price）と原価（cogs）は、事業のその月の売上・主な原価に割合を掛けて、月末に仕訳する（売上高の増減・仕入値引き）
 *   乱数は業務ごとの種（ksRvHash）。本体の乱数の並びは変えない
 * ========================================================= */

const KS_GY_VOL = { 1: [2, '少なめ（月2件）'], 2: [4, 'ふつう（月4件）'], 3: [6, '多め（月6件）'] };
/* 同じ事業に重ねられる効き目の上限（業務の効き目の合計。需要は±5%、値段は±1%、原価は±1.5%、事故などの起きやすさは±35%） */
const KS_GY_CAP = { dem: 0.05, price: 0.01, cogs: 0.015, shrink: 0.35, energy: 0.2, fuel: 0.2, acc: 0.35, food: 0.35, leak: 0.35, quit: 0.3 };
const KS_GY_KEYN = { shrink: '棚卸減耗', energy: '光熱費', fuel: '燃料費', acc: '事故の起きやすさ', food: '食中毒の起きやすさ', leak: '情報漏えいの起きやすさ', quit: '離職' };
function ksGyOn() { return !!G && G.mode === 'kaisha' && !G.isSub && !G.hist; }
function ksGy() {
  if (!ksGyOn()) return null;
  if (!G.gy) G.gy = { list: [], log: [], n: 0, vol: 2, recent: {}, mods: [], later: [], gen: null, stat: { self: 0, deleg: 0, sumQ: 0, sumSelf: 0 } };
  return G.gy;
}
/* 業務のもとにする事業（自分の事業。なければ子会社の事業）。[{ u, sub, st }] */
function ksGyUnits() {
  const mine = ksActiveUnits();
  if (mine.length) return mine.map(u => ({ u, sub: null, w: Math.max(1, ksUnitSales12(u)) }));
  const out = [];
  if (typeof ksCSubs === 'function') for (const x of ksCSubs(G)) if (x.st) ksWith(x.st, () => { for (const u of ksActiveUnits()) out.push({ u, sub: x.id, w: Math.max(1, ksUnitSales12(u)) }); });
  return out;
}
function ksGyUnitOf(t) {
  if (t.sub) { const x = typeof ksSubById === 'function' ? ksSubById(t.sub, G) : null; return x && x.st ? ksWith(x.st, () => ksUnit(t.u)) : null; }
  return ksUnit(t.u);
}
function ksGyEnv(it) {
  const u = it.u, S = ksS(u);
  const mo = it.sub ? ksWith(ksSubById(it.sub, G).st, () => ksUnitSales12(u)) / 12 : ksUnitSales12(u) / 12;
  const amt = Math.max(3e6, mo || 0);
  return { mode: 'k', eng: S.eng, S, co: G.coName, amt, deal: amt * (GY_SET.b2b.includes(S.eng) ? 0.18 : 0.1), lv: 3 };
}
/* その月の業務をそろえる（まだなら、つくる） */
function ksGyEnsure() {
  const g = ksGy();
  if (!g || G.over) return g;
  if (g.gen === G.m) return g;
  g.gen = G.m;
  const units = ksGyUnits();
  if (!units.length) return g;
  const n = KS_GY_VOL[g.vol] ? KS_GY_VOL[g.vol][0] : 4;
  const R = seeded(Math.floor(ksRvHash(`gy|${G.seed}|${G.coName}|${G.m}`) * 2147483647));
  const used = new Set(g.list.filter(t => !t.done).map(t => t.fid));
  const depts = [];
  for (let i = 0; i < n; i++) {
    // 事業：売上の大きさで重みをつけて選ぶ（小さな事業にもときどき回る）
    const W = units.map(x => Math.sqrt(x.w)); let s = sum(W, x => x), r = R() * s, it = units[0];
    for (let j = 0; j < units.length; j++) { r -= W[j]; if (r <= 0) { it = units[j]; break; } }
    const eng = ksS(it.u).eng;
    const cand = gyCandidates({ mode: 'k', eng, recent: g.recent, now: G.m, cd: 8 }).filter(F => !used.has(F.id));
    const F = gyPickFam(cand, R, depts);
    if (!F) continue;
    used.add(F.id); depts.push(F.dept);
    const seed = Math.floor(ksRvHash(`gyt|${G.seed}|${G.m}|${i}|${F.id}`) * 2147483647);
    let t;
    const env = ksGyEnv(it);
    try { t = gyMake(F.id, env, seed, `g${++g.n}`); } catch (e) { console.error('業務をつくれない', F.id, e); continue; }
    Object.assign(t, { mo: G.m, u: it.u.id, sub: it.sub, un: it.sub ? `${ksSubById(it.sub, G).name}の${ksUName(it.u)}` : ksUName(it.u), deal: Math.round(env.deal) });
    g.recent[F.id] = G.m;
    g.list.push(t);
  }
  return g;
}
/* その種類の業務を1つ足す（テスト・確かめ用）。合う事業がなければ null */
function ksGyAdd(fid) {
  const g = ksGy(), F = GY_F[fid];
  if (!g || !F) return null;
  const it = ksGyUnits().find(x => F.engs.includes(ksS(x.u).eng));
  if (!it) return null;
  const env = ksGyEnv(it);
  const t = gyMake(fid, env, Math.floor(ksRvHash(`gyadd|${G.seed}|${G.m}|${g.n}|${fid}`) * 2147483647), `g${++g.n}`);
  Object.assign(t, { mo: G.m, u: it.u.id, sub: it.sub, un: it.sub ? `${ksSubById(it.sub, G).name}の${ksUName(it.u)}` : ksUName(it.u), deal: Math.round(env.deal) });
  g.list.push(t);
  return t.id;
}
function ksGyFind(id) { const g = ksGy(); return g ? g.list.find(t => t.id === id) : null; }
function ksGyFam(t) { return GY_F[t.fid]; }
function ksGyPending() { const g = ksGy(); return g ? g.list.filter(t => !t.done) : []; }
/* 任せる人：事業の責任者（いなければ代行で力50） */
function ksGyDelegate(t) {
  const u = ksGyUnitOf(t);
  const p = u && !t.sub && typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder(`unit:${u.id}`) : null;
  const power = p ? ksKanbuScore(p, 'unit') : 50;
  return { name: p ? p.name : t.sub ? '子会社の社長' : '担当の課長', power, p };
}

/* ---------- 判断して、効き目を当てはめる ---------- */
/* 自分で決める。返り値：{ ok, why } か、結果（t.done） */
function ksGyDecide(id) {
  const t = ksGyFind(id);
  if (!t || t.done) return { ok: false, why: 'その業務はありません' };
  const tt = t;
  const why = gyReady(tt);
  if (why) return { ok: false, why };
  const F = ksGyFam(t);
  const J = gyJudge(tt);
  const T = typeof ksCeoTk === 'function' && G.ceoP ? ksCeoTk() : null;
  const abMix = (typeof ksCeoMix === 'function' && G.ceoP ? ksCeoMix(F.ab) : 50) + (T && typeof tkCkBonus === 'function' ? tkCkBonus(T, F.ab) : 0);
  const ex = gyExec(tt, abMix);
  const q = gyQ(J.dq, ex);
  const fx = ksGyApply(t, q, 'self');
  t.done = { q, dq: J.dq, ex, fb: J.fb, fx, by: 'self', m: G.m };
  const g = ksGy();
  g.stat.self++; g.stat.sumQ += q; g.stat.sumSelf += q;
  if (G.ceoP) { G.ceoP.fat = clamp(G.ceoP.fat + 1.5, 0, 100); if (T && typeof tkAfterCheck === 'function') tkAfterCheck(T, F.ab, q >= 0.6); }
  ksGyLog(t);
  return Object.assign({ ok: true }, t.done);
}
function ksGyDelegateDo(t, auto) {
  if (t.done) return t.done;
  const D = ksGyDelegate(t);
  const q = gyDelegQ(t.seed, D.power);
  const fx = ksGyApply(t, q, 'deleg');
  t.done = { q, dq: null, ex: null, fb: [], fx, by: 'deleg', who: D.name, auto: !!auto, m: G.m };
  const g = ksGy();
  g.stat.deleg++; g.stat.sumQ += q;
  ksGyLog(t);
  return t.done;
}
function ksGyLog(t) {
  const g = ksGy();
  g.log.unshift({ m: G.m, id: t.id, fid: t.fid, t: t.t, un: t.un, q: Math.round(t.done.q * 100) / 100, by: t.done.by, who: t.done.who || '', fx: t.done.fx.slice(0, 4) });
  if (g.log.length > 60) g.log.length = 60;
}
/* 効き目。返り値：[見出し, 数字, よい変化か, 見せ方] の並び */
function ksGyApply(t, q, by) {
  const F = ksGyFam(t), v = gyV(q), out = [];
  const u = ksGyUnitOf(t);
  const un = t.un || (u ? ksUName(u) : '事業');
  const inSub = fn => { if (t.sub) { const x = ksSubById(t.sub, G); return x && x.st ? ksWith(x.st, fn) : null; } return fn(); };
  const deal = t.deal || ksGyEnvAmt(t);
  for (const fx of F.fx) {
    const [kind, mag, mo] = fx;
    const x = v * (mag || 0);
    if (kind === 'spend') {
      const p = t.p, amt = p && p.items ? (by === 'self' && t.m === 'mix' && t.st.on.length ? sum(t.st.on, i => p.items[i].c) : Math.round((p.bud || 0) * 0.6)) : 0;
      if (amt > 0 && ksB('cash') > amt) { inSub(() => { G.curU = t.sub ? null : t.u; ksPayCash('ads', amt, 'expense'); G.curU = null; }); out.push(['使った費用（広告宣伝費）', -amt, false, 'yen']); }
      continue;
    }
    if (Math.abs(x) < 1e-6) continue;
    // 事業にかかる効き目は、同じ事業の業務の効き目の合計が上限を超えない分だけ（子会社の事業は、値段・原価を需要に置き換える）
    let k2 = kind, x2 = x;
    if (t.sub && (kind === 'price' || kind === 'cogs')) { k2 = 'dem'; x2 = x * 0.7; }
    if (k2 === 'dem' || k2 === 'price' || k2 === 'cogs' || KS_GY_KEYN[k2]) {
      if (!u) continue;
      const g = ksGy(), key = `${t.sub || ''}|${t.u}`;
      // 良い向きと悪い向きを、それぞれ上限までにする（悪い向きの効き目が先に切れても、合計が上限を超えない）
      const same = g.mods.filter(m => m.key === key && m.k === k2 && m.until > G.m && (m.r > 0) === (x2 > 0));
      const cap = KS_GY_CAP[k2] || 0.2, cur = Math.abs(sum(same, m => m.r));
      const r = Math.sign(x2) * Math.max(0, Math.min(Math.abs(x2), cap - cur));
      if (Math.abs(r) < 1e-5) continue;
      g.mods.push({ key, u: t.u, sub: t.sub || null, k: k2, r: +r.toFixed(5), until: G.m + mo + 1 });
      if (k2 === 'dem') { inSub(() => ksEvtMod(ksUnit(t.u), 'demand', 1 + r, mo)); out.push([`${un}の需要（${mo}か月）`, Math.round(r * 1000) / 10, r > 0, 'pct']); }
      else if (KS_GY_KEYN[k2]) { inSub(() => ksEvtMod(ksUnit(t.u), k2, 1 - r, mo)); out.push([`${un}の${KS_GY_KEYN[k2]}（${mo}か月）`, Math.round(-r * 1000) / 10, r > 0, 'pct']); }
      else out.push([k2 === 'price' ? `${un}の売上（値段の効き目・${mo}か月）` : `${un}の原価（仕入れ・外注の値引き・${mo}か月）`, Math.round((k2 === 'price' ? r : -r) * 1000) / 10, r > 0, 'pct']);
      continue;
    }
    if (kind === 'rep') { if (u) inSub(() => { const uu = ksUnit(t.u); if (uu && uu.op && typeof uu.op.rep === 'number') uu.op.rep = clamp(uu.op.rep + x, 0.7, 1.3); }); out.push([`${un}の評判`, Math.round(x * 1000) / 10, x > 0, 'pct']); }
    else if (kind === 'es') { if (G.hr) { G.hr.es = clamp(G.hr.es + x, 5, 95); out.push(['従業員満足度', Math.round(x * 10) / 10, x > 0]); } }
    else if (kind === 'inc') { if (x > 0) { const amt = Math.round(deal * x); if (amt >= 1000) { ksPost('gyInc', [['cash', amt, 0], ['miscInc', 0, amt]], { u: 'HQ', cf: 'other', desc: `業務の成果（${t.t}）` }); out.push(['臨時の収入（雑収入）', amt, true, 'yen']); } } }
    else if (kind === 'loss') { if (x < 0) { const amt = Math.round(deal * -x); if (amt >= 1000) { ksGy().later.push({ m: G.m + 3, amt, acct: F.lossAcct || 'misc', why: t.t, u: t.sub ? null : t.u }); out.push(['3か月ほどあとに出そうな損', -amt, false, 'yen']); } } }
    else if (kind === 'trust') { if (typeof ksCeoTrust === 'function') { ksCeoTrust(x); out.push(['取締役会の信任', Math.round(x * 10) / 10, x > 0]); } }
    else if (kind === 'bank') { if (typeof ksCeoBanks === 'function') { ksCeoBanks(x); out.push(['銀行との関係', Math.round(x * 10) / 10, x > 0]); } }
    else if (kind === 'mot') {
      const D = ksGyDelegate(t);
      const list = D.p ? [D.p] : (G.kanbu ? G.kanbu.list.filter(p => !p.gone && p.post) : []);
      for (const p of list) p.mot = clamp(p.mot + x, 5, 95);
      if (list.length) out.push([D.p ? `${D.p.name}のやる気` : '幹部のやる気', Math.round(x * 10) / 10, x > 0]);
    }
  }
  return out;
}
function ksGyEnvAmt(t) { const u = ksGyUnitOf(t); const mo = u ? (t.sub ? ksWith(ksSubById(t.sub, G).st, () => ksUnitSales12(u)) : ksUnitSales12(u)) / 12 : 0; const amt = Math.max(3e6, mo || 0); return amt * 0.15; }

/* ---------- 月末 ---------- */
function ksGyMonth() {
  const g = ksGy();
  if (!g) return;
  ksGyEnsure();
  // 判断しなかった業務は、事業の責任者に任せる
  let nAuto = 0;
  for (const t of g.list) if (!t.done && t.mo <= G.m) { ksGyDelegateDo(t, true); nAuto++; }
  if (nAuto) ksNews(`【業務】今月判断しなかった業務${nAuto}件は、事業の責任者が片づけました`, 'info');
  // 値段・原価の効き目を、その月の数字に掛けて仕訳する
  const fu = G.flowU || {};
  for (const md of g.mods) {
    if (md.until <= G.m || md.sub || (md.k !== 'price' && md.k !== 'cogs')) continue;
    const u = ksUnit(md.u);
    if (!u || u.closedM) continue;
    const f = fu[u.id] || {};
    if (md.k === 'price') {
      const amt = Math.round((f.sales || 0) * md.r);
      if (amt > 0) ksPost('gyPrice', [['cash', amt, 0], ['sales', 0, amt]], { u: u.id, cf: 'cashSales', desc: '値決め・値上げの効き目' });
      else if (amt < 0) ksPost('gyPrice', [['sales', -amt, 0], ['cash', 0, -amt]], { u: u.id, cf: 'cashSales', desc: '値引きの約束' });
    } else {
      const acct = ['purch', 'matPurch', 'subcon', 'conCost', 'fuel', 'svcExp'].sort((a, b) => (f[b] || 0) - (f[a] || 0))[0];
      const base = f[acct] || 0;
      const amt = Math.round(base * md.r);
      if (base > 0 && amt > 0) ksPost('gyCogs', [['cash', amt, 0], [acct, 0, amt]], { u: u.id, cf: 'exp', desc: '仕入れ・外注の値引き（業務の効き目）' });
      else if (base > 0 && amt < 0) ksPost('gyCogs', [[acct, -amt, 0], ['cash', 0, -amt]], { u: u.id, cf: 'exp', desc: '仕入れ・外注の条件が悪くなった分' });
    }
  }
  g.mods = g.mods.filter(md => md.until > G.m + 1);
  // あとで出る損
  for (const L of g.later.filter(x => x.m <= G.m)) {
    const amt = Math.min(L.amt, Math.max(0, ksB('cash')));
    if (amt > 0) { ksPost('gyLoss', [[L.acct, amt, 0], ['cash', 0, amt]], { u: L.u || 'HQ', cf: 'other', desc: `業務の判断のつけ（${L.why}）` }); ksNews(`【業務のつけ】「${L.why}」の判断がまずく、${fmtYen(amt)}の損が出ました`, 'bad'); }
  }
  g.later = g.later.filter(x => x.m > G.m);
  // 終わった業務は、業務の一覧から外す（記録は log に残る）
  g.list = g.list.filter(t => !t.done && t.mo > G.m);
  g.gen = null;
  // 古い「最近出た」の記録を捨てる
  for (const k of Object.keys(g.recent)) if (G.m - g.recent[k] > 24) delete g.recent[k];
}
/* 整合性（テスト用） */
function ksGyCheck() {
  const e = [], g = G && G.gy;
  if (!g) return e;
  for (const t of g.list) { if (!GY_F[t.fid]) e.push(`知らない業務 ${t.fid}`); if (t.done && !(t.done.q >= 0 && t.done.q <= 1)) e.push(`業務の出来が範囲の外 ${t.id}`); }
  for (const k of Object.keys(KS_GY_CAP)) for (const sg of [1, -1]) { const by = {}; for (const m of g.mods.filter(x => x.k === k && x.until > G.m && Math.sign(x.r) === sg)) by[m.key] = (by[m.key] || 0) + m.r; for (const [u, r] of Object.entries(by)) if (Math.abs(r) > KS_GY_CAP[k] + 1e-4) e.push(`業務の${k}の効き目が上限を超える ${u} ${r}`); }
  return e;
}
