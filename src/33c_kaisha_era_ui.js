'use strict';
/* =========================================================
 *  33c_kaisha_era_ui.js : 時代の流れの画面（会社経営モード。エンジンは 20e_ks_era.js）
 *   いまの年、実用化された先進事業（新しい順・分野で絞る・その場で始められる）、これから実用化される事業、
 *   衰えていく業種と、自分の事業への影響。業種を選ぶ一覧と「くわしく」にも、先進・衰退の印と説明を出す
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_nbd') + 1, 0, ['k_era', '時代の流れ']);
{ const g = KS_TAB_GROUPS.find(x => x[0] === '成長と学び'); if (g && !g[1].includes('k_era')) g[1].splice(g[1].indexOf('k_nbd') + 1, 0, 'k_era'); }
Object.assign(UI, { kEraF: '', kEraN: 10, kEraOpen: '', kEraFadeAll: false, kEraSoonN: 8 });

const ksEraPct = f => `${Math.round(f * 100)}%`;
const KS_ERA_FORM_N = { op: '本業', make: '製造', parts: '部品・素材', maint: '保守', build: '建設', sell: '販売', trade: '専門商社', rent: 'レンタル', recycle: '廃止・再生', equip: '装置', clinic: 'クリニック', rest: '飲食', exp: '体験', apps: 'アプリ', rd: '研究の受託', school: '養成', consult: 'コンサル', data: 'クラウド', insure: '保険', fuel: '燃料', also: '関連' };
/* 実用化から y 年たったときの需要の倍率（後の技術の置き換えは入れない） */
function ksEraGrowAt(S, y) { const imp = S.era.imp || 1; return 0.8 + (KS_ERA_PEAK[imp] - 0.8) * (1 - Math.exp(-y / KS_ERA_TAU[imp])); }
/* 技術の実用化の月（本業の事業が始められる月） */
function ksEraTechM(t) {
  let m = t.opType ? ksEraBornM(t.opType) : Infinity;
  if (ksEraEarlyMap()) for (const S of t.types) if (ksEraEarly(S)) m = Math.min(m, ksEraBornM(S)); // 先取りした事業があれば、その月から
  return m;
}
/* この技術が置き換えていくもの（業種のまとまりと、前の技術） */
function ksEraRepOf(t) {
  const out = [];
  const D = KS_ERA_FADE_BY['rep_' + t.id];
  if (D) out.push(D.n);
  for (const o of Object.values(KS_ERA_TECHS)) if (o.sup && o.sup.tech === t.id) out.push(o.n);
  return out;
}
const ksEraTechName = id => (KS_ERA_TECHS[id] ? KS_ERA_TECHS[id].n : '');
/* 業種の一覧の印 */
function ksEraTagHtml(S) {
  const I = ksEraInfo(S);
  if (I.kind === 'adv') {
    if (!I.born) return '';
    if (I.st === 'gone') return tag('後の技術に置き換わった', 'bad');
    if (I.st === 'fading') return tag(`置き換わり中・需要${ksEraPct(ksEraFadeF(I.D, G.m))}`, 'warn');
    return tag(ksEraEarly(S) ? '先進・先取り' : `先進・${ymOf(I.bornM).y}年〜`, 'info');
  }
  if (I.kind === 'fade') return I.st === 'fading' ? tag(`衰退期・需要${ksEraPct(I.f)}`, 'warn') : I.st === 'gone' ? tag('役目を終えつつある', 'bad') : I.st === 'pre' && I.D.y0 - (ksEraLive() ? ymOf(G.m).y : START_YEAR) <= 10 ? tag('これから衰える見込み', '') : '';
  return '';
}
/* 先進事業の見出し（技術と分野） */
function ksEraHead(S) {
  const t = ksEraTechOf(S), F = KS_ERA_FIELDS[S.era.f];
  return t ? `先進事業「${esc(t.n)}」（${esc(F.n)}・${KS_ERA_IMP_TXT[t.imp]}）` : `先進事業（${esc(F.n)}）`;
}
/* 置き換えの説明（この技術が置き換えるもの・後の技術に置き換えられること） */
function ksEraRepTxt(S, m) {
  const t = ksEraTechOf(S);
  let h = '';
  if (t) { const r = ksEraRepOf(t); if (r.length) h += `この技術が広がると、${esc(r.slice(0, 3).join('・'))}${r.length > 3 ? 'など' : ''}が置き換わっていきます。`; }
  const D = S.era.sup;
  if (D) {
    const by = esc(ksEraTechName(D.tech));
    const { m0, m1 } = ksEraFadeM(D);
    if (m === undefined || m < m0) h += `${D.y0}年ごろからは、後の技術「${by}」に置き換わっていく見込みです（${D.y1}年ごろには新しく始める会社がなくなる見込み）。`;
    else if (m < m1) h += `後の技術「${by}」に置き換わり始めています。${D.y1}年ごろには新しく始める会社がなくなる見込みです。`;
    else h += `後の技術「${by}」に置き換わり、新しく始める会社はもうありません。`;
  }
  return h;
}
/* 「くわしく」と新しい事業の画面に出す説明 */
function ksEraNoteHtml(S, ctx) {
  // 開始の画面（就任の時点の姿。前の会社の時計は使わない）
  if (ctx === 'st' || ctx === 'sg') {
    if (S.era) {
      const peak = KS_ERA_PEAK[S.era.imp || 1];
      return UI.start && UI.start.adv
        ? `<div class="callout ke-note adv"><b>${ksEraHead(S)}</b>：ふつうなら${S.era.y}年ごろに実用化される事業です。この業種で始めると、あなたの会社が世の中に先がけて4年前から手がけてきた形になり、市場はこれから育ちます（需要は標準の約${ksEraPct(ksEraGrowAt(S, 4))}から、やがて${ksEraPct(peak)}近くへ）。${ksEraRepTxt(S)}</div>`
        : `<div class="callout ke-note adv"><b>${ksEraHead(S)}</b>：まだ実用化されていません（${S.era.y}年ごろの見込み）。カスタムスタートの「先進事業でも始める」を入れると、時代を先取りしてこの事業から始められます。</div>`;
    }
    if (S.fade) return `<div class="callout ke-note fade"><b>これから衰える見込みの業種（${esc(S.fade.n)}）</b>：${esc(S.fade.why)}。${S.fade.y0}年ごろから需要が減り始め、${S.fade.y1}年ごろには新しく始める会社がなくなる見込みです。</div>`;
    return '';
  }
  const I = ksEraInfo(S);
  if (I.kind === 'adv') {
    const peak = KS_ERA_PEAK[I.imp];
    const rep = ksEraRepTxt(S, ksEraLive() ? G.m : undefined);
    if (!I.born) return `<div class="callout ke-note adv"><b>${ksEraHead(S)}</b>：まだ実用化されていません。${S.era.y}年ごろに始められるようになる見込みです。${rep}</div>`;
    if (I.st === 'gone' || I.st === 'fading') return `<div class="callout ke-note fade"><b>${ksEraHead(S)}・置き換わりの時期</b>：${esc(I.D.why)}。需要はいま${ksEraPct(I.f)}（標準＝100%）。${rep}</div>`;
    if (ksEraEarly(S)) return `<div class="callout ke-note adv"><b>${ksEraHead(S)}・先取り</b>：あなたの会社が世の中に先がけて手がけてきた事業です（ふつうなら${S.era.y}年ごろに実用化）。需要はいま標準の${ksEraPct(I.f)}で、これからも${ksEraPct(peak)}近くまで育つ見込みです。${rep}</div>`;
    return `<div class="callout ke-note adv"><b>${ksEraHead(S)}</b>：${ymLabel(I.bornM)}に実用化。生まれたばかりの市場はまだ小さく、需要はいま標準の${ksEraPct(I.f)}。10年で${ksEraPct(ksEraGrowAt(S, 10))}ほど、やがて${ksEraPct(peak)}近くまで育つ見込みです。早く始めるほど、育つ市場の伸びを取り込めます。${rep}</div>`;
  }
  if (I.kind === 'fade') {
    const D = I.D;
    if (I.st === 'pre') return `<div class="callout ke-note fade"><b>これから衰える見込みの業種（${esc(D.n)}）</b>：${esc(D.why)}。${D.y0}年ごろから需要が減り始め、${D.y1}年ごろには新しく始める会社がなくなる見込みです。</div>`;
    if (I.st === 'fading') return `<div class="callout ke-note fade"><b>衰退期の業種（${esc(D.n)}）</b>：${esc(D.why)}。需要はいま以前の${ksEraPct(I.f)}。${D.y1}年ごろには${ksEraPct(D.fl)}ほどまで減り、新しく始める会社がなくなる見込みです。</div>`;
    return `<div class="callout ke-note fade"><b>役目を終えつつある業種（${esc(D.n)}）</b>：新しく始める会社は、もうありません。続けている会社の需要は、以前の${ksEraPct(I.f)}ほどです。</div>`;
  }
  return '';
}
const ksTypeInfoHtmlEra0 = ksTypeInfoHtml;
ksTypeInfoHtml = (S, o = {}) => ksEraNoteHtml(S, o.ctx) + ksTypeInfoHtmlEra0(S, o);
const ksTbRowEra0 = ksTbRow;
ksTbRow = (ctx, S, lv) => {
  const h = ksTbRowEra0(ctx, S, lv);
  if (!S.era && !S.fade) return h;
  // 開始の画面は、就任の時点（2027年1月）の姿で印をつける
  const t = (ctx === 'st' || ctx === 'sg') ? (S.era ? tag(`先進・ふつうは${S.era.y}年ごろ`, 'info') : S.fade ? tag('これから衰える見込み', '') : '') : ksEraTagHtml(S);
  return t ? h.replace('</b>', `</b> ${t}`) : h;
};

/* 自分の事業への影響。r：時代の流れで減った割合（置き換え・衰え。1＝減っていない） */
function ksEraMine() {
  return ksActiveUnits().map(u => {
    const S = ksS(u), I = ksEraInfo(S);
    const r = I.kind === 'fade' ? I.f : I.kind === 'adv' && I.D ? ksEraFadeF(I.D, G.m) : 1;
    return { u, S, I, r };
  }).filter(x => x.I.kind && !(x.I.kind === 'fade' && x.I.st === 'pre' && x.I.D.y0 - ymOf(G.m).y > 10));
}
const ksEraDown = x => (x.I.kind === 'fade' && x.I.st !== 'pre') || (x.I.kind === 'adv' && (x.I.st === 'fading' || x.I.st === 'gone'));
/* 衰えのまとまり（もとからの衰える業種・置き換えられる業種・置き換えられる先進技術） */
function ksEraFadeAll() { return KS_ERA_FADE.concat(Object.values(KS_ERA_TECHS).filter(t => t.sup).map(t => t.sup)); }
function ksEraFadeTypesOf(D) { return D.of ? KS_ERA_TECHS[D.of].types : D.names.map(n => KS_TYPES[n]).filter(Boolean); }
function ksEraHasD(S, D) { return !!S && (S.era ? S.era.sup === D : !!(S.fades && S.fades.includes(D))); }

KS_SCREENS.k_era = () => {
  if (G.isSub) return '<h1 class="h1">時代の流れ</h1><div class="empty">時代の流れは、親会社の画面で見られます。</div>';
  const E = ksEraEnsure();
  if (E) E.seen = G.m;
  const y = ymOf(G.m).y;
  const C = ksEraCounts();
  const techs = Object.values(KS_ERA_TECHS);
  const bornT = techs.filter(t => ksEraTechM(t) <= G.m).sort((a, b) => ksEraTechM(b) - ksEraTechM(a));
  const nextT = techs.filter(t => ksEraTechM(t) > G.m).sort((a, b) => ksEraTechM(a) - ksEraTechM(b));
  const F = UI.kEraF;
  const have = new Set(ksActiveUnits().map(u => u.type));
  // 自分の事業
  const mine = ksEraMine();
  const mineRows = mine.map(({ u, S, I }) => {
    const f5 = ksEraTypeF(S, G.m + 60);
    const st = I.kind === 'adv' ? (I.st === 'gone' ? tag('後の技術に置き換わった', 'bad') : I.st === 'fading' ? tag('置き換わり中', 'warn') : tag('先進事業', 'info'))
      : I.st === 'gone' ? tag('役目を終えつつある', 'bad') : I.st === 'fading' ? tag('衰退期', 'warn') : tag('これから衰える', '');
    return `<tr><td><b>${esc(ksUName(u))}</b><div class="small muted">${esc(S.name)}</div></td><td>${st}</td><td class="num">${ksEraPct(I.f ?? 1)}</td><td class="num">${ksEraPct(f5)}</td></tr>`;
  }).join('');
  const minePanel = panel('あなたの事業と時代の流れ', mine.length
    ? `<div class="tbl-wrap"><table class="t compact"><thead><tr><th>事業</th><th>時代の流れ</th><th class="num">需要（いま）</th><th class="num">5年後の見込み</th></tr></thead><tbody>${mineRows}</tbody></table></div><p class="note">需要は、時代の流れだけの倍率です（標準＝100%）。先進事業の市場は、技術の大きさに応じて標準の120%〜260%まで育ちます。衰えていく事業や、後の技術に置き換わっていく事業は、規模を見直すか、新しい事業を育てて切り替えましょう。</p>`
    : '<div class="empty">いまの事業は、時代の流れの影響をまだ受けていません。</div>', { flush: !!mine.length });
  // 実用化された先進技術
  const fseg = `<div class="seg sm" role="radiogroup" aria-label="分野で絞る"><button type="button" data-act="kEraF" data-v="" aria-pressed="${!F}">すべて</button>${Object.entries(KS_ERA_FIELDS).map(([k, x]) => `<button type="button" data-act="kEraF" data-v="${k}" aria-pressed="${F === k}">${esc(x.n)}</button>`).join('')}</div>`;
  const bornShown = bornT.filter(t => !F || t.f === F);
  const bizRow = S => {
    const I = ksEraInfo(S);
    const st = !I.born ? `<span class="small muted">${S.era.y}年ごろ</span>` : have.has(S.name) ? tag('手がけている', 'ok') : ksTypeOpen(S) ? btn('始める', 'kEraStart', { v: S.name }, 'sm primary') : tag('新しく始める会社なし', 'bad');
    return `<li><span class="ke-fm">${esc(KS_ERA_FORM_N[S.era.form] || '')}</span><span class="ke-bn">${esc(S.name)} ${ksEraTagHtml(S)}</span><span class="ke-ba">${btn('くわしく', 'kTbInfo', { ctx: 'nu', v: S.name }, 'sm ghost')}${st}</span></li>`;
  };
  const techRow = t => {
    const op = t.opType;
    const bm = ksEraTechM(t);
    const fS = ksTypeBorn(op) ? op : t.types.find(S => ksTypeBorn(S)) || op;
    const f = ksEraAdvF(fS, G.m);
    const peak = KS_ERA_PEAK[t.imp];
    const fresh = G.m - bm < 12;
    const open = t.types.filter(S => ksTypeOpen(S)).length;
    const rep = ksEraRepOf(t);
    const supI = op.era.sup ? ksEraInfo(op) : null;
    const isOpen = UI.kEraOpen === t.id;
    const sub = isOpen ? `<ul class="plain ke-biz">${t.types.slice().sort((a, b) => ksEraBornM(a) - ksEraBornM(b)).map(bizRow).join('')}</ul>` : '';
    return `<li class="ke-item ke-tech"><span class="indico" aria-hidden="true">${esc(op.icon)}</span><div class="ke-main"><div class="ke-nm"><b>${esc(t.n)}</b>${fresh ? tag('新しい', 'ok') : ''}${tag(KS_ERA_IMP_TXT[t.imp], t.imp >= 3 ? 'brass' : '')}${supI && supI.st === 'fading' ? tag(`「${ksEraTechName(op.era.sup.tech)}」へ置き換わり中`, 'warn') : supI && supI.st === 'gone' ? tag('後の技術に置き換わった', 'bad') : ''}</div>
      <div class="small muted">${esc(KS_ERA_FIELDS[t.f].n)}・${t.types.some(ksEraEarly) ? `あなたの会社が先取り（ふつうなら${t.y}年ごろ）` : `${ymLabel(bm)}に実用化`}・本業は「${esc(op.name)}」・事業${t.types.length}種類（いま始められる${open}）</div>
      <div class="small">${esc(ksTbShort(t.d, 90))}</div>
      ${rep.length ? `<div class="small ke-rep">置き換えていく：${esc(rep.slice(0, 3).join('・'))}${rep.length > 3 ? 'など' : ''}</div>` : ''}
      <div class="ke-grow" title="市場の育ち（標準＝100%。この技術の行き着く先は${ksEraPct(peak)}）"><span>市場の育ち</span><i><b style="width:${Math.round(clamp((f - 0.8) / (peak - 0.8), 0, 1) * 100)}%"></b></i><em>${ksEraPct(f)}／${ksEraPct(peak)}</em></div>${sub}</div>
      <div class="ke-acts">${btn(isOpen ? '閉じる' : '事業を見る', 'kEraOpen', { v: t.id }, 'sm ghost', { 'aria-expanded': isOpen ? 'true' : 'false' })}${have.has(op.name) ? tag('手がけている', 'ok') : ksTypeOpen(op) ? btn('始める', 'kEraStart', { v: op.name }, 'sm primary') : ''}</div></li>`;
  };
  const more = bornShown.length > UI.kEraN ? `<div class="tb-more">${btn(`もっと見る（あと${bornShown.length - UI.kEraN}件）`, 'kEraMore', {}, 'sm')}</div>` : '';
  const advPanel = panel(`実用化された先進技術（${bornT.length}／${techs.length}技術・事業${C.born}／${C.all}種類）`, `<div style="margin-bottom:10px">${fseg}</div>${bornShown.length ? `<ul class="plain ke-list">${bornShown.slice(0, UI.kEraN).map(techRow).join('')}</ul>${more}` : `<div class="empty">${bornT.length ? 'この分野で実用化された技術は、まだありません' : `まだ実用化された先進技術はありません。${nextT.length ? `最初は${ymOf(ksEraTechM(nextT[0])).y}年ごろの見込みです` : ''}`}</div>`}<p class="note">一つの技術から、本業・製造・部品・保守・研究の受託・養成スクール・専門商社など、いくつもの事業が生まれます。研究の受託は、実用化の数年前から始められます。</p>`);
  // これから
  const soon = nextT.slice(0, UI.kEraSoonN);
  const soonRows = soon.map(t => { const rep = ksEraRepOf(t); return `<li><span class="ke-y">${t.y}年ごろ</span><span class="ke-sn">${esc(t.n)} ${tag(KS_ERA_IMP_TXT[t.imp], t.imp >= 3 ? 'brass' : '')}<span class="small muted">（${esc(KS_ERA_FIELDS[t.f].n)}・事業${t.types.length}種類${rep.length ? `・${esc(rep[0])}${rep.length > 1 ? 'など' : ''}を置き換える` : ''}）</span></span></li>`; }).join('');
  const cent = {};
  for (const t of nextT) { const c = Math.floor(t.y / 100) * 100; cent[c] = (cent[c] || 0) + 1; }
  const centTxt = Object.entries(cent).map(([c, n]) => `${c}年代 ${n}`).join('・');
  const soonMore = nextT.length > soon.length ? `<div class="tb-more">${btn(`もっと見る（あと${nextT.length - soon.length}件）`, 'kEraSoonMore', {}, 'sm')}</div>` : '';
  const soonPanel = panel(`これから実用化される技術（${nextT.length}）`, nextT.length ? `<ul class="plain ke-soon">${soonRows}</ul>${soonMore}<p class="small muted">研究と実証が進んでいる技術：${esc(centTxt)}（${ymOf(ksEraTechM(nextT[nextT.length - 1])).y}年ごろまで）。</p>` : '<div class="empty">予定されていた先進技術は、すべて実用化されました。</div>');
  // 衰えていく業種
  const units = ksActiveUnits();
  const fadeAll = ksEraFadeAll().map(D => {
    const { m0, m1 } = ksEraFadeM(D);
    const mineN = units.filter(u => ksEraHasD(ksS(u), D)).length;
    const show = mineN || (G.m >= m0 && G.m < m1) || (m0 > G.m && D.y0 - y <= 15);
    return { D, m0, m1, mineN, show };
  }).sort((a, b) => b.mineN - a.mineN || a.D.y0 - b.D.y0 || a.D.y1 - b.D.y1);
  const fadeShown = UI.kEraFadeAll ? fadeAll : fadeAll.filter(x => x.show);
  const fadeRows = fadeShown.map(({ D, m0, m1, mineN }) => {
    const st = G.m >= m1 ? tag('新しく始める会社なし', 'bad') : G.m >= m0 ? tag('衰退期', 'warn') : tag('これから', '');
    const ts = ksEraFadeTypesOf(D);
    const nm = ts.slice(0, 3).map(S => S.name).join('、') + (ts.length > 3 ? `ほか${ts.length - 3}業種` : '');
    return `<tr${mineN ? ' class="ke-mine"' : ''}><td><b>${esc(D.n)}</b>${D.of ? ` ${tag('先進技術', 'info')}` : ''}${mineN ? ` ${tag('自分の事業', 'brass')}` : ''}<div class="small muted">${esc(nm)}</div><div class="small">${esc(D.why)}</div></td><td>${st}</td><td class="num">${D.y0}〜${D.y1}年</td><td class="num">${ksEraPct(ksEraFadeF(D, G.m))}</td></tr>`;
  }).join('');
  const fadeTgl = `<div class="tb-more">${btn(UI.kEraFadeAll ? 'いま・近いうちのものだけ表示' : `すべて表示（${fadeAll.length}件。3000年ごろまで）`, 'kEraFadeAll', {}, 'sm')}</div>`;
  const fadePanel = panel(`衰えていく業種・置き換わる技術（衰退期 ${C.fadeTypes}業種・役目を終えた ${C.goneTypes}業種）`, `${fadeRows ? `<div class="tbl-wrap"><table class="t compact ke-fade"><thead><tr><th>業種・技術のまとまり</th><th>いま</th><th class="num">減る時期</th><th class="num">需要</th></tr></thead><tbody>${fadeRows}</tbody></table></div>` : '<div class="empty">いま衰えている業種や、15年以内に衰え始める業種はありません。</div>'}${fadeTgl}`, { flush: !!fadeRows });
  const down = mine.find(ksEraDown);
  const say = typeof ksSay === 'function' ? ksSay('banto', down
    ? `<b>${esc(ksUName(down.u))}</b>は、時代の流れで需要が減っています。いまの利益があるうちに、次の柱を育てましょう。`
    : bornT.length && G.m - ksEraTechM(bornT[0]) < 12 ? `「<b>${esc(bornT[0].n)}</b>」が実用化されたばかりです。市場は小さいですが、早く入るほど伸びを取り込めます。`
      : `世の中の技術は、年とともに進みます。${nextT.length ? `次は${ymOf(ksEraTechM(nextT[0])).y}年ごろ、「${esc(nextT[0].n)}」の実用化が見込まれています。` : ''}`) : '';
  return `<h1 class="h1">時代の流れ</h1><p class="lead">年とともに新しい技術が実用化されて先進事業が生まれ、大きな技術は前の技術や古い業種を置き換えていきます（核融合が広がると原子力発電が、というように）。先進事業は「新しい事業を始める」からも選べます。</p>
    ${say}
    <div class="kb-sum">${[['いまの年', `${y}年`], ['実用化された技術', `${bornT.length}／${techs.length}`], ['先進事業', `${C.born}／${C.all}`], ['衰退期の業種', `${C.fadeTypes}`], ['役目を終えた業種', `${C.goneTypes}`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    ${minePanel}${advPanel}${soonPanel}${fadePanel}`;
};
Object.assign(ACTIONS, {
  kEraF: d => { UI.kEraF = d.v; UI.kEraN = 10; render(); },
  kEraMore: () => { UI.kEraN += 20; render(); },
  kEraSoonMore: () => { UI.kEraSoonN += 24; render(); },
  kEraOpen: d => { UI.kEraOpen = UI.kEraOpen === d.v ? '' : d.v; render(); },
  kEraFadeAll: () => { UI.kEraFadeAll = !UI.kEraFadeAll; render(); },
  kEraStart: d => { if (!KS_TYPES[d.v] || !ksTypeOpen(KS_TYPES[d.v])) return; ACTIONS.kNewUnit(); UI.kNU.sel = d.v; UI.kNU.draft = null; drawModal(); },
});
/* タブの印：まだ見ていない、新しく実用化された先進技術の数 */
const ksTabBadgeEra0 = ksTabBadge;
ksTabBadge = id => {
  if (id !== 'k_era') return ksTabBadgeEra0(id);
  if (G.isSub || G.over || !G.era) return '';
  const n = Object.values(KS_ERA_TECHS).filter(t => { const bm = ksEraTechM(t); return bm <= G.m && bm > G.era.seen; }).length;
  return n ? `<span class="badge">${n}</span>` : '';
};
/* 社長室の「今月やること」：自分の事業が衰退期に入ったとき */
const ksInboxEra0 = ksInbox;
ksInbox = () => {
  const out = ksInboxEra0();
  if (G.isSub || G.over) return out;
  try {
    const hit = ksEraMine().filter(x => ksEraDown(x) && x.r < 0.9).sort((a, b) => a.r - b.r)[0];
    if (hit) out.push({ ico: '時', cls: 'warn', t1: `${esc(ksUName(hit.u))}の需要が、時代の流れで減っています（以前の${ksEraPct(hit.r)}）`, t2: `${esc(hit.I.D.why)}。次の柱になる事業を考えましょう`, act: btn('時代の流れへ', 'tab', { tab: 'k_era' }, 'sm') });
  } catch (e) { console.error(e); }
  return out;
};
if (typeof HELP_K !== 'undefined') HELP_K.push(['時代の流れと先進事業', `<p>「成長と学び」の「時代の流れ」は、年とともに変わる産業の姿を見る画面です。</p>
  <ul><li><b>先進技術と先進事業</b>：核融合発電・量子コンピューター・宇宙エレベーター・人工意識・ワープ航法など、${Object.keys(KS_ERA_TECHS).length}の先進技術が、${START_YEAR + 1}年ごろから3000年ごろにかけて一つずつ実用化されます。一つの技術から、本業・製造・部品・保守・建設・研究の受託・養成スクール・導入コンサル・専門商社などの事業が生まれ、あわせて${KS_ERA_LIST.length}種類の先進事業があります。実用化されると「新しい事業を始める」で選べるようになり、子会社の設立・M&Aの候補・新規事業開発の種にも出てきます。</li>
  <li><b>市場の育ち</b>：生まれたばかりの市場は小さく、需要は標準の80%から始まります。行き着く先は技術の大きさで決まり、小さな転換は120%、中くらいは150%、大きな転換は200%、文明を変える転換（核融合など）は260%まで、何十年もかけて育ちます。</li>
  <li><b>置き換え</b>：大きな技術は、前の技術や古い業種の役目を引き継ぎます。核融合発電が広がると、原子力発電や小型モジュール炉の需要は実用化の数年後から減り始め、30年ほどで新しく始める会社がなくなります。さらに後の技術（反物質エネルギーなど）が、核融合を置き換えていきます。先進事業も、いつまでも先進ではありません。</li>
  <li><b>衰えていく業種</b>：紙の新聞・ガソリンスタンド・エンジンの部品・はんこ・地上波の放送など。決まった年から需要が減り始め、終わりの年には新しく始める会社がなくなります。続けている会社の需要も細り続けるので、撤退か新しい事業への切り替えを考えます。</li>
  <li><b>時代を先取りして始める</b>：開始の画面のカスタムスタートで「先進事業でも始める」を入れると、3000年ごろまでのすべての先進事業から選べます（グループの会社の事業にも）。あなたの会社が世の中に先がけて4年前から手がけてきた形で始まり、市場はそこから育ちます。その業種は世の中でも始められるようになります。</li>
  <li>実用化と衰えの年は、どの会社でも同じです（同じ世界の歴史）。業種を選ぶ一覧の「先進」「衰退期」「置き換わり中」の印と、「くわしく」の説明でも分かります。</li></ul>`]);
