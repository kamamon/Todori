'use strict';
/* =========================================================
 *  34b_kaisha_board_ui.js : 取締役会の画面（会社経営モード。エンジンは 34_kaisha_board.js）
 *   議案の一覧、説明を聞いて質問し決裁する画面（担当の説明・取締役の意見・責任者）、進行中の案件、決裁の記録
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_news'), 0, ['k_board', '取締役会']);
const KS_BOARD_DEC = { ok: ['承認', 'ok'], half: ['半分の規模で承認', 'ok'], no: ['否決', 'bad'], lapse: ['取り下げ（期限切れ）', ''], back: ['差し戻し', 'warn'] };
const KS_BOARD_V = { yes: ['賛成', 'ok'], care: ['慎重', 'warn'], no: ['反対', 'bad'] };

/* 説明する人（担当の役員・部門の長）の吹き出し */
function ksBoardSayBy(it, html, mood, who) {
  if (who === 'keiri') return ksSay('keiri', html, { mood, cls: 'sm' });
  if (it.kind === 'nbd') { const p = typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder('nbd') : null; if (p) return ksSayPerson(p, '新規事業開発室長', html, { mood, cls: 'sm' }); return ksSay('banto', html, { mood, cls: 'sm' }); }
  // 事業の案件は、その事業の責任者（幹部人事で決めた人）が説明する
  const head = it.uid && KS_DEAL[it.kind].by === 'genba' && typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder(`unit:${it.uid}`) : null;
  if (head) { const P = ksKanbuPost(head.post.key); return ksSayPerson(head, P ? P.n : '事業の責任者', html, { mood, cls: 'sm' }); }
  return ksSay(KS_DEAL[it.kind].by === 'nbd' || (KS_DEAL[it.kind].by === 'genba' && it.uid) ? 'banto' : KS_DEAL[it.kind].by, html, { mood, cls: 'sm' });
}
/* 議案の説明の文 */
function ksBoardExplain(it) {
  const K = KS_DEAL[it.kind], e = it.est || {};
  if (it.kind === 'capex' && typeof ksCapexExplain === 'function') return ksCapexExplain(it);
  if (it.kind === 'subaid') { const s = ksSubById(it.sub, G); return `子会社の<b>${esc(s ? s.name : '')}</b>は、${esc(e.why || '資金が足りなくなっています')}。このままでは事業を続けられません。<b>${fmtYen(it.amt)}</b>の増資を引き受け、立て直しの時間をつくりたいと考えます。増資したお金は関係会社株式（資産）になります。`; }
  if (it.kind === 'nbd') return `新規事業開発室で${it.back ? '練り直した' : '調べてきた'}「<b>${esc(it.type)}</b>」を、${it.form === 'sub' ? '<b>100%子会社を設立</b>して' : '<b>社内の事業</b>として'}始めたいと考えます。立ち上げに<b>${fmtYen(it.amt)}</b>${it.form === 'sub' ? '（設備と運転資金を合わせた出資）' : '（設備の投資。運転資金は別に要ります）'}。軌道に乗れば、年商は${fmtYen(e.annual)}ほどの見込みです。`;
  const u = it.uid ? ksUnit(it.uid) : null;
  const what = { contract: `${esc(it.who)}から、${it.dur}か月の長期の取引の話が来ています。`, tieup: `${esc(it.who)}と業務提携を結び、販路と技術を持ち寄りたいと考えます。効果は半年ほどかけて出て、3年続く見込みです。`, campaign: `この1年、大型の販促をかけて、客足を一気に増やしたいと考えます。効果は初めが大きく、だんだん薄れます。` }[it.kind];
  const util = e.util !== null && e.util !== undefined && e.util >= 88 ? `いまの稼働は${e.util}%です。設備と人手を増やさないと、増えた分を取りこぼします。` : '';
  return `${it.back ? '（練り直した案です）' : ''}${what}${u ? `${esc(ksUName(u))}の` : ''}${e.build ? `受注のしやすさが上がり、利益率にして<b>${fmtNum(it.f * 20, 1)}ポイント</b>ほど有利になる見込みです。` : `需要が<b>${fmtNum(it.f * 100, 0)}%</b>ほど増える見込みです。`}${esc(K.payN)}に<b>${fmtYen(it.amt)}</b>かかります。見込みどおりなら、利益は期間の合計で${fmtYen(e.gp)}ほど増えます。${util}`;
}
function ksBoardCard(it) {
  const K = KS_DEAL[it.kind];
  const left = it.due - G.m;
  return `<li class="bd-item"><div class="bd-k">${tag(K.n, 'brass')}${it.back ? tag('練り直した案', 'info') : ''}<span class="small ${left <= 1 ? 'neg' : 'muted'}">${ymLabel(it.due)}の月末までに決裁</span></div>
    <div class="bd-t">${esc(it.t)}</div><div class="small muted">出るお金 <b>${fmtYen(it.amt)}</b>${it.est && it.est.pay !== undefined && it.kind !== 'subaid' ? `・回収の目安 ${it.est.pay >= 99 ? '―' : `${it.est.pay}か月`}` : ''}</div>
    <div class="row" style="margin-top:6px">${btn('説明を聞いて決裁する', 'kBoardOpen', { v: it.id }, 'sm primary')}</div></li>`;
}
KS_SCREENS.k_board = () => {
  const B = ksBoardBook();
  const open = ksBoardOpen();
  const run = B.deals.filter(d => d.st === 'run');
  const extra = typeof ksCeoPeople === 'function' && G.ceoP ? ksCeoPeople().filter(x => x.seat === 'board' || x.seat === 'chair') : [];
  const members = `<div class="bd-members">${KS_BOARD_MEMBERS.map(M => { const c = ksCastOf(M.id); return `<div class="bd-mem"><span class="kb-face sm">${ksFaceSvg(c.look, 'neutral')}</span><span><b>${esc(c.name)}</b><span class="small muted">${esc(M.n)}</span></span></div>`; }).join('')}${extra.map(x => `<div class="bd-mem"><span class="kb-face sm">${ksFaceSvg(ksCeoPersonLook(x), x.ally ? 'smile' : 'neutral')}</span><span><b>${esc(x.name)}</b><span class="small muted">${x.seat === 'chair' ? '会長（前社長）' : `${esc(x.title)}（同期${x.ally ? '・味方' : ''}）`}</span></span></div>`).join('')}</div>`;
  const dealRow = d => {
    const t = clamp(G.m - d.m0 + 1, 0, d.dur), u = d.uid ? ksUnit(d.uid) : null;
    const now = u ? (d.f * d.q * ksDealShape(d, G.m)) * 100 : 0;
    const p = d.lead && typeof ksKanbuById === 'function' ? ksKanbuById(d.lead) : null;
    return `<tr><td>${esc(d.t)}<div class="small muted">${p ? `責任者 ${esc(p.name)}` : '担当の役員'}・${fmtYen(d.amt)}</div></td><td><div class="capbar"><span style="width:${(t / d.dur * 100).toFixed(0)}%"></span></div><span class="small muted">${t}／${d.dur}か月</span></td>
      <td class="n">${d.told ? `<b class="${d.q >= 0.75 ? 'pos' : 'neg'}">見込みの${Math.round(d.q * 100)}%</b>` : '<span class="muted">報告待ち</span>'}</td><td class="n small">${d.told && now ? `いま需要 +${fmtNum(now, 1)}%` : ''}</td></tr>`;
  };
  const hist = B.hist.length ? `<div class="tbl-wrap"><table class="t compact"><thead><tr><th>月</th><th>議案</th><th>決裁</th><th class="n">金額</th><th class="n">出来</th></tr></thead><tbody>${B.hist.slice(0, 20).map(h => `<tr><td class="small">${ymLabel(h.m)}</td><td>${esc(h.t)}</td><td>${tag(KS_BOARD_DEC[h.dec][0], KS_BOARD_DEC[h.dec][1])}</td><td class="n">${h.dec === 'no' || h.dec === 'lapse' ? '―' : fmtYen(h.amt)}</td><td class="n">${h.res !== undefined ? `<span class="${h.res >= 75 ? 'pos' : 'neg'}">${h.res}%</span>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">まだ決裁した議案はありません</div>';
  const say = typeof ksSay === 'function' ? ksSay('banto', open.length ? `社長、議案が<b>${open.length}件</b>上がっています。担当の説明を聞いて、質問は2つまで。前提の堅さと最悪の場合を確かめてから、決裁をお願いします。` : '社長、いまは議案がありません。大きな話が持ち上がれば、担当から取締役会に上げます。', { mood: open.length ? 'neutral' : 'smile', cls: 'sm' }) : '';
  return `<h1 class="h1">取締役会</h1><p class="lead">大口の契約・提携・大型の販促・事業の責任者が立てた設備投資計画・子会社への増資・新規事業の事業化などの大型の案件は、取締役会にかけて決めます。説明を聞き、質問をして、承認・半分の規模・差し戻し・否決を決裁します。</p>
    ${say}
    <div class="grid g-side"><div class="stack">
      ${panel('議案', open.length ? `<ul class="plain bd-list">${open.map(ksBoardCard).join('')}</ul>` : '<div class="empty">決裁を待つ議案はありません</div>', { aside: open.length ? `<span class="badge alert">${open.length}</span>` : '' })}
      ${panel('進行中の案件', run.length ? `<div class="tbl-wrap"><table class="t compact"><thead><tr><th>案件</th><th>進み</th><th class="n">出来</th><th class="n"></th></tr></thead><tbody>${run.map(dealRow).join('')}</tbody></table></div><p class="note">出来は、始めてから半年ほど（販促は3か月）で報告が上がります。見込みの100%なら、説明どおりの効果です。</p>` : '<div class="empty">進行中の案件はありません</div>', { flush: false })}
      ${panel('決裁の記録', hist, { flush: true })}
    </div><div class="stack">
      ${panel('取締役会の信任', `<div class="capbar${B.trust < 40 ? ' over' : ''}" role="meter" aria-valuenow="${Math.round(B.trust)}" aria-valuemin="0" aria-valuemax="100" aria-label="信任"><span style="width:${Math.round(B.trust)}%"></span></div><p class="small" style="margin:6px 0 0"><b>${Math.round(B.trust)}</b>／100　${B.trust >= 70 ? '社長の判断は信頼されています。' : B.trust >= 40 ? 'ふつうです。' : '判断に疑問が出ています。社外取締役は慎重になります。'}</p><p class="note">案件の成功で上がり、失敗や、反対の多い議案を押し切ったとき、決裁しないまま期限を過ぎたときに下がります。</p>`)}
      ${panel('取締役', members)}
    </div></div>`;
};
/* 議案の説明を聞いて決裁する */
MODALS.kBoard = a => {
  const it = ksBoardItem(a.id);
  if (!it || it.status !== 'open') return modalFrame('取締役会', '<div class="empty">この議案は、もう決裁が済んでいます</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const K = KS_DEAL[it.kind], e = it.est || {};
  const after = ksB('cash') - it.amt;
  const rows = [
    ['出るお金', `<b>${fmtYen(it.amt)}</b>（${esc(K.payN)}）`],
    it.kind === 'capex' && it.plan ? ['計画', `${esc(it.plan.title)}${it.plan.capUp ? `（能力 +${Math.round(it.plan.capUp * 100)}%）` : ''}・${it.plan.lead ? `完成まで${it.plan.lead}か月` : 'すぐに使える'}${it.who ? `・立てた人 ${esc(it.who)}` : ''}`] : null,
    it.kind === 'capex' && it.est ? ['いまの稼働', `${it.est.util}%`] : null,
    it.f ? [e.build ? '受注のしやすさ' : it.kind === 'capex' ? (it.plan && it.plan.mode === 'sys' ? '需要の増え方（見込み）' : '新しい能力を埋める営業（見込み）') : '需要の増え方（見込み）', e.build ? `利益率にして +${fmtNum(it.f * 20, 1)}ポイント` : `+${fmtNum(it.f * 100, 0)}%`] : null,
    it.dur ? ['期間', `${it.dur}か月${it.ramp ? `（初めの${it.ramp}か月は立ち上がり）` : it.kind === 'campaign' ? '（だんだん薄れる）' : ''}`] : null,
    e.gp ? ['増える利益の見込み', `${fmtYen(e.gp)}（${it.kind === 'capex' ? '5年の合計' : '期間の合計'}）`] : null,
    e.annual ? ['年商の見込み', fmtYen(e.annual)] : null,
    e.pay !== undefined && it.kind !== 'subaid' ? ['回収の目安', e.pay >= 99 ? '―' : `${e.pay}か月`] : null,
    ['払ったあとの現預金', `<span class="${after < 0 ? 'neg' : ''}">${fmtYen(after)}</span>（いま ${fmtYen(ksB('cash'))}）`],
  ];
  const asked = it.asked.map(x => `<div class="bd-qa"><p class="bd-q">社長：${esc(KS_BOARD_Q[x.q][0])}</p>${ksBoardSayBy(it, esc(x.ans), x.tone === 'bad' ? 'worry' : x.tone === 'good' ? 'smile' : 'neutral', x.q === 'cash' ? 'keiri' : null)}</div>`).join('');
  const left = 2 - it.asked.length;
  const qs = left > 0 ? `<div class="row" style="flex-wrap:wrap">${Object.entries(KS_BOARD_Q).filter(([q]) => !it.asked.some(x => x.q === q)).map(([q, [t]]) => btn(t, 'kBoardAsk', { v: it.id, q }, 'sm ghost')).join('')}</div><p class="small muted" style="margin:4px 0 0">質問はあと${left}つ（1つの議案に2つまで）</p>` : '<p class="small muted" style="margin:0">質問は2つ聞きました。決裁をお願いします。</p>';
  const ops = ksBoardOpinions(it);
  const opH = `<ul class="plain bd-ops">${ops.map(o => { const x = o.pid && typeof ksCeoPerson === 'function' ? ksCeoPerson(o.pid) : null; const c = x ? { name: x.name, look: ksCeoPersonLook(x) } : ksCastOf(o.id); return `<li><span class="kb-face sm">${ksFaceSvg(c.look, o.v === 'no' ? 'worry' : o.v === 'yes' ? 'smile' : 'neutral')}</span><div><b>${esc(c.name)}</b> <span class="small muted">${esc(o.n)}</span> ${tag(KS_BOARD_V[o.v][0], KS_BOARD_V[o.v][1])}<div class="small">「${esc(o.why)}」</div></div></li>`; }).join('')}</ul>`;
  const cnt = v => ops.filter(o => o.v === v).length;
  const canLead = !['subaid', 'nbd'].includes(it.kind) && G.kanbu && typeof ksKanbuList === 'function';
  const lead = canLead ? `<label class="field"><span>案件の責任者（幹部を付けると、その人の力で出来が上下します）</span><select id="bdLead"><option value="">担当の役員に任せる</option>${ksKanbuList().filter(p => !(p.loan && p.loan.to === 'out')).sort((x, y) => ksKanbuScore(y, 'deal') - ksKanbuScore(x, 'deal')).slice(0, 10).map(p => `<option value="${p.id}">${esc(p.name)}（${KS_KANBU_RANK[p.rk].n}・この案件での出来 ${Math.round(ksKanbuScore(p, 'deal'))}）</option>`).join('')}</select></label>` : '';
  const body = `${ksBoardSayBy(it, ksBoardExplain(it), 'neutral')}
    ${kv(rows)}
    <h3 class="fsh">質問する</h3>${asked}${qs}
    <h3 class="fsh">取締役の意見<span class="small muted">　賛成 ${cnt('yes')}・慎重 ${cnt('care')}・反対 ${cnt('no')}</span></h3>${opH}
    ${lead}`;
  const half = !['subaid', 'nbd'].includes(it.kind) && !(it.kind === 'capex' && it.plan && it.plan.mode !== 'eq');
  const foot = `${btn('否決', 'kBoardDec', { v: it.id, d: 'no' }, 'ghost')}${it.back < 1 ? btn('差し戻す（練り直し）', 'kBoardDec', { v: it.id, d: 'back' }, 'ghost') : ''}${half ? btn('半分の規模で承認', 'kBoardDec', { v: it.id, d: 'half' }) : ''}${btn('承認する', 'kBoardDec', { v: it.id, d: 'ok' }, 'primary')}`;
  return modalFrame(esc(it.t), body, foot, { size: 'wide', sub: `取締役会の議案・${K.n}・${ymLabel(it.due)}の月末までに決裁` });
};
Object.assign(ACTIONS, {
  kBoardOpen: d => showModal('kBoard', { id: d.v }),
  kBoardAsk: d => { const r = ksBoardAsk(d.v, d.q); if (!r.ok) toast(r.why, 'bad'); drawModal(); },
  kBoardDec: d => {
    const sel = $('#bdLead');
    const it = ksBoardItem(d.v);
    const r = ksBoardDecide(d.v, d.d, sel && sel.value ? sel.value : null);
    if (!r.ok) { toast(r.why, 'bad'); return; }
    closeModal(true);
    toast(r.back ? '差し戻しました。翌月、練り直した案が上がります' : d.d === 'no' ? '否決しました' : `承認しました${d.d === 'half' ? '（半分の規模）' : ''}`);
    if (it && it.kind === 'nbd' && r.seed && r.seed.uid) UI.kUnit = r.seed.uid;
    render(); autosave();
  },
});
/* 社長室の「今月やること」に出す知らせ */
function ksBoardAlerts() {
  const open = ksBoardOpen();
  if (!open.length) return [];
  const soon = open.some(it => it.due - G.m <= 1);
  return [{ ico: '議', cls: soon ? 'warn' : '', t1: `取締役会の議案が${open.length}件あります`, t2: `${esc(open[0].t)}${open.length > 1 ? ' など' : ''}。説明を聞いて決裁します${soon ? '（期限が近いものがあります）' : ''}`, act: btn('取締役会へ', 'tab', { tab: 'k_board' }, 'sm primary') }];
}

/* 遊び方に「幹部人事・取締役会・新規事業」を足す */
if (typeof HELP_K !== 'undefined') HELP_K.push(['幹部・取締役会・新規事業', `<p>会社が育つと、社長ひとりでは見きれなくなります。人に任せ、大きな案件を取締役会で決め、次の柱を探す3つの画面があります。</p>
  <ul><li><b>幹部人事</b>（人と組織）：課長から本部長までの一人ひとりを見て、ポスト・昇格・出向を決めます。力のある人を事業の責任者や課長に就けると、その事業の需要が上がります。職位より一つ上の「背伸びのポスト」、年数の足りないうちの「抜擢」、社外やグループ会社への「出向」は、人を早く育てます。業績の悪いグループ会社に力のある人を社長として送ると、立て直しが進みます。やる気の低いままの優秀な人は、会社を去ることがあります。</li>
  <li><b>取締役会</b>（経営）：数か月に一度、大型の案件（長期契約・業務提携・販促・子会社への増資・新規事業の事業化）が議案として上がります。担当の説明を聞き、質問を2つまでして、承認・半分の規模で承認・差し戻し・否決を決裁します。説明には少し上ぶれがあり、隠れた難点は質問で見抜けます。結果は半年後に報告されます。</li>
  <li><b>新規事業</b>（成長と学び）：新規事業開発室をつくると、新しい事業の種が見つかります。調べる → 試す → 取締役会に提案、と進めるほど見込みが確かになり、承認されると社内の事業か子会社として始まります。開発室の費用は毎月の研究開発費です。会社の体力に合った大きさにしましょう。</li></ul>`]);
