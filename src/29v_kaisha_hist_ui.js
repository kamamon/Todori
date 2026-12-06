'use strict';
/* =========================================================
 *  29v_kaisha_hist_ui.js : 社史の画面（会社経営モード）
 *   ・節目を期ごとの年表に。建物にかかわる節目と決算には、当時の拠点の姿を3Dで描いた小さな画像
 *   ・画像を押すと、3Dマップで当時の姿を見られる（いまの姿に戻るボタンつき）
 *   記録は 29u_kaisha_hist.js、3Dの描画は 29s_kaisha_3d.js（ks3dSnapshot）
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_news') + 1, 0, ['k_hist', '社史']);
Object.assign(UI, { kHistF: 'all' });
const KS_HIST_FILTER = { all: ['すべて', null], bldg: ['建物と拠点', ['build', 'store', 'hq', 'unit', 'abroad', 'group', 'ipo']], fy: ['決算と記録', ['fy', 'best', 'grade']], evt: ['そのほか', ['start', 'head', 'disaster', 'note']] };
const KS_HIST_THUMBS = new Map(); // 当時の姿の画像（id と色の組み合わせごと。このページを開いているあいだだけ）

KS_SCREENS.k_hist = () => {
  ksHistEnsure();
  const H = G.shashi || { list: [] };
  const flt = KS_HIST_FILTER[UI.kHistF] ? UI.kHistF : 'all';
  const kinds = KS_HIST_FILTER[flt][1];
  const list = H.list.filter(e => !kinds || kinds.includes(e.k)).slice().reverse();
  const seg = `<div class="seg sm" role="radiogroup" aria-label="社史の絞り込み">${Object.entries(KS_HIST_FILTER).map(([k, [n]]) => `<button type="button" data-act="kHistF" data-v="${k}" aria-pressed="${flt === k}">${n}</button>`).join('')}</div>`;
  const byFy = new Map();
  for (const e of list) { const fy = fyOf(e.m); if (!byFy.has(fy)) byFy.set(fy, []); byFy.get(fy).push(e); }
  const can3d = typeof ks3dSnapshot === 'function' && K3.ok !== false;
  const item = e => {
    const K = KS_HIST_KIND[e.k] || KS_HIST_KIND.note;
    const th = e.snap && can3d ? `<button type="button" class="shi-th" data-act="shiView" data-v="${e.id}" aria-label="${esc(`${ymLabel(e.m)}の${KS_PREFS[e.pref] ? KS_PREFS[e.pref].n : ''}の姿を3Dマップで見る`)}"><img alt="" data-shi="${e.id}" hidden><span class="shi-ph">当時の姿を描いています…</span><span class="shi-go">3Dで見る</span></button>` : '';
    return `<li class="shi-e k-${e.k}"><div class="shi-when">${ymLabel(e.m)}</div><div class="shi-ico" aria-hidden="true">${K.ico}</div><div class="shi-body"><b>${esc(e.t)}</b>${e.d ? `<div class="small muted">${esc(e.d)}</div>` : ''}${th}</div></li>`;
  };
  const body = list.length ? [...byFy.entries()].map(([fy, es]) => `<section class="shi-fy"><h2 class="shi-fyh">${ksFyLabel(fy)}<span class="small muted">（${ksFyYear(fy)}）</span></h2><ol class="shi-list">${es.map(item).join('')}</ol></section>`).join('') : '<div class="empty">まだ節目はありません。月末を締めて経営を進めると、決算・竣工・出店などがここに残ります。</div>';
  return `<div class="row between" style="align-items:flex-end;margin-bottom:12px;flex-wrap:wrap;gap:8px"><div><h1 class="h1">社史</h1><p class="lead" style="margin:0">${esc(G.coName)}の歩み。決算・建物の竣工・出店・新しい事業などの節目を残します。画像を押すと、そのときの拠点の姿を3Dマップで見られます。</p></div>${seg}</div>${body}`;
};
Object.assign(ACTIONS, {
  kHistF: d => { UI.kHistF = d.v; render(); },
  shiView: d => {
    const e = ksHistById(d.v);
    if (!e || !e.snap) return;
    UI.tab = 'k_map'; UI.kMapSec = '3d';
    const st = ks3dState();
    st.mode = 'site'; st.pref = e.pref; st.sel = null; st.hist = e.id;
    render(); scrollToMain();
  },
  k3dHistBack: () => { const st = ks3dState(); const e = ksHistById(st.hist); st.hist = null; if (e && !ksFacilitiesAll().some(f => f.cc === 'jp' && f.pref === e.pref)) st.mode = 'jp'; render(); },
});
/* 当時の姿の画像を、1枚ずつ描く（画面を描き直したあとに呼ばれる） */
let ksHistQ = [];
function ksHistAfterRender() {
  if (UI.tab !== 'k_hist') { ksHistQ = []; return; }
  const imgs = [...document.querySelectorAll('#main img[data-shi]')];
  if (!imgs.length) return;
  const dark = typeof ks3dPalette === 'function' && ks3dPalette().dark ? 'd' : 'l';
  ksHistQ = [];
  for (const im of imgs) {
    const key = `${im.dataset.shi}|${dark}`;
    if (KS_HIST_THUMBS.has(key)) ksHistShow(im, KS_HIST_THUMBS.get(key));
    else ksHistQ.push([im, key]);
  }
  if (ksHistQ.length) setTimeout(ksHistNext, 60);
}
function ksHistShow(im, url) {
  const b = im.closest('.shi-th');
  if (!url) { if (b) b.remove(); return; }
  im.src = url; im.hidden = false;
  const ph = b && b.querySelector('.shi-ph');
  if (ph) ph.remove();
}
function ksHistNext() {
  if (UI.tab !== 'k_hist' || !ksHistQ.length) return;
  const [im, key] = ksHistQ.shift();
  if (im.isConnected) {
    const e = ksHistById(im.dataset.shi);
    const url = e && e.snap ? ks3dSnapshot(ksHistFacs(e), e.pref, e.m, e.wx || null) : null;
    KS_HIST_THUMBS.set(key, url);
    ksHistShow(im, url);
  }
  if (ksHistQ.length) setTimeout(ksHistNext, 40);
}
