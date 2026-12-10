'use strict';
/* =========================================================
 *  34_kaisha_board.js : 取締役会と大型の案件（会社経営モード。画面は 34b_kaisha_board_ui.js）
 *   ・大型の案件（大口の長期契約・業務提携・大型の販促・子会社への増資・新規事業の事業化）は、
 *     担当の役員や部門から取締役会に議案として上がる。社長は説明を受け、質問をして（1つの議案に2つまで）、決裁する
 *   ・議案には、説明には出てこない本当の出来（見込みに対して何割か）と、隠れた難点があることがある。
 *     質問で前提の堅さ・最悪の場合・資金繰りを確かめられる。差し戻すと、翌月に練り直した案が出る（1回まで）
 *   ・取締役（専務・経理担当・総務担当・社外2人）は、それぞれの立場で賛成・慎重・反対の意見を言う
 *   ・決裁：承認／半分の規模で承認／差し戻し／否決。承認した案件はお金が出て、需要への掛け算（ksDealAdj）として数字に効く
 *   ・案件の責任者に幹部（32_kaisha_kanbu.js）を付けると、その人の力で出来が上下する
 *   ・取締役会の信任：多数の意見に逆らった決裁や、案件の失敗で下がり、成功で上がる
 *  乱数は拡張の並び（rand2）
 * ========================================================= */

const KS_DEAL = {
  contract: { n: '大口の長期契約', eng: ['mfg', 'trade', 'pro', 'trans', 'subs', 'cap'], acct: 'fees', by: 'genba', payN: '受け入れの準備（人の手当て・設備の手直し・契約の費用）' },
  tieup: { n: '業務提携', eng: null, acct: 'fees', by: 'banto', payN: '提携の準備と共同の取り組みの費用' },
  campaign: { n: '大型の販促', eng: ['shop', 'rest', 'subs', 'cap', 'trade'], acct: 'ads', by: 'genba', payN: '広告・催し・販促物の費用' },
  subaid: { n: '子会社への増資', eng: null, by: 'keiri', payN: '増資の引受け（関係会社株式）' },
  nbd: { n: '新規事業の事業化', eng: null, by: 'nbd', payN: '立ち上げの設備と運転資金' },
};
/* 需要が増えたときに利益として残る割合の目安（年商×需要の増え方 に対して。事業の型ごと。会社を何社も動かして測った値を控えめに丸めたもの） */
const KS_DEAL_C = { shop: 0.15, rest: 0.3, mfg: 0.1, build: 0.1, trade: 0.06, pro: 0.13, subs: 0.25, cap: 0.45, trans: 0.5 };
/* 効き目の続く長さ（年に直したもの） */
function ksDealYears(kind, dur, ramp) { return kind === 'campaign' ? dur / 24 : (dur - (ramp || 0) / 2) / 12; }
/* 隠れた難点 */
const KS_DEAL_TRAP = {
  contract: ['相手先の資金繰りが苦しい', '契約の途中で打ち切られ、売掛金の一部が回収できなくなるおそれ'],
  tieup: ['相手の会社が本気ではない', '効果が見込みの半分ほどにとどまるおそれ'],
  campaign: ['時期と売り場の準備が合っていない', '効果が見込みの6割ほどにとどまるおそれ'],
};
const KS_BOARD_Q = {
  num: ['数字の前提は、どこまで堅いか', '担当'],
  risk: ['最悪の場合、何が起きるか', '担当'],
  cash: ['払ったあとの資金繰りは大丈夫か', '経理'],
};
/* 取締役（社長のほか）。stance：攻め・財務・法務と信用・現場 */
const KS_BOARD_MEMBERS = [
  { id: 'banto', n: '専務', stance: 'grow' }, { id: 'keiri', n: '取締役（経理担当）', stance: 'fin' }, { id: 'somu', n: '取締役（総務担当）', stance: 'safe' },
  { id: 'out1', n: '社外取締役（元銀行）', stance: 'bank' }, { id: 'out2', n: '社外取締役（弁護士）', stance: 'law' },
];

function ksBoardBook() { if (!G.board) G.board = { seq: 0, items: [], hist: [], deals: [], trust: 60, genM: G.m }; return G.board; }
/* 決裁を待つ議案（差し戻した議案は、翌月に練り直して上がる） */
function ksBoardOpen() { return G.board ? G.board.items.filter(x => x.status === 'open' && (x.holdM ?? -1) < G.m) : []; }
function ksBoardItem(id) { return G.board ? G.board.items.find(x => x.id === id) || null : null; }
/* 議案をつくる。o：{ uid, f 見込みの需要の増え方, dur 月数, ramp, amt 出るお金, sub 子会社, seed 新規事業の種, form, sc } */
function ksBoardPropose(kind, o = {}) {
  const B = ksBoardBook(), K = KS_DEAL[kind];
  const u = o.uid ? ksUnit(o.uid) : null;
  const it = { id: 'B' + (++B.seq), kind, m: G.m, due: G.m + 2, status: 'open', asked: [], back: 0, uid: o.uid || null, by: K.by };
  if (kind === 'subaid') {
    Object.assign(it, { t: `${o.name}への増資（${fmtYen(o.amt)}）`, amt: o.amt, sub: o.sub, q: 1, trap: false, est: { why: o.why } });
  } else if (kind === 'nbd') {
    Object.assign(it, { t: `新規事業「${o.type}」の事業化`, amt: o.amt, seed: o.seed, form: o.form, sc: o.sc, q: o.q, trap: false, est: { annual: o.annual, gp: o.annual * 0.25, pay: o.pay }, type: o.type, due: G.m + 3 });
  } else {
    const A = Math.max(u ? ksUnitSales12(u) : ksAnnualSales(), 1e7);
    const c = KS_DEAL_C[u ? ksS(u).eng : 'shop'] || 0.13;
    const yrs = ksDealYears(kind, o.dur, o.ramp);
    const extra = A * o.f * yrs; // 期間のあいだに増える需要（売上にして）の見込み
    const gp = extra * c; // そのうち利益として残る見込み
    const util = u && u.kpi ? (u.kpi.util ?? u.kpi.occ ?? u.kpi.lf ?? null) : null;
    Object.assign(it, { t: `${u ? ksUName(u) + '：' : ''}${K.n}`, f: o.f, dur: o.dur, ramp: o.ramp || 0, amt: niceAmount(o.amt), q: o.q, trap: !!o.trap, who: o.who || '',
      est: { extra: Math.round(extra), gp: Math.round(gp), pay: gp > 0 ? Math.round(o.amt / (gp / Math.max(1, o.dur))) : 99, util: typeof util === 'number' && isFinite(util) ? Math.round(util * 100) : null, build: !!u && ksS(u).eng === 'build' } });
  }
  B.items.push(it);
  return it;
}
/* 質問する（1つの議案に2つまで）。答えは、本当の出来と隠れた難点から（担当の説明には少しぶれがある） */
function ksBoardAsk(id, q) {
  const it = ksBoardItem(id);
  if (!it || it.status !== 'open') return { ok: false, why: '議案がありません' };
  if (it.asked.some(a => a.q === q)) return { ok: false, why: 'その質問はもうしました' };
  if (it.asked.length >= 2) return { ok: false, why: '質問は1つの議案に2つまでです（時間に限りがあります）' };
  let ans = '', tone = 'info';
  if (q === 'num') {
    const seen = it.q + (ksRvHash(`bq|${G.seed}|${it.id}`) - 0.5) * 0.16; // 説明のぶれ
    ans = seen >= 1.08 ? '前提は手堅く置いています。見込みを上回る余地もあります。' : seen >= 0.88 ? '前提は標準的です。見込みの前後に収まると考えています。' : seen >= 0.68 ? '正直に申し上げて、前提はやや強気です。見込みの7〜8割と見ておくのが安全です。' : '前提はかなり強気です。見込みの半分ほどになることも考えられます。';
    tone = seen >= 0.88 ? 'good' : seen >= 0.68 ? 'warn' : 'bad';
    it.seen = seen;
  } else if (q === 'risk') {
    const T = KS_DEAL_TRAP[it.kind];
    if (it.trap && T) { ans = `気がかりが一つあります。${T[0]}点です。${T[1]}があります。`; tone = 'bad'; it.trapSeen = true; }
    else { ans = it.kind === 'subaid' ? '増資しても事業が持ち直さなければ、株式の評価損になります。立て直しの責任者を決めておくべきです。' : it.kind === 'nbd' ? '立ち上げの売上が見込みに届かないと、1〜2年は赤字が続きます。撤退の目安を決めておきます。' : '大きな難点は見当たりません。最悪でも、出したお金が戻らない範囲です。'; tone = 'good'; it.trapSeen = false; }
  } else if (q === 'cash') {
    const after = ksB('cash') - it.amt, fix = ksMonthlyFixedOut();
    const mo = fix > 0 ? after / fix : 99;
    ans = `払ったあとの現預金は${fmtYen(after)}。毎月の決まった支払の${fmtNum(Math.max(0, mo), 1)}か月分です。${mo < 1.5 ? '資金繰りが苦しくなります。借入の手当てが先です。' : mo < 3 ? '少し薄くなります。半分の規模にするか、借入を合わせて考えたいところです。' : '手元の資金で無理なく払えます。'}`;
    tone = mo < 1.5 ? 'bad' : mo < 3 ? 'warn' : 'good';
  } else return { ok: false, why: 'その質問はできません' };
  it.asked.push({ q, ans, tone });
  return { ok: true, ans, tone };
}
/* 取締役の意見（v：yes 賛成・care 慎重・no 反対） */
function ksBoardOpinions(it) {
  const after = ksB('cash') - it.amt, fix = Math.max(1, ksMonthlyFixedOut());
  const mo = after / fix;
  const pay = it.est && it.est.pay !== undefined ? it.est.pay : 24;
  const big = it.amt > ksAnnualSales() * 0.08;
  const B = ksBoardBook();
  return KS_BOARD_MEMBERS.map(M => {
    let v = 'yes', why = '';
    if (M.stance === 'grow') { v = pay > 36 ? 'care' : 'yes'; why = pay > 36 ? '回収に時間がかかりすぎる。条件を詰めたい' : '攻めるべき時です。機会を逃したくない'; }
    else if (M.stance === 'fin') { v = mo < 1.5 ? 'no' : mo < 3 || pay > 24 ? 'care' : 'yes'; why = mo < 1.5 ? '払うと手元の資金が足りなくなる' : mo < 3 ? '資金が薄くなる。規模を抑えたい' : pay > 24 ? '回収まで2年を超える。数字をもう一度確かめたい' : '資金も回収の見込みも問題ない'; }
    else if (M.stance === 'safe') { v = it.back === 0 && big ? 'care' : 'yes'; why = v === 'care' ? '大きな話なので、現場の負担を確かめてから決めたい' : '社内の体制は整えられます'; }
    else if (M.stance === 'bank') { v = (G.grade || 5) >= 8 ? 'no' : big || B.trust < 40 ? 'care' : 'yes'; why = (G.grade || 5) >= 8 ? '銀行の格付が低いいま、大きなお金を出すべきではない' : big ? '年商に対して大きい。失敗したときの備えを聞きたい' : '身の丈に合った投資だと思う'; }
    else { v = it.trapSeen === true ? 'no' : it.trapSeen === false ? 'yes' : 'care'; why = it.trapSeen === true ? '難点がはっきりした以上、このままでは賛成できない' : it.trapSeen === false ? 'リスクの説明に納得した' : '最悪の場合の説明をまだ聞いていない'; }
    return { id: M.id, n: M.n, v, why };
  }).concat(typeof ksCeoBoardExtra === 'function' && G.ceoP ? ksCeoBoardExtra(it) : []); // 取締役の席にいる同期・会長（出世モードから引き継いだとき）
}
/* 決裁。dec：ok 承認・half 半分の規模で承認・back 差し戻し・no 否決。lead：案件の責任者（幹部の id） */
function ksBoardDecide(id, dec, lead) {
  const B = ksBoardBook(), it = ksBoardItem(id);
  if (!it || it.status !== 'open') return { ok: false, why: '議案がありません' };
  const ops = ksBoardOpinions(it);
  const yes = ops.filter(o => o.v === 'yes').length, no = ops.filter(o => o.v === 'no').length;
  if (dec === 'back') {
    if (it.back >= 1) return { ok: false, why: '差し戻しは1回までです。承認するか、否決してください' };
    it.back++; it.due = G.m + 3; it.asked = []; it.holdM = G.m;
    // 練り直し：難点は半分の確率で手当てされ、出来も少し上がる
    if (it.trap && chance2(0.5)) { it.trap = false; it.fixed = true; }
    it.q = Math.min(1.5, it.q + 0.06);
    delete it.trapSeen; delete it.seen;
    return { ok: true, back: true };
  }
  if (dec === 'no') {
    it.status = 'no'; it.doneM = G.m;
    if (yes >= 4) B.trust = clamp(B.trust - 2, 0, 100);
    if (it.kind === 'nbd' && typeof ksNbdBoardResult === 'function') ksNbdBoardResult(it, false);
    B.hist.unshift({ id: it.id, m: G.m, t: it.t, dec: 'no', amt: it.amt });
    return { ok: true };
  }
  const half = dec === 'half';
  if (half && (it.kind === 'subaid' || it.kind === 'nbd' || (it.kind === 'capex' && it.plan && it.plan.mode !== 'eq'))) return { ok: false, why: 'この議案は、半分の規模にはできません' };
  const amt = half ? niceAmount(it.amt * 0.5) : it.amt;
  if (ksB('cash') < amt) return { ok: false, why: `現預金が足りません（要る額 ${fmtYen(amt)}）。借入を先にするか、差し戻してください` };
  let res = { ok: true };
  let paid = amt;
  if (it.kind === 'capex' && typeof ksCapexExec === 'function') {
    const r = ksCapexExec(it, half, lead); // 設備投資計画（34c_kaisha_capex.js）：設備は固定資産になる
    if (!r.ok) return r;
    paid = r.amt;
  } else if (it.kind === 'subaid') {
    const r = ksGroupInject(it.sub, amt);
    if (!r.ok) return r;
  } else if (it.kind === 'nbd') {
    const r = ksNbdLaunch(it);
    if (!r.ok) return r;
    res = Object.assign(res, r);
  } else {
    const K = KS_DEAL[it.kind];
    ksPost('dealPay', [[K.acct, amt, 0], ['cash', 0, amt]], { cf: 'exp', u: it.uid || 'HQ', desc: `${K.n}の${K.payN}`, key: it.id });
    let q = it.q;
    const p = lead && typeof ksKanbuById === 'function' ? ksKanbuById(lead) : null;
    if (p) { q += 0.12 * clamp((ksKanbuScore(p, 'deal') - 50) / 35, -1, 1); p.boostM = Math.max(p.boostM || 0, G.m + 9); p.log.push([G.m, `案件の責任者（${it.t}）`]); }
    B.deals.push({ id: it.id, kind: it.kind, uid: it.uid, t: it.t, m0: G.m + 1, dur: it.dur, ramp: it.ramp, f: it.f * (half ? 0.55 : 1), q: clamp(q, 0.2, 1.6), trap: it.trap, lead: p ? p.id : null, amt, st: 'run', told: false });
  }
  it.status = half ? 'half' : 'ok'; it.doneM = G.m; it.paid = paid;
  // 多数の意見に逆らった決裁は、信任が下がる
  if (no >= 3) B.trust = clamp(B.trust - 5, 0, 100); else if (no >= 2 && !half) B.trust = clamp(B.trust - 2, 0, 100);
  B.hist.unshift({ id: it.id, m: G.m, t: it.t, dec: it.status, amt: paid });
  if (B.hist.length > 60) B.hist.length = 60;
  ksNews(`取締役会：「${it.t}」を${half ? '半分の規模で' : ''}承認しました（${fmtYen(paid)}）`, 'info');
  if (paid >= ksAnnualSales() * 0.05 && typeof ksHistAdd === 'function') ksHistAdd('note', `取締役会で「${it.t}」を決裁`, `${fmtYen(paid)}の案件を${half ? '半分の規模で' : ''}承認`);
  return res;
}
/* 売掛金の貸倒れ（事業 uid の売掛金から want まで）。売掛金の明細（G.ar）と帳簿の両方を減らす */
function ksBoardWriteOff(uid, want, desc) {
  let left = Math.round(want), amt = 0;
  for (const x of G.ar) {
    if (left <= 0) break;
    if (x.fee || (uid && x.u && x.u !== uid)) continue;
    const a = Math.min(Math.floor(x.amt), left);
    if (a <= 0) continue;
    x.amt -= a; left -= a; amt += a;
  }
  G.ar = G.ar.filter(x => x.amt > 0);
  if (amt <= 0) return 0;
  const useAllow = Math.min(amt, ksB('allow'));
  ksPost('badDebt', [['allow', useAllow, 0], ['badDebt', amt - useAllow, 0], ['ar', 0, amt]], { u: uid || 'HQ', desc });
  return amt;
}
/* 案件の形（その月の効き目の割合 0〜1） */
function ksDealShape(d, m) {
  const t = m - d.m0;
  if (t < 0 || t >= d.dur || d.st === 'fail') return 0;
  if (d.kind === 'campaign') return 1 - t / d.dur;
  return d.ramp ? Math.min(1, (t + 1) / d.ramp) : 1;
}
/* その月の、事業の需要への掛け算（承認した案件の分） */
function ksDealAdj(u, m = G.m) {
  if (!G || !G.board || !G.board.deals.length) return 1;
  let f = 1;
  for (const d of G.board.deals) if (d.st === 'run' && (!d.uid || d.uid === u.id)) f *= 1 + d.f * d.q * ksDealShape(d, m);
  return f;
}
/* 工事の事業：提携や指名で、同じ利益率でも受注しやすくなる（落札のしやすさの足し算。需要の10%＝利益率2ポイント分） */
function ksDealMu(u) {
  if (!G || G.hist || !G.board || !G.board.deals.length) return 0;
  let x = 0;
  for (const d of G.board.deals) if (d.st === 'run' && (!d.uid || d.uid === u.id)) x += d.f * d.q * ksDealShape(d, G.m) * 0.2;
  return x;
}
/* 新しい議案を出す（数か月に一度。事業の型に合うもの） */
function ksBoardGen() {
  const B = ksBoardBook();
  const us = ksActiveUnits();
  if (!us.length || ksBoardOpen().length >= 3) return;
  // 子会社の資金が尽きそうなら、増資の議案
  if (typeof ksCSubs === 'function') for (const s of ksCSubs(G)) {
    if (s.parent || !s.st || B.items.some(x => x.kind === 'subaid' && x.sub === s.id && (x.status === 'open' || G.m - x.m < 12))) continue;
    const cash = s.st.bal.cash || 0, fix = ksWith(s.st, () => ksMonthlyFixedOut());
    const eq = ksWith(s.st, () => ksB('capital') + ksB('capSurplus') + ksB('legalRes') + ksB('re'));
    if (cash < fix * 1.2 || eq < 0) {
      const amt = niceAmount(Math.max(fix * 6, -eq * 1.2, 1000e4));
      if (ksB('cash') > amt * 1.2) { ksBoardPropose('subaid', { sub: s.id, name: s.name, amt, why: eq < 0 ? '債務超過になっています' : '手元の資金が1か月分ほどしかありません' }); ksNews(`取締役会：${s.name}への増資の議案が上がりました`, 'info'); return; }
    }
  }
  if (G.m - B.genM < 2 || !chance2(0.34)) return;
  B.genM = G.m;
  // 事業を選ぶ（売上の大きい事業ほど）
  const w = us.map(u => Math.max(1, ksUnitSales12(u)));
  let r = rand2() * sum(w, x => x), u = us[0];
  for (let i = 0; i < us.length; i++) { r -= w[i]; if (r <= 0) { u = us[i]; break; } }
  const eng = ksS(u).eng;
  // 工事の事業は、指名や特命で受注しやすくなる提携だけ（引き合いの数を増やしても、現場の手が足りなければ受けられないため）
  const kinds = eng === 'build' ? ['tieup'] : Object.keys(KS_DEAL).filter(k => !['subaid', 'nbd'].includes(k) && (!KS_DEAL[k].eng || KS_DEAL[k].eng.includes(eng)));
  const kind = kinds[Math.floor(rand2() * kinds.length)];
  const A = Math.max(ksUnitSales12(u), 1e7), c = KS_DEAL_C[eng] || 0.13;
  const q = clamp(0.95 + (rand2() - 0.5) * 0.9 + (rand2() - 0.5) * 0.3, 0.3, 1.5);
  const trap = chance2(0.26);
  let o;
  if (kind === 'contract') o = { f: uni2(0.06, 0.14), dur: 12 + 6 * Math.floor(rand2() * 3), ramp: 2 };
  else if (kind === 'tieup') o = { f: uni2(0.03, 0.08), dur: 36, ramp: 6 };
  else o = { f: uni2(0.06, 0.13), dur: 12, ramp: 0 };
  // 出るお金：見込みどおりなら増える利益の、5〜8割
  o.amt = Math.max(50e4, A * o.f * ksDealYears(kind, o.dur, o.ramp) * c * uni2(0.45, 0.8));
  const who = `${pick2(typeof CO_PREFIX !== 'undefined' ? CO_PREFIX : ['東和', '大栄', '三共'])}${pick2(['商事', '工業', 'ホールディングス', '物産', '電機', '運輸', '食品'])}`;
  const it = ksBoardPropose(kind, Object.assign(o, { uid: u.id, q, trap: trap && !!KS_DEAL_TRAP[kind], who }));
  ksNews(`取締役会：「${it.t}」の議案が上がりました（${fmtYen(it.amt)}）。${ymLabel(it.due)}までに決裁します`, 'info');
}
/* 毎月（月末を締めたあと）：案件の難点・中間報告・終わり、期限切れの議案、新しい議案 */
function ksBoardMonth() {
  if (G.hist || G.isSub) return;
  const B = ksBoardBook();
  for (const d of B.deals) {
    if (d.st !== 'run') continue;
    const u = d.uid ? ksUnit(d.uid) : null;
    const t = G.m - d.m0;
    const A = u ? Math.max(ksUnitSales12(u), 1e7) : ksAnnualSales();
    if (d.uid && (!u || u.closedM)) { d.st = 'done'; d.endM = G.m; continue; }
    // 隠れた難点が表に出る
    if (d.trap && !d.trapDone) {
      if (d.kind === 'contract' && t >= 3 && chance2(0.09)) {
        const loss = ksBoardWriteOff(d.uid, niceAmount(A * d.f / 12 * 0.8), `長期契約の相手先の破綻（${d.t}）`);
        d.st = 'fail'; d.trapDone = true; d.endM = G.m;
        B.trust = clamp(B.trust - 5, 0, 100);
        ksNews(`「${d.t}」の相手先が行き詰まり、契約が打ち切られました。売掛金${fmtYen(loss)}が回収できません（貸倒損失）`, 'bad');
        continue;
      }
      if ((d.kind === 'tieup' || d.kind === 'campaign') && t >= 0) { d.q *= d.kind === 'tieup' ? 0.5 : 0.6; d.trapDone = true; }
    }
    // 中間報告（見込みに対する出来）
    const repAt = d.kind === 'campaign' ? 3 : 6;
    if (!d.told && t >= repAt) {
      d.told = true;
      const pct = Math.round(d.q * 100);
      const p = d.lead && typeof ksKanbuById === 'function' ? ksKanbuById(d.lead) : null;
      B.trust = clamp(B.trust + (pct >= 100 ? 3 : pct >= 75 ? 1 : -3), 0, 100);
      const h = B.hist.find(x => x.id === d.id);
      if (h) h.res = pct;
      ksNews(`案件の報告：「${d.t}」は見込みの${pct}%の出来です${p ? `（責任者 ${p.name}）` : ''}。${pct >= 100 ? '見込みを上回っています' : pct >= 75 ? 'おおむね見込みどおりです' : '見込みを下回っています'}`, pct >= 75 ? 'good' : 'bad');
      if (p) { p.mot = clamp(p.mot + (pct >= 100 ? 8 : pct >= 75 ? 3 : -5), 0, 100); p.log.push([G.m, `「${d.t}」は見込みの${pct}%`]); }
    }
    if (t >= d.dur - 1) { d.st = 'done'; d.endM = G.m; }
  }
  B.deals = B.deals.filter(d => d.st === 'run' || G.m - (d.endM ?? G.m) < 24);
  // 期限切れ（決裁しないまま期限を過ぎた議案は取り下げ）
  for (const it of B.items) if (it.status === 'open' && G.m >= it.due) {
    it.status = 'lapse'; it.doneM = G.m;
    if (it.kind === 'nbd' && typeof ksNbdBoardResult === 'function') ksNbdBoardResult(it, false);
    B.hist.unshift({ id: it.id, m: G.m, t: it.t, dec: 'lapse', amt: it.amt });
    B.trust = clamp(B.trust - 1, 0, 100);
    ksNews(`取締役会：「${it.t}」は決裁のないまま期限を過ぎ、取り下げられました`, 'info');
  }
  B.items = B.items.filter(it => it.status === 'open' || G.m - (it.doneM ?? G.m) < 6);
  ksBoardGen();
}
