'use strict';
/* =========================================================
 *  34x_kaisha_ceo_trait.js : 社長の能力が、経営そのものに効く（会社経営モード。画面に依存しない）
 *   12の能力（出世モードから引き継いだもの、または就任のときに決めたもの）が、いつも少しずつ経営に効く。
 *   ・売上：取引先相手の事業（交渉・専門・人望）、お客さま相手の事業（発信・企画・専門）、悪い出来事の傷の深さ（胆力・実行）
 *   ・人と組織：従業員満足度（人望・統率）、離職（人望・統率・育成）、採用の費用（発信・人望）、幹部の伸び（育成・統率）とやる気（統率・人望）
 *   ・安全と品質：労災（実行・統率）、ロスとミス（実行・分析）、食中毒と漏えい（専門・実行）、不祥事（人望・分析・胆力）、災害の被害（胆力・企画）、残業（実行・企画）
 *   ・お金と信用：新しい借入の金利（分析・交渉）、取締役会の信任（政治・発信）、会社の値段（発信・分析）
 *   ・先を見る：新規事業の種（企画・分析）、世間の評判の落ち着く先（発信・人望）、子会社に届く強さ（統率・政治）
 *  能力50で効き目はゼロ。90でおよそ表の振れ幅いっぱい（99で1.25倍まで）、10で反対向きにいっぱい。
 *  会長のときは、社内の日々のこと（inner）は社長に任せているので、6割の強さ。子会社には「子会社に届く強さ」の分だけ届く。
 *  就任のときの経歴（KS_CEO_BG）を選ぶか、能力を自分で決められる（ksCeoSetup）。
 * ========================================================= */

/* 効き目の表。mul：倍率（1 + amp × d）、add：足し算（amp × d）。good：数字が大きいほうがよいなら1、小さいほうがよいなら−1。
 * hr：人事の倍率（ksHrF）のキー。sub：子会社にも届く。inner：社内の日々のこと（会長のときは6割） */
const KS_CEO_TRAIT = [
  { g: '売上', k: 'b2b', n: '取引先相手の事業の需要', w: { nego: 0.5, tech: 0.3, trust: 0.2 }, amp: 0.03, good: 1, sub: true },
  { g: '売上', k: 'b2c', n: 'お客さま相手の事業の需要', w: { pres: 0.5, plan: 0.3, tech: 0.2 }, amp: 0.03, good: 1, sub: true },
  { g: '売上', k: 'shock', n: '悪い出来事による需要の落ち込み', w: { guts: 0.6, exec: 0.4 }, amp: -0.2, good: -1 },
  { g: '人と組織', k: 'es', n: '従業員満足度', w: { trust: 0.6, lead: 0.4 }, amp: 3, add: 'pt', good: 1, inner: true },
  { g: '人と組織', k: 'quit', n: '離職', w: { trust: 0.5, lead: 0.3, coach: 0.2 }, amp: -0.15, good: -1, hr: ['quit'], sub: true, inner: true },
  { g: '人と組織', k: 'hire', n: '採用の費用', w: { pres: 0.6, trust: 0.4 }, amp: -0.12, good: -1, hr: ['hire'], sub: true },
  { g: '人と組織', k: 'kgrow', n: '幹部の力の伸び', w: { coach: 0.7, lead: 0.3 }, amp: 0.25, good: 1, inner: true },
  { g: '人と組織', k: 'kmot', n: '幹部のやる気', w: { lead: 0.5, trust: 0.5 }, amp: 6, add: 'pt', good: 1, inner: true },
  { g: '安全と品質', k: 'acc', n: '労働災害', w: { exec: 0.5, lead: 0.5 }, amp: -0.15, good: -1, hr: ['acc'], sub: true, inner: true },
  { g: '安全と品質', k: 'shrink', n: 'ロスとミス', w: { exec: 0.5, anal: 0.5 }, amp: -0.12, good: -1, hr: ['shrink'], sub: true, inner: true },
  { g: '安全と品質', k: 'qual', n: '食中毒・情報の漏えい', w: { tech: 0.5, exec: 0.5 }, amp: -0.12, good: -1, hr: ['food', 'leak'], sub: true, inner: true },
  { g: '安全と品質', k: 'viol', n: '不祥事（法令違反・内部通報・子会社の不祥事）', w: { trust: 0.4, anal: 0.3, guts: 0.3 }, amp: -0.15, good: -1, hr: ['viol'], sub: true },
  { g: '安全と品質', k: 'bcp', n: '災害の被害', w: { guts: 0.5, plan: 0.5 }, amp: -0.15, good: -1, hr: ['bcp'], sub: true },
  { g: '安全と品質', k: 'ot', n: '残業', w: { exec: 0.6, plan: 0.4 }, amp: -0.08, good: -1, hr: ['ot'], sub: true, inner: true },
  { g: 'お金と信用', k: 'rate', n: '新しい借入の金利', w: { anal: 0.6, nego: 0.4 }, amp: -0.15, add: '%pt', good: -1 },
  { g: 'お金と信用', k: 'trust', n: '取締役会の信任（1年で）', w: { pol: 0.6, pres: 0.4 }, amp: 1.8, add: 'pt', good: 1 },
  { g: 'お金と信用', k: 'ipo', n: '会社の値段（上場していれば株価）', w: { pres: 0.5, anal: 0.5 }, amp: 0.05, good: 1 },
  { g: '先を見る', k: 'nbd', n: '新規事業の種の見つかりやすさ', w: { plan: 0.6, anal: 0.4 }, amp: 0.25, good: 1 },
  { g: '先を見る', k: 'rep', n: '世間の評判の落ち着く先', w: { pres: 0.7, trust: 0.3 }, amp: 10, add: 'pt', good: 1 },
  { g: '先を見る', k: 'grp', n: '子会社に届く強さ', w: { lead: 0.6, pol: 0.4 }, amp: 0.3, base: 0.45, add: 'reach', good: 1 },
  { g: '社長の体', k: 'fat', n: '疲れのたまり方（会長のときは、さらに4分の3）', w: { stam: 1 }, amp: -0.2, good: -1, view: true }, // 画面に出すだけ（効き方は ksCeoFatNext）
];
const KS_CEO_TRAIT_BY = Object.fromEntries(KS_CEO_TRAIT.map(T => [T.k, T]));
const KS_CEO_HRK = {};
for (const T of KS_CEO_TRAIT) for (const h of T.hr || []) KS_CEO_HRK[h] = T.k;

/* 能力の重みつきの平均から、効き目の強さ d（−1〜1.25）を出す。tk：特殊能力の持ち主（上乗せ。合わせて4まで） */
function ksCeoTraitD(ab, T, post, tk) {
  let s = 0, t = 0;
  for (const k of Object.keys(T.w)) { s += T.w[k] * (isFinite(ab[k]) ? ab[k] : 50); t += T.w[k]; }
  let d = clamp((s / t - 50) / 40, -1, 1.25);
  if (tk && typeof tkTr === 'function') d = Math.min(4, d + tkTr(tk, T.k));
  if (post === 'chair' && T.inner) d *= 0.6;
  return d;
}
/* 能力から効き目の値を出す（画面の見込みにも使う）。mul は倍率、add は足し算の量、reach は届く強さ（0.15〜0.85） */
function ksCeoTraitCalc(ab, k, post, tk) {
  const T = KS_CEO_TRAIT_BY[k];
  if (!T) return 1;
  const d = ksCeoTraitD(ab, T, post, tk);
  if (T.add === 'reach') return clamp(T.base + T.amp * d, 0.15, tk && tkTr(tk, k) > 0 ? 1 : 0.85);
  return T.add ? T.amp * d : 1 + T.amp * d;
}
function ksCeoTraitOn() { return !!(G && !G.isSub && !G.hist && G.mode === 'kaisha' && G.ceoP); }
/* いまの社長の効き目（倍率）。社長がいないとき・子会社では1 */
function ksCeoTraitF(k) { return ksCeoTraitOn() && !KS_CEO_TRAIT_BY[k].add ? ksCeoTraitCalc(G.ceoP.ab, k, G.ceoP.post, G.ceoP.toku) : 1; }
/* いまの社長の効き目（足し算の量）。社長がいないとき・子会社では0 */
function ksCeoTraitV(k) { return ksCeoTraitOn() && KS_CEO_TRAIT_BY[k].add ? ksCeoTraitCalc(G.ceoP.ab, k, G.ceoP.post, G.ceoP.toku) : 0; }
/* 画面の一覧：[効き目, 値, よい向きか] */
function ksCeoTraitList(ab, post, hasSub, tk) {
  return KS_CEO_TRAIT.filter(T => T.k !== 'grp' || hasSub).map(T => {
    const v = ksCeoTraitCalc(ab, T.k, post, tk);
    const dv = T.add === 'reach' ? v - T.base : T.add ? v : v - 1;
    return { T, v, dv, good: dv * T.good > 0 };
  });
}
/* その能力が効くところ（重み0.3以上） */
function ksCeoAbUses(key) { return KS_CEO_TRAIT.filter(T => (T.w[key] || 0) >= 0.3).map(T => T.n.replace(/（.*）/, '')); }

/* ---------- 就任のときの経歴と能力 ---------- */
/* ひな形：能力の合計はどれも660（平均55）。age：就任のときの年齢 */
const KS_CEO_BG = {
  ude: { n: '先代の右腕', d: '先代を長く支えた番頭格。どの力もそつなく、社内の信頼が厚い', age: 55, ab: { plan: 56, anal: 56, exec: 58, tech: 52, nego: 55, pres: 52, trust: 60, coach: 55, lead: 56, pol: 58, guts: 52, stam: 50 } },
  sales: { n: '営業のたたき上げ', d: '大口の取引先を足で開いてきた。交渉と発信が強く、数字の分析と技術は苦手', age: 52, ab: { plan: 50, anal: 44, exec: 58, tech: 42, nego: 74, pres: 66, trust: 64, coach: 52, lead: 56, pol: 50, guts: 60, stam: 44 } },
  tech: { n: '技術者の出身', d: '商品と品質をつくってきた。専門と企画が強く、人前と社内の駆け引きは苦手', age: 54, ab: { plan: 62, anal: 60, exec: 60, tech: 76, nego: 44, pres: 44, trust: 54, coach: 58, lead: 52, pol: 40, guts: 52, stam: 58 } },
  fin: { n: '銀行・財務の出身', d: 'メインバンクから来た財務のプロ。分析と交渉、社内の根回しが強く、現場と技術は遠い', age: 56, ab: { plan: 62, anal: 76, exec: 54, tech: 44, nego: 62, pres: 52, trust: 48, coach: 48, lead: 50, pol: 62, guts: 52, stam: 50 } },
  genba: { n: '現場のたたき上げ', d: '工場や店の現場から上がってきた。実行と人望、統率が強く、数字と政治は苦手', age: 57, ab: { plan: 46, anal: 44, exec: 74, tech: 60, nego: 52, pres: 48, trust: 70, coach: 62, lead: 62, pol: 40, guts: 58, stam: 44 } },
  consul: { n: 'コンサル・外資の出身', d: '外から招かれた経営のプロ。企画と分析、発信が強く、社内の人望はこれから', age: 48, ab: { plan: 74, anal: 72, exec: 56, tech: 50, nego: 58, pres: 64, trust: 44, coach: 46, lead: 52, pol: 48, guts: 50, stam: 46 } },
  heir: { n: '創業家の二代目', d: '若くして家業を継ぐ。体力と胆力、発信があり、経験はこれから積む', age: 40, ab: { plan: 58, anal: 50, exec: 50, tech: 48, nego: 52, pres: 60, trust: 52, coach: 50, lead: 54, pol: 56, guts: 60, stam: 70 } },
};
/* 就任のときの社長を決める。o：{ bg（ひな形の id か 'custom'）, ab（自分で決めた能力）, age } */
function ksCeoSetup(o = {}) {
  const P = ksCeoEnsure();
  if (!P) return null;
  const B = KS_CEO_BG[o.bg];
  const src = o.ab || (B && B.ab);
  if (src) for (const k of Object.keys(KS_CEO_AB)) if (isFinite(src[k])) P.ab[k] = clamp(Math.round(+src[k]), 1, o.ab ? AB_CAP_MAX : 99);
  if (o.ab) P.abCap = abCapFromAb(P.ab); // 自分で決めて99を超えた能力は、上限（110・120）を解放した形で始める
  if (isFinite(o.age)) P.age0 = clamp(Math.round(+o.age), 30, 75); else if (B) P.age0 = B.age;
  P.bg = B ? o.bg : o.ab ? 'custom' : null;
  return P;
}

/* ---------- 経営への組み込み ---------- */
/* 需要：取引先相手かお客さま相手かで、効く能力が違う */
if (typeof ksCeoAdj === 'function') {
  const ksCeoAdjT0 = ksCeoAdj;
  ksCeoAdj = function (u) { const f = ksCeoAdjT0(u); return ksCeoTraitOn() && u ? f * ksCeoTraitF(KS_B2B.includes(ksS(u).eng) ? 'b2b' : 'b2c') : f; };
}
/* 新規事業の種 */
if (typeof ksCeoF === 'function') {
  const ksCeoFT0 = ksCeoF;
  ksCeoF = function (key) { const f = ksCeoFT0(key); return key === 'nbd' ? f * ksCeoTraitF('nbd') : f; };
}
/* 従業員満足度の内訳 */
if (typeof ksCeoEsParts === 'function') {
  const ksCeoEsPartsT0 = ksCeoEsParts;
  ksCeoEsParts = function () {
    const out = ksCeoEsPartsT0();
    const v = Math.round(ksCeoTraitV('es') * 10) / 10;
    if (v) out.push([`${ksCeoCall()}の人柄（人望・統率）`, v]);
    return out;
  };
}
/* 離職・採用・労災・ロス・食中毒・漏えい・不祥事・災害・残業の倍率（人事の倍率 ksHrF に掛ける。子会社は、親会社が毎月渡した値） */
function ksCeoHrF(key) {
  if (!G || G.hist || G.mode !== 'kaisha') return 1;
  if (G.isSub) return (G.ceoAb && G.ceoAb[key]) || 1;
  const t = KS_CEO_HRK[key];
  return t && G.ceoP ? ksCeoTraitCalc(G.ceoP.ab, t, G.ceoP.post, G.ceoP.toku) : 1;
}
if (typeof ksHrF === 'function') {
  const ksHrFT0 = ksHrF;
  ksHrF = function (u, key) { return ksHrFT0(u, key) * ksCeoHrF(key); };
}
/* 新しい借入の金利（固定金利の公庫を除く） */
if (typeof ksLoanRate === 'function') {
  const ksLoanRateT0 = ksLoanRate;
  ksLoanRate = function (bank, g, termM, o = {}) {
    const r = ksLoanRateT0(bank, g, termM, o);
    const B = KS_BANKS[bank];
    if (!B || B.fixed || !ksCeoTraitOn()) return r;
    return +clamp(r + ksCeoTraitV('rate'), 0.5, 9).toFixed(2);
  };
}
/* 会社の値段（株価の目標・上場の値段） */
if (typeof ksValuation === 'function') {
  const ksValuationT0 = ksValuation;
  ksValuation = function () { const r = ksValuationT0(); if (ksCeoTraitOn()) r.v *= ksCeoTraitF('ipo'); return r; };
}
/* 悪い出来事による需要の落ち込みを、胆力と実行で浅くする（よい出来事はそのまま） */
if (typeof ksEvtMod === 'function') {
  const ksEvtModT0 = ksEvtMod;
  ksEvtMod = function (u, key, f, months) { if (key === 'demand' && f < 1 && ksCeoTraitOn()) f = 1 - (1 - f) * ksCeoTraitF('shock'); return ksEvtModT0(u, key, f, months); };
}
/* 幹部の伸びとやる気（32_kaisha_kanbu.js から呼ぶ） */
function ksCeoKanbuGrowF() { return ksCeoTraitF('kgrow'); }
function ksCeoKanbuMotT() { return ksCeoTraitV('kmot'); }

/* 毎月：取締役会の信任・世間の評判の落ち着く先・子会社に渡す効き目 */
if (typeof ksCeoMonth === 'function') {
  const ksCeoMonthT0 = ksCeoMonth;
  ksCeoMonth = function () {
    ksCeoMonthT0();
    if (!ksCeoOn() || !G.ceoP) return;
    const P = G.ceoP;
    const t = ksCeoTraitV('trust') / 12;
    if (t && typeof ksBoardBook === 'function') { const B = ksBoardBook(); if ((t > 0 && B.trust < 75) || (t < 0 && B.trust > 25)) B.trust = clamp(B.trust + t, 0, 100); }
    P.rep = clamp(P.rep + ksCeoTraitV('rep') * 0.01, 0, 100); // 落ち着く先が 50 + この量 になる
    if (typeof ksCSubs !== 'function') return;
    const reach = ksCeoTraitCalc(P.ab, 'grp', P.post, P.toku);
    const hrf = {};
    for (const [h, k] of Object.entries(KS_CEO_HRK)) { const v = 1 + (ksCeoTraitCalc(P.ab, k, P.post, P.toku) - 1) * reach; if (Math.abs(v - 1) > 1e-4) hrf[h] = +v.toFixed(4); }
    const fB = 1 + (ksCeoTraitCalc(P.ab, 'b2b', P.post, P.toku) - 1) * reach, fC = 1 + (ksCeoTraitCalc(P.ab, 'b2c', P.post, P.toku) - 1) * reach;
    for (const x of ksCSubs(G)) {
      if (!x.st) continue;
      x.st.ceoAb = hrf;
      const us = ksWith(x.st, () => ksActiveUnits());
      if (!us.length) continue;
      const nB = us.filter(u => KS_B2B.includes(ksS(u).eng)).length;
      const f = (nB * fB + (us.length - nB) * fC) / us.length;
      const v = (x.st.ceoF || 1) * f;
      if (Math.abs(v - 1) > 1e-6) x.st.ceoF = +v.toFixed(4); else delete x.st.ceoF;
    }
  };
}
