'use strict';
/* =========================================================
 *  35h_shusse_abcap.js : 出世モード（会社員）の能力の上限の解放（仕組みと文は 34v_abcap.js）
 *   能力が上限（初め99）の近くまで届くと、その能力の「壁」の出来事が起きる。挑んで乗り越えると上限が110、もう一度で120に上がる。
 *   失敗しても、2年半たてばまた巡ってくる。社長になると、上限は会社経営モードに持ち越す
 * ========================================================= */

/* 壁の出来事（能力ごとに、1つ目の壁・2つ目の壁）。職位が上がっても、むずかしさは上限だけで決まる */
for (const k of Object.keys(AB_CAP_TXT)) {
  AB_CAP_TXT[k].forEach((T, tier) => {
    const from = AB_CAP_STEP[tier], to = AB_CAP_STEP[tier + 1];
    SH_EVENTS.push({
      id: `abcap_${k}_${tier + 1}`, t: T.t, min: 0, max: 10, w: 14, d: T.d,
      cond: () => abCapOf(G.abCap, k) === from && abCapReady(G.ab, G.abCap, G.abCapTry, G.m).includes(k),
      ch: [
        { l: T.l, ck: { [k]: 1 }, get df() { return from - 4 - (G ? G.rank : 0) * 1.2; }, ok: { rep: 3, do: `abcap:${k}` }, ng: { fat: 6, do: `abcapTry:${k}` }, t: [`${T.ok}（${SH_AB[k].n}の上限が${to}に上がりました）`, `${T.ng}（2年半たてば、また挑めます）`] },
        { l: '今はまだ、そのときではない', ok: { do: `abcapTry:${k}` }, t: ['機会を見送りました。2年半たてば、また巡ってきます。'] },
      ],
    });
  });
}
{
  const shSpecialCap0 = shSpecial;
  shSpecial = function (key, ctx) {
    const s = String(key);
    if (s.startsWith('abcap:') || s.startsWith('abcapTry:')) {
      const k = s.slice(s.indexOf(':') + 1);
      if (!SH_AB[k]) return;
      G.abCap = G.abCap || {}; G.abCapTry = G.abCapTry || {};
      G.abCapTry[k] = G.m;
      if (s.startsWith('abcap:')) {
        const n = abCapRaise(G.abCap, k);
        if (n) { G.ab[k] = Math.min(n, G.ab[k] + 1); shHist(`${SH_AB[k].n}の壁を越え、能力の上限が${n}に上がる`, 'ach'); }
      }
      return;
    }
    return shSpecialCap0(key, ctx);
  };
}
/* 社長になったとき、会社経営モードに持ち越す */
{
  const shCareerPackCap0 = shCareerPack;
  shCareerPack = function () { const c = shCareerPackCap0(); c.abCap = Object.assign({}, G.abCap || {}); return c; };
}
