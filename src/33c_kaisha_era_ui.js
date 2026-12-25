'use strict';
/* =========================================================
 *  33c_kaisha_era_ui.js : 時代の流れの画面（会社経営モード。エンジンは 20e_ks_era.js）
 *   いまの年、実用化された先進事業（新しい順・分野で絞る・その場で始められる）、これから実用化される事業、
 *   衰えていく業種と、自分の事業への影響。業種を選ぶ一覧と「くわしく」にも、先進・衰退の印と説明を出す
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_nbd') + 1, 0, ['k_era', '時代の流れ']);
{ const g = KS_TAB_GROUPS.find(x => x[0] === '成長と学び'); if (g && !g[1].includes('k_era')) g[1].splice(g[1].indexOf('k_nbd') + 1, 0, 'k_era'); }
Object.assign(UI, { kEraF: '', kEraN: 12 });

const ksEraPct = f => `${Math.round(f * 100)}%`;
/* 業種の一覧の印 */
function ksEraTagHtml(S) {
  const I = ksEraInfo(S);
  if (I.kind === 'adv') return I.born ? tag(ksEraEarly(S) ? '先進・先取り' : `先進・${ymOf(I.bornM).y}年〜`, 'info') : '';
  if (I.kind === 'fade') return I.st === 'fading' ? tag(`衰退期・需要${ksEraPct(I.f)}`, 'warn') : I.st === 'pre' && S.fade.y0 - (ksEraLive() ? ymOf(G.m).y : START_YEAR) <= 10 ? tag('これから衰える見込み', '') : '';
  return '';
}
/* 「くわしく」と新しい事業の画面に出す説明 */
function ksEraNoteHtml(S, ctx) {
  // 開始の画面（就任の時点の姿。前の会社の時計は使わない）
  if (ctx === 'st' || ctx === 'sg') {
    if (S.era) {
      const F = KS_ERA_FIELDS[S.era.f];
      return UI.start && UI.start.adv
        ? `<div class="callout ke-note adv"><b>先進事業（${esc(F.n)}）</b>：ふつうなら${S.era.y}年ごろに実用化される事業です。この業種で始めると、あなたの会社が世の中に先がけて4年前から手がけてきた形になり、市場はこれから10年ほどかけて育ちます（需要は標準の約100%から120%近くへ）。</div>`
        : `<div class="callout ke-note adv"><b>先進事業（${esc(F.n)}）</b>：まだ実用化されていません（${S.era.y}年ごろの見込み）。カスタムスタートの「先進事業でも始める」を入れると、時代を先取りしてこの事業から始められます。</div>`;
    }
    if (S.fade) return `<div class="callout ke-note fade"><b>これから衰える見込みの業種（${esc(S.fade.n)}）</b>：${esc(S.fade.why)}。${S.fade.y0}年ごろから需要が減り始め、${S.fade.y1}年ごろには新しく始める会社がなくなる見込みです。</div>`;
    return '';
  }
  const I = ksEraInfo(S);
  if (I.kind === 'adv') {
    const F = KS_ERA_FIELDS[S.era.f];
    if (I.born && ksEraEarly(S)) return `<div class="callout ke-note adv"><b>先進事業（${esc(F.n)}）・先取り</b>：あなたの会社が世の中に先がけて手がけてきた事業です（ふつうなら${S.era.y}年ごろに実用化）。需要はいま標準の${ksEraPct(I.f)}で、これからも${ksEraPct(1.2)}近くまで育つ見込みです。</div>`;
    if (!I.born) return `<div class="callout ke-note adv"><b>先進事業（${esc(F.n)}）</b>：まだ実用化されていません。${S.era.y}年ごろに始められるようになる見込みです。</div>`;
    return `<div class="callout ke-note adv"><b>先進事業（${esc(F.n)}）</b>：${ymLabel(I.bornM)}に実用化。生まれたばかりの市場はまだ小さく、需要はいま標準の${ksEraPct(I.f)}。10年ほどで${ksEraPct(ksEraAdvF(S, I.bornM + 120))}近くまで育つ見込みです。早く始めるほど、育つ市場の伸びを取り込めます。</div>`;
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

/* 自分の事業への影響 */
function ksEraMine() {
  return ksActiveUnits().map(u => ({ u, S: ksS(u), I: ksEraInfo(ksS(u)) })).filter(x => x.I.kind && !(x.I.kind === 'fade' && x.I.st === 'pre' && x.S.fade.y0 - ymOf(G.m).y > 10));
}
KS_SCREENS.k_era = () => {
  if (G.isSub) return '<h1 class="h1">時代の流れ</h1><div class="empty">時代の流れは、親会社の画面で見られます。</div>';
  const E = ksEraEnsure();
  if (E) E.seen = G.m;
  const y = ymOf(G.m).y;
  const C = ksEraCounts();
  const born = KS_ERA_LIST.filter(S => ksTypeBorn(S)).sort((a, b) => ksEraBornM(b) - ksEraBornM(a));
  const next = KS_ERA_LIST.filter(S => !ksTypeBorn(S));
  const F = UI.kEraF;
  // 自分の事業
  const mine = ksEraMine();
  const mineRows = mine.map(({ u, S, I }) => {
    const f5 = ksEraTypeF(S, G.m + 60);
    const st = I.kind === 'adv' ? tag('先進事業', 'info') : I.st === 'gone' ? tag('役目を終えつつある', 'bad') : I.st === 'fading' ? tag('衰退期', 'warn') : tag('これから衰える', '');
    return `<tr><td><b>${esc(ksUName(u))}</b><div class="small muted">${esc(S.name)}</div></td><td>${st}</td><td class="num">${ksEraPct(I.f ?? 1)}</td><td class="num">${ksEraPct(f5)}</td></tr>`;
  }).join('');
  const minePanel = panel('あなたの事業と時代の流れ', mine.length
    ? `<div class="tbl-wrap"><table class="t compact"><thead><tr><th>事業</th><th>時代の流れ</th><th class="num">需要（いま）</th><th class="num">5年後の見込み</th></tr></thead><tbody>${mineRows}</tbody></table></div><p class="note">需要は、時代の流れだけの倍率です（標準＝100%）。衰えていく事業は、規模を見直すか、新しい事業を育てて切り替えましょう。先進事業は、10年ほどで市場が育ちます。</p>`
    : '<div class="empty">いまの事業は、時代の流れの影響をまだ受けていません。</div>', { flush: !!mine.length });
  // 実用化された先進事業
  const fseg = `<div class="seg sm" role="radiogroup" aria-label="分野で絞る"><button type="button" data-act="kEraF" data-v="" aria-pressed="${!F}">すべて</button>${Object.entries(KS_ERA_FIELDS).map(([k, x]) => `<button type="button" data-act="kEraF" data-v="${k}" aria-pressed="${F === k}">${esc(x.n)}</button>`).join('')}</div>`;
  const have = new Set(ksActiveUnits().map(u => u.type));
  const bornShown = born.filter(S => !F || S.era.f === F);
  const advRow = S => {
    const f = ksEraAdvF(S, G.m);
    const fresh = G.m - ksEraBornM(S) < 12;
    return `<li class="ke-item"><span class="indico" aria-hidden="true">${esc(S.icon)}</span><div class="ke-main"><div class="ke-nm"><b>${esc(S.name)}</b>${fresh ? tag('新しい', 'ok') : ''}${S.era.big ? tag('大きな転換', 'brass') : ''}</div>
      <div class="small muted">${esc(KS_ERA_FIELDS[S.era.f].n)}・${ksEraEarly(S) ? `あなたの会社が先取り（ふつうなら${S.era.y}年ごろ）` : `${ymLabel(ksEraBornM(S))}に実用化`}・${esc(KS_ENG_INFO[S.eng].n)}</div>
      <div class="small">${esc(ksTbShort(S.d, 90))}</div>
      <div class="ke-grow" title="市場の育ち（標準＝100%）"><span>市場の育ち</span><i><b style="width:${Math.round(clamp((f - 0.8) / 0.4, 0, 1) * 100)}%"></b></i><em>${ksEraPct(f)}</em></div></div>
      <div class="ke-acts">${btn('くわしく', 'kTbInfo', { ctx: 'nu', v: S.name }, 'sm ghost')}${have.has(S.name) ? tag('手がけている', 'ok') : btn('始める', 'kEraStart', { v: S.name }, 'sm primary')}</div></li>`;
  };
  const more = bornShown.length > UI.kEraN ? `<div class="tb-more">${btn(`もっと見る（あと${bornShown.length - UI.kEraN}件）`, 'kEraMore', {}, 'sm')}</div>` : '';
  const advPanel = panel(`実用化された先進事業（${C.born}／${C.all}）`, `<div style="margin-bottom:10px">${fseg}</div>${bornShown.length ? `<ul class="plain ke-list">${bornShown.slice(0, UI.kEraN).map(advRow).join('')}</ul>${more}` : `<div class="empty">${C.born ? 'この分野で実用化された事業は、まだありません' : `まだ実用化された先進事業はありません。${next.length ? `最初は${ymOf(ksEraBornM(next[0])).y}年ごろの見込みです` : ''}`}</div>`}`);
  // これから
  const soon = next.slice(0, 8);
  const soonRows = soon.map(S => `<li><span class="ke-y">${S.era.y}年ごろ</span><span class="ke-sn">${esc(S.name)}${S.era.big ? ` ${tag('大きな転換', 'brass')}` : ''}<span class="small muted">（${esc(KS_ERA_FIELDS[S.era.f].n)}）</span></span></li>`).join('');
  const soonPanel = panel('これから実用化される事業（研究と実証の段階）', next.length ? `<ul class="plain ke-soon">${soonRows}</ul>${next.length > soon.length ? `<p class="small muted">ほかに${next.length - soon.length}の事業で、研究が進んでいます（${ymOf(ksEraBornM(next[next.length - 1])).y}年ごろまで）。</p>` : ''}` : '<div class="empty">予定されていた先進事業は、すべて実用化されました。</div>');
  // 衰えていく業種
  const fadeRows = KS_ERA_FADE.slice().sort((a, b) => a.y0 - b.y0 || a.y1 - b.y1).map(D => {
    const { m0, m1 } = ksEraFadeM(D);
    const st = G.m >= m1 ? tag('新しく始める会社なし', 'bad') : G.m >= m0 ? tag('衰退期', 'warn') : tag('これから', '');
    const mineN = ksActiveUnits().filter(u => ksS(u).fade === D).length;
    return `<tr${mineN ? ' class="ke-mine"' : ''}><td><b>${esc(D.n)}</b>${mineN ? ` ${tag('自分の事業', 'brass')}` : ''}<div class="small muted">${esc(D.names.join('、'))}</div><div class="small">${esc(D.why)}</div></td><td>${st}</td><td class="num">${D.y0}〜${D.y1}年</td><td class="num">${ksEraPct(ksEraFadeF(D, G.m))}</td></tr>`;
  }).join('');
  const fadePanel = panel(`衰えていく業種（衰退期 ${C.fadeTypes}・役目を終えた ${C.goneTypes}）`, `<div class="tbl-wrap"><table class="t compact ke-fade"><thead><tr><th>業種のまとまり</th><th>いま</th><th class="num">減る時期</th><th class="num">需要</th></tr></thead><tbody>${fadeRows}</tbody></table></div>`, { flush: true });
  const say = typeof ksSay === 'function' ? ksSay('banto', mine.some(x => x.I.kind === 'fade' && x.I.st !== 'pre')
    ? `<b>${esc(ksUName(mine.find(x => x.I.kind === 'fade' && x.I.st !== 'pre').u))}</b>は、時代の流れで需要が減っています。いまの利益があるうちに、次の柱を育てましょう。`
    : born.length && G.m - ksEraBornM(born[0]) < 12 ? `「<b>${esc(born[0].name)}</b>」が実用化されたばかりです。市場は小さいですが、早く入るほど伸びを取り込めます。`
      : `世の中の技術は、年とともに進みます。${next.length ? `次は${ymOf(ksEraBornM(next[0])).y}年ごろ、「${esc(next[0].name)}」の実用化が見込まれています。` : ''}`) : '';
  return `<h1 class="h1">時代の流れ</h1><p class="lead">年とともに、新しい技術が実用化されて先進事業が生まれ、役目を終えていく業種もあります。先進事業は「新しい事業を始める」からも選べます。</p>
    ${say}
    <div class="kb-sum">${[['いまの年', `${y}年`], ['実用化された先進事業', `${C.born}／${C.all}`], ['これから', `${next.length}`], ['衰退期の業種', `${C.fadeTypes}`], ['役目を終えた業種', `${C.goneTypes}`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    ${minePanel}${advPanel}${soonPanel}${fadePanel}`;
};
Object.assign(ACTIONS, {
  kEraF: d => { UI.kEraF = d.v; UI.kEraN = 12; render(); },
  kEraMore: () => { UI.kEraN += 24; render(); },
  kEraStart: d => { if (!KS_TYPES[d.v] || !ksTypeOpen(KS_TYPES[d.v])) return; ACTIONS.kNewUnit(); UI.kNU.sel = d.v; UI.kNU.draft = null; drawModal(); },
});
/* タブの印：まだ見ていない、新しく実用化された先進事業の数 */
const ksTabBadgeEra0 = ksTabBadge;
ksTabBadge = id => {
  if (id !== 'k_era') return ksTabBadgeEra0(id);
  if (G.isSub || G.over || !G.era) return '';
  const n = KS_ERA_LIST.filter(S => { const bm = ksEraBornM(S); return bm <= G.m && bm > G.era.seen; }).length;
  return n ? `<span class="badge">${n}</span>` : '';
};
/* 社長室の「今月やること」：自分の事業が衰退期に入ったとき */
const ksInboxEra0 = ksInbox;
ksInbox = () => {
  const out = ksInboxEra0();
  if (G.isSub || G.over) return out;
  try {
    const hit = ksEraMine().filter(x => x.I.kind === 'fade' && x.I.st !== 'pre' && x.I.f < 0.9).sort((a, b) => a.I.f - b.I.f)[0];
    if (hit) out.push({ ico: '時', cls: 'warn', t1: `${esc(ksUName(hit.u))}の需要が、時代の流れで減っています（以前の${ksEraPct(hit.I.f)}）`, t2: `${esc(hit.I.D.why)}。次の柱になる事業を考えましょう`, act: btn('時代の流れへ', 'tab', { tab: 'k_era' }, 'sm') });
  } catch (e) { console.error(e); }
  return out;
};
if (typeof HELP_K !== 'undefined') HELP_K.push(['時代の流れと先進事業', `<p>「成長と学び」の「時代の流れ」は、年とともに変わる産業の姿を見る画面です。</p>
  <ul><li><b>先進事業</b>：核融合発電・量子コンピューター・宇宙旅行・培養肉・空飛ぶクルマの定期路線など、${KS_ERA_LIST.length}の事業が、${ymOf(ksEraBornM(KS_ERA_LIST[0])).y}年ごろから${ymOf(ksEraBornM(KS_ERA_LIST[KS_ERA_LIST.length - 1])).y}年ごろにかけて一つずつ実用化されます。実用化されると「新しい事業を始める」で選べるようになり、子会社の設立・M&Aの候補・新規事業開発の種にも出てきます。</li>
  <li><b>市場の育ち</b>：生まれたばかりの市場は小さく、需要は標準の80%から始まって、10年ほどで115%を超えるまで育ちます。早く始めると初めは苦しいものの、伸びを取り込めます。</li>
  <li><b>衰えていく業種</b>：紙の新聞・ガソリンスタンド・エンジンの部品・はんこ・地上波の放送など。決まった年から需要が減り始め、終わりの年には新しく始める会社がなくなります。続けている会社の需要も細り続けるので、撤退か新しい事業への切り替えを考えます。</li>
  <li><b>時代を先取りして始める</b>：開始の画面のカスタムスタートで「先進事業でも始める」を入れると、まだ実用化されていない先進事業も選べます（グループの会社の事業にも）。あなたの会社が世の中に先がけて4年前から手がけてきた形で始まり、市場は標準の約100%から120%近くまで育ちます。その業種は世の中でも始められるようになります。</li>
  <li>実用化と衰えの年は、どの会社でも同じです（同じ世界の歴史）。業種を選ぶ一覧の「先進」「衰退期」の印と、「くわしく」の説明でも分かります。</li></ul>`]);
