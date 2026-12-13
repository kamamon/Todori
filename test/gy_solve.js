// 業務の型ごとの「解き方」（テスト用）：いちばん良い判断・いちばん悪い判断・でたらめな判断
/* いちばん良い判断 */
function solveBest(E, t) {
  const p = t.p, M = E.GY_MECH[t.m];
  switch (t.m) {
    case 'pick': { const us = M.util(t); t.st.sel = us.indexOf(Math.max(...us)); t.st.inv = p.cols.map((c, i) => i).filter(i => p.cols[i].hid); break; }
    case 'num': { const xs = M.grid(t), F = E.GY_NUM[p.model]; let bx = xs[0], bv = -Infinity; for (const x of xs) { const v = F.v(p.par, x); if (v > bv) { bv = v; bx = x; } } t.st.x = bx; break; }
    case 'mix': t.st.on = M.best(t).on; break;
    case 'rank': t.st.on = p.items.map((x, i) => i).sort((a, b) => p.items[b].val - p.items[a].val).slice(0, p.k); break;
    case 'find': t.st.on = p.rows.map((r, i) => (r.bad ? i : -1)).filter(i => i >= 0); break;
    case 'nego': M.offer(t, p.R); if (!t.st.end) M.accept(t); break;
    case 'resp': while (t.st.at !== null) { const S = p.steps[t.st.at]; let b = 0; S.opts.forEach((o, i) => { if (o.s > S.opts[b].s) b = i; }); M.choose(t, b); } break;
    case 'alloc': t.st.x = M.best(p); break;
    case 'seq': { const ps = M.perms(p.jobs.length); let bo = ps[0], bc = Infinity; for (const o of ps) { const c = M.cost(p, o); if (c < bc) { bc = c; bo = o; } } t.st.ord = bo; break; }
  }
}
/* でたらめな判断 */
function solveRand(E, t, R) {
  const p = t.p, M = E.GY_MECH[t.m];
  const ri = n => Math.floor(R() * n);
  switch (t.m) {
    case 'pick': t.st.sel = ri(p.rows.length); break;
    case 'num': { const xs = M.grid(t); t.st.x = xs[ri(xs.length)]; break; }
    case 'mix': { const on = []; for (let i = 0; i < p.items.length; i++) if (R() < 0.4 && on.length < p.k && E.sum(on, j => p.items[j].c) + p.items[i].c <= p.bud) on.push(i); if (!on.length) on.push(p.items.findIndex(x => x.c <= p.bud)); t.st.on = on.filter(i => i >= 0); break; }
    case 'rank': { const idx = p.items.map((x, i) => i).sort(() => R() - 0.5); t.st.on = idx.slice(0, p.k); break; }
    case 'find': t.st.on = p.rows.map((r, i) => (R() < 0.35 ? i : -1)).filter(i => i >= 0); break;
    case 'nego': { for (let k = 0; k < 4 && !t.st.end; k++) M.offer(t, p.a0 + (p.B - p.a0) * (0.3 + R())); if (!t.st.end) (R() < 0.5 ? M.accept(t) : M.quit(t)); break; }
    case 'resp': while (t.st.at !== null) M.choose(t, ri(p.steps[t.st.at].opts.length)); break;
    case 'alloc': { const n = p.ch.length; const xs = p.ch.map(() => 0); for (let left = p.tot; left > 1e-9; left -= p.step) xs[ri(n)] += p.step; t.st.x = xs; break; }
    case 'seq': t.st.ord = p.jobs.map((x, i) => i).sort(() => R() - 0.5); break;
  }
}
/* いちばん悪い判断（出来がいちばん低くなる選び方。交渉は打ち切り） */
function solveWorst(E, t) {
  const p = t.p, M = E.GY_MECH[t.m];
  switch (t.m) {
    case 'pick': { const us = M.util(t); t.st.sel = us.indexOf(Math.min(...us)); break; }
    case 'num': { const xs = M.grid(t), F = E.GY_NUM[p.model]; let bx = xs[0], bv = Infinity; for (const x of xs) { const v = F.v(p.par, x); if (v < bv) { bv = v; bx = x; } } t.st.x = bx; break; }
    case 'mix': { const i = p.items.findIndex(it => !p.needs.some(n => it.tag[n.tag]) && it.c <= p.bud); t.st.on = [i >= 0 ? i : 0]; break; }
    case 'rank': t.st.on = p.items.map((x, i) => i).sort((a, b) => p.items[a].val - p.items[b].val).slice(0, p.k); break;
    case 'find': t.st.on = p.rows.map((r, i) => (!r.bad ? i : -1)).filter(i => i >= 0); break;
    case 'nego': M.quit(t); break;
    case 'resp': while (t.st.at !== null) { const S = p.steps[t.st.at]; let b = 0; S.opts.forEach((o, i) => { if (o.s < S.opts[b].s) b = i; }); M.choose(t, b); } break;
    case 'alloc': { const n = p.ch.length; let wi = 0, wv = Infinity; for (let i = 0; i < n; i++) { const xs = p.ch.map((c, j) => (i === j ? p.tot : 0)); const v = M.val(p, xs); if (v < wv) { wv = v; wi = i; } } t.st.x = p.ch.map((c, j) => (j === wi ? p.tot : 0)); break; }
    case 'seq': { const ps = M.perms(p.jobs.length); let bo = ps[0], bc = -1; for (const o of ps) { const c = M.cost(p, o); if (c > bc) { bc = c; bo = o; } } t.st.ord = bo; break; }
  }
}
module.exports = { solveBest, solveRand, solveWorst };
