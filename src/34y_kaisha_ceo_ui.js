'use strict';
/* =========================================================
 *  34y_kaisha_ceo_ui.js : 社長の手帳（会社経営モード。「社長室」はダッシュボードの名前なので、本人の画面はこう呼ぶ）
 *   本人（顔・肩書き・能力・体調・評判）・社長のその先（会長・ホールディングス）・社長の時間・社長の一手・
 *   人脈（同期・会長・恩師）・経歴（出世モードから引き継いだとき）と、社長の出来事のダイアログ
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_dash') + 1, 0, ['k_ceo', '社長の手帳']);

/* ---------- 顔 ---------- */
function ksCeoHashLook(name, age, key) {
  const h = k => ksRvHash(`${key}|${G.seed}|${name}|${k}`);
  const female = typeof KS_CAST_FEMALE !== 'undefined' && KS_CAST_FEMALE.has(String(name).split(' ')[1]);
  return {
    skin: ['#f3d2b8', '#eac3a4', '#e2b593', '#f6dcc7'][Math.floor(h('k') * 4)],
    hair: age >= 58 ? '#a8a49e' : age >= 50 ? '#6b665f' : '#2b2420',
    style: female ? ['bob', 'long', 'bun'][Math.floor(h('st') * 3)] : age >= 62 && h('st') < 0.4 ? 'thin' : ['short', 'part', 'short'][Math.floor(h('st') * 3)],
    glasses: h('gl') < 0.4, wear: 'suit', female, tie: ['#8a2f3b', '#2f5a8a', '#2f6b4f'][Math.floor(h('t') * 3)], bg: '#dbe6d3',
  };
}
function ksCeoLook() {
  const P = G.ceoP, age = ksCeoAge();
  if (P.face !== null && P.face !== undefined && typeof shFaceLook === 'function') return shFaceLook(P.face, age);
  return ksCeoHashLook(P.name, age, 'ceoLook');
}
function ksCeoFace(mood, cls = '') { const P = G.ceoP; return `<span class="kb-face ${cls}">${ksFaceSvg(ksCeoLook(), mood || (P.fat >= 75 ? 'worry' : P.rep >= 65 ? 'happy' : 'smile'))}</span>`; }
function ksCeoPersonLook(x) {
  if (x.kid && G.kanbu) { const p = G.kanbu.list.find(q => q.id === x.kid); if (p) return ksLookOfPerson(p); }
  return x.look || ksCeoHashLook(x.name, ksCeoPersonAge(x), 'ceoP');
}
function ksCeoPersonFace(x, mood, cls = '') { return `<span class="kb-face ${cls}">${ksFaceSvg(ksCeoPersonLook(x), mood || (x.ally || x.rel >= 65 ? 'smile' : x.rel < 40 ? 'worry' : 'neutral'))}</span>`; }
function ksCeoSuccLook() { const S = G.ceoP.succ; return S.look || ksCeoHashLook(S.name, S.age0 + Math.floor((G.m - S.m0) / 12), 'succ'); }
function ksCeoMeter(v, cls = '', label = '') { return `<span class="meter ${cls}" role="img" aria-label="${esc(label || `${Math.round(v)}／100`)}"><i style="width:${clamp(v, 0, 100)}%"></i></span>`; }
function ksCeoChg(c) {
  const [k, v, good, unit] = c;
  const num = v === null || v === undefined ? '' : `<b class="num">${v > 0 ? '+' : MINUS}${unit === 'yen' ? fmtYen(Math.abs(v)) : unit === 'pct' ? `${fmtNum(Math.abs(v), 1)}%` : fmtNum(Math.abs(v), 1)}</b>`;
  return `<li class="${good ? 'up' : 'down'}"><span>${esc(k)}</span>${num}</li>`;
}

/* ---------- 社長の手帳 ---------- */
function ksCeoHeadHtml(P) {
  const C = P.career, B = typeof ksBoardBook === 'function' ? ksBoardBook() : { trust: 60 };
  const BG = typeof KS_CEO_BG !== 'undefined' && P.bg ? KS_CEO_BG[P.bg] : null;
  const bio = C ? `${esc(C.originN || '')}で${C.startOrg === 'sub' ? 'グループ会社に' : ''}入社して${C.years}年。${C.age}歳で社長に就任した、生え抜きの${ksCeoCall()}${C.custom ? '（カスタム）' : ''}` : `${BG ? `${esc(BG.n)}。` : P.bg === 'custom' ? '能力を自分で決めた社長。' : ''}${ymLabel(P.m0)}に社長に就任`;
  const honors = (P.honors || []).map(h => tag(h.n, 'solid')).join(' ');
  const row = (k, v, d, cls) => `<li><div class="row between"><span>${k}</span><b class="num">${Math.round(v)}</b></div>${ksCeoMeter(v, cls, `${k} ${Math.round(v)}／100`)}<div class="small muted">${d}</div></li>`;
  const fatN = ksCeoFatNext();
  return `<div class="ceo-head"><div class="ceo-id">${ksCeoFace(null, 'lg')}<div><div class="ceo-name">${esc(P.name)}</div><div class="ceo-title">${esc(G.coName)}　${esc(ksCeoTitle())}</div>
      <div class="small muted">${ksCeoAge()}歳・就任${Math.floor(ksCeoYears()) + 1}年目・${bio}</div>${honors ? `<div style="margin-top:6px">${honors}</div>` : ''}</div></div>
    <ul class="sh-meters ceo-meters">
      ${row('体調（疲れ）', P.fat, `来月は${Math.round(fatN)}。60を超えると効き目が落ち、90を超えると倒れます`, P.fat >= 75 ? 'bad' : P.fat >= 60 ? 'warn' : '')}
      ${row('世間の評判', P.rep, 'お客さま相手の事業の需要に、少し効きます', P.rep < 35 ? 'bad' : '')}
      ${row('取締役会の信任', B.trust, '30を割ると、責任を問う声が出ます', B.trust < 30 ? 'bad' : B.trust < 45 ? 'warn' : '')}
      ${G.hr ? row('従業員満足度', G.hr.es, '現場回りや全社集会で上がります', G.hr.es < 40 ? 'warn' : '') : ''}
    </ul></div>`;
}
function ksCeoPlanHtml(P) {
  const sick = P.sickM === G.m;
  const slot = i => {
    const a = P.plan[i];
    const btns = Object.entries(KS_CEO_ACT).map(([k, A]) => `<button type="button" data-act="kCeoPlan" data-i="${i}" data-v="${k}" aria-pressed="${k === a}" data-tip="${esc(`${A.n}：${A.d}`)}">${A.s}</button>`).join('');
    const us = ksActiveUnits();
    const uSel = a === 'sales' && us.length > 1 ? `<label class="sh-study"><span class="small muted">回る事業</span><select data-ch="kCeoSalesU">${us.map(u => `<option value="${u.id}"${(ksCeoSalesUnit() || {}).id === u.id ? ' selected' : ''}>${esc(ksUName(u))}</option>`).join('')}</select></label>` : '';
    return `<div class="sh-slot"><span class="sh-slot-n" aria-hidden="true">${i + 1}</span><div class="sh-slot-m"><div class="seg sm wrap" role="radiogroup" aria-label="${ksCeoCall()}の時間 ${i + 1}">${btns}</div>${uSel}<div class="small muted">${esc(KS_CEO_ACT[a].d)}</div></div></div>`;
  };
  const fxText = {
    genba: v => `従業員満足度の目標 +${fmtNum(v, 1)}`,
    sales: v => `${ksCeoSalesUnit() ? esc(ksUName(ksCeoSalesUnit())) : (ksIsPureHD() ? '子会社の事業（4割の強さ）' : '事業')}の需要 +${fmtNum(v * 100, 1)}%`,
    bank: v => `銀行との関係 毎月+${fmtNum(v, 1)}（就任のときより10よくなるごとに、新しい借入の金利が0.1%下がる。0.3%まで）`,
    kanbu: v => `幹部のやる気 毎月+${fmtNum(v, 1)}。だれか一人の力が少し伸びる`,
    board: v => `取締役会の信任 毎月+${fmtNum(v, 1)}`,
    gaibu: v => `新規事業の種の見つかりやすさ +${fmtNum(v * 100, 0)}%。世間の評判が少しずつ上がる`,
    desk: () => '企画・分析の力が少しずつ伸びる',
    rest: v => `疲れ −${fmtNum(v, 0)}`,
  };
  const acts = [...new Set(P.plan)];
  const fx = `<ul class="sh-parts ceo-fx">${acts.map(a => `<li><span>${KS_CEO_ACT[a].n}${ksCeoPlanN(a) > 1 ? '（2つ分。効き目は1.6倍）' : ''}</span><b>${fxText[a](ksCeoPlanV(a))}</b></li>`).join('')}</ul>`;
  const fatN = ksCeoFatNext();
  return `${sick ? '<div class="callout bad" style="margin-bottom:10px">過労で倒れて、今月は休んでいます。動き方の効き目は、来月から戻ります。</div>' : ''}
    <p class="small muted" style="margin:0 0 10px">毎月の時間の使い方を2つ選びます（決めたまま続きます）。効き目は、${ksCeoCall()}の能力が高いほど大きくなります。</p>
    <div class="sh-slots">${slot(0)}${slot(1)}</div>
    <h3 class="sh-h3">いまの効き目</h3>${fx}
    <div class="sh-fore"><span>疲れ</span><b class="num ${P.fat >= 75 ? 'neg' : ''}">${Math.round(P.fat)}</b><span class="small ${fatN >= 90 ? 'neg' : 'muted'}">→ 来月 ${Math.round(fatN)}${fatN >= 90 ? '（倒れます。休みを入れてください）' : ''}</span></div>`;
}
function ksCeoMovesHtml() {
  return `<ul class="ceo-moves">${Object.entries(KS_CEO_MOVE).map(([id, M]) => {
    const I = ksCeoMoveInfo(id);
    return `<li><div><b>${M.n}</b><div class="small muted">${esc(M.d)}</div><div class="small">${I.cost ? `費用 ${fmtYen(I.cost)}` : '費用なし'}・${M.cd}か月に一度${I.left ? `（あと${I.left}か月）` : ''}</div></div>${btn(I.can ? '実行する' : esc(I.why), 'kCeoMove', { v: id }, 'sm', { disabled: !I.can })}</li>`;
  }).join('')}</ul>`;
}
function ksCeoLadderHtml(P) {
  const st = ksCeoStage(), I = ksCeoChairInfo(), hd = ksCeoIsHD();
  const rung = i => `<li style="--i:${i * 2}" class="${i === st ? 'now' : i < st ? 'done' : ''}${i >= 3 ? ' top' : ''}"><span class="sh-rung-n">${KS_CEO_STAGE[i].n}</span><span class="sh-rung-need small">${esc(KS_CEO_STAGE[i].d)}</span><span class="sh-rung-at small">${i === st ? '<b>いまここ</b>' : ''}</span></li>`;
  const ladder = `<ol class="sh-ladder ceo-ladder" reversed>${[4, 3, 2, 1].map(rung).join('')}</ol>`;
  const ck = r => `<li class="${r.ok ? 'ok' : ''}"><span class="sh-ck" aria-hidden="true">${r.ok ? '✓' : ''}</span><span class="sh-ck-k">${r.k}</span><span class="sh-ck-v">${r.v}</span><span></span></li>`;
  let chair;
  if (P.post === 'chair' && P.succ) {
    const S = P.succ, f = ksCeoSuccF();
    chair = `<div class="kb-head"><span class="kb-face lg">${ksFaceSvg(ksCeoSuccLook(), S.rel >= 55 ? 'smile' : 'neutral')}</span><div><div><b style="font-size:16px">${esc(S.name)}</b>　${tag('社長', 'solid')}</div><div class="small muted" style="margin-top:4px">${ymLabel(S.m0)}に就任・${S.age0 + Math.floor((G.m - S.m0) / 12)}歳</div></div></div>
      ${kv([['采配（55がふつう）', `<b>${Math.round(S.score)}</b>　すべての事業の需要 ${f >= 1 ? '+' : MINUS}${fmtNum(Math.abs(f - 1) * 100, 1)}%`], ['会長との関係', `${Math.round(S.rel)}${S.rel < 35 ? '<span class="neg">　冷えている（采配の効き目が半分に）</span>' : ''}`]])}
      <p class="small muted" style="margin:8px 0 0">社長は、仕事を覚えるにつれて采配が少しずつ上がります。任せるほど伸び、口を出すほど鈍ります。会長になると、あなたの疲れはたまりにくくなります。</p>
      <div class="row" style="margin-top:8px">${btn('社長を替える', 'kCeoChairOpen', {}, 'sm', { disabled: G.m - S.m0 < 12 })}<span class="small muted">${G.m - S.m0 < 12 ? '就任から1年は替えられません' : '替えると、取締役会の信任と世間の評判が下がります'}</span></div>`;
  } else {
    chair = `<p class="small" style="margin:0 0 8px">後継の社長を立てて、会長になります。日々の采配は社長が担い、その出来が、すべての事業の需要と従業員満足度に効きます。</p>
      <ul class="sh-checks">${I.reqs.map(ck).join('')}</ul>
      <div class="row" style="margin-top:10px">${btn('後継を選んで、会長になる', 'kCeoChairOpen', {}, 'primary', { disabled: !I.can })}</div>`;
  }
  const nSub = typeof ksCSubs === 'function' ? ksCSubs(G).length : 0;
  const hdHtml = hd ? `<p class="small" style="margin:0">${esc(G.coName)}は、${ksIsPureHD() ? '純粋持株会社' : '事業持株会社'}です。あなたは、子会社${nSub}社を束ねるグループのCEOです。</p>`
    : `<p class="small" style="margin:0 0 8px">事業をすべて子会社に移して、持株会社（ホールディングス）にすると、あなたはグループのCEOになります。「グループ」の画面の「グループをつくる」から移れます。</p>${btn('グループの画面へ', 'kCeoGoHD', {}, 'sm')}`;
  return `${ladder}<h3 class="sh-h3">${P.post === 'chair' ? '社長（後継）' : '会長になる'}</h3>${chair}<h3 class="sh-h3">ホールディングス</h3>${hdHtml}`;
}
function ksCeoAbHtml(P) {
  const C = P.career;
  const row = ([k, [n, d]]) => { const v = P.ab[k], cap = ksCeoCap(k); return `<li class="sh-ab"><div class="sh-ab-n"><b>${n}</b>${cap > 99 ? `<span class="tag brass" data-tip="壁の出来事を越えて解放した上限">上限${cap}</span>` : ''}</div><div class="sh-ab-bar" role="img" aria-label="${esc(`${n} ${Math.floor(v)}`)}"><i style="width:${Math.min(100, v)}%"${v > 99 ? ' class="over"' : ''}></i>${C && C.ab0 && isFinite(C.ab0[k]) ? `<u style="left:${Math.min(100, C.ab0[k])}%" data-tip="入社のとき ${Math.floor(C.ab0[k])}"></u>` : ''}</div><div class="sh-ab-v num">${Math.floor(v)}</div><div class="sh-ab-d small muted">${esc(d)}${typeof ksCeoAbUses === 'function' && ksCeoAbUses(k).length ? `。経営では：${esc(ksCeoAbUses(k).join('・'))}` : ''}</div></li>`; };
  return `<ul class="sh-abs ceo-abs">${Object.entries(KS_CEO_AB).map(row).join('')}</ul><p class="small muted" style="margin:10px 0 0">社長の出来事の成り行き、社長の時間・社長の一手の効き目に加えて、いつも経営そのものに効きます（「経営への効き目」）。出来事でうまくいくと、使った能力が少し伸びます。${C ? '細い線は、入社のときの値です。' : ''}</p>`;
}
/* 能力が経営に与える効き目（いつも効く） */
function ksCeoTraitFmt(x) {
  const { T, v, dv } = x;
  const sg = dv >= 0 ? '+' : MINUS;
  if (T.add === 'reach') return `${Math.round(v * 100)}%`;
  if (T.add === '%pt') return `${sg}${fmtNum(Math.abs(dv), 2)}%`;
  if (T.add === 'pt') return `${sg}${fmtNum(Math.abs(dv), 1)}`;
  return `${sg}${fmtNum(Math.abs(dv) * 100, 1)}%`;
}
function ksCeoTraitAbN(T, ab) { return Object.entries(T.w).sort((a, b) => b[1] - a[1]).map(([k]) => `${KS_CEO_AB[k][0]}${Math.floor(ab[k])}`).join('・'); }
function ksCeoTraitHtml(P) {
  const hasSub = typeof ksCSubs === 'function' && ksCSubs(G).length > 0;
  const L = ksCeoTraitList(P.ab, P.post, hasSub, P.toku);
  const groups = [...new Set(KS_CEO_TRAIT.map(T => T.g))];
  const li = x => `<li><span>${esc(x.T.n)}<span class="small muted">${ksCeoTraitAbN(x.T, P.ab)}</span></span><b class="num ${Math.abs(x.dv) < 1e-3 ? '' : x.good ? 'pos' : 'neg'}">${ksCeoTraitFmt(x)}</b></li>`;
  return `${groups.map(g => `<h3 class="sh-h3">${g}</h3><ul class="ceo-tr">${L.filter(x => x.T.g === g).map(li).join('')}</ul>`).join('')}
    <p class="small muted" style="margin:10px 0 0">能力が50なら効き目はなく、高いほどよい向きに、低いほど悪い向きに効きます（90でおよそいっぱい）。${P.post === 'chair' ? '会長のいまは、社内の日々のこと（満足度・離職・幹部・労災・ロス・残業など）を社長に任せているので、6割の強さです。' : ''}${hasSub ? '子会社には、「子会社に届く強さ」の分だけ届きます。' : ''}</p>`;
}
function ksCeoPeopleHtml(P) {
  const list = P.people.slice().sort((a, b) => (a.gone ? 1 : 0) - (b.gone ? 1 : 0));
  if (!list.length) return '';
  const seatN = { board: '取締役会の席', kanbu: '幹部の名簿', chair: '会長', adv: '社外から見守る', staff: '現場', pres: '社長', out: '' };
  return `<ul class="kb-cands ceo-people">${list.map(x => `<li class="${x.gone ? 'gone' : ''}">${ksCeoPersonFace(x, null, 'sm')}<div style="flex:1;min-width:0"><b>${esc(x.name)}</b> <span class="small muted">${KS_CEO_KIND[x.kind] || ''}・${ksCeoPersonAge(x)}歳</span>
      <div class="small">${esc(ksCeoPersonNow(x))}${!x.gone && seatN[x.seat] && x.seat !== 'chair' && x.seat !== 'pres' ? `<span class="muted">（${seatN[x.seat]}）</span>` : ''}</div>
      ${x.gone ? '' : `<div class="ceo-rel">${ksCeoMeter(x.rel, x.rel < 40 ? 'warn' : '', `関係 ${Math.round(x.rel)}／100`)}<span class="small muted num">${Math.round(x.rel)}</span></div>`}</div>
      ${x.gone ? '' : x.kind === 'doki' ? (x.ally ? tag('味方', 'ok') : tag('ライバル', x.rel < 40 ? 'warn' : '')) : ''}${!x.gone && x.kid ? btn('名簿で見る', 'kCeoGoKanbu', { v: x.kid }, 'sm') : ''}</li>`).join('')}</ul>
    <p class="small muted" style="margin:8px 0 0">取締役会の席にいる同期と会長は、議案に意見を言います（味方は賛成、関係の悪い人は大きな話に反対）。幹部の名簿にいる同期は、ポストに就けられます。「同期と飲む」で関係がよくなり、72を超えると味方になります。</p>`;
}
function ksCeoCareerHtml(P) {
  const C = P.career;
  if (!C) return '';
  const ev = C.evals || {};
  const grades = ['S', 'A', 'B', 'C', 'D'].filter(g => ev[g]).map(g => `<span class="sh-grade sm ${{ S: 'gS', A: 'gA', B: 'gB', C: 'gC', D: 'gD' }[g]}">${g}</span><span class="num small">${ev[g]}回</span>`).join(' ');
  const path = `<ul class="sh-path">${(C.path || []).map(([n, age]) => `<li><span>${esc(n)}</span><b class="num">${age}歳</b></li>`).join('')}</ul>`;
  const ach = (C.ach || []).length ? `<ul class="sh-ach">${C.ach.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '<div class="empty sm">実績の記録はありません</div>';
  const tl = (C.hist || []).length ? `<details class="sh-det"><summary>年表を見る（${C.hist.length}件）</summary><ol class="sh-tl ceo-tl">${C.hist.slice().reverse().map(h => `<li><div class="sh-tl-y"><b>${h.age}歳</b></div><ul><li class="k-${h.k}">${esc(h.t)}</li></ul></li>`).join('')}</ol></details>` : '';
  return `${kv([['出自', `${esc(C.originN || '')}${C.custom ? '（カスタム）' : ''}・${C.age0}歳で${C.startOrg === 'sub' ? `グループ会社（${esc(C.startCo || '')}）に` : ''}入社`], ['勤続', `${C.years}年`], ['経験した部門', esc((C.depts || []).join('・'))], C.fac ? ['派閥', esc(C.fac)] : null, C.rival ? ['社長の座を争った相手', esc(C.rival)] : null, ['評価', grades || '―']])}
    <h3 class="sh-h3">歩み</h3>${path}<h3 class="sh-h3">実績</h3>${ach}${tl}`;
}
KS_SCREENS.k_ceo = () => {
  if (G.isSub) return '<h1 class="h1">社長の手帳</h1><div class="empty">社長の手帳は、親会社の画面で開きます。</div>';
  const P = ksCeoEnsure();
  if (!P) return '<h1 class="h1">社長の手帳</h1><div class="empty">まだ開けません。</div>';
  const call = ksCeoCall();
  const log = P.ev.log.length ? `<ul class="newslist">${P.ev.log.slice(0, 10).map(h => `<li class="${h.out === 'ng' ? 'bad' : h.out === 'ok' ? 'good' : ''}"><span class="when">${ymShort(h.m)}</span><span class="what"><b>${esc(h.t)}</b>：${esc(h.label)}${h.out === 'ok' ? ' → うまくいった' : h.out === 'ng' ? ' → うまくいかなかった' : ''}</span></li>`).join('')}</ul>` : `<div class="empty sm">まだありません。数か月に一度、${call}が自分で決める場面が来ます</div>`;
  const people = ksCeoPeopleHtml(P), career = ksCeoCareerHtml(P);
  return `<h1 class="h1">${call}の手帳</h1><p class="lead">${call}本人のこと。時間の使い方と打ち手を決め、その先の肩書きと、人とのつながりを見ます。</p>
    ${ksCeoHeadHtml(P)}
    <div class="grid g2 ceo-grid"><div class="stack">
      ${panel(`${call}の時間`, ksCeoPlanHtml(P), { aside: '毎月' })}
      ${panel(`${call}の一手`, ksCeoMovesHtml(), { flush: true })}
      ${panel('社長のその先', ksCeoLadderHtml(P))}
    </div><div class="stack">
      ${panel('能力', ksCeoAbHtml(P), { aside: btn('能力を編集', 'tkEdOpen', {}, 'sm') })}
      ${panel('経営への効き目', ksCeoTraitHtml(P), { aside: '能力から・いつも' })}
      ${panel('特殊能力', tkOwnHtml(ksCeoTk(), P.ab), { aside: btn('能力と特殊能力を編集', 'tkEdOpen', {}, 'sm ghost') })}
      ${people ? panel('人脈', people) : ''}
      ${career ? panel('経歴', career, { aside: '会社員のころ' }) : ''}
      ${panel(`${call}の出来事の記録`, log, { flush: P.ev.log.length > 0 })}
    </div></div>`;
};

/* ---------- ダイアログ ---------- */
function ksCeoEvSay(id, ctx, html) {
  const w = ksCeoEvWho(id, ctx);
  if (w.succ && G.ceoP.succ) { const S = G.ceoP.succ; return `<div class="say say-neutral"><div class="say-face">${ksFaceSvg(ksCeoSuccLook(), 'neutral')}</div><div class="say-b"><div class="say-who"><b>${esc(S.name)}</b><span>社長</span></div><div class="say-t">${html}</div></div></div>`; }
  if (w.kid && typeof ksKanbuById === 'function') { const p = ksKanbuById(w.kid); if (p) { const Q = p.post ? ksKanbuPost(p.post.key) : null; return ksSayPerson(p, Q ? Q.n : KS_KANBU_RANK[p.rk].n, html, { mood: 'neutral' }); } }
  if (w.pid) { const x = ksCeoPerson(w.pid); if (x) return `<div class="say say-neutral"><div class="say-face">${ksFaceSvg(ksCeoPersonLook(x), x.rel < 45 ? 'worry' : 'smile')}</div><div class="say-b"><div class="say-who"><b>${esc(x.name)}</b><span>${esc(ksCeoPersonNow(x))}・${KS_CEO_KIND[x.kind] || ''}</span></div><div class="say-t">${html}</div></div></div>`; }
  return ksSay(w.role || 'banto', html, { mood: 'neutral' });
}
MODALS.kCeoEv = a => {
  const P = G.ceoP, E = KS_CEO_EV[a.id];
  if (a.done && a.res) {
    const R = a.res;
    const head = { ok: ['うまくいった', 'ok'], ng: ['うまくいかなかった', 'bad'], sure: ['', ''] }[R.out];
    return modalFrame(esc(R.title), `<p class="small muted" style="margin:0 0 8px">${esc(R.label)}${R.p !== null ? `（見込み ${Math.round(R.p * 100)}%）` : ''}</p>${head[0] ? `<div class="sh-out ${head[1]}">${head[0]}</div>` : ''}<div class="evtext">${esc(R.text)}</div>${R.changes.length ? `<ul class="sh-chg">${R.changes.map(ksCeoChg).join('')}</ul>` : ''}`, btn('閉じる', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow', sub: ymLabel(R.m) });
  }
  const pend = P && P.ev.pend;
  if (!E || !pend || pend.id !== a.id) return modalFrame('出来事', '<p>この出来事は終わりました。</p>', btn('閉じる', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow' });
  const opt = (ch, i) => {
    const C = ksCeoCheckOf(ch);
    const how = C ? `<span class="sh-odds"><span>判定：${Object.entries(ch.ck).sort((x, y) => y[1] - x[1]).map(([k]) => `${KS_CEO_AB[k][0]}<span class="num">${Math.floor(P.ab[k])}</span>`).join('・')}</span><b class="${C.p >= 0.65 ? 'pos' : C.p < 0.4 ? 'neg' : ''}">見込み ${Math.round(C.p * 100)}%</b></span>` : '<span class="sh-odds"><span>判定なし</span><b>確実</b></span>';
    return `<button type="button" class="evopt" data-act="kCeoEvCh" data-i="${i}"><b>${esc(ksCeoEvCtxText(ch.l, pend.ctx))}</b>${how}</button>`;
  };
  const body = `${ksCeoEvSay(a.id, pend.ctx, `<p>${esc(ksCeoEvCtxText(E.d, pend.ctx))}</p>`)}<div class="evch">${E.ch.map(opt).join('')}</div>
    <p class="small muted" style="margin:10px 0 0">見込みは、判定に使う${ksCeoCall()}の能力（並んでいる順に重い）で決まります。疲れが60を超えると下がります。</p>`;
  return modalFrame(esc(E.t), body, btn('あとで決める', 'closeModal', {}, 'ghost'), { sub: `${ymLabel(G.m)}・${ksCeoCall()}が自分で決める場面です（月末までに）` });
};
MODALS.kCeoChair = () => {
  const P = G.ceoP, I = ksCeoChairInfo(), first = P.post !== 'chair';
  const list = I.cands.length ? `<ul class="kb-cands">${I.cands.map(c => `<li><span class="kb-face sm">${ksFaceSvg(c.kanbu ? ksLookOfPerson(c.kanbu) : ksCeoPersonLook(c.person), 'neutral')}</span><div style="flex:1;min-width:0"><b>${esc(c.name)}</b> <span class="small muted">${esc(c.title)}・${c.age}歳</span><div class="small">采配の見込み <b class="num">${c.score}</b><span class="muted">（55がふつう。高いほど、すべての事業の需要と満足度が上がる）</span></div></div>${btn('社長にする', 'kCeoAppoint', { v: c.key }, 'sm primary')}</li>`).join('')}</ul>` : '<div class="empty sm">候補がいません。幹部人事で、部長より上の人を育ててください</div>';
  return modalFrame(first ? '後継の社長を選ぶ' : '社長を替える', `<p style="margin:0 0 10px">${first ? `選んだ人が社長になり、あなたは${ksCeoIsHD() ? 'ホールディングスの' : ''}会長になります。幹部の名簿からは外れます（元には戻せません）。` : 'いまの社長は退任します。取締役会の信任が6、世間の評判が2下がります。'}</p>${list}`, btn('やめる', 'closeModal'), { size: '' });
};

Object.assign(ACTIONS, {
  kCeoPlan: d => { const r = ksCeoSetPlan(+d.i, d.v); if (!r.ok) toast(r.why, 'bad'); render(); autosave(); },
  kCeoMove: d => {
    const I = ksCeoMoveInfo(d.v), M = KS_CEO_MOVE[d.v];
    if (!I || !I.can) { toast(I ? I.why : 'できません', 'bad'); return; }
    if (I.cost > 0) confirmBox(M.n, `${esc(M.d)}。費用は ${fmtYen(I.cost)}（${KS_ACCT[M.acct || 'misc'].n}）です。`, '実行する', 'kCeoMoveGo', { v: d.v });
    else ACTIONS.kCeoMoveGo(d);
  },
  kCeoMoveGo: d => { const r = ksCeoMove(d.v); UI.modal = null; drawModal(); toast(r.ok ? r.msg : r.why, r.ok ? '' : 'bad'); render(); autosave(); },
  kCeoEvCh: d => {
    const a = UI.modal && UI.modal.args;
    if (!a || a.done) return;
    const res = ksCeoEvChoose(+d.i);
    if (!res) return;
    a.res = res; a.done = true;
    render(); drawModal(); autosave();
  },
  kCeoEvOpen: () => { const P = G.ceoP; if (P && P.ev.pend) showModal('kCeoEv', { id: P.ev.pend.id }); },
  kCeoChairOpen: () => showModal('kCeoChair'),
  kCeoAppoint: d => { const c = ksCeoSuccCands().find(x => x.key === d.v); if (!c) return; confirmBox('社長の人事', `${esc(c.name)}（${esc(c.title)}）を、社長にします。よろしいですか。`, '社長にする', 'kCeoAppointGo', { v: d.v }); },
  kCeoAppointGo: d => { const r = ksCeoAppoint(d.v); UI.modal = null; drawModal(); toast(r.ok ? `${r.name}が社長に就任しました${r.first ? '。あなたは会長です' : ''}` : r.why, r.ok ? '' : 'bad'); render(); autosave(); },
  kCeoGoHD: () => { UI.tab = 'k_group'; UI.kGrpSec = 'make'; render(); scrollToMain(); },
  kCeoGoKanbu: d => { UI.tab = 'k_kanbu'; render(); scrollToMain(); if (typeof ksKanbuById === 'function' && ksKanbuById(d.v)) showModal('kKanbu', { id: d.v }); },
});
Object.assign(CHANGES, {
  kCeoSalesU: el => { ksCeoSetSalesU(el.value); render(); autosave(); },
});

/* 用事の箱：疲れ・会長になれる */
function ksCeoAlerts() {
  const P = G.ceoP, out = [];
  if (!P) return out;
  if (P.ev.pend && KS_CEO_EV[P.ev.pend.id]) out.push({ ico: '決', cls: 'warn', t1: `${ksCeoCall()}の出来事：${esc(KS_CEO_EV[P.ev.pend.id].t)}`, t2: '月末までに決めてください。決めないまま月が変わると、話は流れます', act: btn('決める', 'kCeoEvOpen', {}, 'sm primary') });
  const fatN = ksCeoFatNext();
  if (P.fat >= 75 || fatN >= 90) out.push({ ico: '休', cls: 'warn', t1: `${ksCeoCall()}の疲れがたまっています（${Math.round(P.fat)}）`, t2: '90を超えると倒れます。社長の手帳で「休む」を入れるか、人間ドックを', act: btn('社長の手帳へ', 'tab', { tab: 'k_ceo' }, 'sm') });
  if (P.post !== 'chair' && ksCeoYears() >= 6) { const I = ksCeoChairInfo(); if (I.can) out.push({ ico: '継', t1: '後継の社長を立てて、会長になれます', t2: `候補は${I.cands.length}人。日々の采配を任せて、大きな方針に時間を使えます`, act: btn('社長の手帳へ', 'tab', { tab: 'k_ceo' }, 'sm') }); }
  return out;
}

/* 遊び方に「社長の手帳」を足す */
if (typeof HELP_K !== 'undefined') HELP_K.push(['社長の手帳', `<p>「経営」の「社長の手帳」は、社長本人の画面です。</p>
  <ul><li><b>社長の時間</b>：毎月の時間の使い方を2つ選びます（現場を回る・トップ営業・銀行と会う・幹部と語る・取締役への根回し・社外に出る・机で考える・休む）。効き目は、社長の能力が高いほど大きくなります。動くほど疲れがたまり、90を超えると倒れます。</li>
  <li><b>社長の一手</b>：全社集会・幹部合宿・取引先への感謝の会・社長メッセージ・銀行への決算説明・同期と飲む・人間ドック。費用と、次にできるまでの間隔があります。</li>
  <li><b>社長の出来事</b>：数か月に一度、社長が自分で決める場面が来ます（およそ180種類。賃上げの交渉・中心の社員の退職・幹部の対立・横領の発覚・トップ会談・競合の値下げ・買収の打診・情報の流出・大地震…）。会長になると、社長からの相談・社長との対立・経済団体や叙勲の話など、会長ならではの場面に変わり、持株会社ではグループの社長会や子会社の不振の場面も来ます。選択肢ごとに、判定に使う能力と、うまくいく見込みが出ます。</li>
  <li><b>経営への効き目</b>：社長の12の能力は、いつも経営そのものに効きます（交渉は取引先相手の需要と金利、発信はお客さま相手の需要と採用、人望は満足度と離職、実行は労災とロス、胆力は悪い出来事の傷の深さ、育成は幹部の伸び…）。出世モードから引き継いだ能力も、就任のときに選んだ経歴や自分で決めた能力も、同じように効きます。</li>
  <li><b>特殊能力</b>：C・B・A・S のランクがある特別な力です（S はとんでもない効き目）。能力を使う場面でうまくいった経験と能力の値で身につき、S は特別な出来事で身につきます。出世モードで身につけた特殊能力は、社長になっても効きます。「社長の手帳」の「特殊能力」から、能力と特殊能力を自由に書き換えられます（カスタム）。</li>
  <li><b>社長のその先</b>：社長を4年つとめ、取締役会の信任があれば、後継の社長を立てて<b>会長</b>になれます。持株会社（ホールディングス）にすると、<b>ホールディングスの社長・会長</b>（グループCEO）です。評判が高まると、商工会議所の会頭や褒章の話も来ます。</li>
  <li><b>人脈と経歴</b>：「会社で出世する」モードで社長になって引き継ぐと、本人の能力・歩み・実績と、同期・前の社長（会長）・恩師が、そのまま会社に残ります。役員の同期は取締役会で意見を言い、部長級の同期は幹部の名簿に入ります。</li></ul>`]);

/* ---------- 開始画面：社長（あなた）の経歴と能力 ---------- */
const KS_CEO_AB_G = [['仕事の力', ['plan', 'anal', 'exec', 'tech']], ['人の力', ['nego', 'pres', 'trust', 'coach']], ['立ち回り', ['lead', 'pol', 'guts', 'stam']]];
function ksCeoStartAb(k) { return k.ceoBg === 'custom' && k.ceoCu ? k.ceoCu : (KS_CEO_BG[k.ceoBg] || KS_CEO_BG.ude).ab; }
function ksCeoStrong(ab) { return Object.keys(KS_CEO_AB).sort((a, b) => ab[b] - ab[a]).slice(0, 3).map(k => KS_CEO_AB[k][0]).join('・') + 'が強い'; }
function ksCeoStartHtml(k) {
  const bg = k.ceoBg || 'ude', custom = bg === 'custom';
  const ab = ksCeoStartAb(k);
  const avg = Math.round(sum(Object.keys(KS_CEO_AB), x => ab[x]) / 12);
  const btns = Object.entries(KS_CEO_BG).map(([id, B]) => `<button type="button" class="preset${bg === id ? ' on' : ''}" data-act="kStCeoBg" data-v="${id}" aria-pressed="${bg === id}"><b>${esc(B.n)}</b><span>${B.age}歳・${esc(ksCeoStrong(B.ab))}</span></button>`).join('')
    + `<button type="button" class="preset custom${custom ? ' on' : ''}" data-act="kStCeoBg" data-v="custom" aria-pressed="${custom}"><b>自分で決める</b><span>12の能力を1〜120で</span></button>`;
  const rows = KS_CEO_AB_G.map(([gn, ks]) => `<tr class="sec"><td colspan="${custom ? 4 : 3}">${gn}</td></tr>${ks.map(key => {
    const v = ab[key], n = KS_CEO_AB[key][0];
    const bt = custom ? `<td class="sh-al-btn"><button type="button" class="btn sm" data-act="kStCeoCu" data-k="${key}" data-d="-5" aria-label="${n}を5下げる"${v <= 1 ? ' disabled' : ''}>−5</button><button type="button" class="btn sm" data-act="kStCeoCu" data-k="${key}" data-d="5" aria-label="${n}を5上げる"${v >= AB_CAP_MAX ? ' disabled' : ''}>＋5</button></td>` : '';
    return `<tr><th scope="row">${n}${v > AB_CAP0 ? `<span class="tag brass">上限${abCapNeed(v)}</span>` : ''}<span class="small muted">${esc(ksCeoAbUses(key).slice(0, 3).join('・') || KS_CEO_AB[key][1])}</span></th><td class="sh-al-bar"><span class="sh-al-track"><i style="width:${Math.min(100, v)}%"${v > AB_CAP0 ? ' class="over"' : ''}></i></span></td><td class="sh-al-v num">${v}</td>${bt}</tr>`;
  }).join('')}`).join('');
  const all = custom ? `<div class="row" style="margin-top:6px"><span class="small muted">まとめて決める</span>${[30, 45, 55, 70, 90, 99, 110, 120].map(v => `<button type="button" class="chip" data-act="kStCeoCuAll" data-v="${v}">すべて${v}</button>`).join('')}</div>` : '';
  const tkSel = custom ? (k.ceoTk || []) : [];
  const fx = ksCeoTraitList(ab, 'pres', false, tkSel.length ? Object.assign(tkNew(), { have: tkSel }) : null).filter(x => Math.abs(x.dv) > 1e-3).sort((a, b) => Math.abs(b.dv / b.T.amp) - Math.abs(a.dv / a.T.amp)).slice(0, 6)
    .map(x => `<span class="tag ${x.good ? 'ok' : 'bad'}">${esc(x.T.n.replace(/（.*）/, ''))} ${ksCeoTraitFmt(x)}</span>`).join(' ');
  return `<div class="field ceo-st"><span>社長（あなた）の経歴と能力</span><div class="presets ceo-bgs">${btns}</div>
    <span class="small muted">${custom ? '能力（1〜120）と特殊能力を自由に決めます。100を超える能力は、上限を110・120に解放した形で始まります。高くするほど経営は楽になります（腕試しや、物語づくりに）。始めたあとも、「社長の手帳」やメニューから書き換えられます。' : esc(KS_CEO_BG[bg].d)}</span>
    <details class="sh-det ceo-st-det"${custom ? ' open' : ''}><summary>12の能力${custom ? '（自分で決める）' : 'を見る'}・平均 <b class="num">${avg}</b></summary>${all}<table class="sh-al">${rows}</table></details>
    ${custom ? `<details class="sh-det ceo-st-det" open><summary>特殊能力（自分で決める）・${tkSel.length}個</summary>${tkPickHtml(tkSel, 'kStCeoTk')}</details>` : ''}
    <div class="ceo-st-fx"><span class="small muted">経営への効き目（強く出るもの）</span><div>${fx || '<span class="small muted">どれもふつうです</span>'}</div></div></div>`;
}
function ksCeoStartApply(k) {
  if (typeof ksCeoSetup !== 'function') return;
  if (k.ceoBg === 'custom' && k.ceoCu) ksCeoSetup({ ab: k.ceoCu, age: k.ceoAge || 52, toku: (k.ceoTk || []).slice() });
  else ksCeoSetup({ bg: KS_CEO_BG[k.ceoBg] ? k.ceoBg : 'ude' });
}
Object.assign(ACTIONS, {
  kStCeoBg: d => {
    ksStartStore();
    const k = UI.start.k;
    if (d.v === 'custom' && k.ceoBg !== 'custom') { k.ceoCu = Object.assign({}, ksCeoStartAb(k)); k.ceoAge = (KS_CEO_BG[k.ceoBg || 'ude'] || KS_CEO_BG.ude).age; }
    k.ceoBg = d.v;
    render();
  },
  kStCeoCu: d => { ksStartStore(); const k = UI.start.k; if (!k.ceoCu) return; k.ceoCu[d.k] = clamp((k.ceoCu[d.k] || 50) + +d.d, 1, AB_CAP_MAX); render(); },
  kStCeoTk: d => { ksStartStore(); const k = UI.start.k; k.ceoTk = tkToggle(k.ceoTk, d.v); render(); },
  kStCeoCuAll: d => { ksStartStore(); const k = UI.start.k; if (!k.ceoCu) return; for (const key of Object.keys(KS_CEO_AB)) k.ceoCu[key] = +d.v; render(); },
});
