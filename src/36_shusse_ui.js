'use strict';
/* =========================================================
 *  36_shusse_ui.js : 出世モード（入社から社長へ）の画面
 *   骨組み（見出しの帯・主要な数字・タブ）と、5つの画面（デスク・能力・人と社内政治・会社と出世の道・経歴）
 *   ダイアログと開始画面は 36b_shusse_ui2.js
 * ========================================================= */

const LSS = { auto: 'toudori.s1.auto', slot: i => `toudori.s1.slot${i}`, meta: i => `toudori.s1.meta${i}` };
const SH_SCREENS = {};
Object.assign(UI, { sHist: 'all' });
const SH_TABS = [['s_desk', 'デスク'], ['s_abil', '能力'], ['s_rel', '人と社内政治'], ['s_co', '会社と出世の道'], ['s_hist', '経歴']];
const SH_ACT_S = { work: '仕事', study: '研鑽', net: '社内', client: '取引先', team: '部下', fac: '派閥', rest: '休む' };
const SH_GRADE_CLS = { 'S+': 'gSp', S: 'gS', A: 'gA', B: 'gB', C: 'gC', D: 'gD' };

/* ---------- 小物 ---------- */
function shQLabel(m = G.m) { const { y, mo } = ymOf(m); return `${y}年${mo}〜${mo + 2}月`; }
function shYLabel(m) { return `${ymOf(m).y}年`; }
function shF1(v) { return fmtNum(Math.round(v * 10) / 10, 1); }
function shMan(v) { return v >= 10000 ? `${fmtNum(v / 10000, 2)}億円` : `${fmtNum(v, 0)}万円`; }
/* 顔。自分は開始画面で選んだ見た目（年齢で髪の色が変わる）、ほかの人は名前から決める */
const SH_FACES = [
  { style: 'short', female: false, glasses: false, tie: '#2f5a8a' },
  { style: 'part', female: false, glasses: false, tie: '#8a2f3b' },
  { style: 'short', female: false, glasses: true, tie: '#2f6b4f' },
  { style: 'bob', female: true, glasses: false },
  { style: 'long', female: true, glasses: false },
  { style: 'bun', female: true, glasses: true },
];
function shFaceLook(i, age = 22) {
  const F = SH_FACES[i] || SH_FACES[0];
  return { skin: '#f0cdb0', hair: age >= 58 ? '#a8a49e' : age >= 50 ? '#6b665f' : '#2b2420', style: !F.female && age >= 60 ? 'thin' : F.style, glasses: F.glasses || age >= 52, wear: 'suit', female: F.female, tie: F.tie || '#2f5a8a', bg: '#dbe6d3' };
}
function shMyFace(mood = 'smile', cls = '') { return `<span class="kb-face ${cls}">${ksFaceSvg(shFaceLook(G.face || 0, shAge()), mood)}</span>`; }
function shLookOf(name, age = 45) {
  const h = k => ksRvHash(`sh|${G.seed}|${name}|${k}`);
  const female = typeof KS_CAST_FEMALE !== 'undefined' && KS_CAST_FEMALE.has(String(name).split(' ')[1]);
  return {
    skin: ['#f3d2b8', '#eac3a4', '#e2b593', '#f6dcc7'][Math.floor(h('k') * 4)],
    hair: age >= 56 && h('gr') < 0.7 ? ['#8b8782', '#a8a49e'][Math.floor(h('hc') * 2)] : age >= 48 && h('gr') < 0.4 ? '#5d5852' : ['#2b2420', '#3b2b22', '#4a3628'][Math.floor(h('hc') * 3)],
    style: female ? ['bob', 'long', 'bun', 'bob'][Math.floor(h('st') * 4)] : age >= 52 && h('st') < 0.3 ? 'thin' : ['short', 'part', 'short'][Math.floor(h('st') * 3)],
    glasses: h('gl') < 0.32, wear: 'suit', female, tie: ['#8a2f3b', '#2f5a8a', '#2f6b4f', '#6b5a2f'][Math.floor(h('t') * 4)], bg: ['#e3e6e1', '#d7e3ea', '#e6dde9', '#e9dcc0'][Math.floor(h('bg') * 4)],
  };
}
function shFaceOf(name, age, mood = 'neutral', cls = '') { return `<span class="kb-face ${cls}">${ksFaceSvg(shLookOf(name, age), mood)}</span>`; }
function shBossAge() { return Math.min(64, Math.max(shAge() + 6, 34 + G.rank * 3)); }
function shSayBy(name, title, age, html, mood = 'smile', cls = '') {
  return `<div class="say say-${mood}${cls ? ' ' + cls : ''}"><div class="say-face">${ksFaceSvg(shLookOf(name, age), mood)}</div><div class="say-b"><div class="say-who"><b>${esc(name)}</b><span>${esc(title)}</span></div><div class="say-t">${html}</div></div></div>`;
}
function shMeter(v, cls = '', label = '') { return `<span class="meter ${cls}" role="img" aria-label="${esc(label || `${Math.round(v)}／100`)}"><i style="width:${clamp(v, 0, 100)}%"></i></span>`; }
function shGradeChip(g, cls = '') { return `<span class="sh-grade ${SH_GRADE_CLS[g]} ${cls}">${g}</span>`; }
/* 半期の評価の見込み（すでに終わった四半期＋今期の見込み） */
function shForecast(ex = shExpect()) {
  const first = G.q.n === 0;
  const avg = first ? ex.total : (G.q.sum + ex.total) / (G.q.n + 1);
  const g = shGradeOf(avg - ex.line), GP = shGradePts(g, avg - ex.line);
  // 見習い（22歳まで）は3割。評価は半期の終わり（いまが半期の前半なら2つ先、後半なら次の四半期のあと）
  const toEval = calMonth(G.m) === 4 || calMonth(G.m) === 10 ? 6 : 3;
  const yf = shAge(G.m + toEval - 1) < SH_FULL_AGE && GP.base > 0 ? 0.3 : 1;
  return { avg, diff: avg - ex.line, g, first, pts: GP.base * yf + GP.over, over: GP.over };
}
/* 次の社長交代までの年数 */
function shPresLeft() { return Math.max(0, (G.pres.m0 + G.pres.term - G.m) / 12); }
function shOrgNote() { return G.org === 'sub' ? `${esc(G.co.name)}グループ` : ''; }

/* ---------- 骨組み ---------- */
function renderS() {
  const app = $('#app');
  if (!SH_TABS.some(t => t[0] === UI.tab)) UI.tab = 's_desk';
  const tabsEl = $('.tabs');
  const sl = tabsEl ? tabsEl.scrollLeft : 0;
  const badge = id => (id === 's_desk' && G.pend && !G.over ? '<span class="badge alert">!</span>' : '');
  app.innerHTML = `${shMast()}${shStrip()}<div class="body shbody"><nav class="tabs" aria-label="画面の切り替え">${SH_TABS.map(([id, label]) => `<button type="button" class="tab" data-act="tab" data-tab="${id}"${UI.tab === id ? ' aria-current="page"' : ''}><span>${label}</span>${badge(id)}</button>`).join('')}</nav><main id="main">${shScreen()}</main></div>`;
  const t2 = $('.tabs');
  if (t2) t2.scrollLeft = sl;
}
function shScreen() {
  try { return (SH_SCREENS[UI.tab] || SH_SCREENS.s_desk)(); } catch (err) {
    console.error(err);
    return `<div class="callout bad">画面の表示中にエラーが発生しました：${esc(err.message)}</div>`;
  }
}
function shMast() {
  return `<header class="mast smast">
    <div class="mast-brand">${ksSeal(G.rank >= 11 ? '社' : G.rank >= 8 || (G.org === 'sub' && G.rank >= 6) ? '役' : G.rank >= 3 ? '管' : '員')}<div style="min-width:0"><div class="bank-name"><span class="bn">${esc(shCoName())}</span></div><div class="bank-sub">${esc(shTitle())}　${esc(G.name)}</div></div></div>
    <div class="mast-date"><div class="wareki">${shQLabel()}</div><div class="sub">${shAge()}歳・入社${Math.floor(G.m / 12) + 1}年目${G.over ? '・終了' : ''}</div></div>
    <div class="mast-actions"><button type="button" class="mbtn" data-act="menu">メニュー</button><button type="button" class="mbtn" data-act="help">遊び方</button>
    <button type="button" class="btn-advance" data-act="advance">${G.over ? '結果を見る' : G.pend ? '出来事に対応する' : 'この四半期を進める'}</button></div>
  </header>`;
}
function shStrip() {
  const ex = shExpect(), I = shPromoInfo(), fc = shForecast(ex);
  const cells = [
    ['職位', esc(shRankName()), `<span class="muted">${G.rank >= 11 ? '代表取締役' : G.rank >= 8 ? '役員' : G.org === 'sub' && G.rank >= 6 ? '子会社の役員' : `${esc(SH_DEPT[G.dept].n)}部門`}${G.away ? '・赴任中' : ''}</span>`],
    ['昇格ポイント', I.top ? '―' : `${shF1(Math.max(0, G.pts))}<span class="unit">／${shF1(I.need)}</span>`, `<span class="muted">${G.rank >= 11 ? '頂上' : I.top ? (G.rank >= 10 && !I.capped ? '次は社長' : I.capped ? '役職定年' : '親会社の役員へ') : `次は${esc(shRankName(I.next))}`}</span>`],
    ['今期の成果の見込み', `<span class="${ex.total < ex.line - 2 ? 'neg' : ''}">${shF1(ex.total)}</span>`, `<span class="muted">期待の線 ${shF1(ex.line)}</span>`],
    ['半期の評価の見込み', shGradeChip(fc.over > 0 ? 'S+' : fc.g, 'sm'), `<span class="muted">${fc.over > 0 ? `ポイント${shF1(fc.pts)}` : SH_GRADE[fc.g][1]}</span>`],
    ['評判', fmtNum(G.rep, 0), `<span class="muted">${G.rep >= 75 ? '社内で名が通る' : G.rep >= 55 ? '評価は上々' : G.rep >= 40 ? 'ふつう' : '信用を落としている'}</span>`],
    ['疲れ', `<span class="${G.fatigue >= 70 ? 'neg' : ''}">${fmtNum(G.fatigue, 0)}</span>`, `<span class="muted">${G.fatigue >= 80 ? '倒れる寸前' : G.fatigue >= 55 ? '成果が落ち始める' : '余力あり'}</span>`],
    ['年収', `${fmtNum(G.pay || 0, 0)}<span class="unit">万円</span>`, `<span class="muted">実績 ${G.ach.length}件</span>`],
  ];
  return `<div class="strip" role="group" aria-label="主要な数字">${cells.map(([k, v, d]) => `<div><div class="k">${k}</div><div class="v">${v}</div><div class="d">${d}</div></div>`).join('')}</div>`;
}

/* ---------- デスク ---------- */
/* 上司のひとこと（いま気をつけること） */
function shAdvice() {
  const I = shPromoInfo(), ex = shExpect(), fc = shForecast(ex);
  if (G.over) return { t: G.over.kind === 'president' ? '社長、ご就任おめでとうございます。' : '長いあいだ、お疲れさまでした。', mood: 'happy' };
  if (G.pend) return { t: `<b>${esc(shEvent(G.pend.id).t)}</b>の件、どうするか決めてくれ。`, mood: 'neutral' };
  if (G.fatigue >= 80) return { t: '顔色が悪いぞ。倒れたら元も子もない。今期は<b>休み</b>を入れなさい。', mood: 'worry' };
  if (G.m < 6) return { t: 'まずは目の前の仕事だ。<b>仕事に打ち込む</b>と今期の成果が上がり、使う能力も伸びる。空いた時間で自分を磨くといい。', mood: 'smile' };
  if (!I.top) {
    const lack = I.reqs.find(r => !r.ok);
    if (lack && G.pts >= I.need * 0.6) return { t: `${esc(shRankName(I.next))}に上がるには、<b>${SH_AB[lack.k].n}</b>の力が${lack.v}は要る（いま${Math.floor(G.ab[lack.k])}）。自己研鑽で伸ばしておけ。`, mood: 'neutral' };
    if (I.sup && G.pts >= I.need * 0.7 && I.sup.p < 0.45) return { t: `${esc(shRankName(I.next))}は席の取り合いだ。成果だけでは足りない。<b>役員の覚え</b>と<b>評判</b>、それに後ろ盾を固めておけ。`, mood: 'neutral' };
  }
  if (fc.diff < -6) return { t: `このままだと今期の評価は「${SH_GRADE[fc.g][1]}」だ。${G.fatigue >= 55 ? '疲れが成果を削っている。' : G.rank >= 3 && G.team < 50 ? 'チームの力が落ちている。部下の面倒を見てやれ。' : '仕事の比重を上げるか、成果に効く能力を伸ばせ。'}`, mood: 'worry' };
  if (G.rank >= 3 && G.team < 45) return { t: '管理職の成果は、<b>チームの力</b>で決まる。部下の面倒を見る時間をつくりなさい。', mood: 'neutral' };
  if (G.boss.rel < 35) return { t: '……君とは、少しやり方が合わないようだな。', mood: 'worry' };
  if (fc.diff >= 6) return { t: 'いい調子だ。この成果が続けば、評価は「優秀」以上になる。', mood: 'happy' };
  if (!I.top && I.ok && !I.sup) return { t: `条件はそろった。次の評価のあと、${esc(shRankName(I.next))}の辞令が出るはずだ。`, mood: 'happy' };
  return { t: ['今期もよろしく頼む。', '数字は見ている。期待しているよ。', '若いうちに、いろいろ経験しておくといい。', '困ったことがあれば、早めに言いなさい。'][Math.floor(G.m / 3) % 4], mood: 'smile' };
}
function shSlotRow(i) {
  const s = G.slots[i] || 'work';
  const [a, k] = s.split(':');
  const acts = shActsAvail();
  const btns = Object.keys(SH_ACT).map(x => {
    const can = acts.includes(x);
    const why = can ? SH_ACT[x].d : x === 'fac' ? '派閥に入ると選べます' : '主任になると選べます';
    return `<button type="button" data-act="shSlot" data-i="${i}" data-v="${x}" aria-pressed="${x === a}"${can ? '' : ' disabled'} data-tip="${esc(`${SH_ACT[x].n}：${why}`)}">${SH_ACT_S[x]}</button>`;
  }).join('');
  const abSel = a === 'study' ? `<label class="sh-study"><span class="small muted">伸ばす能力</span><select data-ch="shStudySel" data-i="${i}">${Object.entries(SH_AB_G).map(([g, gn]) => `<optgroup label="${gn}">${Object.entries(SH_AB).filter(([, A]) => A.g === g).map(([key, A]) => `<option value="${key}"${key === k ? ' selected' : ''}>${A.n}（${Math.floor(G.ab[key])}）</option>`).join('')}</optgroup>`).join('')}</select></label>` : '';
  return `<div class="sh-slot"><span class="sh-slot-n" aria-hidden="true">${i + 1}</span><div class="sh-slot-m"><div class="seg sm wrap" role="radiogroup" aria-label="動き方 ${i + 1}">${btns}</div>${abSel}<div class="small muted">${esc(SH_ACT[a].d)}</div></div></div>`;
}
/* 成果の目盛り：期待の線との差（−16〜＋30）に、評価の帯を重ねる。S＋は、昇格ポイントが5.0を超える突き抜けた成果 */
function shGauge(total, line, o = {}) {
  const lo = -16, hi = 30, span = hi - lo;
  const pos = v => clamp((v - lo) / span * 100, 0, 100);
  const diff = total - line;
  const zones = [['D', lo, -10], ['C', -10, -2], ['B', -2, 6], ['A', 6, 14], ['S', 14, SH_OVER.at], ['S+', SH_OVER.at, hi]];
  const band = o.luck ? `<i class="sh-g-luck" style="left:${pos(diff - 7)}%;width:${pos(diff + 7) - pos(diff - 7)}%"></i>` : '';
  return `<div class="sh-gauge" role="img" aria-label="${esc(`成果 ${shF1(total)}、期待の線 ${shF1(line)}、差 ${diff >= 0 ? '+' : '−'}${shF1(Math.abs(diff))}`)}">
    <div class="sh-g-track">${zones.map(([g, a, b]) => `<span class="sh-g-z ${SH_GRADE_CLS[g]}" style="width:${(b - a) / span * 100}%"><b>${g}</b></span>`).join('')}${band}<i class="sh-g-line" style="left:${pos(0)}%"></i><i class="sh-g-mark" style="left:${pos(diff)}%"></i></div>
    <div class="sh-g-cap"><span>成果 <b class="num">${shF1(total)}</b></span><span>期待の線 <b class="num">${shF1(line)}</b></span><span class="${diff < -2 ? 'neg' : diff >= 6 ? 'pos' : ''}">差 <b class="num">${diff >= 0 ? '+' : MINUS}${shF1(Math.abs(diff))}</b></span></div>
  </div>`;
}
function shPartsList(parts) {
  return `<ul class="sh-parts">${parts.filter(p => Math.abs(p[1]) >= 0.05).map(([k, v], i) => `<li><span>${esc(k)}</span><b class="num ${i > 0 && v < 0 ? 'neg' : ''}">${i === 0 ? '' : v >= 0 ? '+' : MINUS}${shF1(Math.abs(v))}</b></li>`).join('')}</ul>`;
}
/* 昇格の条件 */
function shPromoHtml() {
  const I = shPromoInfo();
  const row = (ok, k, v, bar) => `<li class="${ok ? 'ok' : ''}"><span class="sh-ck" aria-hidden="true">${ok ? '✓' : ''}</span><span class="sh-ck-k">${k}<span class="visually-hidden">${ok ? '（達成）' : '（まだ）'}</span></span><span class="sh-ck-v">${v}</span>${bar !== undefined ? shMeter(bar, ok ? '' : 'warn') : '<span></span>'}</li>`;
  if (G.rank >= 11) return '<p style="margin:0">社長です。会社員としての階段は、ここまで。この先は「会社を経営する」モードで、社長として会社を経営できます。</p>';
  if (I.top) {
    if (I.capped) return `<div class="callout warn">${esc(I.why)}</div>`;
    if (G.org === 'sub') {
      const C = shSubCall();
      return `<p class="small muted" style="margin:0 0 8px">${esc(I.why)}</p><ul class="sh-checks">
        ${row(C.yrs >= C.needY, '子会社の社長としての年数', `${shF1(C.yrs)}年／${C.needY}年`, C.yrs / C.needY * 100)}
        ${row(C.pts >= C.needP, '昇格ポイント', `${shF1(Math.max(0, C.pts))}／${C.needP}`, C.pts / C.needP * 100)}
        ${row(C.top >= C.needT, '親会社の役員の覚え', `${Math.round(C.top)}／${C.needT}`, C.top / C.needT * 100)}
      </ul><p class="small" style="margin:8px 0 0">条件がそろうと、毎年の春に、親会社の取締役に呼ばれるかが決まります（いまの見込み <b>${Math.round(C.p * 100)}%</b>）。</p>`;
    }
    const left = shPresLeft();
    const sup = shSupport();
    return `<p style="margin:0 0 8px">専務の上は、社長だけです。いまの${esc(G.pres.name)}社長の交代は、<b>およそ${left < 1 ? '1年以内' : `${Math.ceil(left)}年後`}</b>。そのとき、あなたは候補に挙がります。</p>
      ${kv([['実績', `${G.ach.length}件`], ['推薦の強さ', `${Math.round(sup)}`], ['評判', `${Math.round(G.rep)}`], ['統率・胆力・企画・政治の平均', `${Math.round((G.ab.lead + G.ab.guts + G.ab.plan + G.ab.pol) / 4)}`]])}
      <p class="small muted" style="margin:8px 0 0">この4つを合わせた力が、もう一人の候補を上回ると、社長に選ばれます。</p>`;
  }
  const N = SH_RANK[I.next];
  const rows = [
    row(G.pts >= I.need, '昇格ポイント', `${shF1(Math.max(0, G.pts))}／${shF1(I.need)}`, Math.max(0, G.pts) / I.need * 100),
    row(I.yrs >= I.needY, `${esc(shRankName())}としての年数`, `${shF1(I.yrs)}年／${I.needY}年${I.fast ? '（抜擢で1年短縮）' : ''}`, I.yrs / I.needY * 100),
    ...I.reqs.map(r => row(r.ok, `${SH_AB[r.k].n}の力`, `${Math.floor(G.ab[r.k])}／${r.v}`, G.ab[r.k] / r.v * 100)),
  ];
  const contest = I.sup ? `<div class="sh-contest"><div><b>席を争う選考</b><span class="small muted">年に一度（春）。上の3つがそろうと対象になります</span></div><div class="sh-contest-p"><span class="num">${Math.round(I.sup.p * 100)}<span class="unit">%</span></span><span class="small muted">選ばれる見込み</span></div></div><p class="small muted" style="margin:6px 0 0">推薦の強さ ${Math.round(I.sup.v)}（${Math.round(I.sup.need)}で見込み35%。高いほど有利）。政治の力と、落ちた回数（次は有利に）も効きます。</p>` : '';
  const yak = G.rank < 8 && !(G.org === 'sub' && G.rank >= 6) && shAge() >= SH_YAKUTEI - 6 ? `<p class="small ${shAge() >= SH_YAKUTEI - 2 ? 'neg' : 'muted'}" style="margin:8px 0 0">役職定年まで、あと${SH_YAKUTEI - shAge()}年。${SH_YAKUTEI}歳までに役員になれないと、そこから上には上がれません。</p>` : '';
  const cold = (G.flags.cold || 0) > G.m ? '<p class="small neg" style="margin:8px 0 0">社長の交代で負けた側の派閥にいたため、しばらく昇格に要るポイントが2割増えています。</p>' : '';
  return `<ul class="sh-checks">${rows.join('')}</ul>${contest}${yak}${cold}<p class="small muted" style="margin:8px 0 0">${N.sup ? '' : '条件がそろうと、次の半期の評価のあとに昇格します。'}${I.fast ? '' : '評判が60以上で、ポイントが必要な数の1.3倍たまると、年数が1年短くなります（抜擢）。'}</p>`;
}
function shIdCard() {
  const O = SH_ORIGIN[G.origin];
  return `<div class="sh-id"><div class="sh-id-top"><span>${esc(shCoName())}</span><span>社員証</span></div>
    <div class="sh-id-main">${shMyFace(G.fatigue >= 75 ? 'worry' : G.rep >= 70 ? 'happy' : 'smile', 'lg')}<div><div class="sh-id-name">${esc(G.name)}</div><div class="sh-id-title">${esc(shTitle())}</div>
    <div class="small muted">${shAge()}歳・${esc(O.n)}${G.custom ? '（カスタム）' : ''}・入社${Math.floor(G.m / 12) + 1}年目</div>${G.org === 'sub' ? `<div class="small muted">${shOrgNote()}</div>` : ''}</div></div>
    <div class="sh-track" role="img" aria-label="${esc(`職位は12段のうち${G.rank + 1}段目`)}">${SH_RANK.map((R, r) => `<i class="${r < G.rank ? 'done' : r === G.rank ? 'now' : ''}${R.top ? ' top' : ''}" data-tip="${esc(shRankName(r))}"></i>`).join('')}</div>
    <div class="sh-track-cap small muted"><span>担当</span><span>課長</span><span>部長</span><span>役員</span><span>社長</span></div></div>`;
}
SH_SCREENS.s_desk = () => {
  const ex = shExpect(), fc = shForecast(ex), adv = shAdvice();
  const ev = G.pend ? shEvent(G.pend.id) : null;
  const banner = G.over ? `<div class="callout ok sh-banner"><div><b>${G.over.kind === 'president' ? '社長に就任しました' : `${G.over.age}歳で定年を迎えました`}</b><div class="small">${esc(shResult().title)}。</div></div>${btn('結果を見る', 'shEndOpen', {}, 'primary')}</div>`
    : ev ? `<div class="callout sh-banner"><div><b>出来事：${esc(ev.t)}</b><div class="small">どう動くかを決めると、この四半期を進められます。</div></div>${btn('対応を決める', 'shEvOpen', {}, 'primary')}</div>` : '';
  const half = calMonth(G.m) === 4 || calMonth(G.m) === 10 ? '半期の前半' : '半期の後半（この四半期のあとに評価）';
  const plan = panel('今期の動き方', `<p class="small muted" style="margin:0 0 10px">四半期（3か月）の時間を、3つに分けて使います。同じものを重ねても構いません（仕事は、2つ目・3つ目になるほど効きが小さくなります）。</p>
    <div class="sh-slots">${[0, 1, 2].map(shSlotRow).join('')}</div>
    <h3 class="sh-h3">今期の成果の見込み<span class="small muted">運で±7ほど動きます（薄い帯）</span></h3>
    ${shGauge(ex.total, ex.line, { luck: true })}
    <details class="sh-det"><summary>見込みの中身</summary>${shPartsList(ex.parts)}<p class="small muted" style="margin:6px 0 0">${G.rank >= 3 ? '管理職の成果は、自分の力（45%）とチーム（55%：チームの力と、統率・育成・人望）で決まります。' : `${SH_DEPT[G.dept].n}部門では、${Object.entries(SH_DEPT[G.dept].w).sort((a, b) => b[1] - a[1]).map(([k]) => SH_AB[k].n).join('・')}の力が成果に効きます。`}</p></details>
    <div class="sh-fore"><span>半期の評価の見込み</span>${shGradeChip(fc.over > 0 ? 'S+' : fc.g)}<span class="small muted">${fc.over > 0 ? `突き抜けた成果。昇格ポイント${shF1(fc.pts)}の見込み` : SH_GRADE[fc.g][1]}（${half}）</span></div>
    <div class="row" style="margin-top:12px">${btn(G.over ? '結果を見る' : G.pend ? '出来事に対応する' : 'この四半期を進める', 'advance', {}, 'primary')}<label class="small muted sh-every"><input type="checkbox" data-ch="setting" data-key="sEvery"${UI.settings.sEvery ? ' checked' : ''}> 評価のない四半期も、結果をくわしく見る</label></div>`, { aside: shQLabel() });
  const promo = panel(shPromoInfo().top ? 'この先' : `次の職位：${esc(shRankName(shPromoInfo().next))}`, shPromoHtml());
  const fatN = shFatNext();
  const fat = `<div class="sh-fat"><div class="row between"><span>疲れ</span><b class="num ${G.fatigue >= 70 ? 'neg' : ''}">${Math.round(G.fatigue)}<span class="small ${fatN >= 92 ? 'neg' : 'muted'}">　→ 次の四半期 ${Math.round(fatN)}</span></b></div>${shMeter(G.fatigue, G.fatigue >= 80 ? 'bad' : G.fatigue >= 55 ? 'warn' : '', `疲れ ${Math.round(G.fatigue)}／100`)}<div class="small muted">55を超えると成果が落ち、92を超えると倒れます。体力が高いほど、たまりにくい。</div></div>`;
  const recent = G.hist.slice(-6).reverse();
  const side = `${shIdCard()}${shSayBy(G.boss.name, `上司・${SH_BOSS_TYPE[G.boss.type].n}`, shBossAge(), adv.t, adv.mood, 'sm')}
    ${panel('体調', fat)}
    ${panel('最近の出来事', `<ul class="newslist">${recent.map(h => `<li class="${h.k === 'bad' ? 'bad' : h.k === 'promo' || h.k === 'ach' ? 'good' : ''}"><span class="when">${ymShort(h.m)}</span><span class="what">${esc(h.t)}</span></li>`).join('')}</ul>`, { flush: true })}`;
  return `<h1 class="h1">デスク</h1><p class="lead">${G.rank >= 8 ? esc(shRankName()) : `${esc(SH_DEPT[G.dept].n)}部門の${esc(shRankName())}`}として、今期の時間の使い方を決めます。成果は半期ごとに評価され、昇格ポイントになります。</p>
    ${banner}<div class="grid g-side sh-desk"><div class="stack">${plan}${promo}</div><div class="stack">${side}</div></div>`;
};

/* ---------- 能力 ---------- */
SH_SCREENS.s_abil = () => {
  const W = G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w;
  // この先の職位で要る能力（いちばん近いもの）
  const need = {};
  for (let r = G.rank + 1; r < SH_RANK.length; r++) for (const [k, v] of Object.entries(SH_RANK[r].req || {})) if (!need[k]) need[k] = { v, r };
  const row = ([k, A]) => {
    const v = G.ab[k], v0 = (G.ab0 || G.ab)[k], d = v - v0, cap = shCap(k);
    const n = need[k];
    return `<li class="sh-ab${W[k] ? ' key' : ''}"><div class="sh-ab-n"><b>${A.n}</b>${W[k] ? `<span class="tag solid" data-tip="いまの仕事の成果に、この割合で効きます">成果に${Math.round(W[k] * 100)}%</span>` : ''}${cap > 99 ? `<span class="tag brass" data-tip="壁の出来事を越えて解放した上限">上限${cap}</span>` : ''}${n ? `<span class="tag ${v >= n.v ? 'ok' : 'warn'}" data-tip="この職位に上がるのに要る値">${esc(shRankName(n.r))}に${n.v}</span>` : ''}</div>
      <div class="sh-ab-bar" role="img" aria-label="${esc(`${A.n} ${Math.floor(v)}（入社のとき ${Math.floor(v0)}）`)}"><i style="width:${Math.min(100, v)}%"${v > 99 ? ' class="over"' : ''}></i><u style="left:${Math.min(100, v0)}%" data-tip="入社のとき ${Math.floor(v0)}"></u>${n ? `<s style="left:${n.v}%"></s>` : ''}</div>
      <div class="sh-ab-v num">${Math.floor(v)}<span class="small ${d >= 0.5 ? 'pos' : 'muted'}">${d >= 0.5 ? `+${Math.floor(d)}` : ''}</span></div>
      <div class="sh-ab-d small muted">${esc(A.d)}</div></li>`;
  };
  const groups = Object.entries(SH_AB_G).map(([g, gn]) => panel(gn, `<ul class="sh-abs">${Object.entries(SH_AB).filter(([, A]) => A.g === g).map(row).join('')}</ul>`)).join('');
  const avg = sum(Object.values(G.ab), x => x) / 12;
  return `<h1 class="h1">能力</h1><p class="lead">12の能力が、仕事の成果・出来事の成り行き・社内政治・取引先との関係を決めます。能力は、仕事と自己研鑽、出来事の経験で少しずつ伸びます（高くなるほど伸びにくい）。</p>
    <div class="row" style="margin:-4px 0 12px">${btn('能力と特殊能力を編集する', 'tkEdOpen', {}, 'sm')}<span class="small muted">いつでも、1〜120のあいだで書き換えられます（カスタム）</span></div>
    <div class="kb-sum sh-sum">${[['能力の平均', fmtNum(avg, 0)], ['いちばん高い', (() => { const k = Object.keys(G.ab).sort((a, b) => G.ab[b] - G.ab[a])[0]; return `${SH_AB[k].n} ${Math.floor(G.ab[k])}`; })()], ['いまの部門', `${SH_DEPT[G.dept].n}`], ['経験した部門', `${G.depts.length}`], ['入社からの伸び', `+${fmtNum(sum(Object.keys(G.ab), k => G.ab[k] - (G.ab0 || G.ab)[k]), 0)}`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    <div class="stack">${groups}${panel('特殊能力', tkOwnHtml(shTk(), G.ab), { aside: btn('能力と特殊能力を編集', 'tkEdOpen', {}, 'sm ghost') })}</div>
    <p class="note">${G.rank >= 8 ? '役員の成果には、統率・胆力・企画・政治・分析が効きます。' : `${SH_DEPT[G.dept].n}部門の成果に効く能力に、濃い色の印がついています。異動すると、効く能力が変わります。`}出来事では、選択肢ごとに決まった能力で判定します（選ぶ前に、うまくいく見込みが分かります）。細い線は入社のときの値、赤い線はこの先の職位に要る値です。</p>`;
};

/* ---------- 人と社内政治 ---------- */
SH_SCREENS.s_rel = () => {
  const B = G.boss, BT = SH_BOSS_TYPE[B.type];
  const meterRow = (k, v, d) => `<li><div class="row between"><span>${k}</span><b class="num">${Math.round(v)}</b></div>${shMeter(v, v < 35 ? 'bad' : v < 50 ? 'warn' : '', `${k} ${Math.round(v)}／100`)}<div class="small muted">${d}</div></li>`;
  const boss = `<div class="kb-head">${shFaceOf(B.name, shBossAge(), B.rel >= 60 ? 'smile' : B.rel < 35 ? 'worry' : 'neutral', 'lg')}<div><div><b style="font-size:16px">${esc(B.name)}</b>　<span class="tag">${BT.n}</span>${B.fac ? ` <span class="tag ${G.fac.mine ? (B.fac === G.fac.mine ? 'ok' : 'bad') : ''}">${esc(G.fac[B.fac].n)}</span>` : ''}</div><div class="small muted" style="margin-top:4px">${esc(BT.d)}</div></div></div>
    <ul class="sh-meters">${meterRow('上司との関係', B.rel, 'よいほど今期の成果に上乗せされ、出来事で助けになります。昇格すると、上司は替わります。')}</ul>`;
  const rivals = `<ul class="kb-cands">${G.rivals.map(r => `<li>${shFaceOf(r.name, shAge() + 1, r.ally ? 'smile' : 'neutral', 'sm')}<div style="flex:1;min-width:0"><b>${esc(r.name)}</b> <span class="small muted">${esc(SH_RANK[Math.min(11, r.rank)].n)}</span><div class="small muted">${r.rank > G.rank ? `あなたより${r.rank - G.rank}つ上` : r.rank < G.rank ? `あなたより${G.rank - r.rank}つ下` : '同じ職位'}</div></div>${r.ally ? '<span class="tag ok">味方</span>' : '<span class="tag">ライバル</span>'}</li>`).join('')}</ul>
    <p class="small muted" style="margin:8px 0 0">同じ年ごろの3人。席を争う選考や社長の交代で、相手になります。出来事で味方につけることもできます。</p>`;
  const rel = `<ul class="sh-meters">
    ${meterRow('評判', G.rep, '評価と出来事で動き、少しずつ真ん中（50）に戻ります。推薦と社長の交代に効きます。')}
    ${meterRow('同僚との関係', G.rel.peers, '出来事で助けになります。')}
    ${meterRow('取引先との関係', G.rel.cli, G.dept === 'sales' ? '営業部門では、成果に大きく効きます。顔を出さないと少しずつ遠のきます。' : '50を超えると、成果に少し上乗せされます。')}
    ${G.rank >= 3 ? meterRow('チームの力', G.team, '管理職の成果の半分以上を決めます。部下の面倒を見ると上がり、放っておくと少しずつ下がります。') : ''}
    ${meterRow(G.org === 'sub' ? '親会社の役員の覚え' : '役員の覚え', G.rel.top, '社内の付き合い・派閥の集まり・出来事で上がり、手入れをしないと薄れます。')}
    ${G.rank >= 8 ? meterRow('社外取締役の信頼', G.rel.out, '役員になると、推薦に効きます。') : ''}
  </ul>`;
  const fA = G.fac.A, fB = G.fac.B, mine = G.fac.mine;
  const fac = `<div class="sh-fac" role="img" aria-label="${esc(`${fA.n} ${Math.round(fA.pow)}、${fB.n} ${Math.round(fB.pow)}`)}"><span class="a${mine === 'A' ? ' mine' : ''}" style="width:${fA.pow}%">${esc(fA.n)} ${Math.round(fA.pow)}</span><span class="b${mine === 'B' ? ' mine' : ''}" style="width:${fB.pow}%">${esc(fB.n)} ${Math.round(fB.pow)}</span></div>
    ${kv([[esc(fA.n), `${esc(fA.head)}専務・${esc(fA.line)}`], [esc(fB.n), `${esc(fB.head)}常務・${esc(fB.line)}`], ['あなた', mine ? `<b>${esc(G.fac[mine].n)}</b>（派閥の中での立場 ${Math.round(G.fac.loy)}）` : 'どちらにも入っていない'], ['いまの社長', `${esc(G.pres.name)}（${esc(G.fac[G.pres.fac].n)}の出身）・交代までおよそ${Math.max(1, Math.ceil(shPresLeft()))}年`]])}
    <p class="small muted" style="margin:8px 0 0">${mine ? '派閥に入っていると、推薦が強くなります。ただし、社長の交代で自分の派閥が負けると、役員の覚えが下がり、3年のあいだ昇格に要るポイントが2割増えます。' : '係長になると、派閥から誘いが来ることがあります。入ると推薦が強くなりますが、社長の交代で負けた側にいると冷や飯を食います。'}</p>`;
  const sp = shSupportParts();
  const sup = `<ul class="sh-parts">${sp.map(([k, v]) => `<li><span>${esc(k)}</span><b class="num">${shF1(v)}</b></li>`).join('')}<li class="total"><span>推薦の強さ</span><b class="num">${shF1(sum(sp, x => x[1]))}</b></li></ul>
    <p class="small muted" style="margin:8px 0 0">事業部長から上の、席を争う選考と、社長の交代で効きます。${G.rank >= 8 ? '' : '役員になると、社外取締役の信頼も加わります。'}</p>`;
  return `<h1 class="h1">人と社内政治</h1><p class="lead">上に行くほど、成果だけでは決まりません。上司、同期のライバル、役員、派閥。だれと、どうつながっているかを見ます。</p>
    <div class="grid g2 sh-rel"><div class="stack">${panel('上司', boss)}${panel('関係と評判', rel)}</div><div class="stack">${panel('同期のライバル', rivals)}${panel('派閥', fac)}${panel('推薦の強さ', sup)}</div></div>`;
};

/* ---------- 会社と出世の道 ---------- */
SH_SCREENS.s_co = () => {
  const C = G.co, O = SH_ORIGIN[G.origin], I = shPromoInfo();
  const perf = C.perf;
  const spark = (() => {
    const h = C.perfHist.slice(-24);
    if (h.length < 2) return '<span class="small muted">まだ記録がありません</span>';
    const w = 220, hh = 44, x = i => i / (h.length - 1) * w, y = v => hh / 2 - v / 100 * (hh / 2 - 3);
    return `<svg viewBox="0 0 ${w} ${hh}" class="sh-spark" role="img" aria-label="会社の業績の動き（この6年）"><line x1="0" y1="${hh / 2}" x2="${w}" y2="${hh / 2}" stroke="var(--axis)" stroke-dasharray="3 3"/><polyline fill="none" stroke="var(--s2)" stroke-width="2" stroke-linejoin="round" points="${h.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/><circle cx="${x(h.length - 1)}" cy="${y(h[h.length - 1]).toFixed(1)}" r="3" fill="var(--s2)"/></svg>`;
  })();
  const co = `${kv([['会社', `<b>${esc(shCoName())}</b>${G.org === 'sub' ? `（${esc(C.name)}のグループ会社）` : ''}`], ['業種', esc(SH_IND[C.ind].n)], ...(C.types && C.types.length ? [['事業', esc(C.types.slice(0, 4).join('・') + (C.types.length > 4 ? `ほか${C.types.length - 4}` : ''))]] : []), ...(C.kc && C.kc.custom && C.kc.custom.form === 'hd' ? [['会社の形', '持株会社（ホールディングス）']] : []), ...(C.kc && (C.kc.startGroup || []).length ? [['グループの会社', `${C.kc.startGroup.length}社`]] : []), ['規模', esc(SH_SIZE[C.size].n)], ['売上', `${fmtNum(C.sales, 0)}億円<span class="small muted">（グループ全体）</span>`], ['業績', `<span class="${perf < -30 ? 'neg' : perf > 30 ? 'pos' : ''}">${perf > 40 ? '絶好調' : perf > 15 ? '好調' : perf > -15 ? 'ふつう' : perf > -40 ? '不振' : '深刻な不振'}</span>`], ['社長', `${esc(G.pres.name)}`]])}
    <div style="margin-top:10px">${spark}</div><p class="small muted" style="margin:4px 0 0">事業部長から上になると、あなたの成果が会社の業績を動かします。</p>`;
  // 出世の階段（上が社長）
  const rung = r => {
    const R = SH_RANK[r], at = (G.rankAt || {})[r];
    const cls = r === G.rank ? 'now' : r < G.rank || at !== undefined ? 'done' : '';
    const subCap = G.org === 'sub' && r > 7;
    const need = r === 0 ? '入社' : [`ポイント ${fmtNum(Math.round(R.pts * (r <= 5 ? O.slow : 1) * SH_SIZE[C.size].post * 10) / 10, 1)}`, `${R.yrs}年`, ...Object.entries(R.req || {}).map(([k, v]) => `${SH_AB[k].n}${v}`), R.sup ? '選考' : ''].filter(Boolean).join('・');
    const rv = G.rivals.filter(x => Math.min(11, x.rank) === r).map(x => x.name.split(' ')[0]);
    return `<li style="--i:${r}" class="${cls}${R.top ? ' top' : ''}${subCap ? ' far' : ''}"><span class="sh-rung-n">${esc(G.org === 'sub' && SH_RANK_SUB[r] && r <= 7 ? SH_RANK_SUB[r] : R.n)}</span><span class="sh-rung-need small">${r === 11 ? '社長の交代のときに、候補から選ばれる' : need}</span><span class="sh-rung-at small">${r === G.rank ? `<b>いまここ</b>` : at !== undefined ? `${shAge(at)}歳` : ''}${rv.length ? `<span class="muted">${rv.map(esc).join('・')}</span>` : ''}</span></li>`;
  };
  const ladder = `<ol class="sh-ladder" reversed>${SH_RANK.map((R, r) => r).reverse().map(rung).join('')}</ol>
    <p class="small muted" style="margin:10px 0 0">右の数字は、その職位に上がるのに要るもの（昇格ポイント・一つ下の職位での年数・能力）。「選考」のある職位は、年に一度の席の取り合いです。名字は、同期のライバルのいまの職位。${O.slow !== 1 ? `${O.n}は、部長までの昇格に要るポイントが${O.slow > 1 ? `${Math.round((O.slow - 1) * 100)}%多く` : `${Math.round((1 - O.slow) * 100)}%少なく`}なります。` : ''}${G.org === 'sub' ? 'グループ会社では、子会社の社長がいちばん上。親会社へは、出向の公募（部長まで）か、子会社の社長としての実績で移ります。' : ''}</p>`;
  const rules = `<ul class="sh-rules"><li><b>評価</b>　半期ごと（9月末・3月末）。成果が期待の線をどれだけ超えたかで、S〜D。Sは5、Aは3.5、Bは2、Cは0.5、Dは−1の昇格ポイント。</li><li><b>役職定年</b>　${SH_YAKUTEI}歳までに役員（取締役）になれないと、そこから上には上がれません。</li><li><b>定年</b>　役員でなければ60歳、役員は65歳。</li><li><b>社長の交代</b>　およそ6年ごと。常務・専務（実績の多い取締役も）が候補になります。</li></ul>`;
  return `<h1 class="h1">会社と出世の道</h1><p class="lead">担当から社長まで、12の段。いまの位置と、次の段に上がるのに要るものを見ます。</p>
    <div class="grid g-side"><div class="stack">${panel('出世の階段', ladder, { aside: I.top ? '' : `次は${esc(shRankName(I.next))}` })}</div><div class="stack">${panel('会社', co)}${panel('決まりごと', rules)}</div></div>`;
};

/* ---------- 経歴 ---------- */
SH_SCREENS.s_hist = () => {
  const ev = G.evals;
  const cnt = g => ev.filter(e => e.g === g).length;
  const kpis = [['勤続', `${Math.floor(G.m / 12)}年${G.m % 12 ? `${G.m % 12}か月` : ''}`], ['評価 S・A', `${cnt('S')}・${cnt('A')}回`], ['実績', `${G.ach.length}件`], ['経験した部門', G.depts.map(d => SH_DEPT[d].n).join('・')], ['これまでの年収の合計', shMan(G.earned || 0)]];
  // 評価の記録（職位ごとにまとめる）
  const byRank = [];
  for (const e of ev) { const last = byRank[byRank.length - 1]; if (last && last.rank === e.rank) last.list.push(e); else byRank.push({ rank: e.rank, list: [e] }); }
  const evals = ev.length ? `<div class="sh-evals">${byRank.map(b => `<div class="sh-evrow"><span class="small muted">${esc(SH_RANK[b.rank].n)}</span><span class="sh-evchips">${b.list.map(e => `<span class="sh-grade sm ${SH_GRADE_CLS[e.p > 5 ? 'S+' : e.g]}" data-tip="${esc(`${ymLabel(e.m)}までの半期：${e.g}（${SH_GRADE[e.g][1]}）${e.p !== undefined ? `・昇格ポイント${shF1(e.p)}` : ''}`)}">${e.p > 5 ? 'S+' : e.g}</span>`).join('')}</span></div>`).join('')}</div>` : '<div class="empty sm">初めの評価は、9月の終わりです</div>';
  const ach = G.ach.length ? `<ul class="sh-ach">${G.ach.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : '<div class="empty sm">まだありません。大きな仕事の出来事を成功させると、実績になります</div>';
  const F = UI.sHist;
  const flt = h => F === 'all' || (F === 'promo' ? h.k === 'promo' || h.k === 'start' || h.k === 'move' || h.k === 'end' : F === 'ach' ? h.k === 'ach' : h.k === 'ev' || h.k === 'bad' || h.k === 'fac');
  const items = G.hist.filter(flt);
  const years = [];
  for (const h of items) { const y = START_YEAR + Math.floor(h.m / 12); const last = years[years.length - 1]; if (last && last.y === y) last.list.push(h); else years.push({ y, age: shAge(h.m), list: [h] }); } // 年度（4月〜3月）ごと
  const tl = years.length ? `<ol class="sh-tl">${years.slice().reverse().map(Y => `<li><div class="sh-tl-y"><b>${Y.y}年度</b><span class="small muted">${Y.age}歳</span></div><ul>${Y.list.map(h => `<li class="k-${h.k}">${esc(h.t)}</li>`).join('')}</ul></li>`).join('')}</ol>` : '<div class="empty sm">当てはまる出来事はありません</div>';
  const seg = `<div class="seg sm" role="radiogroup" aria-label="出来事を絞る">${[['all', 'すべて'], ['promo', '昇格・異動'], ['ev', '出来事'], ['ach', '実績']].map(([k, l]) => `<button type="button" data-act="shHistF" data-v="${k}" aria-pressed="${F === k}">${l}</button>`).join('')}</div>`;
  return `<h1 class="h1">経歴</h1><p class="lead">${esc(G.name)}の、入社からいままで。</p>
    <div class="kb-sum sh-sum">${kpis.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    <div class="grid g2"><div class="stack">${panel('年表', tl, { aside: seg })}</div><div class="stack">${panel('評価の記録', evals, { aside: '古い順' })}${panel('実績', ach)}</div></div>`;
};

Object.assign(ACTIONS, {
  shSlot: d => { if (G.over) return; G.slots[+d.i] = d.v === 'study' ? `study:${(String(G.slots[+d.i]).split(':')[1]) || UI.sStudy || Object.keys(G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w)[0]}` : d.v; render(); },
  shHistF: d => { UI.sHist = d.v; render(); },
  shEvOpen: () => { if (G.pend) showModal('sEvent'); },
  shEndOpen: () => showModal('sEnd'),
});
Object.assign(CHANGES, {
  shStudySel: el => { if (G.over) return; UI.sStudy = el.value; G.slots[+el.dataset.i] = `study:${el.value}`; render(); },
});
