'use strict';
/* =========================================================
 *  35f_shusse_toku.js : 出世モード（会社員）の特殊能力（データと仕組みは 34t_tokuno.js）
 *   ・判定に上乗せ（shCheckOf）。うまくいくと、使った能力の経験がたまる
 *   ・四半期の動き方でも経験がたまる（仕事・自己研鑽・付き合い・取引先・部下・派閥）。疲れの限界まで働くと体力の経験
 *   ・効き目：成果（res）・推薦（sup）・能力の伸び（xp）・疲れ（fat）・関係の伸び（relUp/relK）・悪い結果の痛手（pen）
 *   ・S の特別な出来事（tkS_〜）。社長になると、会社経営モードに持ち越す
 * ========================================================= */

/* 会社員のときの、S より下の特能の判定の効き目（会社員の出来事は多いので、控えめにする） */
const SH_TK_LOW = 0.5;
function shTk() { if (!G.toku) G.toku = tkNew(); return tkFix(G.toku); }
/* 新しく身につけたとき：経歴に残す */
function shTkGot(ids) {
  for (const id of ids) { const t = TK_BY[id]; if (t) shHist(`特殊能力「${t.n}」（${TK_RANK[t.r]}）を身につける`, 'ach'); }
  return ids;
}
function shTkCheck() { const T = shTk(); T.age = shAge(); return shTkGot(tkCheck(T, G.ab, G.m)); }

/* 判定の上乗せ */
{
  const shCheckOfTk0 = shCheckOf;
  shCheckOf = function (ch, ev) {
    const C = shCheckOfTk0(ch, ev);
    if (!C || !G.toku) return C;
    const b = tkCkBonus(shTk(), ch.ck, SH_TK_LOW);
    if (b) { C.val += b; C.p = clamp(0.5 + (C.val - C.df) / 26, 0.03, 0.97); C.tk = b; }
    return C;
  };
}
/* 出来事の結果：経験・見込みの低い勝負・失敗を数え、身につくものを調べる */
{
  const shResolveTk0 = shResolve;
  shResolve = function (idx) {
    const P = G.pend;
    const ev = P ? shEvent(P.id) : null, ch = ev ? ev.ch[idx] : null;
    const C = ch ? shCheckOf(ch, ev) : null;
    const R = shResolveTk0(idx);
    if (R && C) {
      const T = shTk();
      tkAfterCheck(T, ch.ck, R.out === 'ok' || R.out === 'gr', C.p);
    }
    if (R) R.toku = (R.toku || []).concat(shTkCheck());
    return R;
  };
}
/* 結果を当てはめる前に：悪い結果の痛手・関係の伸び・能力の伸び・疲れ */
{
  const shApplyFxTk0 = shApplyFx;
  shApplyFx = function (fx, amp, ctx) {
    if (!fx || !G.toku || !G.toku.have.length) return shApplyFxTk0(fx, amp, ctx);
    const T = shTk(), pen = tkMul(T, 'pen'), xp = tkMul(T, 'xp'), fat = tkMul(T, 'fat');
    const f = {};
    for (const [k, v] of Object.entries(fx)) {
      if (k === 'xp') { f.xp = Object.fromEntries(Object.entries(v).map(([a, x]) => [a, x * xp])); continue; }
      if (typeof v !== 'number') { f[k] = v; continue; }
      const good = (v > 0) === (k !== 'fat');
      let w = v;
      if (k === 'fat' && v > 0) w *= fat;
      if (!good) w *= pen;
      else if (['boss', 'peers', 'team', 'cli', 'top'].includes(k)) w *= tkRelF(T, k);
      f[k] = w;
    }
    return shApplyFxTk0(f, amp, ctx);
  };
}
/* 特別な結果：S を身につける（do:tkS:id）・海外の経験 */
{
  const shSpecialTk0 = shSpecial;
  shSpecial = function (key, ctx) {
    if (String(key).startsWith('tkS:')) { const id = key.slice(4); if (tkGive(shTk(), id, G.m, '特別な出来事で')) shTkGot([id]); return; }
    if (key === 'away') { const ev = G.pend ? shEvent(G.pend.id) : null; if (ev && /海外/.test(ev.t + ev.d)) { const T = shTk(); T.act.intl = (T.act.intl || 0) + 1; } }
    return shSpecialTk0(key, ctx);
  };
}
/* 今期の成果・推薦 */
{
  const shExpectTk0 = shExpect;
  shExpect = function () {
    const r = shExpectTk0();
    const b = G.toku ? tkSum(shTk(), 'res') : 0;
    if (b) { r.parts.push(['特殊能力', b]); r.total += b; }
    return r;
  };
  const shSupportPartsTk0 = shSupportParts;
  shSupportParts = function () {
    const p = shSupportPartsTk0();
    const b = G.toku ? tkSum(shTk(), 'sup') : 0;
    if (b) p.push(['特殊能力', b]);
    return p;
  };
}
/* 四半期：動き方の経験・能力の伸び（倍）・体力の経験・身につくもの */
{
  const SH_TK_ACT = { net: [['pol', 0.25], ['trust', 0.1]], client: [['nego', 0.25], ['pres', 0.1]], team: [['coach', 0.25], ['lead', 0.1]], fac: [['pol', 0.25]] };
  const shAdvanceTk0 = shAdvance;
  shAdvance = function () {
    if (G.over || G.pend) return shAdvanceTk0();
    const T = shTk();
    const slots = G.slots.slice();
    const W = G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w;
    const ab0 = Object.assign({}, G.ab);
    const rep = shAdvanceTk0();
    if (!rep) return rep;
    // 能力の伸び（勉強家・大器晩成）
    const xp = tkMul(T, 'xp');
    if (xp !== 1) for (const k of Object.keys(G.ab)) { const d = G.ab[k] - ab0[k]; if (d > 0) { G.ab[k] = clamp(G.ab[k] + d * (xp - 1), 1, shCap(k)); rep.gains[k] = G.ab[k] - ab0[k]; } }
    // 動き方の経験
    for (const s of slots) {
      const [a, k] = String(s).split(':');
      if (a === 'work') { const top = Object.keys(W).sort((x, y) => W[y] - W[x])[0]; tkCnt(T, top, 0.2); }
      else if (a === 'study' && k) { tkCnt(T, k, 0.35); T.act.study = (T.act.study || 0) + 1; }
      else if (SH_TK_ACT[a]) for (const [x, v] of SH_TK_ACT[a]) tkCnt(T, x, v);
      if (a === 'team') T.act.team = (T.act.team || 0) + 1;
      if (a === 'net') T.act.net = (T.act.net || 0) + 1;
    }
    if (G.fatigue >= 70 || rep.sick) tkCnt(T, 'stam', 0.5);
    if (!G.over) rep.toku = shTkCheck();
    return rep;
  };
}
/* 新しい会社員：カスタムの特能（o.toku） */
{
  const shNewGameTk0 = shNewGame;
  shNewGame = function (o) {
    const r = shNewGameTk0(o);
    G.toku = tkNew();
    if (o && Array.isArray(o.toku) && o.toku.length) { tkSet(G.toku, o.toku, G.m); G.toku.ban = []; }
    G.toku.age = shAge();
    return r;
  };
}
/* 社長になったとき、会社経営モードに持ち越す */
{
  const shCareerPackTk0 = shCareerPack;
  shCareerPack = function () { const c = shCareerPackTk0(); c.toku = JSON.parse(JSON.stringify(shTk())); return c; };
}

/* S の特別な出来事（条件がそろうと、起きやすい） */
for (const t of TK_LIST.filter(x => x.r === 3)) {
  const S = tkSText(t.id);
  if (!S || t.id === 'kami') continue; // 経営の神様は、社長になってから
  const ck = t.line ? { [t.line]: 1 } : { guts: 0.5, pres: 0.5 };
  SH_EVENTS.push({
    id: `tkS_${t.id}`, t: S.t, min: 0, max: 10, w: 8, d: S.d, cond: () => tkSReady(shTk(), G.ab).includes(t.id),
    ch: [
      { l: S.l, ck, df: 80, ok: { rep: 6, top: 4, do: `tkS:${t.id}` }, ng: { rep: 1 }, t: [`${S.ok}（特殊能力「${t.n}」（S）を身につけました）`, S.ng] },
      { l: '今はまだ、そのときではない', ok: {}, t: ['機会を見送りました。条件がそろっていれば、またいつか巡ってきます。'] },
    ],
  });
}
