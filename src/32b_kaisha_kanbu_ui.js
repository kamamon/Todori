'use strict';
/* =========================================================
 *  32b_kaisha_kanbu_ui.js : 幹部人事の画面（会社経営モード。エンジンは 32_kaisha_kanbu.js）
 *   ポストの一覧（だれが就いていて、数字にどう効いているか）、名簿（顔・力・伸びしろ・やる気）、
 *   一人ずつの画面（異動・昇格と抜擢・出向・呼び戻す）、ポストに就ける人を選ぶ画面
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_org') + 1, 0, ['k_kanbu', '幹部人事']);
Object.assign(UI, { kKbF: 'all', kKbSort: 'avg' });

function ksKbStars(pot) { const n = pot >= 1.4 ? 5 : pot >= 1.15 ? 4 : pot >= 0.9 ? 3 : pot >= 0.65 ? 2 : 1; return `<span class="kb-stars" role="img" aria-label="伸びしろ ${n}／5">${'★'.repeat(n)}<span class="off">${'★'.repeat(5 - n)}</span></span>`; }
function ksKbBars(p, W) {
  return `<div class="kb-abs">${Object.entries(KS_KANBU_AB).map(([k, n]) => `<div class="kb-ab${W && W[k] >= 0.25 ? ' key' : ''}"><span>${n}</span><i><b style="width:${Math.round(p.ab[k])}%"></b></i><em>${Math.round(p.ab[k])}</em></div>`).join('')}</div>`;
}
function ksKbPostName(p) {
  if (p.loan && p.loan.to === 'out') return `社外へ出向中（${ymLabel(p.loan.m1)}まで）`;
  if (!p.post) return '人事部付（ポストなし）';
  const P = ksKanbuPost(p.post.key);
  return P ? `${P.n}${p.loan ? `（${ymLabel(p.loan.m1)}まで）` : ''}` : 'ポストなし';
}
/* ポストに就いている人の、数字への効き目 */
function ksKbEffect(p, P) {
  const sc = ksKanbuScore(p, P.t);
  const pct = k => { const v = k * clamp((sc - 50) / 35, -1, 1) * 100; return `${v >= 0 ? '+' : '−'}${fmtNum(Math.abs(v), 1)}%`; };
  if (P.t === 'unit') return `事業の需要 ${pct(0.05)}`;
  if (P.t === 'sec') return `事業の需要 ${pct(0.015)}`;
  if (P.t === 'sub') { const s = ksSubById(P.id, G); const f = s && s.st.kanbuF ? (s.st.kanbuF - 1) * 100 : 0; return `その会社の需要 ${f >= 0 ? '+' : '−'}${fmtNum(Math.abs(f), 1)}%${p.turn ? '（立て直し中）' : ''}`; }
  if (P.t === 'org') { const n = G.org.nodes.find(x => x.id === P.id); return n && n.head ? `部の強さ：腕前 ${fmtNum(n.head.skill, 1)}／5` : ''; }
  if (P.t === 'nbd') return `種の見つかりやすさ ${sc >= 55 ? '高い' : sc >= 42 ? 'ふつう' : '低い'}`;
  return '';
}
function ksKbTags(p) {
  const out = [];
  const I = ksKanbuPromoInfo(p);
  if (p.doki) { const x = typeof ksCeoPerson === 'function' ? ksCeoPerson(p.doki) : null; out.push(tag(x && x.ally ? '社長の同期・味方' : '社長の同期', x && x.ally ? 'ok' : '')); }
  if (ksKanbuStretch(p)) out.push(tag('背伸びのポスト', 'brass'));
  if (p.loan) out.push(tag('出向中', 'info'));
  if (p.boostM && G.m < p.boostM) out.push(tag('伸び盛り', 'ok'));
  if (p.mot < 36 && ksKanbuAvg(p) >= 56) out.push(tag('退職のおそれ', 'bad'));
  else if (p.mot < 40) out.push(tag('やる気が低い', 'warn'));
  if (I.can && !I.fast) out.push(tag('昇格の時期', 'ok'));
  if (ksKanbuAge(p) >= 58) out.push(tag('定年が近い', ''));
  if (p.edited) out.push(tag('カスタム', 'info'));
  return out.join('');
}
function ksKbCard(p) {
  const P = p.post ? ksKanbuPost(p.post.key) : null;
  return `<button type="button" class="kb-card" data-act="kKbOpen" data-v="${p.id}">
    <span class="kb-face">${ksFaceOfPerson(p)}</span>
    <span class="kb-main"><span class="kb-nm"><b>${esc(p.name)}</b><span>${ksKanbuAge(p)}歳・${KS_KANBU_RANK[p.rk].n}（${fmtNum(ksKanbuTenure(p), 1)}年）</span></span>
    <span class="kb-post">${esc(ksKbPostName(p))}</span>
    ${ksKbBars(p, P ? KS_KANBU_W[P.t] : null)}
    <span class="kb-foot"><span>伸びしろ ${ksKbStars(p.pot)}</span><span>やる気 <i class="kb-mot${p.mot < 40 ? ' low' : ''}"><b style="width:${Math.round(p.mot)}%"></b></i></span></span>
    <span class="kb-tags">${ksKbTags(p)}</span></span></button>`;
}
KS_SCREENS.k_kanbu = () => {
  ksKanbuEnsure();
  if (!G.kanbu) return '<h1 class="h1">幹部人事</h1><div class="empty">この会社では、幹部人事は親会社が決めます。</div>';
  const posts = ksKanbuPosts();
  const list = ksKanbuList();
  const vac = posts.filter(P => !ksKanbuHolder(P.key));
  const risk = list.filter(p => p.mot < 36 && ksKanbuAvg(p) >= 56);
  const idle = list.filter(p => !p.post && !p.loan);
  // ポストの一覧
  const prow = P => {
    const h = ksKanbuHolder(P.key);
    return `<tr><td>${esc(P.n)}<div class="small muted">${KS_KANBU_RANK[P.need].n}クラス</div></td>
      <td>${h ? `<button type="button" class="kb-mini" data-act="kKbOpen" data-v="${h.id}"><span class="kb-face sm">${ksFaceOfPerson(h)}</span><span><b>${esc(h.name)}</b><span class="small muted">${KS_KANBU_RANK[h.rk].n}・${ksKanbuAge(h)}歳${h.rk < P.need ? '・背伸び' : ''}</span></span></button>` : '<span class="neg">空席</span><span class="small muted">（代行。出来が少し下がります）</span>'}</td>
      <td class="small">${h ? esc(ksKbEffect(h, P)) : ''}</td><td>${btn(h ? '替える' : '人を選ぶ', 'kKbPost', { v: P.key }, `sm${h ? ' ghost' : ' primary'}`)}</td></tr>`;
  };
  const ptable = `<div class="tbl-wrap"><table class="t compact kb-posts"><thead><tr><th>ポスト</th><th>就いている人</th><th>数字への効き目</th><th></th></tr></thead><tbody>${posts.map(prow).join('')}</tbody></table></div>`;
  // 名簿
  const F = UI.kKbF;
  const flt = p => F === 'all' || (F === 'top' ? p.rk >= 3 : F === 'idle' ? !p.post : p.rk === +F);
  const sorters = { avg: (a, b) => ksKanbuAvg(b) - ksKanbuAvg(a), young: (a, b) => b.bm - a.bm, pot: (a, b) => b.pot - a.pot, mot: (a, b) => a.mot - b.mot };
  const shown = list.filter(flt).sort((a, b) => b.rk - a.rk || 0).sort(sorters[UI.kKbSort] || sorters.avg);
  const seg = `<div class="seg sm" role="radiogroup" aria-label="職位で絞る">${[['all', 'すべて'], ['0', '課長'], ['1', '担当部長'], ['2', '部長'], ['top', '事業部長・本部長'], ['idle', 'ポストなし']].map(([k, l]) => `<button type="button" data-act="kKbF" data-v="${k}" aria-pressed="${F === k}">${l}</button>`).join('')}</div>`;
  const sortSel = `<label class="small muted">並び順 <select data-ch="kKbSort">${[['avg', '力の高い順'], ['pot', '伸びしろの大きい順'], ['young', '若い順'], ['mot', 'やる気の低い順']].map(([k, l]) => `<option value="${k}"${UI.kKbSort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const say = typeof ksSay === 'function' ? ksSay('somu', risk.length ? `<b>${esc(risk[0].name)}</b>（${KS_KANBU_RANK[risk[0].rk].n}）のやる気が下がっています。力のある人なので、引き抜かれる前に、ふさわしいポストか昇格を考えましょう。` : vac.length ? `<b>${esc(vac[0].n)}</b>が空席です。代行のままだと出来が少し下がります。名簿から人を選びましょう。` : idle.length ? `ポストのない人が${idle.length}人います。背伸びのポストや出向で、経験を積ませるのも手です。` : '幹部の配置は落ち着いています。伸びしろの大きい若手は、早めに大きな仕事を任せると伸びます。', { mood: risk.length ? 'worry' : vac.length ? 'neutral' : 'smile', cls: 'sm' }) : '';
  return `<h1 class="h1">幹部人事</h1><p class="lead">課長から本部長まで、幹部を一人ずつ見て、ポスト・昇格・出向を決めます。ポストに就いた人の力は、事業の需要や部の強さ、グループ会社の業績に効きます。</p>
    ${say}
    <div class="kb-sum">${[['名簿', `${list.length}人`], ['空席のポスト', `${vac.length}`], ['ポストのない人', `${idle.length}人`], ['出向中', `${list.filter(p => p.loan).length}人`], ['退職のおそれ', `${risk.length}人`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    ${panel('ポスト', ptable, { flush: true })}
    ${panel('名簿', `<div class="row between" style="flex-wrap:wrap;gap:8px;margin-bottom:10px">${seg}${sortSel}</div>${shown.length ? `<div class="kb-grid">${shown.map(ksKbCard).join('')}</div>` : '<div class="empty">当てはまる人はいません</div>'}`)}
    <p class="note">力は「統率・企画・営業・実務・人望」の5つ（0〜100）。ポストごとに大事な力が違います（太い字の力）。背伸びのポスト（職位より一つ上のポスト）・出向・抜擢の直後は、よく伸びます。伸びしろの★が多い人ほど、育つのが速くなります。やる気の低いままの優秀な人は、会社を去ることがあります。60歳で定年です。</p>`;
};
/* 一人の画面 */
MODALS.kKanbu = a => {
  const p = ksKanbuById(a.id);
  if (!p) return modalFrame('幹部', '<div class="empty">この人は、もう名簿にいません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const P = p.post ? ksKanbuPost(p.post.key) : null;
  const I = ksKanbuPromoInfo(p);
  const posts = ksKanbuPosts().filter(x => !p.post || x.key !== p.post.key);
  const canPost = x => p.rk >= x.need - 1 && !(p.loan && p.loan.to === 'out');
  const opt = x => { const h = ksKanbuHolder(x.key); const sc = Math.round(ksKanbuScore(p, x.t)); return `<option value="${esc(x.key)}"${canPost(x) ? '' : ' disabled'}>${esc(x.n)}（${h ? `いま ${h.name}` : '空席'}・この人の出来 ${sc}${p.rk < x.need ? (p.rk >= x.need - 1 ? '・背伸び' : '・まだ早い') : ''}）</option>`; };
  const move = posts.length ? `<div class="field"><span>異動（ポストに就ける）</span><div class="row"><select id="kbPostSel" style="flex:1;min-width:0">${posts.map(opt).join('')}</select>${btn('就ける', 'kKbAssign', { v: p.id }, 'primary sm')}</div><span class="small muted">グループ会社の社長は出向（2年）。出来の数字は50がふつう。</span></div>` : '';
  const promo = I.can ? `<div class="field"><span>${I.fast ? '抜擢（在級年数を待たずに昇格）' : '昇格'}</span><div class="row"><span class="small" style="flex:1">${KS_KANBU_RANK[p.rk].n} → <b>${KS_KANBU_RANK[p.rk + 1].n}</b>。${I.fast ? `ふつうは在級${I.need}年（いま${fmtNum(I.ten, 1)}年）。本人はよく伸びてやる気も上がりますが、追い越された人のやる気が下がります。` : `在級${fmtNum(I.ten, 1)}年。昇格の時期です。`}</span>${btn(I.fast ? '抜擢する' : '昇格させる', 'kKbPromo', { v: p.id }, 'sm')}</div></div>` : `<p class="small muted" style="margin:0">昇格：${esc(I.why)}</p>`;
  const loan = p.loan ? `<div class="field"><span>出向</span><div class="row"><span class="small" style="flex:1">${ymLabel(p.loan.m1)}まで${p.loan.to === 'out' ? '社外へ出向中' : 'グループ会社へ出向中'}。途中で呼び戻すと、やる気が少し下がります。</span>${btn('呼び戻す', 'kKbRecall', { v: p.id }, 'sm ghost')}</div></div>`
    : `<div class="field"><span>社外へ出向（取引先・関係会社で経験を積ませる）</span><div class="row"><span class="small" style="flex:1">そのあいだ社内のポストには就けませんが、5つの力がまんべんなく早く伸びます。</span><select id="kbLoanY">${[1, 2, 3].map(y => `<option value="${y}"${y === 2 ? ' selected' : ''}>${y}年</option>`).join('')}</select>${btn('出向させる', 'kKbLoan', { v: p.id }, 'sm ghost')}</div></div>`;
  const cx = p.post && String(p.post.key).startsWith('unit:') && typeof ksCapexOrder === 'function' ? (() => { const uid = p.post.key.slice(5); const ord = G.board && ((G.board.capexOrd || []).some(x => x.uid === uid) || ksCapexBusy(uid)); return `<div class="field"><span>設備投資の計画</span><div class="row"><span class="small" style="flex:1">${ord ? 'この事業の計画は、取締役会に上がっているか、立てているところか、工事中です。' : `事業の責任者として、事業を大きくする設備投資の計画を立てさせます（翌月の取締役会に上がります）。計画の出来は、この人の力で決まります（いまの稼働 ${Math.round(ksCapexUtil(ksUnit(uid)) * 100)}%）。`}</span>${ord ? '' : btn('計画を立てさせる', 'kKbCapex', { v: p.id }, 'sm primary')}</div></div>`; })() : '';
  const off = `${cx}<div class="row">${p.post && !p.loan ? btn('ポストを外す（人事部付に）', 'kKbOff', { v: p.id }, 'sm ghost') : ''}${btn('力を編集する（カスタム）', 'kKbEdit', { v: p.id }, 'sm ghost')}</div>`;
  const log = p.log.length ? `<h3 class="fsh">経歴</h3><ul class="plain small kb-log">${p.log.slice(-8).reverse().map(([m, t]) => `<li><span class="muted">${ymLabel(m)}</span> ${esc(t)}</li>`).join('')}</ul>` : '';
  const body = `<div class="kb-head"><span class="kb-face lg">${ksFaceOfPerson(p)}</span><div><div class="kb-nm"><b>${esc(p.name)}</b><span>${ksKanbuAge(p)}歳・${KS_KANBU_RANK[p.rk].n}（在級${fmtNum(ksKanbuTenure(p), 1)}年）${p.fast ? `・抜擢${p.fast}回` : ''}</span></div>
      <div class="small">${esc(ksKbPostName(p))}${P ? `　<span class="muted">${esc(ksKbEffect(p, P))}</span>` : ''}</div><div class="kb-tags">${ksKbTags(p)}</div></div></div>
    ${ksKbBars(p, P ? KS_KANBU_W[P.t] : null)}
    <div class="kb-foot" style="margin:6px 0 12px"><span>伸びしろ ${ksKbStars(p.pot)}</span><span>やる気 <i class="kb-mot${p.mot < 40 ? ' low' : ''}"><b style="width:${Math.round(p.mot)}%"></b></i> ${Math.round(p.mot)}</span></div>
    <div class="stack" style="gap:12px">${move}${promo}${loan}${off}</div>${log}`;
  return modalFrame(esc(p.name), body, btn('閉じる', 'closeModal', {}, 'primary'), { sub: `${KS_KANBU_RANK[p.rk].n}・${esc(ksKbPostName(p))}` });
};
/* ポストに就ける人を選ぶ */
MODALS.kKanbuPost = a => {
  const P = ksKanbuPost(a.key);
  if (!P) return modalFrame('ポスト', '<div class="empty">このポストは、もうありません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const cur = ksKanbuHolder(P.key);
  const cands = ksKanbuList().filter(p => p.rk >= P.need - 1 && !(p.loan && p.loan.to === 'out') && (!cur || p.id !== cur.id)).sort((x, y) => ksKanbuScore(y, P.t) - ksKanbuScore(x, P.t)).slice(0, 12);
  const W = KS_KANBU_W[P.t];
  const row = p => `<li class="kb-cand"><span class="kb-face sm">${ksFaceOfPerson(p)}</span><div style="min-width:0;flex:1"><b>${esc(p.name)}</b> <span class="small muted">${KS_KANBU_RANK[p.rk].n}・${ksKanbuAge(p)}歳・いま：${esc(ksKbPostName(p))}</span>
    <div class="small">出来 <b>${Math.round(ksKanbuScore(p, P.t))}</b>${p.rk < P.need ? ' ・背伸び（よく伸びる）' : ''}　伸びしろ ${ksKbStars(p.pot)}</div></div>${btn('就ける', 'kKbAssignTo', { v: p.id, key: P.key }, 'sm primary')}</li>`;
  const body = `<p class="small" style="margin:0 0 8px">${esc(P.n)}は${KS_KANBU_RANK[P.need].n}クラスのポスト。大事な力：${Object.entries(W).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k]) => KS_KANBU_AB[k]).join('・')}。${cur ? `いまは<b>${esc(cur.name)}</b>（出来 ${Math.round(ksKanbuScore(cur, P.t))}）。替えると、外れた人のやる気が少し下がります。` : 'いまは空席（代行）です。'}${P.t === 'sub' ? '就けると2年の出向になります。赤字の会社は、力のある人を送ると立て直しが進みます。' : ''}</p>
    ${cands.length ? `<ul class="plain kb-cands">${cands.map(row).join('')}</ul>` : '<div class="empty">就けられる人がいません（職位が足りないか、出向中です）</div>'}`;
  return modalFrame(esc(P.n), body, btn('閉じる', 'closeModal'), { sub: '出来の数字は50がふつう。高いほど数字に効きます' });
};
/* カスタム：幹部の力を書き換える */
MODALS.kKanbuEdit = a => {
  const p = ksKanbuById(a.id);
  if (!p) return modalFrame('幹部の編集', '<div class="empty">この人は、もう名簿にいません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const E = UI.kbEd && UI.kbEd.id === p.id ? UI.kbEd : (UI.kbEd = { id: p.id, name: p.name, ab: Object.fromEntries(Object.keys(KS_KANBU_AB).map(k => [k, Math.round(p.ab[k])])), pot: KS_KANBU_POT.reduce((b, v, i) => (Math.abs(v - p.pot) < Math.abs(KS_KANBU_POT[b] - p.pot) ? i : b), 0), mot: Math.round(p.mot), age: ksKanbuAge(p) });
  const row = (n, k, val, act, lo, hi, dv) => `<tr><th scope="row">${n}</th><td class="sh-al-bar"><span class="sh-al-track"><i style="width:${(val - lo) / (hi - lo) * 100}%"></i></span></td><td class="sh-al-v num">${val}</td>
    <td class="sh-al-btn">${btn(`−${dv}`, act, { k, d: -dv }, 'sm', { disabled: val <= lo, 'aria-label': `${n}を${dv}下げる` })}${btn(`＋${dv}`, act, { k, d: dv }, 'sm', { disabled: val >= hi, 'aria-label': `${n}を${dv}上げる` })}</td></tr>`;
  const abRows = Object.entries(KS_KANBU_AB).map(([k, n]) => row(n, k, E.ab[k], 'kKbEdAb', 1, 99, 5)).join('');
  const stars = `<div class="seg" role="radiogroup" aria-label="伸びしろ">${KS_KANBU_POT.map((v, i) => `<button type="button" data-act="kKbEdPot" data-v="${i}" aria-pressed="${E.pot === i}">${'★'.repeat(i + 1)}</button>`).join('')}</div>`;
  const body = `<label class="field"><span>名前</span><input type="text" id="kbEdName" value="${esc(E.name)}" maxlength="12"></label>
    <h3 class="sh-h3">力（0〜100）</h3><table class="sh-al">${abRows}</table>
    <h3 class="sh-h3">伸びしろ・やる気・年齢</h3><div class="field"><span>伸びしろ</span>${stars}</div>
    <table class="sh-al">${row('やる気', 'mot', E.mot, 'kKbEdV', 5, 95, 10)}${row('年齢', 'age', E.age, 'kKbEdV', 28, 59, 1)}</table>
    <p class="small muted" style="margin:8px 0 0">書き換えた人の経歴に「カスタム」と残ります。力はポストでの出来に、伸びしろは育つ速さに、やる気は出来と退職のおそれに効きます（60歳で定年）。</p>`;
  return modalFrame(`${esc(p.name)}の力を編集`, body, btn('やめる', 'kKbEdCancel') + btn('この内容にする', 'kKbEdSave', {}, 'primary'), { sub: `${KS_KANBU_RANK[p.rk].n}・カスタム` });
};
function ksKbEdName() { const el = $('#kbEdName'); if (el && UI.kbEd) UI.kbEd.name = el.value; }
Object.assign(ACTIONS, {
  kKbCapex: d => { const r = ksCapexOrder(d.v); if (ksKbDone(r, '計画を頼みました。翌月の取締役会に上がります')) { render(); showModal('kKanbu', { id: d.v }); } },
  kKbEdit: d => { UI.kbEd = null; showModal('kKanbuEdit', { id: d.v }); },
  kKbEdAb: d => { ksKbEdName(); const E = UI.kbEd; if (!E) return; E.ab[d.k] = clamp(E.ab[d.k] + +d.d, 1, 99); drawModal(); },
  kKbEdV: d => { ksKbEdName(); const E = UI.kbEd; if (!E) return; E[d.k] = d.k === 'mot' ? clamp(E.mot + +d.d, 5, 95) : clamp(E.age + +d.d, 28, 59); drawModal(); },
  kKbEdPot: d => { ksKbEdName(); const E = UI.kbEd; if (!E) return; E.pot = +d.v; drawModal(); },
  kKbEdCancel: () => { const id = UI.kbEd && UI.kbEd.id; UI.kbEd = null; if (id) showModal('kKanbu', { id }); else closeModal(true); },
  kKbEdSave: () => {
    ksKbEdName();
    const E = UI.kbEd;
    if (!E) return;
    const r = ksKanbuEdit(E.id, { name: E.name, ab: E.ab, pot: KS_KANBU_POT[E.pot], mot: E.mot, age: E.age });
    if (!r.ok) { toast(r.why, 'bad'); return; }
    UI.kbEd = null;
    toast('幹部の力を書き換えました');
    render(); autosave();
    showModal('kKanbu', { id: E.id });
  },
});
function ksKbDone(r, okMsg) { if (!r.ok) { toast(r.why, 'bad'); return false; } toast(okMsg); autosave(); return true; }
Object.assign(ACTIONS, {
  kKbF: d => { UI.kKbF = d.v; render(); },
  kKbOpen: d => showModal('kKanbu', { id: d.v }),
  kKbPost: d => showModal('kKanbuPost', { key: d.v }),
  kKbAssign: d => { const sel = $('#kbPostSel'); if (!sel) return; if (ksKbDone(ksKanbuAssign(d.v, sel.value), '異動を決めました')) { render(); showModal('kKanbu', { id: d.v }); } },
  kKbAssignTo: d => { if (ksKbDone(ksKanbuAssign(d.v, d.key), '異動を決めました')) { closeModal(true); render(); } },
  kKbPromo: d => { const r = ksKanbuPromote(d.v); if (ksKbDone(r, r.fast ? '抜擢しました' : '昇格させました')) { render(); showModal('kKanbu', { id: d.v }); } },
  kKbLoan: d => { const y = $('#kbLoanY'); if (ksKbDone(ksKanbuLoanOut(d.v, y ? +y.value : 2), '出向を決めました')) { render(); showModal('kKanbu', { id: d.v }); } },
  kKbRecall: d => { if (ksKbDone(ksKanbuRecall(d.v), '呼び戻しました')) { render(); showModal('kKanbu', { id: d.v }); } },
  kKbOff: d => { if (ksKbDone(ksKanbuUnassign(d.v), 'ポストを外しました')) { render(); showModal('kKanbu', { id: d.v }); } },
});
CHANGES.kKbSort = el => { UI.kKbSort = el.value; render(); };
/* 社長室の「今月やること」に出す知らせ */
function ksKanbuAlerts() {
  const out = [];
  if (!G.kanbu) return out;
  const risk = ksKanbuList().filter(p => p.mot < 36 && ksKanbuAvg(p) >= 56);
  if (risk.length) out.push({ ico: '人', cls: 'warn', t1: `${esc(risk[0].name)}（${KS_KANBU_RANK[risk[0].rk].n}）が退職するおそれがあります`, t2: 'やる気が下がっています。ふさわしいポストか昇格を考えましょう', act: btn('幹部人事へ', 'tab', { tab: 'k_kanbu' }, 'sm') });
  return out;
}
