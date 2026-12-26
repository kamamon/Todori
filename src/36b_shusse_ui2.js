'use strict';
/* =========================================================
 *  36b_shusse_ui2.js : 出世モードの進行・ダイアログ・開始画面
 *   四半期を進める流れ（結果 → 辞令 → 社長の交代 → 次の出来事）、出来事の選択と結果、
 *   開始画面（履歴書：出自・能力の割り振り・カスタム）、社長になったあと会社経営モードへ引き継ぐ
 * ========================================================= */

/* ---------- 四半期を進める ---------- */
function shRequestAdvance() {
  if (!G) return;
  if (G.over) { showModal('sEnd'); return; }
  if (G.pend) { showModal('sEvent'); return; }
  if (shFatNext() >= 92) { confirmBox('このままだと倒れます', `疲れが${Math.round(G.fatigue)}までたまっています。この動き方で進めると、過労で倒れて、次の四半期の成果が大きく下がります。「休む」を入れませんか？`, 'このまま進める', 'shAdvanceGo', {}, true); return; }
  shRunAdvance();
}
function shRunAdvance() {
  UI.modal = null;
  const m0 = G.m;
  const rep = shAdvance();
  if (!rep) { drawModal(); return null; }
  rep.m0 = m0;
  UI.queue = [];
  const notable = rep.eval || rep.promo || rep.race || rep.sick || rep.back || rep.fraud || rep.called;
  if (notable || UI.settings.sEvery) UI.queue.push({ name: 'sQuarter', args: { rep } });
  else toast(`${shQLabel(m0)}の成果 ${shF1(rep.score)}（期待の線 ${shF1(rep.line)}）`, rep.score < rep.line - 2 ? 'bad' : '');
  if (rep.toku && rep.toku.length) UI.queue.push({ name: 'tkGet', args: { ids: rep.toku } });
  if (rep.promo && !rep.promo.lost) UI.queue.push({ name: 'sPromo', args: { promo: rep.promo } });
  if (rep.called) UI.queue.push({ name: 'sPromo', args: { called: true } });
  if (rep.race && !rep.race.win) UI.queue.push({ name: 'sRace', args: { race: rep.race } });
  if (G.over) UI.queue.push({ name: 'sEnd', args: { race: rep.race, fresh: true } });
  else if (G.pend) UI.queue.push({ name: 'sEvent', args: {} });
  render();
  autosave();
  if (UI.queue.length) { const n = UI.queue.shift(); showModal(n.name, n.args); } else drawModal();
  return rep;
}
/* テスト用：出来事があれば初めの選択肢を選んで、次の四半期へ */
function shAutoAdvance() { if (G.pend) shResolve(0); return shRunAdvance(); }
function shAfterLoad() { if (G.over) showModal('sEnd'); else if (G.pend) showModal('sEvent'); }

/* ---------- ダイアログ ---------- */
MODALS.sIntro = () => {
  const O = SH_ORIGIN[G.origin];
  const body = `<p style="margin:0 0 12px">${ymOf(0).y}年4月。${esc(G.name)}さん（${O.age}歳・${esc(O.n)}）は、${G.org === 'sub' ? `${esc(G.co.name)}グループの` : ''}<b>${esc(shCoName())}</b>に${G.rank > 0 ? `${esc(shRankName())}として` : ''}入社しました。配属は<b>${esc(SH_DEPT[G.dept].n)}部門</b>です。</p>
    ${shSayBy(G.boss.name, `上司・${SH_BOSS_TYPE[G.boss.type].n}`, shBossAge(), `ようこそ。${esc(SH_DEPT[G.dept].n)}の仕事は、${Object.entries(SH_DEPT[G.dept].w).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => `<b>${SH_AB[k].n}</b>`).join('と')}がものを言う。まずは半年、しっかりやってみなさい。`, 'smile')}
    <ol><li><b>デスク</b>で、四半期（3か月）の動き方を3つ決める。仕事・自己研鑽・付き合い・休み。</li>
    <li>右上の<b>「この四半期を進める」</b>で3か月が進む。ときどき<b>出来事</b>が起き、どう動くかを選ぶ。能力が高いほど、うまくいく。</li>
    <li>半期ごとに<b>評価</b>（S〜D）が出て、昇格ポイントになる。ポイント・年数・能力がそろうと昇格。</li>
    <li>事業部長から上は<b>席の取り合い</b>。役員の覚え・派閥・評判がものを言う。</li>
    <li>役員まで上りつめ、<b>社長の交代</b>のときに選ばれれば、社長です。${G.org === 'sub' ? 'グループ会社からは、親会社への出向か、子会社の社長としての実績で、親会社の役員を目指します。' : ''}</li></ol>
    <p class="note">60歳の定年（役員は65歳）までの、長い道のりです。進行はこのブラウザに自動で保存されます。</p>`;
  return modalFrame('入社式', body, btn('働き始める', 'closeModal', { force: 1 }, 'primary'), { size: '' });
};
function shPctCls(p) { return p >= 0.65 ? 'pos' : p < 0.4 ? 'neg' : ''; }
MODALS.sEvent = () => {
  const P = G.pend;
  if (!P) return modalFrame('出来事', '<div class="empty">いまは、対応する出来事はありません</div>', btn('閉じる', 'closeModal', {}, 'primary'), { size: 'narrow' });
  const ev = shEvent(P.id);
  const opt = (ch, i) => {
    const C = shCheckOf(ch, ev);
    const how = C ? `<span class="sh-odds"><span>判定：${Object.entries(ch.ck).sort((a, b) => b[1] - a[1]).map(([k]) => `${SH_AB[k].n}<span class="num">${Math.floor(G.ab[k])}</span>`).join('・')}${ch.rk ? `・${{ boss: '上司', cli: '取引先', peers: '同僚', top: '役員', team: 'チーム' }[ch.rk]}との関係` : ''}</span><b class="${shPctCls(C.p)}">見込み ${Math.round(C.p * 100)}%</b></span>` : '<span class="sh-odds"><span>判定なし</span><b>確実</b></span>';
    return `<button type="button" class="evopt" data-act="shChoose" data-i="${i}"><b>${esc(shEvText(ch.l, P.ctx))}</b>${how}</button>`;
  };
  const body = `<div class="evhead"><span class="evdate">${shQLabel()}・${shAge()}歳</span><span class="tag">${esc(shRankName())}</span></div>
    <div class="evtext">${esc(shEvText(ev.d, P.ctx))}</div>
    <div class="evch">${ev.ch.map(opt).join('')}</div>
    <p class="small muted" style="margin:10px 0 0">見込みは、判定に使う能力（並んでいる順に重い）で決まります。疲れが60を超えると下がります。大きく上回ると大成功、大きく下回ると大失敗。</p>`;
  return modalFrame(esc(ev.t), body, btn('あとで決める', 'closeModal', {}, 'ghost'), { size: '' });
};
MODALS.sEventRes = a => {
  const R = a.res;
  const head = { gr: ['大成功', 'ok'], ok: ['成功', 'ok'], sure: ['', ''], ng: ['失敗', 'bad'], bad: ['大失敗', 'bad'] }[R.out];
  const chips = R.changes.length ? `<ul class="sh-chg">${R.changes.map(([k, v, good]) => `<li class="${good ? 'up' : 'down'}"><span>${esc(k)}</span>${v === null ? '' : `<b class="num">${v > 0 ? '+' : MINUS}${shF1(Math.abs(v))}</b>`}</li>`).join('')}</ul>` : '';
  const body = `<p class="small muted" style="margin:0 0 8px">${esc(R.label)}</p>${head[0] ? `<div class="sh-out ${head[1]}">${head[0]}</div>` : ''}<div class="evtext">${esc(R.text)}</div>${chips}`;
  return modalFrame(esc(R.title), body, btn('次へ', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow' });
};
MODALS.sQuarter = a => {
  const rep = a.rep;
  const gains = Object.entries(rep.gains || {}).filter(([, v]) => Math.abs(v) >= 0.1).sort((x, y) => y[1] - x[1]);
  const E = rep.eval;
  const gE = E && E.over > 0 ? 'S+' : E ? E.g : '';
  const evalHtml = E ? `<div class="sh-eval"><div class="sh-stamp ${SH_GRADE_CLS[gE]}" aria-label="評価 ${gE}">${gE}</div><div><div class="sh-eval-t">半期の評価：<b>${SH_GRADE[E.g][1]}${E.over > 0 ? '（突き抜けた成果）' : ''}</b></div>
      <div class="small">半期の成果の平均 ${shF1(E.avg)}（期待の線との差 ${E.diff >= 0 ? '+' : MINUS}${shF1(Math.abs(E.diff))}）</div>
      <div class="small">昇格ポイント <b class="${E.pts < 0 ? 'neg' : 'pos'}">${E.pts >= 0 ? '+' : MINUS}${shF1(Math.abs(E.pts))}</b>${E.over > 0 ? `<span class="pos">（突き抜けた成果で+${shF1(E.over)}）</span>` : ''}${E.young ? `<span class="muted">（${SH_FULL_AGE}歳までは見習いの扱いで、基本の分は3割${E.over > 0 ? '。突き抜けた成果の上乗せはそのまま' : ''}）</span>` : ''}　→　いま ${shF1(Math.max(0, G.pts))}</div></div></div>` : '';
  const P = rep.promo;
  const lost = P && P.lost ? `<div class="callout bad" style="margin-top:12px"><b>${esc(shRankName(P.to))}の選考</b>：今回は、${esc(P.rival)}${P.isRival ? '（同期）' : ''}が選ばれました（あなたの見込みは${Math.round(P.p * 100)}%でした）。次の春は、少し有利になります。</div>` : '';
  const notes = [
    rep.sick ? '<div class="callout bad">過労で倒れ、しばらく休みました。次の四半期の成果が大きく下がります。</div>' : '',
    rep.back ? '<div class="callout ok">赴任・出向を終えて、本社に戻りました。</div>' : '',
    rep.fraud ? '<div class="callout bad">以前に見過ごした不正が明るみに出ました。「知っていたはずだ」と責任を問われ、評判と昇格ポイントが下がりました。</div>' : '',
  ].filter(Boolean).join('');
  const body = `${shGauge(rep.score, rep.line)}
    <details class="sh-det"${UI.settings.sEvery ? ' open' : ''}><summary>成果の中身</summary>${shPartsList(rep.parts.concat([['運', rep.score - sum(rep.parts, p => p[1])]]))}</details>
    ${evalHtml}${lost}${notes ? `<div class="stack" style="margin-top:12px">${notes}</div>` : ''}
    ${gains.length ? `<h3 class="sh-h3">伸びた能力</h3><ul class="sh-chg">${gains.map(([k, v]) => `<li class="${v > 0 ? 'up' : 'down'}"><span>${SH_AB[k].n}</span><b class="num">${v > 0 ? '+' : MINUS}${shF1(Math.abs(v))}</b></li>`).join('')}</ul>` : ''}`;
  return modalFrame(`${shQLabel(rep.m0)}の結果`, body, btn('次へ', 'closeModal', { force: 1 }, 'primary'), { size: '' });
};
/* 辞令 */
MODALS.sPromo = a => {
  const P = a.promo || {};
  const { y, mo } = ymOf(G.rankM);
  const title = shTitle();
  const sub = a.called ? `子会社の社長としての実績が認められ、親会社の${esc(G.co.name)}の役員に迎えられました。` : P.fast ? '異例の速さでの昇格（抜擢）です。' : P.p != null ? `席を争う選考で、選ばれました（見込みは${Math.round(P.p * 100)}%でした）。` : '';
  const next = G.rank === 3 ? 'ここからは、部下を持つ管理職です。成果は、自分の力（45%）とチーム（55%）で決まります。「部下の面倒」でチームを強くしましょう。' : G.rank === 5 ? '部長からは、政治の力も少しずつ伸びます。この先の事業部長・本部長は、席の取り合いです。' : G.rank === 8 ? '役員です。成果には、統率・胆力・企画・政治・分析が効きます。社外取締役の信頼も、推薦に加わります。定年は65歳になりました。' : G.rank === 9 || G.rank === 10 ? '社長の交代のとき、候補に挙がります。' : G.org === 'sub' && G.rank === 7 ? '子会社の社長です。3年の実績と親会社の役員の覚えで、親会社の役員への道が開けます。' : '';
  const body = `<div class="appoint sh-jirei"><h1>辞令</h1><div class="body-text"><div class="sh-jirei-to">${esc(G.name)} 殿</div>${warekiYear(y)}${mo}月1日付をもって、<br><b>${esc(title)}</b> に任ずる。</div><div class="issuer">${esc(shCoName())}<br>${G.org === 'sub' ? '取締役会' : `代表取締役社長　${esc(G.pres.name)}`}</div></div>
    ${sub ? `<p style="margin:14px 0 0">${sub}</p>` : ''}${next ? `<p class="small" style="margin:8px 0 0">${next}</p>` : ''}
    <p class="small muted" style="margin:8px 0 0">新しい上司は${esc(G.boss.name)}さん（${SH_BOSS_TYPE[G.boss.type].n}）。この職位の期待の線は ${shF1(shLine())} です。</p>`;
  return modalFrame(`${esc(shRankName())}に昇格`, body, btn('拝命する', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow' });
};
/* 社長の交代（選ばれなかったとき・候補でなかったとき） */
MODALS.sRace = a => {
  const R = a.race;
  const cmp = R.can ? `<div class="sh-race"><div><span class="small muted">あなた</span><b class="num">${shF1(R.mine)}</b></div><div class="sh-race-vs">対</div><div><span class="small muted">${esc(R.rivalName)}</span><b class="num">${shF1(R.rival)}</b></div></div><p class="small muted" style="margin:8px 0 0">実績・推薦の強さ・統率／胆力／企画／政治・評判を合わせた力の比べ合いでした。</p>` : '';
  const body = `<p style="margin:0 0 10px">社長が交代しました。新しい社長は<b>${esc(R.rivalName)}</b>（${esc(G.fac[G.pres.fac].n)}）。任期は${G.pres.term / 12}年ほどです。</p>
    ${R.can ? `<div class="callout bad">あなたも候補に挙がりましたが、選ばれませんでした。</div>${cmp}` : G.rank >= 8 ? '<p class="small">取締役では、候補に挙がるには実績（9件以上）と強い推薦（72以上）が要ります。常務・専務なら、いつも候補です。</p>' : ''}
    ${G.fac.mine ? (R.cold ? `<div class="callout bad" style="margin-top:10px">${esc(G.fac[G.fac.mine].n)}は負けた側です。役員の覚えが下がり、3年のあいだ、昇格に要るポイントが2割増えます。</div>` : `<div class="callout ok" style="margin-top:10px">${esc(G.fac[G.fac.mine].n)}から社長が出ました。役員の覚えがよくなりました。</div>`) : ''}`;
  return modalFrame('社長の交代', body, btn('次へ', 'closeModal', { force: 1 }, 'primary'), { size: 'narrow' });
};
/* 社長になったとき、会社経営モードに引き継ぐ人 */
function shCarryHtml() {
  const pack = shCareerPack();
  const seat = x => x.kind === 'doki' ? (x.rank >= 8 ? `${x.rankN}として取締役会の席に` : x.rank >= 3 ? `${x.rankN}として幹部の名簿に` : '現場に') : x.kind === 'pred' ? '会長として取締役会の席に' : '社外から見守る';
  const li = pack.people.map(x => `<li>${shFaceOf(x.name, x.age, x.ally ? 'smile' : x.rel < 40 ? 'worry' : 'neutral', 'sm')}<div style="flex:1;min-width:0"><b>${esc(x.name)}</b> <span class="small muted">${{ doki: '同期', pred: '前の社長', boss: '元の上司', mentor: '恩師' }[x.kind]}${x.note ? `・${esc(x.note)}` : ''}</span><div class="small">${seat(x)}${x.ally ? '（味方）' : ''}</div></div></li>`).join('');
  return `<h3 class="sh-h3">会社経営モードに引き継ぐもの</h3><p class="small" style="margin:0 0 8px">あなたの能力・評判・歩み・実績と、次の人たち。${G.co.size === 'l' ? `大きな会社なので、${esc(G.co.name)}は持株会社（ホールディングス）のグループとして始まります。あなたはホールディングスの社長です。` : ''}</p>${li ? `<ul class="kb-cands">${li}</ul>` : ''}`;
}
/* 終わり（社長に就任・定年） */
MODALS.sEnd = a => {
  const R = shResult(), pres = G.over && G.over.kind === 'president';
  const race = a && a.race && a.race.win ? a.race : null;
  const at = G.rankAt || {};
  const path = Object.keys(at).map(Number).sort((x, y) => x - y).map(r => `<li><span>${esc(SH_RANK[r].n)}</span><b class="num">${shAge(at[r])}歳</b></li>`).join('');
  const body = `${pres ? `<div class="appoint sh-jirei"><h1>就任</h1><div class="body-text"><div class="sh-jirei-to">${esc(G.name)} 殿</div>取締役会の決議により、<br><b>代表取締役社長</b> に選定する。</div><div class="issuer">${esc(G.co.name)}<br>取締役会</div></div>` : `<div class="kb-head">${shMyFace('smile', 'lg')}<div><b style="font-size:17px">${esc(G.name)}</b><div class="small muted">${G.over.age}歳・${esc(shRankName(G.over.rank, G.over.org))}として定年</div></div></div>`}
    <p style="margin:14px 0 6px;font-family:var(--f-doc);font-size:17px">${esc(G.name)}は、${esc(R.title)}。</p>
    ${race ? `<p class="small">社長の交代で、${esc(race.rivalName)}との比べ合いに勝ちました（${shF1(race.mine)} 対 ${shF1(race.rival)}）。</p>` : ''}
    <div class="kb-sum sh-sum">${[['会社員人生の点数', `${R.pts}点`], ['最後の職位', esc(shRankName(G.over.rank, G.over.org))], ['実績', `${G.ach.length}件`], ['勤続', `${Math.floor(G.m / 12)}年`], ['年収の合計', shMan(G.earned || 0)]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
    <h3 class="sh-h3">歩み</h3><ul class="sh-path">${path}</ul>
    ${G.ach.length ? `<h3 class="sh-h3">実績</h3><ul class="sh-ach">${G.ach.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${pres ? shCarryHtml() : ''}
    ${pres ? `<div class="callout ok" style="margin-top:14px"><b>社長として、この会社を経営できます。</b><div class="small">「会社を経営する」モードで、${esc(G.co.name)}（${esc(SH_IND[G.co.ind].n)}）の社長として続きを遊べます。決算書・資金繰り・取締役会・幹部人事が待っています。</div></div>` : ''}`;
  const foot = `${btn('経歴を見る', 'shEndHist')}${btn('新しいゲーム', 'newGameGo', {}, pres ? '' : 'primary')}${pres ? btn('社長として会社を経営する', 'shToKaisha', {}, 'primary') : ''}`;
  return modalFrame(pres ? '社長に就任' : '定年', body, foot, { size: '' });
};
const SH_HELP = [
  ['流れ', '入社から定年（60歳。役員は65歳）まで、四半期（3か月）ごとに進みます。デスクで動き方を3つ決め、右上のボタンで進めます。ときどき出来事が起き、どう動くかを選びます。半期ごとに評価が出て昇格ポイントになり、ポイント・年数・能力がそろうと昇格します。役員まで上りつめ、社長の交代のときに選ばれれば社長です。'],
  ['出自と能力', '出自（高卒・短大卒・高専卒・大卒・院卒・海外大卒・中途）ごとに、初めに割り振れるポイントが違います（下にあるほど多い）。1ポイントで能力が2上がります。高卒・短大卒・高専卒は早く働き始められますが、22歳までは見習いの扱いで、昇格ポイントがたまりにくくなります。カスタムモードでは、能力を1〜120のあいだで自由に決められます（100を超える能力は、上限を110・120に解放した形で始まります）。遊んでいる途中でも、「能力」の画面かメニューの「能力と特殊能力を編集」から、いつでも書き換えられます。能力は12あり、仕事の成果、出来事の成り行き、社内政治、取引先との関係を決めます。'],
  ['成果と評価', '成果は、自分の力（部門ごとに効く能力が違う）・仕事に使った時間・上司や取引先との関係・疲れ・出来事で決まります。課長からは、チームの力が半分以上を占めます。半期の成果の平均が、職位ごとの「期待の線」をどれだけ超えたかで、S〜Dの評価になります（昇格ポイントは S 5.0・A 3.5・B 2.0・C 0.5・D −1.0）。期待の線を18より大きく超える突き抜けた成果（S+）は、超えた1につき0.25ずつ上乗せされ、昇格ポイントが5.0を超えます（最大10.0）。22歳までの見習いの3割は基本の分だけで、上乗せはそのまま入ります（見習いでも1.5を超えます）。同じ職位に長くいると、期待の線も少し上がります。'],
  ['能力の上限', '能力の上限は初め99です。能力が上限の近くまで伸びると、その能力の「壁」の出来事が起きます（企画の壁・交渉の壁・体力の壁…）。挑んで乗り越えると上限が110に、もう一度「極み」の出来事を乗り越えると120に上がります。失敗や見送りのあとも、2年半たてばまた巡ってきます。上限を超えて伸びた能力は、成果・判定・業務にそのまま効き、社長になると会社経営モードに持ち越します。'],
  ['動き方', '仕事に打ち込む：成果が上がり、使う能力が伸びる（2つ目・3つ目は効きが小さい）。自己研鑽：選んだ能力が伸びる。社内の付き合い：上司・同僚・役員との関係と、政治の力。取引先まわり：取引先との関係と、交渉の力。部下の面倒（主任から）：チームの力と、育成・人望。派閥の集まり（派閥に入ってから）：派閥の中の立場と、役員の覚え。休む：疲れが取れる。'],
  ['出来事', '選択肢ごとに、判定に使う能力と、うまくいく見込み（%）が出ます。能力が高いほど見込みが上がり、成功すると成果・評判・関係・昇格ポイント・実績が得られます。失敗すると失うものもあります。確実な選択肢は、得るものも小さめです。'],
  ['特殊能力', '特殊能力は、C・B・A・S のランクがある特別な力です（S はとんでもない効き目）。12の能力ごとに系統があり、その能力を使う出来事でうまくいったり、動き方（仕事・自己研鑽・付き合い・取引先・部下・派閥）を続けたりすると経験がたまり、能力の値と合わせて C → B → A と上がります。A を持って能力と経験が十分になると、S の特別な出来事が起きます。ほかに、強運・勉強家・大器晩成・ムードメーカー・宴会部長・打たれ強い・国際派・天運などがあります。判定・成果・推薦・能力の伸び・疲れ・人との関係・悪い結果の痛手に効き、社長になっても効き続けます。カスタムモードでは入社のときに自由に選べ、「能力」の画面からいつでも書き換えられます。'],
  ['業務', '四半期ごとに、部門（営業・企画・現場・管理・開発。役員からは経営）と職位に合った業務が2〜3件回ってきます（全部で90を超える種類）。比べて選ぶ・数字を決める・提案を組み立てる・優先順位をつける・おかしな所を見抜く・交渉する・対応を決める・配分する・順番を組む、の9つの型があり、会社の業種の品や客の言葉で出てきます。調べる数には限りがあり、どれを調べるかも判断のうちです。判断の出来（決めた中身が条件に合っているか）と実行の出来（能力と特殊能力）で、今期の成果・上司や取引先との関係・評判が動き、使った能力が少し伸びます。役員の大きな業務は、会社の業績にも効きます。四半期を進めるまでに判断しなかった業務は、そつなく片づけたことになります（効き目はありません）。'],
  ['社内政治', '事業部長から上は、席を争う選考が年に一度（春）あります。選ばれる見込みは、推薦の強さ（役員の覚え・派閥の後ろ盾・評判。役員になると社外取締役の信頼も）と政治の力で決まります。派閥に入ると推薦が強くなりますが、社長の交代で負けた側にいると、しばらく冷や飯を食います。57歳までに役員になれないと、役職定年です。'],
  ['グループ会社から', 'グループ会社（子会社）に入ると、子会社の社長がいちばん上です。親会社へは、出向の公募（部長まで）に通るか、子会社の社長として3年の実績を上げて親会社の役員に呼ばれるかの、どちらかです。親会社の役員の覚えは、子会社にいるあいだは上がりにくくなります。'],
  ['社長になったら', '社長に就任すると、会社員としての物語は終わりです。そのまま「会社を経営する」モードに移り、同じ会社の社長として、決算書・資金繰り・取締役会・幹部人事・新規事業に取り組めます。履歴書で会社の概要を「くわしく」決めていたときは、その事業・会社の形・本社・グループの会社のまま始まり、会社の状態は社長になったときの業績で決まります。'],
  ['会社の決め方', '履歴書の「会社の決め方」で「くわしく」を選ぶと、入社する会社を「会社を経営する」モードと同じように決められます。事業（業種をいくつでも、それぞれの規模）、入社するときの業績、グループの会社、カスタムスタート（会社の形・本社・資金）。社員から見た会社の規模は、事業の大きさ・持株会社かどうか・グループの会社の数で決まります。途中で転職すると、くわしく決めた会社を離れます。'],
];
MODALS.sHelp = a => {
  const i = a.sec || 0;
  return modalFrame('遊び方（会社で出世する）', `<div class="subtabs" role="tablist">${SH_HELP.map(([t], k) => `<button type="button" data-act="helpSec" data-sec="${k}" aria-pressed="${k === i}">${esc(t)}</button>`).join('')}</div><p style="margin-top:12px;line-height:1.9">${esc(SH_HELP[i][1])}</p>`, btn('閉じる', 'closeModal', {}, 'primary'), { size: '' });
};

Object.assign(ACTIONS, {
  shChoose: d => {
    const res = shResolve(+d.i);
    if (!res) return;
    render();
    autosave();
    if (res.toku && res.toku.length) UI.queue.unshift({ name: 'tkGet', args: { ids: res.toku } });
    showModal('sEventRes', { res });
  },
  shAdvanceGo: () => shRunAdvance(),
  shEndHist: () => { UI.tab = 's_hist'; UI.modal = null; UI.queue = []; drawModal(); render(); window.scrollTo({ top: 0 }); },
  shToKaisha: () => confirmBox('社長として会社を経営する', `「会社を経営する」モードに移り、${esc(G.co.name)}の社長として新しく始めます。会社経営モードの自動保存は上書きされます（出世モードのセーブは残ります）。`, '会社を経営する', 'shToKaishaGo'),
  shToKaishaGo: () => {
    const pack = shCareerPackUI();
    const keep = G;
    try {
      if (typeof KS_ROOT !== 'undefined') KS_ROOT = null;
      ksNewGameCustom(shKaishaOpts(pack));
      shFixSubNames();
      ksCeoAdopt(pack);
    } catch (e) { console.error(e); G = keep; toast('会社経営モードを始められませんでした：' + e.message, 'bad'); return; }
    UI.start.mode = 'kaisha'; UI.tab = 'k_dash'; UI.kFy = null; UI.kJm = null; UI.guideSel = null; UI.kUnit = null; UI.modal = null; UI.queue = [];
    render();
    window.scrollTo({ top: 0 });
    autosave();
    showModal('kIntro');
  },
});

/* ---------- 会社経営モードへの引き継ぎ ---------- */
/* 引き継ぐ荷物に、顔を足す（同期・会長・恩師は、出世モードで見ていた顔のまま） */
function shCareerPackUI() {
  const pack = shCareerPack();
  for (const x of pack.people) x.look = shLookOf(x.name, x.age);
  return pack;
}
/* 会社のつくり方：大きな会社は持株会社（ホールディングス）のグループで、本業と、同じ業界のもう一つの事業を子会社に持つ */
function shKaishaOpts(pack) {
  const coName = /株式会社|有限会社|合同会社/.test(pack.coName) ? pack.coName : `株式会社${pack.coName}`;
  // 会社の概要をくわしく決めていたら、その会社をそのまま。引き継ぐときの状態は、そのときの業績から
  if (pack.kc && Array.isArray(pack.kc.units) && pack.kc.units.length) {
    const o = Object.assign(JSON.parse(JSON.stringify(pack.kc)), { coName, ceo: pack.name, term: 10, seed: pack.seed });
    o.units = o.units.filter(x => KS_TYPES[x.type]);
    if (!o.units.length) o.units = [{ type: KS_LEGACY_TYPE.mfg, sc: 1 }];
    o.cond = (pack.perf || 0) >= 25 ? 'good' : (pack.perf || 0) <= -25 ? 'bad' : 'normal';
    if (o.form === 'gk') o.coName = coName.replace(/株式会社/, '合同会社'); else if (o.form === 'yk') o.coName = coName.replace(/株式会社/, '有限会社');
    return o;
  }
  const main = pack.type0 && KS_TYPES[pack.type0] ? pack.type0 : KS_LEGACY_TYPE[pack.ind] || KS_LEGACY_TYPE.mfg; // 転職したら、前の会社の主な事業と同じ業種
  const o = { coName, ceo: pack.name, cond: 'normal', term: 10, seed: pack.seed };
  if (pack.size === 'l') {
    const S = KS_TYPES[main];
    const rel = KS_TYPE_LIST.filter(T => T.sec === S.sec && (T.id || T.name) !== main && !T.era); // 先進事業（これから生まれる業種）は除く
    const second = rel.length ? rel[Math.floor(ksRvHash(`shHD|${pack.seed}`) * rel.length)] : null;
    o.units = [{ type: main, sc: 5 }].concat(second ? [{ type: second.id || second.name, sc: 2 }] : []);
    o.custom = { form: 'hd' };
  } else o.units = [{ type: main, sc: pack.size === 's' ? 1 : 3 }];
  return o;
}
/* 持株会社の下の子会社の名前が重なったら、二つ目からは事業の名前で呼び分ける */
function shFixSubNames() {
  if (!G || !G.group) return;
  const seen = new Set();
  for (const x of G.group.subs) {
    if (!seen.has(x.name)) { seen.add(x.name); continue; }
    const base = x.name.replace(/株式会社/g, '');
    const u = x.st && x.st.units && x.st.units[0];
    const core = u ? (KS_CO_CORE[ksS(u).eng] || ['産業']).find(c => !seen.has(base.replace(/(製作所|工業|精工|ストア|商店|マート|キッチン|ダイニング|フーズ|物産|商事|建設|工務店|メディア|コンサルティング)$/, '') + c + '株式会社')) : null;
    const name = core ? `${base.replace(/(製作所|工業|精工|ストア|商店|マート|キッチン|ダイニング|フーズ|物産|商事|建設|工務店|メディア|コンサルティング)$/, '')}${core}株式会社` : `${base}第二株式会社`;
    x.name = name; if (x.st) x.st.coName = name;
    seen.add(name);
  }
}

/* ---------- 開始画面（履歴書） ---------- */
function shStartDefaults() {
  if (!UI.start.s) UI.start.s = { name: '', co: '', ind: 'mfg', size: 'm', org: 'parent', origin: 'univ', preset: 'bal', alloc: shPresetAlloc('univ', 'bal'), custom: false, cu: Object.fromEntries(Object.keys(SH_AB).map(k => [k, 40])), face: 0, seed: '', kc: false };
  return UI.start.s;
}
function shStartStore() {
  const s = shStartDefaults();
  const v = id => { const el = document.getElementById(id); return el ? el.value : null; };
  if (v('sstName') !== null) s.name = v('sstName');
  if (v('sstCo') !== null) s.co = v('sstCo');
  if (v('sstSeed') !== null) s.seed = v('sstSeed');
}
function shStCap(s, k) { const O = SH_ORIGIN[s.origin]; return Math.floor((SH_MAX0 - SH_BASE - ((O.bonus || {})[k] || 0) - ((O.pen || {})[k] || 0)) / SH_PT); }
function shStLeft(s) { return SH_ORIGIN[s.origin].pts - sum(Object.values(s.alloc), x => x); }
/* ---------- 会社の概要をくわしく決める（会社経営モードと同じ設定を、開始画面の UI.start.k に持つ） ---------- */
function shKcCoName(k) { return ksDefaultCoName(k.units[0].type).replace(/株式会社|有限会社|合同会社/g, ''); }
function shKcDesc(k) { const n = k.units.length; return `${k.units[0].type}${n > 1 ? `ほか${n - 1}事業` : ''}`; }
function shStKcHtml() {
  const k = ksStartDefaults();
  const s = UI.start.s;
  const condDesc = c => ({ good: '業績がよく、勢いのある会社に入る。', normal: 'ふつうの会社に入る。', bad: '業績が落ちている会社に入る。立て直しの場面が多くなる。' }[c] || '');
  const co = ksStartCoHtml(k, { condN: '入社するときの会社の業績', condDesc });
  const kc = ksStartCoOpts(k);
  const size = shKcSize(kc);
  const sizeNote = `<div class="field"><span>会社の規模（社員から見て）</span><div><b>${esc(SH_SIZE[size].n)}</b><span class="small muted">　事業の大きさ・会社の形・グループの会社から決まります（年収と、昇格に要る成果が変わります）</span></div></div>`;
  const sg = typeof ksSgHtml === 'function' ? ksSgHtml(k) : '';
  const cu = typeof ksCustomHtml === 'function' ? ksCustomHtml(k) : '';
  const subNote = s.org === 'sub' && !(kc.startGroup || []).length ? '<span class="small muted">グループ会社に入るときは、下の「グループの会社」で子会社を加えると、その会社に入ります（加えないときは、名前を自動で決めます）。</span>' : '';
  return `${co}${sizeNote}${sg}${subNote}${cu}`;
}
/* 出世モードの開始画面では、グループの会社の親会社の名前は、履歴書の「会社の名前」から */
{
  const ksSgRootNameSh0 = ksSgRootName;
  ksSgRootName = function (k) {
    const s = UI.start && UI.start.mode === 'shusse' && !G ? UI.start.s : null;
    if (!s || !s.kc) return ksSgRootNameSh0(k);
    return ksSgRootNameSh0(Object.assign({}, k, { coName: (s.co || '').trim() || shKcCoName(k), coEdited: true }));
  };
}
/* 出世モードの開始画面にいるあいだは、会社経営モードの部品を押しても、履歴書の入力を消さない */
{
  const ksStartStoreSh0 = ksStartStore;
  ksStartStore = function () { ksStartStoreSh0(); if (UI.start && UI.start.mode === 'shusse' && !G) shStartStore(); };
}
function renderStartS() {
  const s = shStartDefaults();
  let meta = null;
  try { meta = JSON.parse(lsGet(LSS.meta('a')) || 'null'); } catch (e) { meta = null; }
  const cont = meta && !meta.over ? btn(`続きから（${esc(meta.ceo)}・${esc(meta.rank)}）`, 'loadAuto') : '';
  const O = SH_ORIGIN[s.origin];
  const origins = Object.entries(SH_ORIGIN).map(([k, X]) => `<button type="button" class="preset sh-origin${s.origin === k ? ' on' : ''}" data-act="shStOrigin" data-v="${k}" aria-pressed="${s.origin === k}"><b>${esc(X.n)}<span class="sh-origin-pts num">${X.pts}<span>点</span></span></b><span>${X.age}歳で入社${X.rank ? `・${SH_RANK[X.rank].n}から` : ''}</span></button>`).join('');
  const setup = `<section class="setup" aria-labelledby="setupTitle">
    <div class="setup-head"><h2 id="setupTitle">始め方</h2>${cont}</div>
    ${startModeSwitch()}
    <div class="field"><span>会社の決め方</span><div class="seg wrap" role="radiogroup"><button type="button" data-act="shStKc" data-v="0" aria-pressed="${!s.kc}">かんたん（業種と規模）</button><button type="button" data-act="shStKc" data-v="1" aria-pressed="${!!s.kc}">くわしく（会社経営モードと同じ）</button></div>${s.kc ? '<span class="small muted">事業の業種と大きさ、会社の形、本社の場所、資金、グループの会社まで、「会社を経営する」モードと同じように決めます。社長になると、この会社をそのまま経営できます。</span>' : ''}</div>
    ${s.kc ? shStKcHtml() : `<div class="field"><span>会社の業種</span><div class="seg wrap" role="radiogroup">${Object.entries(SH_IND).filter(([, X]) => !X.kc).map(([k, X]) => `<button type="button" data-act="shStInd" data-v="${k}" aria-pressed="${s.ind === k}">${esc(X.n)}</button>`).join('')}</div></div>
    <div class="field"><span>会社の規模</span><div class="seg wrap" role="radiogroup">${Object.entries(SH_SIZE).map(([k, X]) => `<button type="button" data-act="shStSize" data-v="${k}" aria-pressed="${s.size === k}">${esc(X.n)}</button>`).join('')}</div><span class="small muted">${{ s: '年収は低めで、昇格に要るポイントが15%多い（上のポストが少ない）。', m: '標準的な会社。', l: '年収が高く、昇格に要るポイントが10%少ない（ポストが多い）。' }[s.size]}</span></div>`}
    <div class="field"><span>入社する会社</span><div class="seg wrap" role="radiogroup"><button type="button" data-act="shStOrg" data-v="parent" aria-pressed="${s.org === 'parent'}">親会社（本体）</button><button type="button" data-act="shStOrg" data-v="sub" aria-pressed="${s.org === 'sub'}">グループ会社（子会社）</button></div><span class="small muted">${s.org === 'sub' ? '子会社の社員から始めます。いちばん上は子会社の社長。親会社へは、出向の公募か、子会社の社長としての実績で移ります。むずかしい道です。' : '本体に入り、担当から社長まで、まっすぐ階段を上ります。'}</span></div>
    <div class="field"><span>出自（下にあるほど、割り振れるポイントが多い）</span><div class="presets sh-origins">${origins}</div><span class="small muted">${esc(O.d)}</span></div>
    <label class="field"><span>シード（同じ数字なら同じ展開）</span><input type="text" id="sstSeed" value="${esc(s.seed)}" placeholder="空欄でランダム" inputmode="numeric"></label>
    <p class="small muted" style="margin:0">ほかのモードとは別に保存されます。社長になると、同じ会社を「会社を経営する」モードで経営できます。</p>
  </section>`;
  // 履歴書：氏名・顔・志望・能力
  const left = shStLeft(s);
  const abRow = ([k, A]) => {
    if (s.custom) {
      const v = s.cu[k];
      return `<tr><th scope="row">${A.n}${v > AB_CAP0 ? `<span class="tag brass">上限${abCapNeed(v)}</span>` : ''}<span class="small muted">${esc(A.d)}</span></th><td class="sh-al-bar"><span class="sh-al-track"><i style="width:${Math.min(100, v)}%"${v > AB_CAP0 ? ' class="over"' : ''}></i></span></td><td class="sh-al-v num">${v}</td><td class="sh-al-btn"><button type="button" class="btn sm" data-act="shCu" data-k="${k}" data-d="-5" aria-label="${A.n}を5下げる"${v <= 1 ? ' disabled' : ''}>−5</button><button type="button" class="btn sm" data-act="shCu" data-k="${k}" data-d="5" aria-label="${A.n}を5上げる"${v >= AB_CAP_MAX ? ' disabled' : ''}>＋5</button></td></tr>`;
    }
    const a = s.alloc[k] || 0, base = SH_BASE + ((O.bonus || {})[k] || 0) + ((O.pen || {})[k] || 0), v = base + a * SH_PT, cap = shStCap(s, k);
    const bn = ((O.bonus || {})[k] || 0) + ((O.pen || {})[k] || 0);
    return `<tr><th scope="row">${A.n}${bn ? `<span class="tag ${bn > 0 ? 'ok' : 'bad'}">${esc(O.n)} ${bn > 0 ? '+' : MINUS}${Math.abs(bn)}</span>` : ''}<span class="small muted">${esc(A.d)}</span></th><td class="sh-al-bar"><span class="sh-al-track"><i class="base" style="width:${base}%"></i><i style="width:${a * SH_PT}%"></i></span></td><td class="sh-al-v num">${v}</td><td class="sh-al-btn"><button type="button" class="btn sm" data-act="shAl" data-k="${k}" data-d="-1" aria-label="${A.n}を下げる"${a <= 0 ? ' disabled' : ''}>−</button><button type="button" class="btn sm" data-act="shAl" data-k="${k}" data-d="1" aria-label="${A.n}を上げる"${a >= cap || left <= 0 ? ' disabled' : ''}>＋</button></td></tr>`;
  };
  const abTable = `<table class="sh-al"><tbody>${Object.entries(SH_AB_G).map(([g, gn]) => `<tr class="sec"><td colspan="4">${gn}</td></tr>${Object.entries(SH_AB).filter(([, A]) => A.g === g).map(abRow).join('')}`).join('')}</tbody></table>`;
  const presets = s.custom
    ? `<div class="row"><span class="small muted">まとめて決める</span>${[30, 45, 60, 75, 90, 99, 110, 120].map(v => `<button type="button" class="chip" data-act="shCuAll" data-v="${v}">すべて${v}</button>`).join('')}</div>`
    : `<div class="row"><span class="small muted">ひな形</span>${Object.entries(SH_PRESET).map(([k, P]) => `<button type="button" class="chip${s.preset === k ? ' on' : ''}" data-act="shStPreset" data-v="${k}">${esc(P.n)}</button>`).join('')}<button type="button" class="chip" data-act="shAlClear">すべて戻す</button></div>`;
  const faces = `<div class="sh-faces" role="radiogroup" aria-label="見た目">${SH_FACES.map((F, i) => `<button type="button" class="sh-facebtn${s.face === i ? ' on' : ''}" data-act="shStFace" data-v="${i}" aria-pressed="${s.face === i}" aria-label="見た目 ${i + 1}"><span class="kb-face">${ksFaceSvg(shFaceLook(i, O.age), 'smile')}</span></button>`).join('')}</div>`;
  const kk = s.kc ? ksStartDefaults() : null;
  const coPh = s.kc ? shKcCoName(kk) : `${CO_PREFIX[0]}${SH_IND[s.ind].co[0]}`;
  const rireki = `<div class="appoint sh-rireki">
    <h1>履歴書</h1><div class="gametitle">会社で出世する ― 新入社員から社長へ</div>
    <table class="sh-rr"><tbody>
      <tr><th scope="row">氏名</th><td><input type="text" id="sstName" value="${esc(s.name)}" placeholder="山田 太郎" maxlength="12" aria-label="氏名"></td><td class="sh-rr-face" rowspan="3">${faces}</td></tr>
      <tr><th scope="row">学歴・職歴</th><td>${esc(O.n)}（${O.age}歳）${O.rank ? `<span class="small muted">　${SH_RANK[O.rank].n}として入社</span>` : ''}</td></tr>
      <tr><th scope="row">志望</th><td><input type="text" id="sstCo" value="${esc(s.co)}" placeholder="${esc(coPh)}" maxlength="16" aria-label="会社の名前" style="width:10em"><span class="small muted">　${s.org === 'sub' ? 'のグループ会社' : ''}（${esc(s.kc ? shKcDesc(kk) : SH_IND[s.ind].n)}）</span></td></tr>
    </tbody></table>
    <div class="sh-rr-h"><h2>自己PR（能力）</h2>${s.custom ? '<span class="sh-left">カスタム：自由に決める</span>' : `<span class="sh-left${left ? '' : ' done'}">残り <b class="num">${left}</b>／${O.pts} ポイント</span>`}</div>
    ${presets}${abTable}
    <p class="small muted" style="margin:8px 0 0">${s.custom ? '能力を1〜120のあいだで自由に決めます。100を超える能力は、壁の出来事を越えて上限を110・120に解放した形で始まります（すべて高くすれば、まず社長になれます。腕試しや、物語づくりに）。入社したあとも、「能力」の画面やメニューから書き換えられます。' : `1ポイントで能力が2上がります（初めは22。割り振りで上げられるのは${SH_MAX0}まで）。配属は、能力に合った部門に決まります。`}</p>
    <label class="sh-custom"><input type="checkbox" data-ch="shStCustom"${s.custom ? ' checked' : ''}> カスタムモード（能力と特殊能力を自由に決める）</label>
    ${s.custom ? `<div class="sh-rr-h"><h2>特殊能力</h2><span class="sh-left">${(s.tk || []).length}個</span></div>${tkPickHtml(s.tk || [], 'shStTk')}` : ''}
    <div class="start">${btn('入社する', 'shStart', {}, 'primary')}${btn('ファイルから読み込む', 'importSave')}${btn('遊び方', 'help')}</div>
  </div>`;
  return `${scene('hero', { cls: 'hero', alt: `港町の${CITY_NAME}の風景` })}<div class="startwrap${artSrc('hero') ? ' with-hero' : ''}">${setup}${rireki}</div>`;
}
Object.assign(ACTIONS, {
  shStInd: d => { shStartStore(); UI.start.s.ind = d.v; render(); },
  shStKc: d => { shStartStore(); UI.start.s.kc = d.v === '1'; render(); },
  shStSize: d => { shStartStore(); UI.start.s.size = d.v; render(); },
  shStOrg: d => { shStartStore(); UI.start.s.org = d.v; render(); },
  shStOrigin: d => { shStartStore(); const s = UI.start.s; s.origin = d.v; s.alloc = shPresetAlloc(s.origin, s.preset || 'bal'); if (!s.preset) s.preset = 'bal'; render(); },
  shStPreset: d => { shStartStore(); const s = UI.start.s; s.preset = d.v; s.alloc = shPresetAlloc(s.origin, d.v); render(); },
  shAlClear: () => { shStartStore(); const s = UI.start.s; s.preset = null; s.alloc = Object.fromEntries(Object.keys(SH_AB).map(k => [k, 0])); render(); },
  shAl: d => {
    shStartStore();
    const s = UI.start.s, k = d.k, dv = +d.d;
    const a = s.alloc[k] || 0;
    if (dv > 0 && (shStLeft(s) <= 0 || a >= shStCap(s, k))) return;
    if (dv < 0 && a <= 0) return;
    s.alloc[k] = a + dv; s.preset = null;
    render();
  },
  shCu: d => { shStartStore(); const s = UI.start.s; s.cu[d.k] = clamp((s.cu[d.k] || 40) + +d.d, 1, AB_CAP_MAX); render(); },
  shCuAll: d => { shStartStore(); const s = UI.start.s; for (const k of Object.keys(SH_AB)) s.cu[k] = +d.v; render(); },
  shStTk: d => { shStartStore(); const s = UI.start.s; s.tk = tkToggle(s.tk, d.v); render(); },
  shStFace: d => { shStartStore(); UI.start.s.face = +d.v; render(); },
  shStart: () => {
    shStartStore();
    const s = UI.start.s;
    const left = shStLeft(s);
    if (!s.custom && left > 0) { toast(`ポイントが${left}残っています。能力に割り振るか、ひな形を選んでください`, 'bad'); return; }
    const seedN = parseInt(String(s.seed).replace(/[^0-9]/g, ''), 10);
    const o = { name: (s.name || '').trim() || '山田 太郎', origin: s.origin, ind: s.ind, size: s.size, org: s.org, coName: (s.co || '').trim(), face: s.face };
    if (s.kc) { const k = ksStartDefaults(); o.kc = ksStartCoOpts(k); if (!o.coName) o.coName = shKcCoName(k); }
    if (s.custom) { o.custom = Object.assign({}, s.cu); o.toku = (s.tk || []).slice(); } else o.alloc = Object.assign({}, s.alloc);
    if (Number.isFinite(seedN)) o.seed = seedN;
    shNewGame(o);
    UI.tab = 's_desk'; UI.sHist = 'all';
    render();
    window.scrollTo({ top: 0 });
    autosave();
    showModal('sIntro');
  },
});
Object.assign(CHANGES, {
  shStCustom: el => { shStartStore(); UI.start.s.custom = el.checked; render(); },
});
