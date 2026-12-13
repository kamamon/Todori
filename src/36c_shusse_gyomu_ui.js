'use strict';
/* =========================================================
 *  36c_shusse_gyomu_ui.js : 出世モードの業務の画面（デスクの「今期の業務」・経歴の「業務の記録」）
 *   仕組みは 35g_shusse_gyomu.js、業務票は 34k_gyomu_ui.js
 * ========================================================= */

function shGyPanel() {
  const g = shGyEnsure();
  if (!g || G.over) return '';
  const pend = shGyPending(), S = g.stat;
  const avg = S.self ? Math.round(S.sumSelf / S.self * 100) : null;
  const note = pend.length
    ? `<p class="small muted" style="margin:0 0 8px">${esc(SH_DEPT[G.dept].n)}の${esc(shRankName())}として回ってきた業務です。読んで、調べて、決める。出来が良ければ今期の成果・関係・評判が上がり、使った能力も伸びます。四半期を進めるまでに判断しなかった業務は、そつなく片づけたことになります（良くも悪くも効き目はありません）。</p>`
    : '<p class="small muted" style="margin:0 0 8px">今期の業務は、すべて片づきました。</p>';
  const tot = G.q && G.q.gy ? `<div class="sh-fore"><span>今期の業務の出来</span><b class="num ${G.q.gy >= 0 ? 'pos' : 'neg'}">${G.q.gy >= 0 ? '+' : ''}${fmtNum(G.q.gy, 1)}</b><span class="small muted">（今期の成果に入ります）</span></div>` : '';
  return panel('今期の業務', note + gyListHtml(g.list) + tot, { aside: avg === null ? '' : `これまでの判断の出来 平均${avg}点` });
}
const shDeskGy0 = SH_SCREENS.s_desk;
SH_SCREENS.s_desk = () => shDeskGy0().replace('<div class="grid g-side sh-desk"><div class="stack">', m => m + shGyPanel());
const shHistGy0 = SH_SCREENS.s_hist;
SH_SCREENS.s_hist = () => {
  const g = shGy();
  const h = shHistGy0();
  if (!g || !g.log.length) return h;
  return h + `<div style="margin-top:14px">${panel('業務の記録', gyLogHtml(g.log, 20), { aside: `自分で判断 ${g.stat.self}件・そつなく ${g.stat.auto}件` })}</div>`;
};
const shRunAdvanceGy0 = shRunAdvance;
shRunAdvance = function () {
  const rep = shRunAdvanceGy0();
  if (rep && rep.gy && rep.gy.auto) toast(`判断しなかった業務${rep.gy.auto}件は、そつなく片づけました`);
  return rep;
};
const shCheckGy0 = shCheck;
shCheck = function () { return shCheckGy0().concat(typeof shGyCheck === 'function' ? shGyCheck() : []); };
