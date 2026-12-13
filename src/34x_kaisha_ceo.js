'use strict';
/* =========================================================
 *  34x_kaisha_ceo.js : 社長（本人）と、社長の仕事（会社経営モード。画面に依存しない）
 *   ・本人：名前・年齢・12の能力・世間の評判・体調。出世モードから引き継いだときは、経歴（歩み・実績・評価）も持つ
 *   ・人脈：同期・前の社長（会長）・恩師。同期は、役員なら取締役会で意見を言い、部長級なら幹部の名簿に入る
 *   ・社長のその先：後継の社長を立てて会長へ。持株会社（ホールディングス）にすると、ホールディングスの社長・会長（グループCEO）。財界の要職や褒章も
 *   ・社長の時間：毎月の動き方を2つ選ぶ（現場を回る・トップ営業・銀行と会う・幹部と語る・取締役への根回し・社外に出る・机で考える・休む）
 *   ・社長の一手：費用と間隔のある、その場の打ち手（全社集会・幹部合宿・感謝の会・社長メッセージ・決算説明・同期と飲む・人間ドック）
 *   ・社長の出来事：数か月に一度、社長が自分で決める場面。選択肢ごとに、判定に使う能力と、うまくいく見込みがある
 *  状態は G.ceoP。古いセーブには無いので、ksCeoEnsure() が標準の社長をつくる（能力は会社の種から決まる、ふつうの社長）
 * ========================================================= */

const KS_CEO_AB = {
  plan: ['企画', '方針や競争の場面、机で考える時間に効く'], anal: ['分析', '数字の説明、銀行との話に効く'], exec: ['実行', '現場の問題を片づける場面に効く'], tech: ['専門', '品質や技術で勝負する場面に効く'],
  nego: ['交渉', 'トップ営業、賃上げの交渉、銀行との話に効く'], pres: ['発信', '取材、全社集会、社長メッセージに効く'], trust: ['人望', '現場回り、引き留め、同期との付き合いに効く'], coach: ['育成', '幹部と語る時間、幹部合宿に効く'],
  lead: ['統率', '幹部の対立の仲裁、後継者づくりに効く'], pol: ['政治', '取締役への根回し、会長や反対派とのやり取りに効く'], guts: ['胆力', '不祥事や責任を問われる場面に効く'], stam: ['体力', '疲れがたまりにくくなる'],
};
/* 社長の時間（毎月の動き方）。fat：疲れ。w：効き目を決める能力の重み */
const KS_CEO_ACT = {
  genba: { n: '現場を回る', s: '現場', d: '店・工場・事務所に顔を出して、社員の話を聞く。従業員満足度が上がる', fat: 4, w: { trust: 0.5, exec: 0.3, pres: 0.2 } },
  sales: { n: 'トップ営業', s: '営業', d: '選んだ事業の大事なお客さまを、自分で回る。その事業の需要が増える', fat: 6, w: { nego: 0.5, pres: 0.3, trust: 0.2 } },
  bank: { n: '銀行・株主と会う', s: '銀行', d: '数字と見通しを自分の言葉で話す。銀行との関係がよくなり、新しい借入の金利が下がっていく', fat: 4, w: { anal: 0.4, nego: 0.4, trust: 0.2 } },
  kanbu: { n: '幹部と語る', s: '幹部', d: '課長・部長と一対一で話す。幹部のやる気が上がり、力も伸びる', fat: 4, w: { coach: 0.5, lead: 0.3, trust: 0.2 } },
  board: { n: '取締役への根回し', s: '根回し', d: '大きな話の前に、取締役と社外取締役に考えを伝えておく。取締役会の信任が上がる', fat: 4, w: { pol: 0.6, pres: 0.2, trust: 0.2 } },
  gaibu: { n: '社外に出る', s: '社外', d: '業界の会合や勉強会で、ほかの会社の社長と会う。新規事業の種が見つかりやすくなり、世間の評判も少し上がる', fat: 5, w: { plan: 0.4, pres: 0.3, anal: 0.3 } },
  desk: { n: '机で考える', s: '思索', d: '数字を読み、先の計画を練る。社長としての企画・分析の力が伸びる', fat: 2, w: { plan: 0.5, anal: 0.5 } },
  rest: { n: '休む', s: '休む', d: '体を休める。疲れが大きく取れる', fat: -12, w: {} },
};
const KS_BANK_REL0 = { mirai: 60, shinkin: 50, koko: 40 };

/* ---------- 本人 ---------- */
function ksCeoOn() { return !!G && G.mode === 'kaisha' && !G.isSub && !G.hist; }
function ksCeoEnsure() {
  if (!ksCeoOn()) return null;
  if (G.ceoP) return ksCeoFix(G.ceoP);
  const h = k => ksRvHash(`ceo|${G.seed}|${G.coName}|${k}`);
  const ab = {};
  for (const k of Object.keys(KS_CEO_AB)) ab[k] = Math.round(44 + h(k) * 18);
  G.ceoP = {
    v: 1, name: G.ceo, age0: 50 + Math.floor(h('age') * 10), m0: G.m, face: null, ab, rep: 50, fat: 12,
    plan: ['genba', 'desk'], salesU: null, cd: {}, mods: [], sickM: -99,
    post: 'pres', succ: null, honors: [],
    career: null, people: [], pseq: 0,
    ev: { last: G.m, cnt: {}, log: [], pend: null, once: {} },
  };
  return G.ceoP;
}
/* 古いセーブの手当て */
function ksCeoFix(P) { if (!P.post) P.post = 'pres'; if (!P.honors) P.honors = []; if (P.succ === undefined) P.succ = null; return P; }
function ksCeoAge(m = G.m) { const P = G.ceoP; return P ? P.age0 + Math.floor((m - P.m0) / 12) : 55; }
function ksCeoYears(m = G.m) { const P = G.ceoP; return P ? (m - P.m0) / 12 : 0; }
function ksCeoMix(w) { const P = G.ceoP; if (!P) return 50; let s = 0, t = 0; for (const k of Object.keys(w)) { s += w[k] * P.ab[k]; t += w[k]; } return t ? s / t : 50; }
/* 効き目の倍率：能力50でほぼ1。疲れが60を超えると落ち、倒れている月は0 */
function ksCeoEff(w) {
  const P = G.ceoP;
  if (!P || P.sickM === G.m) return 0;
  return (0.6 + ksCeoMix(w) / 125) * (P.fat > 60 ? Math.max(0.4, 1 - (P.fat - 60) / 100) : 1);
}
function ksCeoPlanN(act) { const P = G.ceoP; return P ? P.plan.filter(a => a === act).length : 0; }
const ksCeoNEff = n => [0, 1, 1.6][Math.min(2, n)];
/* 動き方 act の、いまの効き目の大きさ（画面の説明と、月次の計算で同じ値を使う） */
function ksCeoPlanV(act) {
  const n = ksCeoPlanN(act);
  if (!n) return 0;
  const f = ksCeoEff(KS_CEO_ACT[act].w) * ksCeoNEff(n);
  return { genba: 2.0 * f, sales: 0.012 * f, bank: 0.5 * f, kanbu: 0.5 * f, board: 0.45 * f, gaibu: 0.25 * f, desk: 0.12 * ksCeoNEff(n), rest: 12 * n }[act] || 0;
}
function ksCeoSalesUnit() {
  const P = G.ceoP;
  const us = ksActiveUnits();
  return (P && P.salesU && us.find(u => u.id === P.salesU)) || us[0] || null;
}
function ksCeoSetPlan(i, act) {
  const P = ksCeoEnsure();
  if (!P || !KS_CEO_ACT[act] || i < 0 || i > 1) return { ok: false, why: '選べない動き方です' };
  P.plan[i] = act;
  return { ok: true };
}
function ksCeoSetSalesU(uid) { const P = ksCeoEnsure(); if (!P || !ksUnit(uid)) return { ok: false }; P.salesU = uid; return { ok: true }; }
/* 来月の疲れ */
function ksCeoFatNext() {
  const P = G.ceoP;
  if (!P) return 0;
  let up = 0, down = 6;
  for (const a of P.plan) { const f = KS_CEO_ACT[a].fat; if (f > 0) up += f; else down -= f; }
  return clamp(P.fat + up * (1.25 - P.ab.stam / 200) * (P.post === 'chair' ? 0.75 : 1) * (P.toku && typeof tkMul === 'function' ? tkMul(P.toku, 'fat') : 1) - down, 0, 100); // 特殊能力（体力の系統）
}
/* 一時的な効き目（満足度の上乗せ・新規事業の見つかりやすさ）。{ k, v, until, n } */
function ksCeoMod(k, v, months, n) { const P = G.ceoP; if (P) P.mods.push({ k, v, until: G.m + months, n: n || '' }); }
function ksCeoModSum(k) { const P = G.ceoP; return P ? sum(P.mods.filter(x => x.k === k && x.until > G.m), x => x.v) : 0; }
function ksCeoModMul(k) { const P = G.ceoP; let f = 1; if (P) for (const x of P.mods) if (x.k === k && x.until > G.m) f *= x.v; return f; }

/* ---------- 社長のその先：会長・ホールディングス ---------- */
function ksCeoIsHD() { return !!(G.group && G.group.hd); }
/* 段：1 社長・2 会長・3 ホールディングス社長・4 ホールディングス会長 */
function ksCeoStage() { const P = G.ceoP; return (ksCeoIsHD() ? 2 : 0) + (P && P.post === 'chair' ? 2 : 1); }
const KS_CEO_STAGE = [null,
  { n: '社長', t: '代表取締役社長', d: '会社のすべてを、自分で決める。' },
  { n: '会長', t: '代表取締役会長', d: '後継の社長を立てて、日々の采配を任せる。自分は、大きな方針・取締役会・人づくりに時間を使う。' },
  { n: 'ホールディングス社長', t: '代表取締役社長（グループCEO）', d: '持株会社の社長として、子会社の社長たちを束ねる。' },
  { n: 'ホールディングス会長', t: '代表取締役会長（グループCEO）', d: 'グループの頂点。後継に持株会社の社長を任せ、グループの行く末を見る。' },
];
function ksCeoTitle() { return G.ceoP ? KS_CEO_STAGE[ksCeoStage()].t : '代表取締役社長'; }
function ksCeoCall() { return G.ceoP && G.ceoP.post === 'chair' ? '会長' : '社長'; }
/* グループ全体の人数と売上（純粋持株会社は、自分では事業をしていない） */
function ksCeoHead() { let n = ksHeadcount(); if (typeof ksCSubs === 'function') for (const x of ksCSubs(G)) if (x.st) n += ksWith(x.st, ksHeadcount); return n; }
function ksCeoSales() { let a = ksAnnualSales(); if (typeof ksCSubs === 'function') for (const x of ksCSubs(G)) if (x.st) a += ksWith(x.st, ksAnnualSales); return a; }
/* 後継の社長の候補：幹部の名簿の上位（部長より上）と、取締役の席にいる同期 */
function ksCeoSuccCands() {
  const out = [];
  if (typeof ksKanbuList === 'function') {
    const list = ksKanbuList().filter(p => !p.loan);
    const top = Math.max(2, Math.min(3, Math.max(0, ...list.map(p => p.rk))));
    for (const p of list.filter(q => q.rk >= top)) out.push({ key: 'k:' + p.id, name: p.name, title: KS_KANBU_RANK[p.rk].n, age: ksKanbuAge(p), score: Math.round(ksKanbuScore(p, 'unit')), kanbu: p });
  }
  for (const x of ksCeoPeople('doki').filter(q => q.seat === 'board')) out.push({ key: 'p:' + x.id, name: x.name, title: `${x.title}（同期）`, age: ksCeoPersonAge(x), score: Math.round(56 + ksRvHash(`succ|${G.seed}|${x.name}`) * 18 + (x.ally ? 4 : 0)), person: x });
  return out.sort((a, b) => b.score - a.score);
}
function ksCeoChairInfo() {
  const P = ksCeoEnsure();
  if (!P) return null;
  const yrs = ksCeoYears(), trust = typeof ksBoardBook === 'function' ? ksBoardBook().trust : 60, cands = ksCeoSuccCands();
  const reqs = [
    { k: '社長としての年数', v: `${fmtNum(yrs, 1)}年／4年`, ok: yrs >= 4 },
    { k: '取締役会の信任', v: `${Math.round(trust)}／50`, ok: trust >= 50 },
    { k: '後継の候補（部長より上の幹部か、役員の同期）', v: `${cands.length}人`, ok: cands.length > 0 },
  ];
  return { reqs, cands, can: P.post !== 'chair' && reqs.every(r => r.ok), done: P.post === 'chair' };
}
/* 後継を社長にして、自分は会長になる（すでに会長のときは、社長を替える） */
function ksCeoAppoint(key) {
  const P = ksCeoEnsure();
  if (!P) return { ok: false, why: '社長がいません' };
  const c = ksCeoSuccCands().find(x => x.key === key);
  if (!c) return { ok: false, why: 'その人は、候補にいません' };
  const first = P.post !== 'chair';
  if (first) { const I = ksCeoChairInfo(); if (!I.can) return { ok: false, why: '条件がそろっていません（' + I.reqs.filter(r => !r.ok).map(r => r.k).join('・') + '）' }; }
  else if (G.m - P.succ.m0 < 12) return { ok: false, why: '社長を替えるのは、就任から1年たってから' };
  const old = P.succ;
  let look = null, f = false;
  if (c.kanbu) { look = typeof ksLookOfPerson === 'function' ? ksLookOfPerson(c.kanbu) : null; f = !!c.kanbu.f; ksKanbuVacate(c.kanbu, '社長に就任'); c.kanbu.gone = G.m; for (const x of P.people) if (x.kid === c.kanbu.id) { x.kid = null; x.seat = 'pres'; x.title = '社長'; } }
  else { look = c.person.look; f = !!c.person.f; c.person.seat = 'pres'; c.person.title = '社長'; }
  P.succ = { name: c.name, f, look, age0: c.age, m0: G.m, score: c.score, base: c.score, rel: 62, pid: c.person ? c.person.id : null };
  P.post = 'chair';
  if (first) {
    ksCeoTrust(3); ksCeoKanbuAll(q => { q.mot = clamp(q.mot + (q.rk >= 2 ? -2 : 2), 5, 95); });
    for (const x of P.people) if (x.seat === 'chair') { x.seat = 'adv'; x.title = '相談役'; } // 前の会長は、相談役に退く
  }
  else { ksCeoTrust(-6); P.rep = clamp(P.rep - 2, 0, 100); for (const x of P.people) if (x.seat === 'pres' && x.name === old.name) { x.gone = true; x.goneWhy = '退任'; } }
  const t = first ? `${c.name}が社長に就任。${P.name}は代表取締役会長に` : `社長を${old.name}から${c.name}に交代`;
  ksNews(`【人事】${t}`, first ? 'good' : 'info');
  if (typeof ksHistAdd === 'function') ksHistAdd('note', t, first ? `社長を${fmtNum(ksCeoYears(), 0)}年つとめ、後継に日々の采配を任せた。` : '');
  return { ok: true, first, name: c.name };
}
/* 後継の社長の采配：出来（55がふつう）で、すべての事業の需要が ±2% 動く */
function ksCeoSuccF(P = G.ceoP) { return P && P.post === 'chair' && P.succ ? 1 + clamp((P.succ.score - 55) / 45, -1, 1) * 0.02 * (P.succ.rel < 35 ? 0.5 : 1) : 1; }

/* ---------- 事業・組織への効き方 ---------- */
/* 需要への掛け算：トップ営業（選んだ事業）・世間の評判（お客さま相手の事業）・後継の社長の采配。
 * 子会社の事業には、親会社の月次で渡した倍率（G.ceoF）を使う */
function ksCeoAdj(u) {
  if (!G || G.hist) return 1;
  if (G.isSub) return G.ceoF || 1;
  const P = G.ceoP;
  if (!P) return 1;
  let f = ksCeoSuccF(P);
  const su = ksCeoSalesUnit();
  if (su && su.id === u.id) f *= 1 + ksCeoPlanV('sales');
  if (!KS_B2B.includes(ksS(u).eng)) f *= 1 + (P.rep - 50) * 0.0003;
  return f;
}
/* そのほかの倍率。key：nbd（新規事業の種の見つかりやすさ） */
function ksCeoF(key) {
  const P = G && !G.isSub && !G.hist ? G.ceoP : null;
  if (!P) return 1;
  if (key === 'nbd') return (1 + ksCeoPlanV('gaibu')) * ksCeoModMul('nbd');
  return 1;
}
/* 従業員満足度の内訳に足す分 */
function ksCeoEsParts() {
  const P = G && !G.isSub && !G.hist ? G.ceoP : null;
  if (!P) return [];
  const out = [];
  const g = ksCeoPlanV('genba');
  if (g) out.push([`${ksCeoCall()}が現場を回っている`, Math.round(g * 10) / 10]);
  if (P.post === 'chair' && P.succ) { const v = Math.round(clamp((P.succ.score - 55) / 20, -2, 2) * 10) / 10; if (v) out.push([`社長（${P.succ.name}）の采配`, v]); }
  const byN = new Map();
  for (const x of P.mods) if (x.k === 'es' && x.until > G.m) byN.set(x.n || '社長の打ち手', (byN.get(x.n || '社長の打ち手') || 0) + x.v);
  for (const [n, v] of byN) out.push([n, Math.round(v * 10) / 10]);
  return out;
}
if (typeof ksHrEsParts === 'function') {
  const ksHrEsPartsCeo0 = ksHrEsParts;
  ksHrEsParts = function () { return ksHrEsPartsCeo0().concat(ksCeoEsParts()); };
}
/* 銀行との関係が就任のときよりよくなった分だけ、新しい借入の金利が下がる（0.3%まで。公庫は固定） */
if (typeof ksLoanRate === 'function') {
  const ksLoanRateCeo0 = ksLoanRate;
  ksLoanRate = function (bank, g, termM, o = {}) {
    const r = ksLoanRateCeo0(bank, g, termM, o);
    const B = KS_BANKS[bank];
    if (!B || B.fixed || !G || G.hist || G.isSub || !G.banks || !G.banks[bank]) return r;
    const d = clamp(((G.banks[bank].rel || 50) - (KS_BANK_REL0[bank] ?? 50)) * 0.01, 0, 0.3);
    return +clamp(r - d, 0.5, 9).toFixed(2);
  };
}
function ksCeoKanbuAll(fn) { if (typeof ksKanbuList === 'function') for (const p of ksKanbuList()) fn(p); }
function ksCeoTrust(v) { if (typeof ksBoardBook !== 'function') return; const B = ksBoardBook(); B.trust = clamp(B.trust + v, 0, 100); }
function ksCeoBanks(v) { for (const b of Object.values(G.banks || {})) b.rel = clamp((b.rel || 50) + v, 0, 100); }

/* ---------- 人脈（同期・前の社長・恩師） ---------- */
function ksCeoPeople(kind) { const P = G.ceoP; return P && P.people ? P.people.filter(x => !x.gone && (!kind || x.kind === kind)) : []; }
function ksCeoPerson(id) { const P = G.ceoP; return P && P.people ? P.people.find(x => x.id === id) || null : null; }
function ksCeoPersonAge(x, m = G.m) { return x.age0 + Math.floor((m - x.m0) / 12); }
/* その人のいまの立場（幹部の名簿にいる人は、名簿の職位とポスト） */
function ksCeoPersonNow(x) {
  if (x.gone) return x.goneWhy || '退任';
  if (x.kid && typeof ksKanbuById === 'function') {
    const p = G.kanbu ? G.kanbu.list.find(q => q.id === x.kid) : null;
    if (!p || p.gone) return '退職';
    const post = p.post && typeof ksKanbuPost === 'function' ? ksKanbuPost(p.post.key) : null;
    return `${KS_KANBU_RANK[p.rk].n}${p.loan ? '（出向中）' : post ? `・${post.n}` : ''}`;
  }
  return x.title || '';
}
const KS_CEO_KIND = { doki: '同期', pred: '前の社長', boss: '元の上司', mentor: '恩師' };
/* 取締役会の席にいる同期と会長の意見（34_kaisha_board.js の ksBoardOpinions に足される） */
function ksCeoBoardExtra(it) {
  const big = it.amt > ksAnnualSales() * 0.08;
  return ksCeoPeople().filter(x => x.seat === 'board' || x.seat === 'chair').map(x => {
    let v, why;
    if (x.seat === 'chair') {
      v = x.rel < 45 && big ? 'no' : x.rel < 60 && big ? 'care' : 'yes';
      why = v === 'no' ? '私の代では、こういう賭けはしなかった' : v === 'care' ? '大きな話だ。もう少し慎重に進めなさい' : '君の代だ。思うとおりにやりなさい';
    } else if (x.ally || x.rel >= 70) { v = 'yes'; why = '社長の判断を支持します。入社のころからの付き合いです。やり切りましょう'; }
    else if (x.rel < 40) { v = big ? 'no' : 'care'; why = big ? '大きすぎる。社長の独断に見えます' : '急ぐ理由が、まだ分かりません'; }
    else { v = big ? 'care' : 'yes'; why = big ? '同期として言う。足元を固めてからでも遅くない' : '筋は通っています'; }
    return { id: 'p:' + x.id, pid: x.id, n: x.seat === 'chair' ? '会長（前社長）' : `${x.title}（同期）`, v, why };
  });
}
/* 出世モードの経歴を引き継ぐ。c：36b_shusse_ui2.js の shCareerPack() がつくる */
/* 社長の能力の上限（初め99。出来事で110・120に上がる。34v_abcap.js） */
function ksCeoCap(k) { return typeof abCapOf === 'function' && G && G.ceoP ? abCapOf(G.ceoP.abCap, k) : 99; }
function ksCeoAdopt(c) {
  if (!ksCeoOn() || !c) return null;
  G.ceoP = null;
  const P = ksCeoEnsure();
  P.name = c.name || G.ceo;
  P.age0 = c.age || P.age0;
  P.face = c.face ?? null;
  P.abCap = Object.assign({}, c.abCap || {});
  for (const k of Object.keys(KS_CEO_AB)) if (isFinite(c.ab && c.ab[k])) P.ab[k] = clamp(Math.round(c.ab[k] * 10) / 10, 1, ksCeoCap(k));
  P.rep = clamp(c.rep ?? 55, 20, 95);
  P.fat = 15;
  P.career = { origin: c.origin, originN: c.originN, custom: !!c.custom, age: c.age, age0: c.age0, years: c.years, startOrg: c.startOrg, startCo: c.startCo, fac: c.fac || null,
    ach: (c.ach || []).slice(0, 40), evals: c.evals || {}, path: (c.path || []).slice(0, 14), depts: c.depts || [], hist: (c.hist || []).slice(-80), ab0: c.ab0 || null, rival: c.raceRival || null, seed: c.seed, pay: c.pay, earned: c.earned };
  // 人脈
  let allies = 0, foes = 0;
  for (const x of c.people || []) {
    const id = 'P' + (++P.pseq);
    const q = { id, kind: x.kind, name: x.name, f: !!(x.look && x.look.female), look: x.look || null, age0: x.age || P.age0, m0: G.m, rel: clamp(x.rel ?? (x.ally ? 75 : 45), 5, 95), ally: !!x.ally, seat: 'out', kid: null, title: x.title || '', note: x.note || '' };
    if (x.kind === 'doki') {
      if (x.rank >= 8) { q.seat = 'board'; q.title = x.rankN; if (q.ally) allies++; else if (q.rel < 50) foes++; }
      else if (x.rank >= 3 && typeof ksKanbuEnsure === 'function') {
        const B = ksKanbuEnsure();
        if (B) {
          const rk = clamp(x.rank - 3, 0, 4);
          const p = ksKanbuMake(B, rk, k => ksRvHash(`doki|${G.seed}|${x.name}|${k}`));
          p.name = x.name; p.f = q.f; p.bm = G.m - q.age0 * 12 - 3; p.doki = id; if (q.look) p.look = q.look;
          p.mot = q.ally ? 78 : 52;
          p.log.push([G.m, `社長の同期${q.ally ? '（味方）' : ''}`]);
          B.list.push(p);
          q.seat = 'kanbu'; q.kid = p.id;
        } else { q.seat = 'staff'; q.title = x.rankN; }
      } else { q.seat = 'staff'; q.title = x.rankN; }
    } else if (x.kind === 'pred') { q.seat = 'chair'; q.title = '会長'; q.rel = clamp(x.rel ?? 58, 5, 95); }
    else { q.seat = 'adv'; q.title = x.title || '相談役'; q.rel = clamp(x.rel ?? 65, 5, 95); }
    P.people.push(q);
  }
  if (typeof ksBoardBook === 'function') ksBoardBook().trust = clamp(Math.round(56 + (P.rep - 50) * 0.15 + (P.ab.pol - 50) * 0.1 + allies * 2 - foes * 2), 35, 85);
  if (typeof ksHistAdd === 'function') ksHistAdd('note', `${P.name}が、生え抜きの社長として就任`, `${c.originN || ''}で入社して${c.years || '?'}年。${(c.path || []).map(x => x[0]).join(' → ')}。実績${(c.ach || []).length}件。`);
  return P;
}

/* ---------- 社長の一手（その場の打ち手） ---------- */
/* 年商に応じた金額。下限は、小さな会社では年商の0.3%まで下げる（小さな会社に重すぎないように） */
const ksCeoYen = v => (v >= 1e6 ? niceAmount(v) : Math.max(1e4, roundTo(v, 1e4))); // 100万円より下は1万円単位（niceAmount は100万円が下限なので）
const ksCeoAmt = (rate, lo, hi) => { const s = ksCeoSales(); return ksCeoYen(clamp(s * rate, Math.min(lo, Math.max(5e4, s * 0.003)), hi)); };
const KS_CEO_MOVE = {
  rally: { n: '全社集会を開く', d: '全員を集めて、会社の方針と数字を自分の言葉で話す。半年ほど従業員満足度が上がり、幹部のやる気も上がる', cd: 12, acct: 'fukuri', w: { pres: 0.5, lead: 0.3, trust: 0.2 },
    cost: () => ksCeoYen(Math.max(10e4, ksCeoHead() * 3000)),
    run: f => { const v = Math.round(3 * f * 10) / 10; ksCeoMod('es', v, 6, '全社集会'); ksCeoKanbuAll(p => { p.mot = clamp(p.mot + 2, 5, 95); }); return `全社集会を開きました。満足度の目標が半年のあいだ+${v}。「社長の話を初めて直接聞いた」という声が上がっています`; } },
  camp: { n: '幹部合宿をする', d: '課長から上の幹部と1泊2日で、会社の先を話し合う。幹部のやる気が上がり、半年のあいだ力が伸びやすくなる', cd: 12, acct: 'recruit', w: { coach: 0.5, lead: 0.5 },
    can: () => (typeof ksKanbuList === 'function' && ksKanbuList().length >= 3 ? null : '幹部が3人より少ない'),
    cost: () => ksCeoYen(Math.max(30e4, (typeof ksKanbuList === 'function' ? ksKanbuList().length : 0) * 8e4)),
    run: f => { const v = Math.round(5 * f); ksCeoKanbuAll(p => { p.mot = clamp(p.mot + v, 5, 95); p.boostM = Math.max(p.boostM || 0, G.m + 6); }); return `幹部合宿をしました。幹部のやる気が+${v}。半年のあいだ、力が伸びやすくなります`; } },
  thanks: { n: '取引先への感謝の会', d: '大事な取引先（お客さま）を招いて、日ごろの礼を言う。半年のあいだ需要が少し増え、銀行との関係もよくなる', cd: 12, acct: 'ads', w: { nego: 0.4, trust: 0.4, pres: 0.2 },
    cost: () => ksCeoAmt(0.001, 50e4, 2000e4),
    run: f => { const pct = 0.015 * f; const n = ksCeoDem(1 + pct, 6, 'b2b'); ksCeoBanks(1); return `感謝の会を開きました。${n}の需要が、半年のあいだ+${(pct * 100).toFixed(1)}%`; } },
  message: { n: '社長メッセージを出す', d: '社内報や動画で、いま考えていることを伝える。3か月のあいだ満足度が少し上がる（少し疲れる）', cd: 3, w: { pres: 0.7, trust: 0.3 },
    cost: () => 0,
    run: f => { const v = Math.round(1.2 * f * 10) / 10; ksCeoMod('es', v, 3, '社長メッセージ'); G.ceoP.fat = clamp(G.ceoP.fat + 4, 0, 100); return `社長メッセージを出しました。満足度の目標が3か月のあいだ+${v}`; } },
  kessan: { n: '銀行に決算を説明する', d: '決算書を持って取引のある銀行を回り、数字と来期の見通しを自分で話す。銀行との関係がよくなる', cd: 12, w: { anal: 0.5, nego: 0.3, trust: 0.2 },
    can: () => (ksLastFY() ? null : 'まだ決算が出ていない'),
    cost: () => 0,
    run: f => { const v = Math.round(4 * f * 10) / 10; ksCeoBanks(v); G.ceoP.fat = clamp(G.ceoP.fat + 3, 0, 100); return `銀行を回って決算を説明しました。銀行との関係が+${v}`; } },
  doki: { n: '同期と飲む', d: '同期の顔を見て、昔の話と、いまの会社の話をする。同期との関係がよくなる。関係が深まると、味方になってくれる', cd: 4, w: { trust: 0.7, pol: 0.3 },
    can: () => (ksCeoPeople('doki').length ? null : '社内に同期がいない'),
    cost: () => 0,
    run: f => {
      const v = Math.round(5 * f); const turned = [];
      for (const x of ksCeoPeople('doki')) { x.rel = clamp(x.rel + v, 0, 100); if (!x.ally && x.rel >= 72) { x.ally = true; turned.push(x.name); } }
      G.ceoP.fat = clamp(G.ceoP.fat + 3, 0, 100);
      return `同期と飲みました。関係が+${v}。${turned.length ? `${turned.join('・')}が「これからは力になる」と言ってくれました` : '昔の話は、いくらしても尽きません'}`;
    } },
  dock: { n: '人間ドックと休養', d: '検査を受けて、数日しっかり休む。疲れが大きく取れる', cd: 6, acct: 'fukuri',
    cost: () => 20e4,
    run: () => { G.ceoP.fat = clamp(G.ceoP.fat - 30, 0, 100); return '人間ドックを受け、数日休みました。体が軽くなりました'; } },
};
function ksCeoMoveInfo(id) {
  const P = ksCeoEnsure(), M = KS_CEO_MOVE[id];
  if (!P || !M) return null;
  const last = P.cd[id];
  const left = last === undefined ? 0 : Math.max(0, M.cd - (G.m - last));
  const cost = Math.round(M.cost());
  let why = M.can ? M.can() : null;
  if (!why && left > 0) why = `あと${left}か月は間をあける`;
  if (!why && cost > ksB('cash')) why = '現預金が足りない';
  if (!why && P.sickM === G.m) why = '体調を崩して休んでいる';
  return { id, cost, left, can: !why, why };
}
function ksCeoMove(id) {
  const I = ksCeoMoveInfo(id);
  if (!I) return { ok: false, why: 'その打ち手はありません' };
  if (!I.can) return { ok: false, why: I.why };
  const M = KS_CEO_MOVE[id], P = G.ceoP;
  if (I.cost > 0) ksPayCash(M.acct || 'misc', I.cost, 'evt');
  const msg = M.run(M.w ? 0.6 + ksCeoMix(M.w) / 125 : 1);
  P.cd[id] = G.m;
  ksNews(`【社長の一手】${msg}`, 'good');
  return { ok: true, msg, cost: I.cost };
}

/* ---------- 社長の出来事 ---------- */
const KS_CEO_EV = {};
/* 需要の一時的な増減をかける。scope：all・b2b・b2c・u（ctx.u の事業）。自分の事業がない持株会社では、子会社の事業にかける。戻り値：対象の呼び名 */
function ksCeoDem(f, months, scope, ctx = {}) {
  const pickOf = all => { if (scope === 'u') { const u = ctx.u && all.find(x => x.id === ctx.u); return u ? [u] : all.slice(0, 1); } const b = all.filter(u => KS_B2B.includes(ksS(u).eng)), c = all.filter(u => !KS_B2B.includes(ksS(u).eng)); return scope === 'b2b' && b.length ? b : scope === 'b2c' && c.length ? c : all; };
  const mine = ksActiveUnits();
  const subsDo = () => { let n = 0; if (typeof ksCSubs === 'function') for (const x of ksCSubs(G)) if (x.st && (!ctx.sub || scope !== 'one' || x.id === ctx.sub)) ksWith(x.st, () => { for (const u of ksActiveUnits()) { ksEvtMod(u, 'demand', f, months); n++; } }); return n; };
  if (scope === 'sub' || scope === 'one') { subsDo(); const x = scope === 'one' && ctx.sub ? ksSubById(ctx.sub, G) : null; return x ? x.name : '子会社の事業'; }
  if (scope === 'grp') { for (const u of mine) ksEvtMod(u, 'demand', f, months); subsDo(); return 'グループのすべての事業'; }
  if (mine.length) { const list = pickOf(mine); for (const u of list) ksEvtMod(u, 'demand', f, months); return scope === 'u' && list[0] ? ksUName(list[0]) : scope === 'b2b' ? '取引先相手の事業' : scope === 'b2c' ? 'お客さま相手の事業' : 'すべての事業'; }
  subsDo();
  return '子会社の事業';
}
/* 結果の項目を当てはめる。戻り値：画面に出す変化の並び [見出し, 数字 or null, よい変化か] */
function ksCeoFx(fx, ctx) {
  const P = G.ceoP, out = [];
  if (!fx) return out;
  if (fx.cost) { const [acct, rate, lo, hi, mul] = fx.cost; const amt = Math.min(Math.max(0, ksB('cash')), Math.round(ksCeoAmt(rate, lo, hi) * (mul || 1))); if (amt > 0) { ksPayCash(acct, amt, 'evt'); out.push([`費用（${KS_ACCT[acct].n}）`, -amt, false, 'yen']); } }
  if (fx.dem) { const [f, months, scope] = fx.dem; const n = ksCeoDem(f, months, scope || 'all', ctx); out.push([`${n}の需要（${months}か月）`, Math.round((f - 1) * 1000) / 10, f >= 1, 'pct']); }
  if (fx.inc) { const [rate, lo, hi] = fx.inc; const amt = ksCeoAmt(rate, lo, hi); if (amt > 0) { ksPost('evtInc', [['cash', amt, 0], ['miscInc', 0, amt]], { u: 'HQ', cf: 'other', desc: `${KS_CEO_EV[(G.ceoP.ev.pend || {}).id] ? KS_CEO_EV[G.ceoP.ev.pend.id].t : '社長の出来事'}の収入` }); out.push(['収入（雑収入）', amt, true, 'yen']); } }
  if (fx.sScore && P.succ) { const S = P.succ, v = fx.sScore; S.score = clamp(S.score + v, S.base - 10, S.base + 14); out.push([`社長（${S.name}）の采配`, v, v > 0]); }
  if (fx.sRel && P.succ) { P.succ.rel = clamp(P.succ.rel + fx.sRel, 0, 100); out.push([`社長（${P.succ.name}）との関係`, fx.sRel, fx.sRel > 0]); }
  if (fx.hon && !(P.honors || []).some(h => h.n === fx.hon)) { (P.honors = P.honors || []).push({ m: G.m, n: fx.hon }); if (typeof ksHistAdd === 'function') ksHistAdd('note', `${P.name}：${fx.hon}`, ''); out.push([fx.hon, null, true]); }
  if (fx.es && G.hr) { G.hr.es = clamp(G.hr.es + fx.es, 5, 95); out.push(['従業員満足度', fx.es, fx.es > 0]); }
  if (fx.esM) { const [v, months, n] = fx.esM; ksCeoMod('es', v, months, n); out.push([`満足度の目標（${months}か月）`, v, v > 0]); }
  if (fx.trust) { ksCeoTrust(fx.trust); out.push(['取締役会の信任', fx.trust, fx.trust > 0]); }
  if (fx.rep) { P.rep = clamp(P.rep + fx.rep, 0, 100); out.push(['世間の評判', fx.rep, fx.rep > 0]); }
  if (fx.fat) { P.fat = clamp(P.fat + fx.fat, 0, 100); out.push(['社長の疲れ', fx.fat, fx.fat < 0]); }
  if (fx.bank) { ksCeoBanks(fx.bank); out.push(['銀行との関係', fx.bank, fx.bank > 0]); }
  if (fx.mot) { ksCeoKanbuAll(p => { p.mot = clamp(p.mot + fx.mot, 5, 95); }); out.push(['幹部のやる気', fx.mot, fx.mot > 0]); }
  if (fx.motK) for (const [key, v] of fx.motK) { const p = ctx[key] && typeof ksKanbuById === 'function' ? ksKanbuById(ctx[key]) : null; if (p) { p.mot = clamp(p.mot + v, 5, 95); out.push([`${p.name}のやる気`, v, v > 0]); } }
  if (fx.boost) { const [key, months] = fx.boost; const p = ctx[key] && typeof ksKanbuById === 'function' ? ksKanbuById(ctx[key]) : null; if (p) { p.boostM = Math.max(p.boostM || 0, G.m + months); out.push([`${p.name}が伸びやすくなる（${months}か月）`, null, true]); } }
  if (fx.wage) { G.wageLv = +((G.wageLv || 1) * fx.wage).toFixed(4); if (G.hr) { G.hr.raiseFy = fyOf(G.m); G.hr.raisePct = Math.round((fx.wage - 1) * 1000) / 10; } out.push(['給与の水準', Math.round((fx.wage - 1) * 1000) / 10, true, 'pct']); }
  if (fx.nbd) { const [f, months] = fx.nbd; ksCeoMod('nbd', f, months, ''); out.push([`新規事業の種の見つかりやすさ（${months}か月）`, Math.round((f - 1) * 100), f >= 1, 'pct']); }
  if (fx.rel) for (const [who, v] of fx.rel) {
    const list = who === 'p' ? [ksCeoPerson(ctx.p)].filter(Boolean) : ksCeoPeople(who);
    for (const x of list) x.rel = clamp(x.rel + v, 0, 100);
    if (list.length) out.push([`${who === 'p' ? list[0].name : KS_CEO_KIND[who]}との関係`, v, v > 0]);
  }
  if (fx.ally) { const x = ksCeoPerson(ctx.p); if (x && !x.ally) { x.ally = true; out.push([`${x.name}が味方になる`, null, true]); } }
  if (fx.out) { const x = ksCeoPerson(ctx.p); if (x) { const kp = x.kid && typeof ksKanbuById === 'function' ? ksKanbuById(x.kid) : null; if (kp) { ksKanbuVacate(kp, null, 0); kp.gone = G.m; kp.log.push([G.m, fx.out]); x.kid = null; } x.seat = 'out'; x.gone = true; x.goneWhy = fx.out; out.push([`${x.name}は${fx.out}`, null, false]); } }
  if (fx.xp) for (const [k, v] of Object.entries(fx.xp)) { const g = v * Math.max(0.1, 1 - P.ab[k] / 130); P.ab[k] = clamp(P.ab[k] + g, 1, ksCeoCap(k)); out.push([`社長の${KS_CEO_AB[k][0]}`, Math.round(g * 10) / 10, true]); }
  if (fx.do) { const r = fx.do(ctx); if (r) out.push(r); }
  return out;
}
/* 判定：能力の重みつきの平均と、むずかしさの差で、うまくいく見込みが決まる（疲れが60を超えると下がる） */
function ksCeoCheckOf(ch) {
  if (!ch.ck) return null;
  const P = G.ceoP;
  const val = ksCeoMix(ch.ck) - Math.max(0, P.fat - 60) * 0.25;
  return { val, df: ch.df, p: clamp(0.5 + (val - ch.df) / 28, 0.06, 0.95) };
}
function ksCeoEvCtxText(s, ctx) {
  const u = ctx.u ? ksUnit(ctx.u) : null;
  const k = ctx.k && typeof ksKanbuById === 'function' ? ksKanbuById(ctx.k) : null, k2 = ctx.k2 && typeof ksKanbuById === 'function' ? ksKanbuById(ctx.k2) : null;
  const p = ctx.p ? ksCeoPerson(ctx.p) : null;
  const call = G.ceoP && G.ceoP.post === 'chair';
  return String(typeof s === 'function' ? s(ctx) : s).replace(/社長、/g, call ? '会長、' : '社長、').replace(/\{u\}/g, u ? ksUName(u) : '主力の事業').replace(/\{k\}/g, k ? k.name : '幹部').replace(/\{k2\}/g, k2 ? k2.name : '別の幹部').replace(/\{p\}/g, p ? p.name : '同期').replace(/\{amt\}/g, ctx.amt ? fmtYen(ctx.amt) : '')
    .replace(/\{succ\}/g, G.ceoP && G.ceoP.succ ? G.ceoP.succ.name : '社長').replace(/\{sub\}/g, ctx.sub && typeof ksSubById === 'function' && ksSubById(ctx.sub, G) ? ksSubById(ctx.sub, G).name : '子会社').replace(/\{co\}/g, G.coName);
}
/* 起きうる出来事（条件を満たし、前に起きてから間があいているもの） */
function ksCeoEvEligible(id) {
  const P = G.ceoP, E = KS_CEO_EV[id];
  if (!E) return false;
  const last = P.ev.cnt[id];
  if (E.once && last !== undefined) return false;
  if (last !== undefined && G.m - last < (E.cd || 24)) return false;
  return !E.cond || !!E.cond();
}
function ksCeoEvStart(id) {
  const P = G.ceoP, E = KS_CEO_EV[id];
  const ctx = E.ctx ? E.ctx() : {};
  if (ctx === null) return false;
  P.ev.cnt[id] = G.m; P.ev.last = G.m;
  P.ev.pend = { id, ctx, m: G.m };
  G.pendingModals.push({ type: 'kCeoEv', id });
  return true;
}
function ksCeoEvMonth() {
  const P = G.ceoP;
  if (G.over || G.closing) return;
  if (P.ev.pend && KS_CEO_EV[P.ev.pend.id]) ksNews(`【${KS_CEO_EV[P.ev.pend.id].t}】決めないまま月が変わり、話は流れました`, 'info');
  P.ev.pend = null; // 答えなかった出来事は流れる
  // 決まった時期・状態で起きるもの
  for (const id of ['shoshin', 'kainin', 'shunto']) if (KS_CEO_EV[id] && KS_CEO_EV[id].force && KS_CEO_EV[id].force() && ksCeoEvEligible(id) && ksCeoEvStart(id)) return;
  if (G.m - P.ev.last < 2 || !chance2(0.3)) return;
  const pool = Object.keys(KS_CEO_EV).filter(id => !KS_CEO_EV[id].force && ksCeoEvEligible(id));
  if (!pool.length) return;
  let r = rand2() * sum(pool, id => KS_CEO_EV[id].w || 1);
  for (const id of pool) { r -= KS_CEO_EV[id].w || 1; if (r <= 0) { ksCeoEvStart(id); return; } }
}
/* 選んだ対応を実行する。戻り値：{ out: ok・ng・sure, title, label, text, changes, p } */
function ksCeoEvChoose(i) {
  const P = G.ceoP, pend = P && P.ev.pend;
  if (!pend) return null;
  const E = KS_CEO_EV[pend.id], ch = E.ch[i];
  if (!ch) return null;
  const C = ksCeoCheckOf(ch);
  const ok = C ? rand2() < C.p : true;
  const R = ok ? ch.ok : ch.ng;
  const changes = ksCeoFx(R, pend.ctx);
  if (C && ok) { const k = Object.keys(ch.ck).sort((a, b) => ch.ck[b] - ch.ck[a])[0]; const g = 0.5 * Math.max(0.1, 1 - P.ab[k] / 130); P.ab[k] = clamp(P.ab[k] + g, 1, ksCeoCap(k)); }
  const res = { id: pend.id, out: C ? (ok ? 'ok' : 'ng') : 'sure', title: E.t, label: ksCeoEvCtxText(ch.l, pend.ctx), text: ksCeoEvCtxText(R.t, pend.ctx), changes, p: C ? C.p : null, m: G.m };
  P.ev.log.unshift({ m: G.m, id: pend.id, t: E.t, label: res.label, out: res.out, text: res.text });
  if (P.ev.log.length > 40) P.ev.log.length = 40;
  P.ev.pend = null;
  if (G.hr) G.hr.es = clamp(G.hr.es, 5, 95);
  ksNews(`【${E.t}】${res.label}${C ? (ok ? ' → うまくいった' : ' → うまくいかなかった') : ''}：${res.text}`, res.out === 'ng' ? 'bad' : 'info');
  return res;
}
/* 出来事の話し手：{ role }（番頭など）・{ pid }（人脈の人）・{ succ }（後継の社長） */
function ksCeoEvWho(id, ctx) { const E = KS_CEO_EV[id]; const w = typeof E.who === 'function' ? E.who(ctx) : E.who; return w && (w.pid || w.succ || w.kid) ? w : { role: (w && w.role) || w || 'banto' }; }

const ksCeoPickU = filter => { const us = ksActiveUnits().filter(filter || (() => true)); return us.length ? pick2(us).id : null; };
const ksCeoPosted = () => (typeof ksKanbuList === 'function' ? ksKanbuList().filter(p => p.post && !p.loan) : []);
Object.assign(KS_CEO_EV, {
  /* --- 決まった時期・状態で起きるもの --- */
  shoshin: { t: '就任の所信表明', who: 'banto', once: true, force: () => !!(G.ceoP.career && G.m - G.ceoP.m0 <= 2),
    d: '社長、ご就任おめでとうございます。来週、全社員の前で、これからの方針を話していただきます。入社から社長まで上りつめた方の言葉を、皆が待っています。何を柱にしますか。',
    ch: [
      { l: '攻める。次の柱になる事業をつくる', ok: { t: '「守るだけの会社に、先はない」と話しました。新しいことに挑む空気が出てきました。', nbd: [1.3, 24], trust: 2, do: () => { G.ceoP.creed = 'grow'; return null; } } },
      { l: '足元を固める。利益と財務を立て直す', ok: { t: '「まず、稼ぐ力と信用を取り戻す」と話しました。銀行と取締役会は、堅実な船出を歓迎しています。', bank: 5, trust: 4, do: () => { G.ceoP.creed = 'solid'; return null; } } },
      { l: '人を育てる。社員が主役の会社にする', ok: { t: '「会社は、人がすべてだ」と、自分の新人のころの話を交えて話しました。会場から拍手が起きました。', esM: [3, 24, '所信表明（人を育てる）'], mot: 4, do: () => { G.ceoP.creed = 'people'; return null; } } },
    ] },
  shunto: { t: '春の賃上げの交渉', who: 'somu', cd: 23, force: () => calMonth(G.m) === 2 && ksHeadcount() >= 20 && G.hr && G.hr.es < 54 && G.hr.raiseFy !== fyOf(G.m),
    ctx: () => ({ pay: Math.round(ksPayrollEstimate().total * 12) }),
    d: ctx => `社長、社員の代表から、賃上げの要求が出ました。従業員満足度は${fmtNum(G.hr.es, 0)}点です。人件費は年に${fmtYen(ctx.pay)}（売上の${fmtNum(ctx.pay / Math.max(1, ksAnnualSales()) * 100, 0)}%）。人件費の多い会社ほど、ベア（基本給の引き上げ）は毎年の利益に響きます。`,
    ch: [
      { l: ctx => `一時金（特別賞与）で応える（一度だけ ${fmtYen(ksCeoYen(ctx.pay * 0.0125))}）`, ok: { t: '今回は一時金で応えました。職場の空気は、少し明るくなりました。', esM: [2, 12, '特別賞与'], do: ctx => { const amt = ksCeoYen(ctx.pay * 0.0125); if (amt > 0) ksPayCash('salary', Math.min(amt, Math.max(0, ksB('cash'))), 'evt'); return ['特別賞与（給料手当）', -amt, false, 'yen']; } } },
      { l: ctx => `ベア0.5%で応じる（人件費が毎年 ${fmtYen(ksCeoYen(ctx.pay * 0.005))} 増える）`, ok: { t: 'ベアで応じました。人件費は毎年増えますが、「この会社で長く働こう」という声が聞こえます。', wage: 1.005, esM: [2.5, 24, 'ベアに応じた'] } },
      { l: '今回は見送る', ck: { pres: 0.4, trust: 0.3, guts: 0.3 }, df: 52,
        ok: { t: '苦しい事情を自分の言葉で説明し、次の約束をして、理解を得ました。', esM: [-1, 12, '賃上げの見送り'] }, ng: { t: '説明は受け入れられず、職場に不満が広がりました。辞める人も出ています。', esM: [-4, 12, '賃上げの見送り'], dem: [0.99, 3, 'all'] } },
    ] },
  kainin: { t: '社長の責任を問う声', who: 'out2', cd: 18, force: () => typeof ksBoardBook === 'function' && ksBoardBook().trust < 30,
    d: '社長、率直に申し上げます。取締役会の中に、社長の進め方への不信が広がっています。次の取締役会で、責任を問う声が出るでしょう。',
    ch: [
      { l: '立て直しの計画を示して、信任を問う', ck: { plan: 0.4, pres: 0.3, pol: 0.3 }, df: 54,
        ok: { t: '数字と期限を入れた計画を示し、取締役会は続投を支持しました。', trust: 15, xp: { guts: 0.6 } }, ng: { t: 'かろうじて続投が決まりましたが、社内にも話が広まりました。', trust: 5, rep: -6, es: -2, mot: -4 } },
      { l: '役員報酬を返上して、続投を願い出る', ok: { t: '報酬の一部を返上し、「結果で示す」と約束しました。ひとまず、声は収まりました。', trust: 9, rep: 1 } },
    ] },
  /* --- 人と組織 --- */
  ace: { t: '中心の社員の退職の申し出', who: 'genba', w: 1.2, cond: () => ksCeoHead() >= 8, ctx: () => ({ u: ksCeoPickU() }),
    d: '社長、{u}を支えてきた中心の社員が、辞めたいと言ってきました。競合から声がかかっているようです。',
    ch: [
      { l: '自分で話を聞き、引き留める', ck: { trust: 0.5, coach: 0.3, lead: 0.2 }, df: 50,
        ok: { t: '二人で話し込みました。「もう一度、ここでやってみます」と残ってくれました。', es: 1 }, ng: { t: '気持ちは変わりませんでした。{u}の仕事の質が、しばらく落ちます。', dem: [0.96, 4, 'u'] } },
      { l: '待遇を上げて、残ってもらう', ok: { t: '手当を上げて残ってもらいました。ただ、ほかの社員から「言った者勝ちか」という声も聞こえます。', cost: ['recruit', 0.0006, 50e4, 800e4], es: -1 } },
      { l: '気持ちよく送り出す', ok: { t: '送別会を開いて送り出しました。穴はしばらく埋まりませんが、「人を大事にする会社だ」と言われています。', dem: [0.97, 4, 'u'], rep: 1 } },
    ] },
  clash: { t: '幹部どうしの対立', who: 'somu', cond: () => ksCeoPosted().length >= 2, ctx: () => { const l = ksCeoPosted(); const a = pick2(l); const b = pick2(l.filter(p => p !== a)); return { k: a.id, k2: b.id }; },
    d: '社長、{k}さんと{k2}さんが、予算と人の取り合いで口もきかなくなっています。部下たちも二つに割れ始めました。',
    ch: [
      { l: '二人を呼んで、仲裁する', ck: { lead: 0.5, trust: 0.3, pol: 0.2 }, df: 50,
        ok: { t: '言い分をすべて聞いたうえで、線を引きました。二人とも納得して持ち場に戻りました。', motK: [['k', 6], ['k2', 6]], trust: 1 }, ng: { t: 'どちらも「社長は相手の肩を持った」と受け取りました。', motK: [['k', -6], ['k2', -6]] } },
      { l: '{k}の言い分を通す', ok: { t: '{k}さんの案で進めると決めました。{k2}さんは黙って従いましたが、顔は晴れません。', motK: [['k', 4], ['k2', -10]] } },
      { l: 'しばらく様子を見る', ok: { t: '対立は長引き、まわりの仕事にも響いています。', motK: [['k', -4], ['k2', -4]], dem: [0.98, 3, 'all'] } },
    ] },
  fusei: { t: '社員による横領の発覚', who: 'keiri', cond: () => ksCeoHead() >= 15,
    d: '社長、経理の点検で、社員が会社のお金を少しずつ自分の口座に移していたことが分かりました。額は大きくありませんが、期間が長い。どう扱いますか。',
    ch: [
      { l: '公表し、刑事告訴する', ck: { guts: 0.5, pres: 0.3, anal: 0.2 }, df: 46,
        ok: { t: '事実と再発防止をすぐに公表しました。「隠さない会社だ」と、かえって信用が上がりました。', cost: ['misc', 0.0008, 80e4, 3000e4], rep: 3, trust: 3 }, ng: { t: '公表はしましたが、説明が二転三転し、対応のまずさを書かれました。', cost: ['misc', 0.0008, 80e4, 3000e4], rep: -3 } },
      { l: '内々に処分し、返させる', ck: { pol: 0.6, guts: 0.4 }, df: 56,
        ok: { t: '本人は退職し、少しずつ返すことになりました。表には出ていません。', cost: ['misc', 0.0008, 80e4, 3000e4, 0.5] }, ng: { t: '半年後、話が外に漏れました。「隠していた」と受け取られています。', cost: ['misc', 0.0008, 80e4, 3000e4, 0.5], rep: -8, trust: -5, es: -3 } },
    ] },
  karou: { t: '現場の残業が増えている', who: 'genba', cond: () => ksCeoHead() >= 10, ctx: () => ({ u: ksCeoPickU() }),
    d: '社長、{u}の現場で残業が増え、疲れた顔が目立ちます。「このままでは、だれかが倒れる」と、課長が言っています。',
    ch: [
      { l: '仕事を断ってでも、残業を減らす', ok: { t: '受ける仕事を絞りました。売上は少し減りますが、現場に笑顔が戻りました。', dem: [0.98, 3, 'u'], esM: [3, 6, '残業を減らした'] } },
      { l: '人を増やす', ok: { t: '急いで人を採りました。慣れるまで時間はかかりますが、現場は一息つきました。', cost: ['recruit', 0.0008, 40e4, 2000e4], esM: [2, 6, '現場に人を増やした'] } },
      { l: '現場の工夫に任せる', ck: { exec: 0.5, lead: 0.5 }, df: 56,
        ok: { t: '段取りの見直しを自分でも手伝い、残業は少し減りました。', esM: [1, 6, '段取りの見直し'] }, ng: { t: '何も変わらず、「社長は現場を見ていない」という声が出ています。', esM: [-4, 6, '残業が減らない'] } },
    ] },
  wakate: { t: '若手からの直訴', who: 'genba', cond: () => ksCeoHead() >= 12,
    d: '社長、若手の社員が、新しい事業の案を持って、直接話をしたいと言っています。課長は「まだ早い」と止めたそうです。',
    ch: [
      { l: '小さく試させる', ok: { t: '予算を少しつけて、試させることにしました。「言えば聞いてもらえる」と、若手の顔つきが変わりました。', cost: ['rnd', 0.0008, 30e4, 1500e4], esM: [2, 6, '若手の案を試した'], nbd: [1.2, 12] } },
      { l: '話を聞いたうえで、課長の顔も立てる', ck: { trust: 0.4, lead: 0.3, coach: 0.3 }, df: 48,
        ok: { t: '課長も交えて案を磨かせました。若手も課長も、前向きになっています。', esM: [1.5, 6, '若手の話を聞いた'], mot: 1 }, ng: { t: 'どっちつかずになり、若手はがっかりしています。', es: -1 } },
      { l: 'いまは本業に集中してもらう', ok: { t: '「まず目の前の仕事を」と伝えました。', es: -1 } },
    ] },
  kokei: { t: '後継者を考える', who: 'out1', cd: 48, cond: () => G.ceoP.post !== 'chair' && (ksCeoAge() >= 58 || ksCeoYears() >= 5) && typeof ksKanbuList === 'function' && ksKanbuList().filter(p => p.rk >= 2).length >= 2,
    ctx: () => ({ k: ksKanbuList().filter(p => p.rk >= 2).sort((a, b) => ksKanbuAvg(b) - ksKanbuAvg(a))[0].id }),
    d: '社長、社外取締役として伺います。次の社長を、どう育てるおつもりですか。会社にとって、いちばん大きな人事です。',
    ch: [
      { l: '{k}に絞って育てる', ok: { t: '{k}さんを後継の候補と決め、大きな仕事を任せていくことにしました。ほかの幹部は、少し肩を落としています。', motK: [['k', 10]], boost: ['k', 24], mot: -2, trust: 3 } },
      { l: '数人を競わせる', ck: { lead: 0.5, coach: 0.5 }, df: 52,
        ok: { t: '部長たちに、会社全体の課題を一つずつ持たせました。競い合いが、いい方に働いています。', mot: 4, trust: 2 }, ng: { t: '競い合いが足の引っぱり合いになり、社内に派閥ができ始めました。', mot: -4, trust: -2 } },
      { l: 'まだ早い、と答える', ok: { t: '「まだ自分がやる」と答えました。社外取締役は、納得していない顔でした。', trust: -2 } },
    ] },
  /* --- 取引先と競争 --- */
  topsales: { t: '大口の取引先とのトップ会談', who: 'banto', w: 1.2, cond: () => ksActiveUnits().some(u => KS_B2B.includes(ksS(u).eng)) || ksIsPureHD(), ctx: () => ({ u: ksCeoPickU(u => KS_B2B.includes(ksS(u).eng)) }),
    d: '社長、{u}のいちばんのお客さまの社長が、「一度、社長どうしで話したい」と言ってきました。長い付き合いにできるかどうかの分かれ目です。',
    ch: [
      { l: '自分で出向いて、長い付き合いを取りつける', ck: { nego: 0.5, pres: 0.3, trust: 0.2 }, df: 52,
        ok: { t: '相手の社長と意気が合い、来年からの取引を増やす約束を取りつけました。', dem: [1.06, 12, 'u'] }, ng: { t: '話は弾みましたが、約束までは取りつけられませんでした。', fat: 4 } },
      { l: '条件を譲って、確実にまとめる', ok: { t: '値段を少し譲って、取引を増やしてもらいました。', dem: [1.03, 12, 'u'], cost: ['fees', 0.0015, 30e4, 2000e4] } },
      { l: '担当の役員に任せる', ok: { t: '専務に任せました。相手の社長は、少し拍子抜けした様子だったそうです。', dem: [1.01, 12, 'u'] } },
    ] },
  rivalcut: { t: '競合の値下げ攻勢', who: 'banto',
    d: '社長、競合が、うちの主なお客さまに大きな値下げを持ちかけています。現場は「合わせないと取られる」と言っています。',
    ch: [
      { l: '値段ではなく、品質とサービスで勝負する', ck: { plan: 0.4, tech: 0.3, exec: 0.3 }, df: 52,
        ok: { t: '納期と品質の強みを数字で示して回りました。値段を下げずに、お客さまを守りました。', dem: [1.03, 9, 'all'] }, ng: { t: '強みは伝わりきらず、いくつかのお客さまが競合に移りました。', dem: [0.95, 6, 'all'] } },
      { l: '販促を打って、お客さまを守る', ok: { t: '販促と特別な条件で、お客さまをつなぎとめました。', cost: ['ads', 0.004, 50e4, 5000e4] } },
      { l: '静観する', ok: { t: '動きませんでした。少しずつ、注文が競合に流れています。', dem: [0.97, 6, 'all'] } },
    ] },
  recall: { t: '商品・サービスの不具合', who: 'genba', cond: () => ksCeoSales() > 5000e4,
    d: '社長、先月に出した分に不具合が見つかりました。いまのところ、けが人はいません。問い合わせが少しずつ増えています。',
    ch: [
      { l: 'すべて回収・やり直しをして、自分で説明する', ck: { guts: 0.4, pres: 0.4, exec: 0.2 }, df: 46,
        ok: { t: '自分でおわびと説明をし、すべてやり直しました。「逃げない会社だ」と言われています。', cost: ['fees', 0.004, 100e4, 8000e4], rep: 5, dem: [1.01, 6, 'all'] }, ng: { t: 'やり直しはしましたが、説明の言葉が足りず、不安が残りました。', cost: ['fees', 0.004, 100e4, 8000e4], rep: -2, dem: [0.97, 3, 'all'] } },
      { l: '問い合わせのあった分だけ、静かに対応する', ck: { anal: 0.5, pol: 0.5 }, df: 58,
        ok: { t: '原因を絞り込み、当たる分だけを手当てして収めました。', cost: ['fees', 0.004, 100e4, 8000e4, 0.25] }, ng: { t: '対応の遅れが報道され、「隠そうとした」と書かれました。', cost: ['fees', 0.004, 100e4, 8000e4, 0.6], rep: -8, dem: [0.93, 6, 'all'], trust: -4 } },
    ] },
  teikei: { t: '同業の社長からの持ちかけ', who: 'banto',
    d: '社長、同業の社長から、仕入と配送をいっしょにやらないかという話が来ました。うまく組めば、お互いに得です。',
    ch: [
      { l: '自分で条件を詰める', ck: { nego: 0.5, anal: 0.3, plan: 0.2 }, df: 50,
        ok: { t: '対等な条件でまとまりました。お互いの販路も使えることになりました。', dem: [1.02, 12, 'all'] }, ng: { t: '条件が折り合わず、話は流れました。', fat: 3 } },
      { l: '見送る', ok: { t: '今回は見送りました。' } },
    ] },
  saigai: { t: '取引先の町が災害に遭う', who: 'banto',
    d: '社長、大雨で、長い付き合いの取引先のある町が水につかりました。先方の工場も止まっています。',
    ch: [
      { l: '人と物資を出して、片付けを手伝う', ok: { t: '社員の有志と物資を送りました。先方の社長から、涙声の電話がありました。', cost: ['misc', 0.001, 30e4, 3000e4], rep: 4, esM: [1, 6, '災害の支援'], dem: [1.01, 12, 'b2b'] } },
      { l: '見舞金を送る', ok: { t: '見舞金を送りました。', cost: ['misc', 0.001, 30e4, 3000e4, 0.2], rep: 1 } },
    ] },
  shokei: { t: '取引先の事業承継の相談', who: 'banto', cond: () => ksActiveUnits().some(u => KS_B2B.includes(ksS(u).eng)) || ksIsPureHD(),
    d: '社長、長い付き合いの取引先の社長が、跡継ぎがいなくて店をたたむと言っています。「お宅に、うちのお客さまと職人を引き取ってもらえないか」とのことです。',
    ch: [
      { l: '人とお客さまを引き取る', ck: { nego: 0.4, trust: 0.3, lead: 0.3 }, df: 50,
        ok: { t: '職人たちと顧客の台帳を引き継ぎました。先方の社長は、肩の荷が下りたと喜んでいます。', cost: ['recruit', 0.002, 50e4, 5000e4], dem: [1.05, 18, 'b2b'], rep: 2 }, ng: { t: '引き継ぎはしましたが、職人の半分は辞めてしまい、お客さまも思ったほど残りませんでした。', cost: ['recruit', 0.002, 50e4, 5000e4], dem: [1.015, 12, 'b2b'] } },
      { l: 'お客さまだけを紹介してもらう', ok: { t: 'お客さまを何社か紹介してもらいました。', dem: [1.015, 12, 'b2b'] } },
      { l: '断る', ok: { t: '「うちも手一杯で」と断りました。' } },
    ] },
  hikinuki: { t: '大手の部長の売り込み', who: 'somu', cond: () => typeof ksKanbuEnsure === 'function' && ksCeoHead() >= 20,
    d: '社長、大手の会社の部長が、転職先を探しているそうです。腕の立つ人ですが、年収はいまの部長の1.5倍は要るでしょう。',
    ch: [
      { l: '自分で会って、口説く', ck: { pres: 0.4, nego: 0.4, trust: 0.2 }, df: 54,
        ok: { t: '二度会って、会社の夢を語りました。「ここでやってみたい」と、来てくれることになりました。', cost: ['recruit', 0.0006, 100e4, 1500e4], do: () => ksCeoHire(2, 14) }, ng: { t: '最後は条件で、別の会社に決めたそうです。', fat: 3 } },
      { l: '条件を積んで、来てもらう', ok: { t: '高い年収で来てもらいました。古くからの部長たちは、少し面白くなさそうです。', cost: ['recruit', 0.0012, 200e4, 3000e4], mot: -2, do: () => ksCeoHire(2, 10) } },
      { l: '見送る', ok: { t: '今回は見送りました。' } },
    ] },
  dx: { t: '業務のデジタル化の提案', who: 'keiri', cd: 36,
    d: '社長、経理と現場の若手が、紙と表計算で回している仕事を、まとめてデジタル化する案を持ってきました。最初は手間が増えますが、慣れれば仕事が速くなります。',
    ch: [
      { l: '全社で一気に進める', ck: { plan: 0.4, lead: 0.4, tech: 0.2 }, df: 54,
        ok: { t: '社長みずから旗を振り、半年で切り替えました。仕事が速くなり、残業も減りました。', cost: ['fees', 0.003, 100e4, 8000e4], dem: [1.03, 24, 'all'], esM: [1.5, 12, 'デジタル化で仕事が楽に'] }, ng: { t: '現場が追いつかず、しばらく混乱しました。', cost: ['fees', 0.003, 100e4, 8000e4], dem: [0.98, 6, 'all'], es: -2 } },
      { l: '一つの部署で試してから広げる', ok: { t: '経理で試し、うまくいったところから広げていきます。', cost: ['fees', 0.003, 100e4, 8000e4, 0.35], dem: [1.01, 24, 'all'] } },
      { l: 'いまのやり方で十分だ', ok: { t: '見送りました。若手は、がっかりしています。', es: -1 } },
    ] },
  kaigai: { t: '海外からの引き合い', who: 'banto', cond: () => ksCeoSales() > 3e8,
    d: '社長、東南アジアの会社から、うちの商品（サービス）を扱いたいという話が来ました。うまくいけば大きいですが、言葉も商習慣も違います。',
    ch: [
      { l: '自分で現地に飛ぶ', ck: { nego: 0.4, guts: 0.3, pres: 0.3 }, df: 56,
        ok: { t: '現地で相手の社長と会い、小さく始める約束を取りつけました。', dem: [1.03, 24, 'all'], rep: 2, fat: 8, xp: { guts: 0.5 } }, ng: { t: '相手の求める条件が厳しく、話はまとまりませんでした。', fat: 8, cost: ['travel', 0.0003, 30e4, 500e4] } },
      { l: '商社に間に入ってもらう', ok: { t: '商社を通して、少しずつ出していくことにしました。', dem: [1.01, 24, 'all'], cost: ['fees', 0.0004, 20e4, 800e4] } },
      { l: 'いまは国内に集中する', ok: { t: '見送りました。' } },
    ] },
  /* --- お金と株主 --- */
  bankhead: { t: 'メインバンクの支店長の交代', who: 'keiri',
    d: '社長、みらい銀行の支店長が替わります。新しい支店長は、数字に厳しい人だそうです。',
    ch: [
      { l: '決算書を持って、自分で挨拶に行く', ck: { anal: 0.4, nego: 0.3, trust: 0.3 }, df: 46,
        ok: { t: '数字の中身と先の見通しを自分で説明しました。「社長が数字を語れる会社は強い」と言われました。', bank: 6 }, ng: { t: '挨拶はしましたが、突っ込んだ質問に答えきれませんでした。', bank: 1 } },
      { l: '経理に任せる', ok: { t: '経理部長が挨拶に行きました。', bank: 1 } },
    ] },
  kansa: { t: '社外取締役からの指摘', who: 'out2',
    d: '社長、お金の出し入れを一人でできてしまう持ち場が、いくつかあります。不正が起きる前に、仕組みを直すべきです。',
    ch: [
      { l: 'すぐに手を入れる', ok: { t: '承認の手順と点検の仕組みを入れました。', cost: ['fees', 0.0012, 40e4, 3000e4], trust: 4 } },
      { l: '来期に回す', ok: { t: '「いまは手が回らない」と先送りにしました。社外取締役は、議事録に残すよう求めました。', trust: -3, do: () => { delete G.ceoP.ev.cnt.fusei; return null; } } },
    ] },
  kabunushi: { t: '株主からの増配の要求', who: 'out1', cond: () => typeof ksListed === 'function' && ksListed(),
    d: '社長、大株主から、「ため込んだ利益を、配当で返してほしい」という手紙が届きました。株主総会でも聞かれるでしょう。',
    ch: [
      { l: '成長への投資を優先すると、自分で説明する', ck: { pres: 0.5, plan: 0.3, guts: 0.2 }, df: 52,
        ok: { t: '投資の中身と、いつ・いくら返ってくるかを説明し、納得を得ました。', trust: 3, rep: 2 }, ng: { t: '説明は「先送り」と受け取られました。', trust: -4, rep: -2 } },
      { l: '投資を絞って、株主に応える', ok: { t: '株主への還元を増やすと約束しました。そのぶん、新しいことに回すお金は減ります。', trust: 2, nbd: [0.8, 12] } },
    ] },
  /* --- 社会と評判 --- */
  media: { t: '経済誌の取材', who: 'somu', w: 1.2,
    d: '社長、経済誌から、「地域の元気な会社」の特集で、社長に話を聞きたいという依頼が来ました。',
    ch: [
      { l: '受ける', ck: { pres: 0.6, guts: 0.2, plan: 0.2 }, df: 48,
        ok: { t: '会社の強みと、これからの夢を語りました。記事を読んだお客さまから、問い合わせが来ています。', rep: 6, dem: [1.02, 6, 'b2c'] }, ng: { t: '言葉の一部だけが切り取られ、きつい見出しがつきました。', rep: -3 } },
      { l: '広報に任せる', ok: { t: '会社の紹介として、小さく載りました。', rep: 1 } },
      { l: '断る', ok: { t: '「まだ語るほどの結果を出していない」と断りました。' } },
    ] },
  gyokai: { t: '業界団体の役員の依頼', who: 'banto', cd: 48,
    d: '社長、業界団体から、理事を引き受けてほしいという話が来ました。名誉ですが、時間は取られます。',
    ch: [
      { l: '引き受ける', ok: { t: '理事を引き受けました。ほかの会社の社長や役所の人と話す機会が増えました。', rep: 4, bank: 2, nbd: [1.15, 24], fat: 10 } },
      { l: '断る', ok: { t: '「いまは会社に集中したい」と断りました。', rep: -1 } },
    ] },
  kifu: { t: '地元の祭りへの協賛の依頼', who: 'somu',
    d: '社長、地元の商工会から、夏祭りへの協賛の依頼が来ました。社員にも、この町の出身者が多くいます。',
    ch: [
      { l: '協賛する', ok: { t: '協賛しました。会社の名前の入った提灯が、通りに並びました。', cost: ['ads', 0.0005, 20e4, 1000e4], rep: 2, es: 1 } },
      { l: '社員といっしょに、屋台を出す', ck: { trust: 0.5, lead: 0.5 }, df: 45,
        ok: { t: '社長みずから焼きそばを焼きました。社員も町の人も、笑顔でした。', rep: 3, esM: [1.5, 6, '夏祭りの屋台'] }, ng: { t: '「休みの日に駆り出された」という声が、あとから聞こえてきました。', es: -1 } },
      { l: '断る', ok: { t: '今年は見送りました。', rep: -1 } },
    ] },
  kenko: { t: '健康診断の「要再検査」', who: 'somu', cond: () => G.ceoP.fat >= 40,
    d: '社長、健康診断の結果が届いています。「要再検査」の項目があります。ここのところ、休みを取っておられません。',
    ch: [
      { l: '再検査を受けて、一週間休む', ok: { t: '検査の結果は、疲れからくるものでした。一週間休んで、体が軽くなりました。', fat: -25 } },
      { l: '忙しいので、あとに回す', ok: { t: '書類を引き出しにしまいました。', do: () => { if (chance2(0.3)) { G.ceoP.fat = clamp(G.ceoP.fat + 30, 0, 100); return ['無理がたたって、体調が大きく崩れた', null, false]; } return null; } } },
    ] },
  /* --- 社長のその先（会長・ホールディングス・財界） --- */
  nito: { t: '新しい社長との二頭体制', who: () => ({ succ: true }), cd: 18, cond: () => G.ceoP.post === 'chair' && !!G.ceoP.succ,
    d: '会長、ご相談があります。会長が決められた方針のうち、いくつかを変えたいのです。現場を回って、いまのやり方では合わないと感じました。',
    ch: [
      { l: '任せる。「社長は君だ」', ok: { t: '口を出さずに任せました。新しい社長は、自分の言葉で社員に語り始めています。', trust: 2, rep: 1, do: () => { const S = G.ceoP.succ; S.score = Math.min(S.base + 12, S.score + 3); S.rel = clamp(S.rel + 8, 0, 100); return ['社長の采配が上向く', null, true]; } } },
      { l: '話を聞いたうえで、ゆずれない線を伝える', ck: { lead: 0.4, coach: 0.3, pol: 0.3 }, df: 50,
        ok: { t: '変えてよいことと、守ることを二人で分けました。社長は、すっきりした顔で戻っていきました。', trust: 3, do: () => { const S = G.ceoP.succ; S.score = Math.min(S.base + 12, S.score + 2); S.rel = clamp(S.rel + 5, 0, 100); return null; } }, ng: { t: '話は平行線でした。「結局、会長が決めるのか」という空気が、役員のあいだに流れています。', trust: -3, do: () => { G.ceoP.succ.rel = clamp(G.ceoP.succ.rel - 10, 0, 100); return ['社長との関係が冷える', null, false]; } } },
      { l: '元に戻させる', ok: { t: '方針を元に戻させました。社長は従いましたが、指示待ちになっています。', trust: -2, mot: -2, do: () => { const S = G.ceoP.succ; S.score = Math.max(S.base - 8, S.score - 3); S.rel = clamp(S.rel - 14, 0, 100); return ['社長の采配が鈍る', null, false]; } } },
    ] },
  hdka: { t: '持株会社にする提案', who: 'banto', once: true, cond: () => !ksCeoIsHD() && typeof ksCSubs === 'function' && ksCSubs(G).length >= 2,
    d: '社長、子会社が増えてきました。事業をすべて子会社に移し、この会社は持株会社（ホールディングス）として、グループ全体を見る形にしてはどうでしょう。社長は、グループのCEOになります。',
    ch: [
      { l: '検討を進めさせる', ok: { t: '経営企画に検討を指示しました。準備ができたら、「グループ」の画面の「グループをつくる」から、持株会社体制に移れます。', trust: 1 } },
      { l: 'いまの形のままでよい', ok: { t: '「いまは事業に集中する」と答えました。' } },
    ] },
  kaito: { t: '商工会議所の会頭に推される', who: 'somu', once: true, cond: () => ksCeoStage() >= 2 && G.ceoP.rep >= 62 && ksCeoYears() >= 5,
    d: '社長、汐見商工会議所から、次の会頭をお願いできないかという打診がありました。町の経済界の顔です。名誉ですが、時間も人付き合いも増えます。',
    ch: [
      { l: '引き受ける', ok: { t: '会頭を引き受けました。町の会社の社長たち、市長、銀行の頭取と、ひんぱんに顔を合わせるようになりました。', rep: 8, bank: 4, fat: 12, nbd: [1.15, 36], do: () => { G.ceoP.honors.push({ m: G.m, n: '汐見商工会議所 会頭' }); if (typeof ksHistAdd === 'function') ksHistAdd('note', `${G.ceoP.name}が、汐見商工会議所の会頭に就任`, ''); return ['肩書きに「汐見商工会議所 会頭」', null, true]; } } },
      { l: '副会頭なら、と答える', ok: { t: '副会頭として、会頭を支えることにしました。', rep: 3, bank: 1, fat: 4, do: () => { G.ceoP.honors.push({ m: G.m, n: '汐見商工会議所 副会頭' }); return null; } } },
      { l: '会社に集中したい、と断る', ok: { t: 'ていねいに断りました。' } },
    ] },
  jokun: { t: '褒章の知らせ', who: 'somu', once: true, cond: () => ksCeoAge() >= 62 && ksCeoYears() >= 8 && G.ceoP.rep >= 60,
    d: '社長、内閣府から知らせが届きました。長年の経営と、地域の雇用への貢献で、藍綬褒章を受けることになったそうです。おめでとうございます。',
    ch: [
      { l: '社員みんなで受けた章だ、と話す', ok: { t: '伝達式のあと、全社員に「これは、みんなの章だ」と話しました。', rep: 5, esM: [2, 12, '褒章'], do: () => { G.ceoP.honors.push({ m: G.m, n: '藍綬褒章' }); if (typeof ksHistAdd === 'function') ksHistAdd('note', `${G.ceoP.name}が、藍綬褒章を受ける`, ''); return ['藍綬褒章', null, true]; } } },
      { l: '盛大に祝う会を開く', ok: { t: '取引先や町の人を招いて、祝う会を開きました。', rep: 6, bank: 2, cost: ['ads', 0.0006, 50e4, 1500e4], do: () => { G.ceoP.honors.push({ m: G.m, n: '藍綬褒章' }); return ['藍綬褒章', null, true]; } } },
    ] },
  /* --- 同期・会長・恩師（出世モードから引き継いだとき） --- */
  kaicho: { t: '会長が口を出す', who: ctx => ({ pid: ctx.p }), cond: () => ksCeoPeople('pred').some(x => x.seat === 'chair'), ctx: () => ({ p: ksCeoPeople('pred').find(x => x.seat === 'chair').id }),
    d: '{p}会長が、社長室に来ました。「あの件は、私のやり方で進めたほうがいい。君はまだ、会社の全部が見えていない」。',
    ch: [
      { l: '立てながら、自分の方針を通す', ck: { pol: 0.5, trust: 0.3, pres: 0.2 }, df: 52,
        ok: { t: '会長の顔を立てつつ、進め方は自分で決めました。会長は「好きにやりなさい」と笑って帰りました。', trust: 4, rel: [['p', 5]] }, ng: { t: '会長は機嫌を損ね、古参の取締役に不満をもらしています。', trust: -3, rel: [['p', -8]] } },
      { l: 'はっきり断る', ck: { guts: 0.7, lead: 0.3 }, df: 50,
        ok: { t: '「いまの社長は私です」と言いました。社内は、新しい社長の覚悟を見ました。', trust: 2, rel: [['p', -10]], mot: 2 }, ng: { t: '言い方がきつくなり、社内が会長派と社長派に割れました。', trust: -5, mot: -3, rel: [['p', -14]] } },
      { l: '言われたとおりにする', ok: { t: '会長の案で進めました。「社長はだれなのか」という声が出ています。', trust: -1, rep: -1, rel: [['p', 8]], cost: ['fees', 0.002, 50e4, 3000e4] } },
    ] },
  dokirev: { t: '同期の役員が反対派をまとめている', who: ctx => ({ pid: ctx.p }), cond: () => ksCeoPeople('doki').some(x => x.seat === 'board' && !x.ally && x.rel < 55), ctx: () => ({ p: ksCeoPeople('doki').filter(x => x.seat === 'board' && !x.ally && x.rel < 55).sort((a, b) => a.rel - b.rel)[0].id }),
    d: '同期の{p}が、取締役の何人かと、社長の方針に反対する話をしているようです。社長の座を争った相手でもあります。本人は、廊下で会うと目をそらします。',
    ch: [
      { l: '二人で飲みに行き、腹を割って話す', ck: { trust: 0.4, pol: 0.4, guts: 0.2 }, df: 52,
        ok: { t: '入社のころの話から始めて、朝まで話しました。「お前がやるなら、支える」と{p}は言いました。', rel: [['p', 25]], ally: true, trust: 5 }, ng: { t: '話はかみ合いませんでした。「お前は変わった」と言われました。', rel: [['p', -8]], trust: -3 } },
      { l: '役員から外す', ok: { t: '{p}に退任を告げました。反対の声は消えましたが、社内は静まり返っています。', out: '退任', trust: -5, mot: -3, rep: -1 } },
      { l: '仕事の結果で見返す', ok: { t: '相手にせず、仕事を進めました。反対派の動きは、まだ続いています。', trust: -2 } },
    ] },
  dokihelp: { t: '味方の同期の申し出', who: ctx => ({ pid: ctx.p }), cond: () => ksCeoPeople('doki').some(x => x.ally && (x.seat === 'board' || x.seat === 'kanbu')), ctx: () => ({ p: pick2(ksCeoPeople('doki').filter(x => x.ally && (x.seat === 'board' || x.seat === 'kanbu'))).id, u: ksCeoPickU() }),
    d: '同期の{p}が来ました。「{u}のてこ入れ、俺に任せてくれないか。お前は、社長にしかできない仕事をしろ」。',
    ch: [
      { l: '任せる', ok: { t: '{p}に任せました。', rel: [['p', 5]], do: ctx => { const u = ksUnit(ctx.u); if (u && chance2(0.7)) { ksEvtMod(u, 'demand', 1.04, 12); return [`${ksUName(u)}の需要（12か月）`, 4, true, 'pct']; } return ['てこ入れは、思うようには進まなかった', null, false]; } } },
      { l: '気持ちだけ受け取り、自分でやる', ck: { exec: 0.5, lead: 0.5 }, df: 50,
        ok: { t: '現場に入り込んで、自分でてこ入れをしました。', dem: [1.05, 12, 'u'], fat: 6 }, ng: { t: '手が回りきらず、中途半端に終わりました。{p}は何も言いませんでした。', fat: 6, rel: [['p', -3]] } },
    ] },
  dokikai: { t: '同期会の誘い', who: ctx => ({ pid: ctx.p }), cd: 18, cond: () => ksCeoPeople('doki').length >= 2, ctx: () => ({ p: pick2(ksCeoPeople('doki')).id }),
    d: '{p}から、同期会の誘いが来ました。「社長になっても、来るよな。会費は割り勘だぞ」。',
    ch: [
      { l: '出る', ok: { t: '久しぶりに、肩書きのない夜でした。現場の本音も、いくつか聞けました。', rel: [['doki', 6]], es: 1, fat: 3 } },
      { l: '祝い金だけ届ける', ok: { t: '祝い金を届けてもらいました。', rel: [['doki', 1]] } },
      { l: '断る', ok: { t: '予定が合わないと断りました。「偉くなったな」と言われたそうです。', rel: [['doki', -4]] } },
    ] },
  onshi: { t: '恩師からの頼みごと', who: ctx => ({ pid: ctx.p }), cd: 36, cond: () => ksCeoPeople().some(x => x.kind === 'boss' || x.kind === 'mentor'), ctx: () => ({ p: pick2(ksCeoPeople().filter(x => x.kind === 'boss' || x.kind === 'mentor')).id, u: ksCeoPickU() }),
    d: '若いころに世話になった{p}さんから、電話がありました。「知り合いの会社と、取引してやってくれないか」。',
    ch: [
      { l: '条件を見て、筋の通る形で受ける', ck: { anal: 0.5, nego: 0.5 }, df: 48,
        ok: { t: '相手の会社は、しっかりした会社でした。お互いに得になる形でまとまりました。', dem: [1.02, 12, 'u'], rel: [['p', 6]] }, ng: { t: '恩に引かれて甘い条件で受け、損を出しました。', cost: ['fees', 0.001, 30e4, 2000e4], rel: [['p', 2]] } },
      { l: '公私の別をつけて、断る', ck: { trust: 0.6, guts: 0.4 }, df: 45,
        ok: { t: 'ていねいに断りました。「それでこそ社長だ」と、{p}さんは笑いました。', rel: [['p', -2]], rep: 2 }, ng: { t: '断り方がまずく、「恩を忘れたか」と言われました。', rel: [['p', -12]] } },
    ] },
});

/* 外から幹部を迎える（rk：職位。plus：力の上乗せ） */
function ksCeoHire(rk, plus) {
  const B = typeof ksKanbuEnsure === 'function' ? ksKanbuEnsure() : null;
  if (!B) return null;
  const p = ksKanbuMake(B, rk, k => ksRvHash(`hire|${G.seed}|${G.m}|${B.seq}|${k}`));
  for (const k of Object.keys(p.ab)) p.ab[k] = clamp(p.ab[k] + plus, 18, 95);
  p.mot = 72; p.rkM = G.m; p.log.push([G.m, '社長が口説いて、他社から入社']);
  B.list.push(p);
  return [`${p.name}（${KS_KANBU_RANK[rk].n}）が入社。幹部の名簿に入りました`, null, true];
}
/* ---------- 月次 ---------- */
function ksCeoMonth() {
  if (!ksCeoOn()) return;
  const P = ksCeoEnsure();
  if (!P) return;
  P.mods = P.mods.filter(x => x.until > G.m);
  // 過労：疲れが90を超えると倒れて、次の月は休む（この関数は月末に、月を進める前に呼ばれる）
  if (P.sickM === G.m) P.fat = clamp(P.fat - 10, 0, 100); // 休んでいる月：動き方は効かない
  else if (P.fat >= 90) {
    P.sickM = G.m + 1; P.fat = 55;
    ksCeoTrust(-3);
    if (G.hr) G.hr.es = clamp(G.hr.es - 1.5, 5, 95);
    ksNews('社長が過労で倒れ、しばらく休みました。今月の社長の動きは止まり、取締役会の信任が下がりました', 'bad');
  } else {
    // 社長の時間
    const b = ksCeoPlanV('bank'); if (b) ksCeoBanks(b);
    const k = ksCeoPlanV('kanbu');
    if (k && typeof ksKanbuList === 'function') {
      const list = ksKanbuList();
      for (const p of list) p.mot = clamp(p.mot + k, 5, 95);
      if (list.length) { const p = pick2(list); const key = pick2(Object.keys(p.ab)); p.ab[key] = clamp(p.ab[key] + 0.3 * k * (p.pot || 1), 1, 99); }
    }
    const t = ksCeoPlanV('board'); if (t) ksCeoTrust(t);
    const g = ksCeoPlanN('gaibu'); if (g && P.rep < 85) P.rep = clamp(P.rep + 0.25 * ksCeoNEff(g), 0, 100);
    const d = ksCeoPlanV('desk'); if (d) for (const key of ['plan', 'anal']) P.ab[key] = clamp(P.ab[key] + d * Math.max(0.1, 1 - P.ab[key] / 120), 1, ksCeoCap(key));
    P.fat = ksCeoFatNext();
  }
  P.rep = clamp(P.rep + (50 - P.rep) * 0.01, 0, 100);
  // 後継の社長は、少しずつ仕事を覚える。関係は、少しずつ真ん中に戻る
  if (P.post === 'chair' && P.succ) { const S = P.succ; if (S.score < S.base + 8) S.score = +(S.score + 0.15).toFixed(2); S.rel = clamp(S.rel + (60 - S.rel) * 0.02, 0, 100); }
  // 子会社の事業にも効かせる：後継の社長の采配と、持株会社のトップ営業（グループの顔として、4割の強さ）
  if (typeof ksCSubs === 'function') { const f = ksCeoSuccF(P) * (typeof ksIsPureHD === 'function' && ksIsPureHD() ? 1 + ksCeoPlanV('sales') * 0.4 : 1); for (const x of ksCSubs(G)) if (x.st) { if (Math.abs(f - 1) > 1e-6) x.st.ceoF = +f.toFixed(4); else delete x.st.ceoF; } }
  // 人脈：名簿を去った同期、65歳を過ぎた役員・会長
  for (const x of P.people) {
    if (x.gone) continue;
    if (x.kid) { const p = G.kanbu ? G.kanbu.list.find(q => q.id === x.kid) : null; if (!p || p.gone) { x.gone = true; x.goneWhy = '退職'; } }
    else if ((x.seat === 'board' && ksCeoPersonAge(x) >= 66) || (x.seat === 'chair' && ksCeoPersonAge(x) >= 72)) { x.gone = true; x.goneWhy = '退任'; ksNews(`${x.seat === 'chair' ? '会長' : '同期'}の${x.name}が退任しました。長いあいだ、お疲れさまでした`, 'info'); }
  }
  ksCeoEvMonth();
}
/* 整合性の確認（テスト用） */
function ksCeoCheck() {
  const e = [], P = G.ceoP;
  if (!P) return e;
  for (const k of Object.keys(KS_CEO_AB)) if (!(P.ab[k] >= 1 && P.ab[k] <= ksCeoCap(k) + 1e-9)) e.push(`社長の能力 ${k} が範囲の外（${P.ab[k]}）`);
  for (const [k, v] of Object.entries(P.abCap || {})) if (!KS_CEO_AB[k] || !(v >= 99 && v <= 120)) e.push(`社長の能力の上限がおかしい ${k} ${v}`);
  if (!(P.fat >= 0 && P.fat <= 100)) e.push(`社長の疲れが範囲の外（${P.fat}）`);
  if (!(P.rep >= 0 && P.rep <= 100)) e.push(`世間の評判が範囲の外（${P.rep}）`);
  if (P.plan.length !== 2 || P.plan.some(a => !KS_CEO_ACT[a])) e.push('社長の時間がおかしい');
  if (P.post === 'chair' && !P.succ) e.push('会長なのに、社長がいない');
  if (P.post !== 'chair' && P.post !== 'pres') e.push('肩書きがおかしい');
  for (const x of P.people) { if (!(x.rel >= 0 && x.rel <= 100)) e.push(`${x.name}との関係が範囲の外`); if (x.kid && !x.gone && !(G.kanbu && G.kanbu.list.some(p => p.id === x.kid))) e.push(`${x.name}が名簿にいない`); }
  if (P.ev.pend && !KS_CEO_EV[P.ev.pend.id]) e.push('知らない出来事が残っている');
  if (G.wageLv !== undefined && !(G.wageLv > 0.5 && G.wageLv < 3)) e.push('給与の水準がおかしい');
  return e;
}
