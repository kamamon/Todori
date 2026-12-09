'use strict';
/* =========================================================
 *  33b_kaisha_nbd_ui.js : 新規事業の画面（会社経営モード。エンジンは 33_kaisha_nbd.js）
 *   新規事業開発室をつくる・大きさを変える、事業の種の一覧（アイデア → 調査 → 実証 → 取締役会に提案）、
 *   事業化の提案（社内の事業か子会社か・規模）、始めた事業の様子（分社化への入口）
 * ========================================================= */

KS_TABS.splice(KS_TABS.findIndex(t => t[0] === 'k_grow') + 1, 0, ['k_nbd', '新規事業']);
Object.assign(UI, { kNbdP: null });

function ksNbdFitTag(s) { return s.fit >= 0.8 ? tag('いまの事業に近い', 'ok') : s.fit >= 0.5 ? tag('進め方が似ている', 'info') : tag('飛び地', 'warn'); }
function ksNbdGradeHtml(s) {
  const g = ksNbdGrade(s);
  const sure = s.st === 'idea' || s.st === 'study' ? 'まだぼんやり' : s.piloted ? 'ほぼ確か' : 'おおよそ';
  return `<span class="nbd-grade g-${g}" title="見込み（A〜E）">${g}</span><span class="small muted">${sure}</span>`;
}
function ksNbdCard(s) {
  const pl = ksNbdPlan(s, 0.5);
  const S = KS_TYPES[s.type];
  let acts = '';
  if (s.st === 'idea') acts = btn(`調べる（${fmtYen(ksNbdStudyCost(s))}・2か月）`, 'kNbdStudy', { v: s.id }, 'sm primary') + btn('見送る', 'kNbdDrop', { v: s.id }, 'sm ghost');
  else if (s.st === 'study') acts = `<span class="small muted">調査中（${ymLabel(s.m1 - 1)}の月末に終わる）</span>`;
  else if (s.st === 'studied') acts = btn(`実証する（月${fmtYen(ksNbdPilotCost(s))}×5か月）`, 'kNbdPilot', { v: s.id }, 'sm') + btn('取締役会に提案', 'kNbdProp', { v: s.id }, 'sm primary') + btn('見送る', 'kNbdDrop', { v: s.id }, 'sm ghost');
  else if (s.st === 'pilot') acts = `<span class="small muted">実証中（${ymLabel(s.m1 - 1)}の月末に終わる・月${fmtYen(ksNbdPilotCost(s))}）</span>` + btn('やめる', 'kNbdDrop', { v: s.id }, 'sm ghost');
  else if (s.st === 'piloted') acts = btn('取締役会に提案', 'kNbdProp', { v: s.id }, 'sm primary') + btn('見送る', 'kNbdDrop', { v: s.id }, 'sm ghost');
  else if (s.st === 'proposed') acts = btn('取締役会へ', 'tab', { tab: 'k_board' }, 'sm');
  return `<li class="nbd-card st-${s.st}"><div class="nbd-top"><span class="indico" aria-hidden="true">${S ? S.icon : '新'}</span><div style="min-width:0;flex:1"><b>${esc(s.type)}</b><div class="small muted">${S ? esc(KS_SECTORS[S.sec].n) : ''}・${ymLabel(s.m)}に発見</div></div>${tag(KS_NBD_ST[s.st], s.st === 'proposed' ? 'brass' : s.st === 'piloted' || s.st === 'studied' ? 'ok' : '')}</div>
    <div class="nbd-mid">${ksNbdFitTag(s)}<span>見込み ${ksNbdGradeHtml(s)}</span></div>
    ${pl ? `<div class="small">小さく始める場合：投資 <b>${fmtYen(pl.capex)}</b>・運転資金 ${fmtYen(pl.work)}・年商の目安 ${s.st === 'idea' || s.st === 'study' ? '<span class="muted">調査で分かる</span>' : `<b>${fmtYen(pl.annual)}</b>`}</div>` : ''}
    <div class="row" style="margin-top:8px;flex-wrap:wrap">${acts}${btn('業種の中身', 'kTbInfo', { v: s.type }, 'sm ghost')}</div></li>`;
}
KS_SCREENS.k_nbd = () => {
  const N = ksNbdBook();
  if (G.isSub) return '<h1 class="h1">新規事業</h1><div class="empty">新規事業開発は、親会社の画面で進めます。</div>';
  // 費用の重さ（前の期の経常利益とくらべる）。利益の半分を超える大きさは、会社の体力に合わない
  const lastFy = typeof ksLastFY === 'function' ? ksLastFY() : null;
  const ord = lastFy && lastFy.pl ? lastFy.pl.ord : null;
  const load = lv => { const y = ksNbdCost(lv) * 12; return ord === null ? '' : ord <= 0 ? `<span class="neg">年に${fmtYen(y)}。前の期は経常赤字です</span>` : `<span class="${y > ord * 0.5 ? 'neg' : ''}">年に${fmtYen(y)}（前の期の経常利益の${fmtNum(y / ord * 100, 0)}%${y > ord * 0.5 ? '。重すぎます' : ''}）</span>`; };
  const sizes = [1, 2, 3].map(lv => `<button type="button" class="preset${N.lv === lv ? ' on' : ''}" data-act="kNbdSet" data-v="${lv}" aria-pressed="${N.lv === lv}"><b>${KS_NBD_LV[lv].n}</b><span>毎月 ${fmtYen(ksNbdCost(lv))}（研究開発費）。種が見つかる目安は年に${fmtNum(KS_NBD_LV[lv].p * 12, 1)}件ほど</span>${load(lv)}</button>`).join('');
  if (!N.on) {
    return `<h1 class="h1">新規事業</h1><p class="lead">新しい事業の種を探し、調べ、小さく試してから、取締役会に事業化を提案する部門をつくります。社内の事業として始めることも、子会社を設立して始めることもできます。</p>
      ${typeof ksSay === 'function' ? ksSay('banto', '社長、いまの事業だけでは、いつか伸びが止まります。<b>新規事業開発室</b>をつくって、次の柱を探しませんか。まずは兼務の小さなチームからでも始められます。', { mood: 'smile', cls: 'sm' }) : ''}
      ${panel('新規事業開発室をつくる', `<div class="presets nbd-sizes">${sizes}</div><p class="note">費用は会社の大きさで変わります。種を見つけたあと、調査（1件ごとの費用）と実証（毎月の費用×5か月）にもお金がかかります。途中で大きさを変えたり、解散したりできます。</p>`)}
      ${N.seeds.some(s => s.st === 'launched') ? ksNbdLaunchedPanel() : ''}`;
  }
  const lead = typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder('nbd') : null;
  const act = ksNbdActive();
  const cols = [['アイデア', ['idea']], ['調査', ['study', 'studied']], ['実証', ['pilot', 'piloted']], ['取締役会', ['proposed']]];
  const board = `<div class="nbd-cols">${cols.map(([n, sts]) => { const ss = act.filter(s => sts.includes(s.st)); return `<section class="nbd-col"><h3>${n}<span class="small muted">${ss.length}件</span></h3>${ss.length ? `<ul class="plain">${ss.map(ksNbdCard).join('')}</ul>` : '<div class="empty sm">なし</div>'}</section>`; }).join('')}</div>`;
  const leadH = lead ? `<button type="button" class="kb-mini" data-act="kKbOpen" data-v="${lead.id}"><span class="kb-face sm">${ksFaceOfPerson(lead)}</span><span><b>${esc(lead.name)}</b><span class="small muted">室長・企画 ${Math.round(lead.ab.plan)}・出来 ${Math.round(ksKanbuScore(lead, 'nbd'))}</span></span></button>` : `<span class="neg">室長が空席</span><span class="small muted">（種が見つかりにくく、筋も落ちます）</span> ${btn('室長を決める', 'kKbPost', { v: 'nbd' }, 'sm primary')}`;
  const say = lead && typeof ksSayPerson === 'function' ? ksSayPerson(lead, '新規事業開発室長', act.some(s => s.st === 'piloted') ? '実証を終えた種があります。手ごたえのあるものは、取締役会に事業化を提案させてください。' : act.some(s => s.st === 'studied') ? '調査を終えた種があります。実証で確かめるか、そのまま提案するかを決めてください。' : act.some(s => s.st === 'idea') ? '新しい種を見つけました。筋のよさは、調べてみないと分かりません。' : 'いま、種を探しています。いまの事業に近い分野ほど、見つけやすく、うまくいきやすいです。', { cls: 'sm' }) : '';
  return `<h1 class="h1">新規事業</h1><p class="lead">新規事業開発室が、新しい事業の種を探します。調べる → 試す → 取締役会に提案、と進めるほど見込みがはっきりします。</p>
    ${say}
    <div class="grid g-side"><div class="stack">
      ${panel('事業の種', board, { flush: false })}
      ${ksNbdLaunchedPanel()}
    </div><div class="stack">
      ${panel('新規事業開発室', `${kv([['大きさ', esc(KS_NBD_LV[N.lv].n)], ['毎月の費用', `${fmtYen(ksNbdCost(N.lv))}${N.paused ? ' <span class="neg">（払えず休止中）</span>' : ''}`], ['室長', leadH], ['これまでの費用', fmtYen(N.spent)], ['始めた事業', `${N.launched || 0}件`]])}
        <h3 class="fsh">大きさを変える</h3><div class="presets nbd-sizes">${sizes}</div><div class="row" style="margin-top:8px">${btn('解散する', 'kNbdSet', { v: 0 }, 'sm ghost')}</div>`)}
      ${panel('進め方', `<ol class="small" style="margin:0;padding-left:1.3em"><li><b>探す</b>：毎月、種が見つかることがあります。いまの事業に近いほど筋がよい傾向。</li><li><b>調べる</b>：2か月の調査で、年商の目安と見込み（A〜E）がおおよそ分かります。</li><li><b>試す</b>：5か月の実証で、見込みがほぼ確かになり、始めたあとの立ち上がりもよくなります。</li><li><b>提案</b>：取締役会に事業化の議案を出します。社内の事業か、子会社かを選びます。</li><li><b>運営</b>：始めた事業は、開発室があるあいだ3年間、伴走の支援を受けます。</li></ol>`)}
    </div></div>`;
};
/* 始めた事業 */
function ksNbdLaunchedPanel() {
  const ls = G.nbd.seeds.filter(s => s.st === 'launched');
  if (!ls.length) return '';
  const row = s => {
    if (s.form === 'sub') { const sub = ksSubById(s.subId, G); return `<tr><td>${esc(s.type)}<div class="small muted">${ymLabel(s.endM)}に子会社を設立</div></td><td>${sub && !sub.gone ? esc(sub.name) : '（グループを離れた）'}</td><td class="n">${tag('子会社', 'brass')}</td><td>${btn('グループへ', 'tab', { tab: 'k_group' }, 'sm ghost')}</td></tr>`; }
    const u = ksUnit(s.uid);
    const live = u && !u.closedM;
    const ms = G.months.slice(-3);
    const sales = live && ms.length ? sum(ms, x => ((x.flowU || {})[u.id] || {}).sales || 0) / ms.length : 0;
    return `<tr><td>${esc(s.type)}<div class="small muted">${ymLabel(s.endM)}に社内で開始${live && G.m - u.nbdM0 < 36 && G.nbd.on ? '・伴走の支援中' : ''}</div></td><td>${live ? `月商 ${fmtYen(sales)}` : '撤退'}</td><td class="n">${tag('社内の事業', 'ok')}</td><td>${live ? btn('現場へ', 'kGoUnit', { u: u.id }, 'sm ghost') + (typeof ksGroupSplit === 'function' ? btn('分社化する', 'kNbdSplit', { v: u.id }, 'sm ghost') : '') : ''}</td></tr>`;
  };
  return panel('始めた事業', `<div class="tbl-wrap"><table class="t compact"><thead><tr><th>事業</th><th>いま</th><th class="n">形</th><th></th></tr></thead><tbody>${ls.map(row).join('')}</tbody></table></div><p class="note">社内で始めた事業は、育ってから「分社化」で子会社にできます（グループの画面の「グループをつくる」）。</p>`, { flush: false });
}
/* 取締役会に提案する（形と規模を決める） */
MODALS.kNbdProp = a => {
  const s = ksNbdSeed(a.id);
  if (!s || !['studied', 'piloted'].includes(s.st)) return modalFrame('事業化の提案', '<div class="empty">この種は、いま提案できません</div>', btn('閉じる', 'closeModal', {}, 'primary'));
  const P = UI.kNbdP && UI.kNbdP.id === s.id ? UI.kNbdP : (UI.kNbdP = { id: s.id, form: 'in', sc: 0.5 });
  const pl = ksNbdPlan(s, P.sc);
  const canSub = typeof ksGroupFound === 'function';
  const amt = P.form === 'sub' ? pl.need : pl.capex;
  const body = `<p class="small" style="margin:0 0 10px">「<b>${esc(s.type)}</b>」の事業化を、取締役会の議案にします。見込みは ${ksNbdGradeHtml(s)}。${s.piloted ? '' : '実証をしていないので、見込みにはまだ幅があります。'}</p>
    <div class="field"><span>始め方</span><div class="seg" role="radiogroup">${[['in', '社内の事業として'], ['sub', '子会社を設立して']].map(([k, l]) => `<button type="button" data-act="kNbdPF" data-v="${k}" aria-pressed="${P.form === k}"${k === 'sub' && !canSub ? ' disabled' : ''}>${l}</button>`).join('')}</div>
      <span class="small muted">${P.form === 'sub' ? '100%子会社をつくり、設備と運転資金を出資します。損益は連結決算に入り、うまくいかないときの損は出資の額までに限られます。' : '会社の中の新しい事業として始めます。設備を買い、人を雇います。育ってから分社化もできます。'}</span></div>
    <div class="field"><span>規模</span><div class="seg" role="radiogroup">${[[0.5, '小さく'], [1, 'ふつう'], [2, '大きく']].map(([v, l]) => `<button type="button" data-act="kNbdPS" data-v="${v}" aria-pressed="${P.sc === v}">${l}</button>`).join('')}</div></div>
    ${kv([['立ち上げの設備', fmtYen(pl.capex)], ['軌道に乗るまでの運転資金', fmtYen(pl.work)], [P.form === 'sub' ? '出資する額（議案の金額）' : '議案の金額（設備の投資）', `<b>${fmtYen(amt)}</b>`], ['年商の目安', fmtYen(pl.annual)], ['いまの現預金', `<span class="${ksB('cash') < amt ? 'neg' : ''}">${fmtYen(ksB('cash'))}</span>`]])}
    ${ksB('cash') < amt ? '<p class="callout bad">現預金が足りません。承認の前に、借入などでお金を用意する必要があります。</p>' : ''}`;
  return modalFrame('事業化を取締役会に提案する', body, btn('やめる', 'closeModal') + btn('提案する', 'kNbdPropGo', { v: s.id }, 'primary'), { sub: esc(s.type) });
};
function ksNbdDone(r, msg) { if (!r.ok) { toast(r.why, 'bad'); return false; } if (msg) toast(msg); render(); autosave(); return true; }
Object.assign(ACTIONS, {
  kNbdSet: d => { const lv = +d.v; if (lv === 0) { confirmBox('新規事業開発室を解散する', '調査・実証の途中の種は止まります。始めた事業はそのまま続きます。', '解散する', 'kNbdSetGo', { v: 0 }, true); return; } ksNbdDone(ksNbdSet(lv)); },
  kNbdSetGo: d => { closeModal(true); ksNbdDone(ksNbdSet(+d.v)); },
  kNbdStudy: d => { const r = ksNbdStudy(d.v); ksNbdDone(r, r.ok ? `調査を始めました（${fmtYen(r.cost)}）` : ''); },
  kNbdPilot: d => ksNbdDone(ksNbdPilot(d.v), '実証を始めました'),
  kNbdDrop: d => ksNbdDone(ksNbdDrop(d.v), '見送りました'),
  kNbdProp: d => { UI.kNbdP = { id: d.v, form: 'in', sc: 0.5 }; showModal('kNbdProp', { id: d.v }); },
  kNbdPF: d => { UI.kNbdP.form = d.v; drawModal(); },
  kNbdPS: d => { UI.kNbdP.sc = +d.v; drawModal(); },
  kNbdPropGo: d => { const P = UI.kNbdP; const r = ksNbdPropose(d.v, P.form, P.sc); if (!r.ok) { toast(r.why, 'bad'); return; } closeModal(true); toast('取締役会に提案しました'); UI.tab = 'k_board'; render(); autosave(); },
  kNbdSplit: d => { UI.tab = 'k_group'; UI.kGrpSec = 'make'; UI.kSplit = { u: d.v, cash: null }; render(); scrollToMain(); },
});
/* 社長室の「今月やること」に出す知らせ */
function ksNbdAlerts() {
  if (!G.nbd || !G.nbd.on) return [];
  const todo = ksNbdActive().filter(s => ['idea', 'studied', 'piloted'].includes(s.st));
  if (!todo.length) return [];
  return [{ ico: '新', t1: `新規事業の種が${todo.length}件、判断を待っています`, t2: `${esc(todo[0].type)}（${KS_NBD_ST[todo[0].st]}）${todo.length > 1 ? ' など' : ''}`, act: btn('新規事業へ', 'tab', { tab: 'k_nbd' }, 'sm') }];
}
