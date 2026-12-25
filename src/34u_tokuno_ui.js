'use strict';
/* =========================================================
 *  34u_tokuno_ui.js : 特殊能力の画面（会社員・社長のどちらでも使う。仕組みは 34t_tokuno.js）
 *   ・tkChip：ランクの印つきの名前  tkOwnHtml：持っている特能と、身につきそうなもの
 *   ・tkPickHtml：カスタムで、つけ外しを選ぶ（同じ系統は一つだけ）
 *   ・tkGet：身につけたときのお祝い  tkEdit：遊んでいる途中の編集（能力と特殊能力。会社員・社長のどちらでも）
 * ========================================================= */

function tkChip(t, o = {}) {
  const R = TK_RANK[t.r];
  return `<span class="tk tk-${R}${o.cls ? ' ' + o.cls : ''}" data-tip="${esc(`${t.n}（${R}）：${t.d || tkFxText(t).join('・')}`)}"><i aria-hidden="true">${R}</i>${esc(t.n)}<span class="visually-hidden">（ランク${R}）</span></span>`;
}
function tkDescOf(t) {
  const L = t.line ? TK_LINE_BY[t.line] : null;
  return L ? `${TK_AB[t.line]}の系統。${tkFxText(t).join('・')}` : `${t.d}。${tkFxText(t).join('・')}`;
}
/* 持っている特能と、身につきそうなもの。T：持ち主、ab：いまの能力 */
function tkOwnHtml(T, ab, o = {}) {
  const have = tkHave(T);
  const own = have.length ? `<ul class="tk-list">${have.map(t => `<li>${tkChip(t)}<span class="small muted">${esc(tkDescOf(t))}</span></li>`).join('')}</ul>` : '<div class="empty small">まだ特殊能力はありません。能力を使う場面でうまくいくと経験がたまり、身につきます</div>';
  const next = tkNext(T, ab).slice(0, o.next ?? 4).map(x => {
    const t = TK_BY[x.id];
    const need = x.need.map(([n, c, w]) => (c === null ? `<span class="tag">${esc(n)}</span>` : `<span class="${c >= w ? 'pos' : ''}">${esc(n)} ${fmtNum(Math.floor(c), 0)}／${w}</span>`)).join('・');
    return `<li>${tkChip(t, { cls: 'off' })}<span class="small">${need}</span></li>`;
  }).join('');
  return `${own}${next ? `<h3 class="sh-h3">身につきそうなもの</h3><ul class="tk-list next">${next}</ul>` : ''}
    <p class="small muted" style="margin:10px 0 0">ランクは C・B・A・S。能力ごとの系統は、その能力を使う場面でうまくいった経験と、能力の値で C → B → A と上がり、A を持って能力${TK_NEED[3].ab}・経験${TK_NEED[3].cnt}を超えると、S の特別な出来事が起きます。会社員でも、社長・会長でも効きます。</p>`;
}
/* カスタム：つけ外し。sel：選んでいる id、act：押したときの動き */
function tkPickHtml(sel, act) {
  const on = new Set(sel || []);
  const lines = TK_LINES.map(L => `<div class="tk-row"><span class="tk-ab">${TK_AB[L.ab]}</span>${L.n.map((n, i) => { const id = `${L.ab}${i + 1}`; return `<button type="button" class="tk-pick tk-${TK_RANK[i]}${on.has(id) ? ' on' : ''}" data-act="${act}" data-v="${id}" aria-pressed="${on.has(id)}"><i aria-hidden="true">${TK_RANK[i]}</i>${esc(n)}</button>`; }).join('')}</div>`).join('');
  const misc = `<div class="tk-row"><span class="tk-ab">そのほか</span>${TK_MISC.map(M => `<button type="button" class="tk-pick tk-${TK_RANK[M.r]}${on.has(M.id) ? ' on' : ''}" data-act="${act}" data-v="${M.id}" aria-pressed="${on.has(M.id)}" data-tip="${esc(M.d)}"><i aria-hidden="true">${TK_RANK[M.r]}</i>${esc(M.n)}</button>`).join('')}</div>`;
  return `<div class="tk-picker">${lines}${misc}</div><p class="small muted" style="margin:6px 0 0">同じ能力の系統は、一つだけ（上のランクを選ぶと入れ替わります）。もう一度押すと外れます。</p>`;
}
/* 選んだ一覧を切り替える（同じ系統は一つだけ） */
function tkToggle(list, id) {
  const t = TK_BY[id];
  if (!t) return list || [];
  let out = (list || []).slice();
  if (out.includes(id)) return out.filter(x => x !== id);
  if (t.line) out = out.filter(x => !TK_BY[x] || TK_BY[x].line !== t.line);
  out.push(id);
  return out;
}

/* 身につけたときのお祝い */
MODALS.tkGet = a => {
  const ids = (a.ids || []).filter(id => TK_BY[id]);
  const body = ids.map(id => { const t = TK_BY[id]; return `<div class="tk-get tk-${TK_RANK[t.r]}"><div class="tk-get-r" aria-hidden="true">${TK_RANK[t.r]}</div><div><div class="tk-get-n">${esc(t.n)}</div><div class="small">${esc(tkDescOf(t))}</div></div></div>`; }).join('');
  const s = ids.some(id => TK_BY[id].r === 3);
  return modalFrame(s ? '伝説の特殊能力を身につけた！' : '特殊能力を身につけた', `${body}<p class="small muted" style="margin:10px 0 0">${isS() ? '「能力」の画面' : '「社長の手帳」'}で、持っている特殊能力と効き目を見られます。</p>`, btn('次へ', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow' });
};

/* 編集中の能力を決める（1〜120）。99を超えたら、上限をそこまで上げる */
function tkEdSet(E, k, v) {
  E.ab[k] = clamp(Math.round(+v || 1), 1, AB_CAP_MAX);
  E.cap[k] = Math.max(E.cap[k] || AB_CAP0, abCapNeed(E.ab[k]));
}
/* 打ち込んだ数字：画面を描き直さずに、その行だけ直す（描き直すと、押そうとしたボタンが消えてしまうため） */
CHANGES.tkEdAbIn = el => {
  const E = UI.tkEd;
  if (!E) return;
  const k = el.dataset.k;
  if (el.value !== '' && isFinite(+el.value)) tkEdSet(E, k, +el.value);
  el.value = E.ab[k];
  const tr = el.closest('tr');
  if (!tr) return;
  const bar = tr.querySelector('.sh-al-track i');
  if (bar) { bar.style.width = `${Math.min(100, E.ab[k])}%`; bar.classList.toggle('over', E.ab[k] > AB_CAP0); }
  const cb = tr.querySelector('[data-act="tkEdCap"]');
  if (cb) { cb.textContent = `上限${E.cap[k]}`; cb.classList.toggle('brass', E.cap[k] > AB_CAP0); cb.classList.toggle('ghost', E.cap[k] <= AB_CAP0); }
  for (const b of tr.querySelectorAll('[data-act="tkEdAb"]')) b.disabled = +b.dataset.d < 0 ? E.ab[k] <= 1 : E.ab[k] >= AB_CAP_MAX;
};
/* 遊んでいる途中の編集（カスタム）：能力と特殊能力。会社員は本人、会社経営は社長 */
function tkEdTarget() {
  if (isS()) return { ab: G.ab, cap: G.abCap || {}, T: G.toku ? tkFix(G.toku) : tkNew(), who: G.name, names: Object.fromEntries(Object.keys(SH_AB).map(k => [k, SH_AB[k].n])) };
  const P = G.ceoP;
  return P ? { ab: P.ab, cap: P.abCap || {}, T: ksCeoTk(), who: P.name, names: Object.fromEntries(Object.keys(KS_CEO_AB).map(k => [k, KS_CEO_AB[k][0]])) } : null;
}
MODALS.tkEdit = () => {
  const X = tkEdTarget();
  if (!X) return modalFrame('能力と特殊能力', '<div class="empty">編集できる人がいません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const E = UI.tkEd = UI.tkEd || { ab: Object.fromEntries(Object.keys(X.names).map(k => [k, Math.floor(X.ab[k])])), cap: Object.fromEntries(Object.keys(X.names).map(k => [k, abCapOf(X.cap, k)])), ids: X.T.have.slice() };
  const rows = Object.keys(X.names).map(k => `<tr><th scope="row">${X.names[k]}</th><td class="sh-al-bar"><span class="sh-al-track"><i style="width:${Math.min(100, E.ab[k])}%"${E.ab[k] > 99 ? ' class="over"' : ''}></i></span></td>
    <td class="sh-al-v num"><input type="number" class="cu-xs tk-ed-in" inputmode="numeric" min="1" max="${AB_CAP_MAX}" step="1" data-ch="tkEdAbIn" data-k="${k}" value="${E.ab[k]}" aria-label="${esc(X.names[k])}（1〜${AB_CAP_MAX}）"></td>
    <td class="sh-al-btn tk-ed-btn">${btn('−5', 'tkEdAb', { k, d: -5 }, 'sm', { disabled: E.ab[k] <= 1, 'aria-label': `${X.names[k]}を5下げる` })}${btn('−1', 'tkEdAb', { k, d: -1 }, 'sm ghost', { disabled: E.ab[k] <= 1, 'aria-label': `${X.names[k]}を1下げる` })}${btn('＋1', 'tkEdAb', { k, d: 1 }, 'sm ghost', { disabled: E.ab[k] >= AB_CAP_MAX, 'aria-label': `${X.names[k]}を1上げる` })}${btn('＋5', 'tkEdAb', { k, d: 5 }, 'sm', { disabled: E.ab[k] >= AB_CAP_MAX, 'aria-label': `${X.names[k]}を5上げる` })}${btn(`上限${E.cap[k]}`, 'tkEdCap', { k }, `sm${E.cap[k] > 99 ? ' brass' : ' ghost'}`, { 'aria-label': `${X.names[k]}の上限（いま${E.cap[k]}。押すと99・110・120と切り替わる）` })}</td></tr>`).join('');
  const all = `<div class="row" style="margin:0 0 6px"><span class="small muted">まとめて決める</span>${[30, 50, 70, 90, 99, 110, 120].map(v => btn(`すべて${v}`, 'tkEdAll', { v }, 'sm ghost')).join('')}${btn('もとに戻す', 'tkEdReset', {}, 'sm ghost')}</div>`;
  const body = `<p class="small" style="margin:0 0 8px">${esc(X.who)}の能力と特殊能力を、自由に書き換えます（カスタム）。${isS() ? '書き換えると、経歴に「カスタム」と残ります。' : ''}</p>
    <h3 class="sh-h3">能力（1〜${AB_CAP_MAX}）</h3><p class="small muted" style="margin:0 0 6px">数字を打ち込むか、ボタンで上げ下げします。99を超えると、その能力の上限が自動で110・120に上がります（ふつうは、壁の出来事を越えると上がります）。「上限」を押すと、上限だけを99・110・120と切り替えられます（上限を上げておくと、そこまで伸びるようになります）。</p>${all}<table class="sh-al tk-ed">${rows}</table>
    <h3 class="sh-h3">特殊能力 <span class="small muted">${E.ids.length}個</span></h3>${tkPickHtml(E.ids, 'tkEdTk')}`;
  return modalFrame('能力と特殊能力を編集', body, btn('やめる', 'tkEdCancel') + btn('この内容にする', 'tkEdSave', {}, 'primary'), { size: 'wide' });
};
Object.assign(ACTIONS, {
  tkEdOpen: () => { UI.tkEd = null; showModal('tkEdit'); },
  tkEdAb: d => { const E = UI.tkEd; if (!E) return; tkEdSet(E, d.k, (E.ab[d.k] || 50) + +d.d); drawModal(); },
  tkEdAll: d => { const E = UI.tkEd; if (!E) return; for (const k of Object.keys(E.ab)) tkEdSet(E, k, +d.v); drawModal(); },
  tkEdReset: () => { UI.tkEd = null; drawModal(); },
  tkEdCap: d => { const E = UI.tkEd; if (!E) return; const c = E.cap[d.k] || 99; E.cap[d.k] = abCapNext(c) || AB_CAP0; E.ab[d.k] = Math.min(E.ab[d.k], E.cap[d.k]); drawModal(); },
  tkEdTk: d => { const E = UI.tkEd; if (!E) return; E.ids = tkToggle(E.ids, d.v); drawModal(); },
  tkEdCancel: () => { UI.tkEd = null; closeModal(true); },
  tkEdSave: () => {
    const E = UI.tkEd;
    if (!E) return;
    if (isS()) {
      G.abCap = Object.fromEntries(Object.entries(E.cap).filter(([, v]) => v > AB_CAP0));
      for (const k of Object.keys(E.ab)) G.ab[k] = clamp(E.ab[k], 1, shCap(k));
      G.toku = tkSet(G.toku ? tkFix(G.toku) : tkNew(), E.ids, G.m);
      G.custom = true;
      shHist('能力と特殊能力をカスタムで書き換える', 'note');
    } else {
      const r = ksCeoTkEdit(E.ab, E.ids, E.cap);
      if (!r.ok) { toast(r.why, 'bad'); return; }
    }
    UI.tkEd = null;
    closeModal(true);
    toast('能力と特殊能力を書き換えました');
    render(); autosave();
  },
});
