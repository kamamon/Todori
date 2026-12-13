'use strict';
/* =========================================================
 *  34z_kaisha_ceo_toku.js : 社長・会長の特殊能力（データと仕組みは 34t_tokuno.js）
 *   ・社長の出来事の判定に上乗せ。うまくいくと、使った能力の経験がたまる
 *   ・社長の時間（動き方）でも経験がたまる。疲れの限界近くまで働くと体力の経験
 *   ・効き目：経営への効き目（34x_kaisha_ceo_trait.js の tk）、疲れ（ksCeoFatNext）、能力の伸び、
 *     悪い結果の痛手（信任・評判・満足度・関係）、関係の伸び、出来事でかかる費用
 *   ・S の特別な出来事（tkS_〜）。出世モードから引き継いだ特能は、そのまま効く
 * ========================================================= */

function ksCeoTk() { const P = G.ceoP; if (!P) return null; if (!P.toku) P.toku = tkNew(); return tkFix(P.toku); }
/* 新しく身につけたとき：知らせと、画面のお祝い */
function ksCeoTkGot(ids, modal) {
  if (!ids || !ids.length) return [];
  for (const id of ids) { const t = TK_BY[id]; if (t) ksNews(`特殊能力「${t.n}」（${TK_RANK[t.r]}）を身につけました`, 'good'); }
  if (modal) (G.pendingModals = G.pendingModals || []).push({ type: 'tkGet', ids: ids.slice() });
  return ids;
}
function ksCeoTkState(T) { const P = G.ceoP; T.age = ksCeoAge(); T.ceo = { years: Math.floor((G.m - P.m0) / 12), rep: Math.round(P.rep) }; }

/* 判定の上乗せ */
if (typeof ksCeoCheckOf === 'function') {
  const ksCeoCheckOfTk0 = ksCeoCheckOf;
  ksCeoCheckOf = function (ch) {
    const C = ksCeoCheckOfTk0(ch);
    if (!C || !G.ceoP || !G.ceoP.toku) return C;
    const b = tkCkBonus(ksCeoTk(), ch.ck);
    if (b) { C.val += b; C.p = clamp(0.5 + (C.val - C.df) / 28, 0.06, 0.95); C.tk = b; }
    return C;
  };
}
/* 結果を当てはめる前に：悪い結果の痛手（信任・評判・満足度・関係・やる気）、関係の伸び、出来事の費用 */
if (typeof ksCeoFx === 'function') {
  const ksCeoFxTk0 = ksCeoFx;
  ksCeoFx = function (fx, ctx) {
    const T = G.ceoP && G.ceoP.toku;
    if (!fx || !T || !T.have.length) return ksCeoFxTk0(fx, ctx);
    const pen = tkMul(T, 'pen'), up = tkMul(T, 'relUp'), cf = tkMul(T, 'costF');
    const f = Object.assign({}, fx);
    for (const k of ['trust', 'rep', 'es', 'mot', 'bank', 'sScore']) if (typeof f[k] === 'number' && f[k] < 0) f[k] *= pen;
    if (typeof f.sRel === 'number') f.sRel *= f.sRel < 0 ? pen : up;
    if (f.esM && f.esM[0] < 0) f.esM = [f.esM[0] * pen, f.esM[1], f.esM[2]];
    if (f.rel) f.rel = f.rel.map(([w, v]) => [w, v * (v < 0 ? pen : up)]);
    if (f.motK) f.motK = f.motK.map(([w, v]) => [w, v < 0 ? v * pen : v]);
    if (f.cost && cf !== 1) { const c = f.cost.slice(); c[4] = (c[4] || 1) * cf; f.cost = c; }
    return ksCeoFxTk0(f, ctx);
  };
}
/* 出来事の結果：能力の伸び（倍）・経験・身につくもの */
if (typeof ksCeoEvChoose === 'function') {
  const ksCeoEvChooseTk0 = ksCeoEvChoose;
  ksCeoEvChoose = function (i) {
    const P = G.ceoP, pend = P && P.ev.pend;
    if (!pend) return ksCeoEvChooseTk0(i);
    const E = KS_CEO_EV[pend.id], ch = E && E.ch[i];
    const C = ch ? ksCeoCheckOf(ch) : null;
    const ab0 = Object.assign({}, P.ab);
    const res = ksCeoEvChooseTk0(i);
    if (!res) return res;
    const T = ksCeoTk();
    const xp = tkMul(T, 'xp');
    if (xp !== 1) for (const k of Object.keys(P.ab)) { const d = P.ab[k] - ab0[k]; if (d > 0) P.ab[k] = clamp(P.ab[k] + d * (xp - 1), 1, ksCeoCap(k)); }
    if (C && ch.ck) {
      tkAfterCheck(T, ch.ck, res.out === 'ok', C.p);
      if (res.out === 'ok' && /海外/.test(E.t + (typeof E.d === 'string' ? E.d : ''))) T.act.intl = (T.act.intl || 0) + 1;
    }
    ksCeoTkState(T);
    const got = ksCeoTkGot(tkCheck(T, P.ab, G.m), false);
    for (const id of got) { const t = TK_BY[id]; res.changes.push([`特殊能力「${t.n}」（${TK_RANK[t.r]}）`, null, true]); }
    return res;
  };
}
/* 毎月：社長の時間の経験・体力の経験・身につくもの */
if (typeof ksCeoMonth === 'function') {
  const KS_TK_ACT = { genba: 'team', gaibu: 'net', desk: 'study' };
  const ksCeoMonthTk0 = ksCeoMonth;
  ksCeoMonth = function () {
    const on = ksCeoOn() && G.ceoP;
    const P = on ? G.ceoP : null;
    const working = P && P.sickM !== G.m;
    const plan = P ? P.plan.slice() : [];
    const ab0 = P ? Object.assign({}, P.ab) : null;
    ksCeoMonthTk0();
    if (!P || !G.ceoP) return;
    const T = ksCeoTk();
    const xp = tkMul(T, 'xp');
    if (xp !== 1) for (const k of Object.keys(P.ab)) { const d = P.ab[k] - ab0[k]; if (d > 0) P.ab[k] = clamp(P.ab[k] + d * (xp - 1), 1, ksCeoCap(k)); }
    if (working) for (const a of plan) {
      const A = KS_CEO_ACT[a];
      if (!A) continue;
      const ks = Object.keys(A.w).sort((x, y) => A.w[y] - A.w[x]);
      if (ks[0]) tkCnt(T, ks[0], 0.25);
      if (ks[1]) tkCnt(T, ks[1], 0.1);
      if (KS_TK_ACT[a]) T.act[KS_TK_ACT[a]] = Math.round(((T.act[KS_TK_ACT[a]] || 0) + 1 / 3) * 100) / 100;
    }
    if (P.fat >= 70 || P.sickM === G.m + 1) tkCnt(T, 'stam', 0.35);
    ksCeoTkState(T);
    ksCeoTkGot(tkCheck(T, P.ab, G.m), true);
  };
}
/* 出世モードから引き継ぐ */
if (typeof ksCeoAdopt === 'function') {
  const ksCeoAdoptTk0 = ksCeoAdopt;
  ksCeoAdopt = function (c) {
    const P = ksCeoAdoptTk0(c);
    if (P) { P.toku = tkFix(c && c.toku ? JSON.parse(JSON.stringify(c.toku)) : tkNew()); ksCeoTkState(P.toku); }
    return P;
  };
}
/* 就任のときに決める（カスタム）：o.toku */
if (typeof ksCeoSetup === 'function') {
  const ksCeoSetupTk0 = ksCeoSetup;
  ksCeoSetup = function (o = {}) {
    const P = ksCeoSetupTk0(o);
    if (P) { const T = ksCeoTk(); if (Array.isArray(o.toku)) { tkSet(T, o.toku, G.m); T.ban = []; } ksCeoTkState(T); }
    return P;
  };
}
/* 遊んでいる途中の編集（能力と特殊能力）。ab：能力、ids：持つ特能 */
function ksCeoTkEdit(ab, ids, cap) {
  const P = G.ceoP;
  if (!P) return { ok: false, why: '社長がいません' };
  if (cap) P.abCap = Object.fromEntries(Object.entries(cap).filter(([k, v]) => KS_CEO_AB[k] && AB_CAP_STEP.includes(+v) && v > AB_CAP0).map(([k, v]) => [k, +v]));
  if (ab) for (const k of Object.keys(KS_CEO_AB)) if (isFinite(ab[k])) P.ab[k] = clamp(Math.round(+ab[k]), 1, ksCeoCap(k));
  if (ids) tkSet(ksCeoTk(), ids, G.m);
  P.edited = true;
  return { ok: true };
}

/* S の特別な出来事（社長・会長のとき。条件がそろうと起きやすい） */
for (const t of TK_LIST.filter(x => x.r === 3)) {
  const S = tkSText(t.id);
  if (!S) continue;
  const ck = t.line ? { [t.line]: 1 } : t.id === 'kami' ? { plan: 0.4, pres: 0.3, lead: 0.3 } : { guts: 0.5, pres: 0.5 };
  KS_CEO_EV[`tkS_${t.id}`] = {
    t: S.t, who: 'banto', w: 6, cd: 18, d: `社長、${S.d}`,
    cond: () => !!G.ceoP && tkSReady(ksCeoTk(), G.ceoP.ab).includes(t.id),
    ch: [
      { l: S.l, ck, df: 80, ok: { t: S.ok, rep: 4, trust: 2, do: () => (tkGive(ksCeoTk(), t.id, G.m, '特別な出来事で') ? (ksCeoTkGot([t.id], false), [`特殊能力「${t.n}」（S）`, null, true]) : null) }, ng: { t: S.ng, rep: 1 } },
      { l: '今はまだ、そのときではない', ok: { t: '機会を見送りました。条件がそろっていれば、またいつか巡ってきます。' } },
    ],
  };
}

/* ---------- 能力の上限の解放（社長・会長のとき。仕組みと文は 34v_abcap.js） ---------- */
for (const k of Object.keys(AB_CAP_TXT)) {
  AB_CAP_TXT[k].forEach((T, tier) => {
    const from = AB_CAP_STEP[tier], to = AB_CAP_STEP[tier + 1];
    KS_CEO_EV[`abcap_${k}_${tier + 1}`] = {
      t: T.t, who: 'banto', w: 8, cd: 30, d: `社長、${T.d}`,
      cond: () => !!G.ceoP && abCapOf(G.ceoP.abCap, k) === from && abCapReady(G.ceoP.ab, G.ceoP.abCap, G.ceoP.abCapTry, G.m).includes(k),
      ch: [
        { l: T.l, ck: { [k]: 1 }, df: from - 4,
          ok: { t: `${T.ok}（${KS_CEO_AB[k][0]}の上限が${to}に上がりました）`, rep: 3, do: () => ksCeoCapUp(k, true) },
          ng: { t: `${T.ng}（2年半たてば、また挑めます）`, fat: 6, do: () => ksCeoCapUp(k, false) } },
        { l: '今はまだ、そのときではない', ok: { t: '機会を見送りました。2年半たてば、また巡ってきます。', do: () => ksCeoCapUp(k, false) } },
      ],
    };
  });
}
/* 上限を上げる（ok）・挑んだ月だけ残す（ng・見送り）。返り値：効き目の一覧に出す行 */
function ksCeoCapUp(k, ok) {
  const P = G.ceoP; if (!P) return null;
  P.abCap = P.abCap || {}; P.abCapTry = P.abCapTry || {};
  P.abCapTry[k] = G.m;
  if (!ok) return null;
  const n = abCapRaise(P.abCap, k);
  if (!n) return null;
  P.ab[k] = Math.min(n, P.ab[k] + 1);
  if (typeof ksNews === 'function') ksNews(`【限界突破】社長の${KS_CEO_AB[k][0]}の上限が${n}に上がりました`, 'good');
  return [`${KS_CEO_AB[k][0]}の上限`, n, true];
}
