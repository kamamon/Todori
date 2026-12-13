'use strict';
/* =========================================================
 *  34k_gyomu_ui.js : 業務の画面（会社経営モード・出世モードの共通）
 *   業務を開くと、業務票（説明・調べる・型ごとの作業の場）が出る。決めると、出来の判定・効き目・ふり返りが出る。
 *   モードごとの違い（業務を探す・決める・任せる）は gyApi() にまとめる
 * ========================================================= */

/* モードごとの窓口 */
function gyApi() {
  if (typeof isK === 'function' && isK() && typeof ksGyFind === 'function') return { find: ksGyFind, decide: ksGyDecide, deleg: id => { const t = ksGyFind(id); return t ? ksGyDelegateDo(t, false) : null; }, delegWho: t => ksGyDelegate(t).name, pend: ksGyPending, mode: 'k' };
  if (typeof isS === 'function' && isS() && typeof shGyFind === 'function') return { find: shGyFind, decide: shGyDecide, deleg: null, pend: shGyPending, mode: 's' };
  return null;
}
function gyTask(id) { const A = gyApi(); return A ? A.find(id) : null; }

/* ---------- 一覧（画面に置く） ---------- */
function gyCardHtml(t, o = {}) {
  const F = GY_F[t.fid];
  const st = t.done ? (() => { const [g, c] = gyGrade(t.done.q); return `<span class="gy-stamp ${c}">${t.done.by === 'self' ? g : '任せた'}</span>`; })() : '<span class="gy-stamp todo">未決</span>';
  const meta = [GY_DEPT[F.dept], GY_MECH_N[t.m], t.un || '', o.meta || ''].filter(Boolean).join('／');
  return `<button type="button" class="gy-card${t.done ? ' done' : ''}" data-act="gyOpen" data-id="${esc(t.id)}">
    <span class="gy-card-h"><span class="gy-card-t">${esc(t.t)}</span>${st}</span>
    <span class="gy-card-m">${esc(meta)}</span>
    <span class="gy-card-w">${esc(t.who)}から${'★'.repeat(F.imp)}</span></button>`;
}
function gyListHtml(list, o = {}) {
  if (!list.length) return `<div class="empty">${esc(o.empty || 'いまの業務はありません')}</div>`;
  return `<div class="gy-list">${list.map(t => gyCardHtml(t, o)).join('')}</div>`;
}
function gyLogHtml(log, n = 12) {
  if (!log.length) return '<div class="empty">まだ記録はありません</div>';
  return `<ul class="gy-log">${log.slice(0, n).map(x => { const [g, c] = gyGrade(x.q); return `<li><span class="gy-log-m">${esc(ymShort(x.m))}</span><span class="gy-log-t">${esc(x.t)}${x.un ? `<span class="small muted">　${esc(x.un)}</span>` : ''}</span><span class="gy-stamp sm ${x.by === 'self' ? c : ''}">${x.by === 'self' ? g : `任せた（${esc(x.who || '')}）`}</span></li>`; }).join('')}</ul>`;
}

/* ---------- 業務票 ---------- */
MODALS.gyTask = a => {
  const t = gyTask(a.id), A = gyApi();
  if (!t) return modalFrame('業務', '<div class="empty">この業務は、もう片づいています</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const F = GY_F[t.fid];
  const sub = `${esc(t.who)}から　${esc(GY_DEPT[F.dept])}の業務・${esc(GY_MECH_N[t.m])}${t.un ? `　${esc(t.un)}` : ''}`;
  if (t.done) return modalFrame(esc(t.t), gyResultHtml(t), gyResultFoot(t), { size: 'wide', sub });
  const brief = `<div class="gy-brief">${t.brief.map(s => `<p>${esc(s)}</p>`).join('')}</div>`;
  const body = brief + gyInvHtml(t) + `<div class="gy-work">${(GY_UI[t.m] || (() => ''))(t)}</div>`;
  const why = gyReady(t);
  const foot = [
    A && A.deleg ? btn(`任せる（${esc(A.delegWho(t))}）`, 'gyDeleg', { id: t.id }, 'ghost') : '',
    btn('あとで', 'closeModal', {}, 'ghost'),
    `<span class="gy-why small muted" aria-live="polite">${why ? esc(why) : ''}</span>`,
    btn('これで決める', 'gyDo', { id: t.id }, 'primary', why ? { disabled: '' } : {}),
  ].join('');
  return modalFrame(esc(t.t), body, foot, { size: 'wide', sub });
};
/* 調べる（ヒアリング・評判の聞き取り・相手の事情を探る） */
function gyInvHtml(t) {
  const inv = t.p.inv || [];
  if (!inv.length) return '';
  const used = (t.st.invI || []).length, max = t.p.invN || 1;
  const left = Math.max(0, max - used);
  const done = (t.st.invI || []);
  const res = done.map(i => { const x = inv[i]; const txt = t.m === 'pick' ? `「${t.p.cols[x.col].n}」が見えるようになりました` : t.m === 'mix' ? `「${t.p.needs[x.need].n}」という求めが分かりました` : t.m === 'nego' ? t.p.hint : ''; return `<li><b>${esc(x.l)}</b>：${esc(txt)}</li>`; }).join('');
  return `<div class="gy-inv"><div class="gy-inv-h"><b>調べる</b><span class="small muted">　時間の都合で、あと${left}つまで。どれを調べるかも判断のうち</span></div>
    <div class="row">${inv.map((x, i) => btn(esc(x.l), 'gyInv', { id: t.id, i }, 'sm', done.includes(i) || !left ? { disabled: '' } : {})).join('')}</div>${res ? `<ul class="gy-inv-r">${res}</ul>` : ''}</div>`;
}
const GY_UI = {};
GY_UI.pick = t => {
  const p = t.p, inv = t.st.inv || [];
  const cards = p.rows.map((r, i) => `<button type="button" class="gy-opt" data-act="gyPick" data-id="${esc(t.id)}" data-i="${i}" aria-pressed="${t.st.sel === i}">
    <span class="gy-opt-n">${esc(r.n)}</span>
    <dl class="gy-opt-kv">${p.cols.map((c, ci) => `<dt>${esc(c.n)}</dt><dd>${c.hid && !inv.includes(ci) ? '<span class="muted">？（調べると分かる）</span>' : esc(gyFmt(r.v[ci], c.f, c))}</dd>`).join('')}</dl></button>`).join('');
  return `<div class="gy-h">案を1つ選ぶ</div><div class="gy-opts">${cards}</div>`;
};
GY_UI.num = t => {
  const p = t.p, X = p.x;
  const data = `<dl class="kv gy-data">${p.data.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  return `<div class="gy-h">手もとの数字</div>${data}${p.note ? `<p class="small muted gy-note">考え方の手がかり：${esc(p.note)}</p>` : ''}
    <div class="gy-h">${esc(X.n)}を決める</div>
    <div class="gy-num"><input type="range" min="${X.min}" max="${X.max}" step="${X.step}" value="${t.st.x}" data-in="gyNumLive" data-ch="gyNum" data-id="${esc(t.id)}" aria-label="${esc(X.n)}">
    <output class="num gy-num-v" id="gyNumV">${esc(gyFmt(t.st.x, X.f))}</output>
    <span class="gy-num-b">${btn('−', 'gyNumStep', { id: t.id, d: -1 }, 'sm', { 'aria-label': '少し下げる' })}${btn('＋', 'gyNumStep', { id: t.id, d: 1 }, 'sm', { 'aria-label': '少し上げる' })}</span></div>
    <div class="small muted">${esc(gyFmt(X.min, X.f))} 〜 ${esc(gyFmt(X.max, X.f))}</div>`;
};
GY_UI.mix = t => {
  const p = t.p, on = t.st.on, inv = t.st.inv || [];
  const wl = w => (w >= 3 ? 'とくに大事' : w >= 2 ? '大事' : 'できれば');
  const needs = p.needs.map((n, i) => (n.hid && !inv.includes(i) ? '<li class="gy-need hid">？　まだ聞き出せていない求め</li>' : `<li class="gy-need"><b>${esc(n.n)}</b><span class="small muted">　${wl(n.w)}</span></li>`)).join('');
  const used = sum(on, i => p.items[i].c);
  const items = p.items.map((it, i) => { const sel = on.includes(i); const can = sel || (on.length < p.k && used + it.c <= p.bud); return `<button type="button" class="gy-item" data-act="gyMix" data-id="${esc(t.id)}" data-i="${i}" aria-pressed="${sel}"${can ? '' : ' disabled'}><span>${esc(it.n)}</span><span class="num">${esc(gyFmt(it.c, p.cf))}</span></button>`; }).join('');
  return `<div class="gy-h">相手の求め</div><ul class="gy-needs">${needs}</ul>
    <div class="gy-h">盛り込むもの<span class="small muted">　${on.length}／${p.k}つ・使った枠 ${esc(gyFmt(used, p.cf))}／${esc(gyFmt(p.bud, p.cf))}</span></div>
    <div class="gy-meter" aria-hidden="true"><i style="width:${Math.min(100, used / Math.max(1, p.bud) * 100)}%"></i></div>
    <div class="gy-items">${items}</div>`;
};
GY_UI.rank = t => {
  const p = t.p, on = t.st.on;
  return `<div class="gy-h">${p.k}つを選ぶ<span class="small muted">　選んだ数 ${on.length}／${p.k}</span></div><div class="gy-opts">${p.items.map((x, i) => { const sel = on.includes(i); return `<button type="button" class="gy-opt" data-act="gyRank" data-id="${esc(t.id)}" data-i="${i}" aria-pressed="${sel}"${!sel && on.length >= p.k ? ' disabled' : ''}><span class="gy-opt-n">${esc(x.n)}</span><dl class="gy-opt-kv">${x.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></button>`; }).join('')}</div>`;
};
GY_UI.find = t => {
  const p = t.p, on = t.st.on;
  return `<div class="gy-h">${esc(p.what || 'おかしな所')}を選ぶ<span class="small muted">　選んだ数 ${on.length}（いくつあるかは分かりません）</span></div>
    <div class="gy-doc" role="group" aria-label="${esc(p.what || '')}">${p.rows.map((r, i) => `<button type="button" class="gy-row" data-act="gyFind" data-id="${esc(t.id)}" data-i="${i}" aria-pressed="${on.includes(i)}"><span class="gy-chk" aria-hidden="true">${on.includes(i) ? '✓' : ''}</span>${r.c.map((c, ci) => `<span class="gy-cell${ci === 0 ? ' k' : ''}">${ci > 0 && p.head[ci] ? `<small>${esc(p.head[ci])}</small>` : ''}${esc(c)}</span>`).join('')}</button>`).join('')}</div>`;
};
GY_UI.nego = t => {
  const p = t.p, st = t.st;
  const lg = st.log.map(([who, x, s]) => `<li class="gy-say ${who}"><span class="gy-say-w">${who === 'us' ? 'こちら' : '相手'}</span><span>${s ? esc(s) : ''}${x !== null && x !== undefined ? `<b class="num">${esc(gyFmt(x, p.f))}</b>` : ''}</span></li>`).join('');
  const lastO = st.last !== undefined ? st.last : p.a0;
  const ctl = st.end ? `<p class="gy-end">${st.end.deal ? `${esc(gyFmt(st.end.x, p.f))}で話がまとまりました。` : st.end.walk ? '相手が席を立ちました。' : '話を打ち切りました。'}</p>` : `
    <div class="gy-num"><input type="range" min="${p.lo !== undefined ? p.lo : Math.min(p.a0, p.B) - p.step * 8}" max="${p.hi !== undefined ? p.hi : Math.max(p.a0, p.B) + p.step * 8}" step="${p.step}" value="${st.x}" data-in="gyNumLive" data-ch="gyNegoX" data-id="${esc(t.id)}" aria-label="こちらの案"><output class="num gy-num-v" id="gyNumV">${esc(gyFmt(st.x, p.f))}</output>
    <span class="gy-num-b">${btn('−', 'gyNegoStep', { id: t.id, d: -1 }, 'sm', { 'aria-label': '少し下げる' })}${btn('＋', 'gyNegoStep', { id: t.id, d: 1 }, 'sm', { 'aria-label': '少し上げる' })}</span></div>
    <div class="row">${btn('この条件を出す', 'gyNegoOffer', { id: t.id }, 'primary sm')}${btn(`相手の案（${esc(gyFmt(lastO, p.f))}）で受ける`, 'gyNegoAcc', { id: t.id }, 'sm')}${btn('打ち切る', 'gyNegoQuit', { id: t.id }, 'sm ghost')}</div>
    <p class="small muted">やり取りは、あと${Math.max(0, p.rounds - st.round)}回。強く出すぎると、相手が席を立つことがあります。</p>`;
  return `<div class="gy-h">やり取り<span class="small muted">　こちらが引ける線：${esc(gyFmt(p.B, p.f))}</span></div><ul class="gy-chat">${lg}</ul>${ctl}`;
};
GY_UI.resp = t => {
  const p = t.p, st = t.st;
  const past = st.path.map(([s, i]) => `<div class="gy-step done"><div class="gy-q">${esc(p.steps[s].q)}</div><div class="gy-pick">→ ${esc(p.steps[s].opts[i].l)}</div><p class="small">${esc(p.steps[s].opts[i].r || '')}</p></div>`).join('');
  if (st.at === null) return past;
  const S = p.steps[st.at];
  return `${past}<div class="gy-step"><div class="gy-q">${esc(S.q)}</div><div class="gy-choices">${S.opts.map((o, i) => btn(esc(o.l), 'gyResp', { id: t.id, i }, 'gy-choice')).join('')}</div></div>`;
};
GY_UI.alloc = t => {
  const p = t.p, xs = t.st.x, used = sum(xs, x => x), left = p.tot - used;
  return `<div class="gy-h">振り分け<span class="small muted">　合計 ${esc(gyFmt(used, p.f))}／${esc(gyFmt(p.tot, p.f))}${Math.abs(left) > 1e-9 ? `（あと${esc(gyFmt(left, p.f))}）` : ''}</span></div>
    <div class="gy-alloc">${p.ch.map((c, i) => `<div class="gy-ch"><div class="gy-ch-n">${esc(c.n)}</div>
      <div class="gy-ch-d small muted">これまで：${c.pts.map(([x, y]) => `${esc(gyFmt(x, p.f))} → ${esc(gyFmt(y, p.yf))}`).join('　')}</div>
      <div class="gy-ch-c">${btn('−', 'gyAlloc', { id: t.id, i, d: -1 }, 'sm', xs[i] <= 1e-9 ? { disabled: '', 'aria-label': '減らす' } : { 'aria-label': '減らす' })}<b class="num">${esc(gyFmt(xs[i], p.f))}</b>${btn('＋', 'gyAlloc', { id: t.id, i, d: 1 }, 'sm', left < p.step - 1e-9 ? { disabled: '', 'aria-label': '増やす' } : { 'aria-label': '増やす' })}</div></div>`).join('')}</div>`;
};
GY_UI.seq = t => {
  const p = t.p, ord = t.st.ord;
  let s = 0;
  const rows = ord.map((i, k) => { const j = p.jobs[i]; s += j.p; const late = Math.max(0, s - j.due); return `<li class="gy-job"><span class="gy-job-k num">${k + 1}</span><span class="gy-job-n"><b>${esc(j.n)}</b><span class="small muted">${esc(j.d)}（重さ${j.w}）・${j.p}${esc(p.un)}・期限 ${j.due}${esc(p.un)}目</span></span><span class="gy-job-e small ${late ? 'neg' : 'pos'}">${s}${esc(p.un)}目に終わる${late ? `・${late}${esc(p.un)}遅れ` : ''}</span><span class="gy-job-b">${btn('↑', 'gySeq', { id: t.id, k, d: -1 }, 'sm', k === 0 ? { disabled: '', 'aria-label': '前へ' } : { 'aria-label': '前へ' })}${btn('↓', 'gySeq', { id: t.id, k, d: 1 }, 'sm', k === ord.length - 1 ? { disabled: '', 'aria-label': '後ろへ' } : { 'aria-label': '後ろへ' })}</span></li>`; }).join('');
  const cost = GY_MECH.seq.cost(p, ord);
  return `<div class="gy-h">順番<span class="small muted">　遅れの重さの合計：<b>${fmtNum(cost, 0)}</b>（遅れの${esc(p.un)}数×重さ）</span></div><ol class="gy-jobs">${rows}</ol>`;
};

/* ---------- 決めたあと ---------- */
function gyResultHtml(t) {
  const D = t.done, [g, c] = gyGrade(D.q);
  const bar = (n, v) => `<div class="gy-bar"><span>${n}</span><span class="gy-bar-t"><i style="width:${Math.round(v * 100)}%"></i></span><b class="num">${Math.round(v * 100)}</b></div>`;
  const head = D.by === 'self'
    ? `<div class="gy-res"><span class="gy-stamp lg ${c}">${g}</span><div class="gy-bars">${bar('判断の出来', D.dq)}${bar('実行の出来', D.ex)}${bar('総合', D.q)}</div></div>`
    : `<div class="gy-res"><span class="gy-stamp lg">任せた</span><div><p>${esc(D.who || '担当')}が片づけました。出来は「${g}」（${Math.round(D.q * 100)}点）。</p><p class="small muted">自分で判断すれば、もっと良い結果を狙えます。</p></div></div>`;
  const fx = D.fx && D.fx.length ? `<div class="gy-h">効き目</div><ul class="gy-fx">${D.fx.map(([n, v, good, f]) => `<li><span>${esc(n)}</span><b class="${good ? 'pos' : 'neg'}">${v === null || v === undefined ? (good ? '○' : '×') : f === 'yen' ? esc(fmtYen(v, { sign: true })) : f === 'pct' ? esc(fmtPct(v, 1, { sign: true })) : esc(fmtNum(v, 1)).replace(/^(?=\d)/, v > 0 ? '+' : '')}</b></li>`).join('')}</ul>` : '<p class="small muted">目に見える効き目はありませんでした（真ん中の出来）。</p>';
  const fb = D.fb && D.fb.length ? `<div class="gy-h">ふり返り</div><ul class="gy-fb">${D.fb.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : '';
  return head + fx + fb;
}
function gyResultFoot(t) {
  const A = gyApi(), next = A ? A.pend().find(x => x.id !== t.id) : null;
  return (next ? btn('次の業務へ', 'gyOpen', { id: next.id }) : '') + btn('閉じる', 'closeModal', {}, 'primary');
}

/* ---------- 操作 ---------- */
function gyEdit(d, fn) { const t = gyTask(d.id); if (!t || t.done) return; fn(t); drawModal(); }
Object.assign(ACTIONS, {
  gyOpen: d => showModal('gyTask', { id: d.id }),
  gyInv: d => gyEdit(d, t => {
    const x = t.p.inv[+d.i]; if (!x) return;
    t.st.inv = t.st.inv || []; t.st.invI = t.st.invI || [];
    if (t.st.invI.includes(+d.i) || t.st.invI.length >= (t.p.invN || 1)) return;
    t.st.invI.push(+d.i);
    if (t.m === 'pick') t.st.inv.push(x.col); else if (t.m === 'mix') t.st.inv.push(x.need); else t.st.inv.push(+d.i);
  }),
  gyPick: d => gyEdit(d, t => { t.st.sel = +d.i; }),
  gyNumStep: d => gyEdit(d, t => { const X = t.p.x; t.st.x = +clamp(t.st.x + X.step * +d.d, X.min, X.max).toFixed(6); }),
  gyMix: d => gyEdit(d, t => { const i = +d.i, on = t.st.on; const k = on.indexOf(i); if (k >= 0) on.splice(k, 1); else if (on.length < t.p.k && sum(on, j => t.p.items[j].c) + t.p.items[i].c <= t.p.bud) on.push(i); }),
  gyRank: d => gyEdit(d, t => { const i = +d.i, on = t.st.on; const k = on.indexOf(i); if (k >= 0) on.splice(k, 1); else if (on.length < t.p.k) on.push(i); }),
  gyFind: d => gyEdit(d, t => { const i = +d.i, on = t.st.on; const k = on.indexOf(i); if (k >= 0) on.splice(k, 1); else on.push(i); }),
  gyNegoStep: d => gyEdit(d, t => { const p = t.p; t.st.x = +clamp(t.st.x + p.step * +d.d, p.lo !== undefined ? p.lo : -Infinity, p.hi !== undefined ? p.hi : Infinity).toFixed(6); }),
  gyNegoOffer: d => gyEdit(d, t => GY_MECH.nego.offer(t, t.st.x)),
  gyNegoAcc: d => gyEdit(d, t => GY_MECH.nego.accept(t)),
  gyNegoQuit: d => gyEdit(d, t => GY_MECH.nego.quit(t)),
  gyResp: d => gyEdit(d, t => GY_MECH.resp.choose(t, +d.i)),
  gyAlloc: d => gyEdit(d, t => { const p = t.p, xs = t.st.x, i = +d.i, used = sum(xs, x => x); if (+d.d > 0 && p.tot - used >= p.step - 1e-9) xs[i] = +(xs[i] + p.step).toFixed(6); else if (+d.d < 0 && xs[i] >= p.step - 1e-9) xs[i] = +(xs[i] - p.step).toFixed(6); }),
  gySeq: d => gyEdit(d, t => { const o = t.st.ord, k = +d.k, j = k + +d.d; if (j < 0 || j >= o.length) return; [o[k], o[j]] = [o[j], o[k]]; }),
  gyDo: d => {
    const A = gyApi(); if (!A) return;
    const r = A.decide(d.id);
    if (r && r.ok === false) { toast(r.why, 'bad'); return; }
    drawModal(); render();
  },
  gyDeleg: d => { const A = gyApi(); if (!A || !A.deleg) return; A.deleg(d.id); drawModal(); render(); },
});
Object.assign(CHANGES, {
  gyNum: el => gyEdit(el.dataset, t => { t.st.x = +el.value; }),
  gyNegoX: el => gyEdit(el.dataset, t => { t.st.x = +el.value; }),
});
Object.assign(INPUTS, {
  gyNumLive: el => { const t = gyTask(el.dataset.id); const o = document.getElementById('gyNumV'); if (t && o) o.textContent = gyFmt(+el.value, t.m === 'nego' ? t.p.f : t.p.x.f); },
});
