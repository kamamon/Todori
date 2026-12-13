'use strict';
/* =========================================================
 *  34g_gyomu_core.js : 業務（会社経営モード・出世モードの両方で使う。画面に依存しない）
 *   毎月（会社経営）・四半期ごと（出世）に、業種と部門と職位に合った「業務」が回ってくる。
 *   業務は、読んで・調べて・決める仕事。型は9つ：
 *     pick 比べて選ぶ ／ num 数字を決める ／ mix 提案を組み立てる ／ rank 優先順位をつける ／ find おかしな所を見抜く ／
 *     nego 交渉する ／ resp 場面に応じて対応する ／ alloc 予算や人を配分する ／ seq 順番を組む
 *   判断の出来（dq：0〜1）は、決めた中身を条件と照らして計算する（いちばん良い案なら1）。
 *   実行の出来（ex）は、能力と特殊能力で少しだけ動く。出来 q＝判断8割＋実行2割。
 *   q が0.5より上なら良い効き目、下なら悪い効き目（任せたときは0.5前後）。効き目の当てはめは 34j（会社経営）・35g（出世）。
 *   乱数は業務ごとの種（seeded）。本体の乱数の並び（rand・rand2）は変えない
 *  業務の種類（GY_F）は 34h_gyomu_fam_a.js・34i_gyomu_fam_b.js
 * ========================================================= */

const GY_F = {};
const GY_DEPT = { sales: '営業', plan: '企画', ops: '現場', admin: '管理', dev: '開発', exec: '経営' };
const GY_MECH_N = { pick: '比べて選ぶ', num: '数字を決める', mix: '提案を組み立てる', rank: '優先順位をつける', find: 'おかしな所を見抜く', nego: '交渉する', resp: '対応を決める', alloc: '配分する', seq: '順番を組む' };
const GY_ENGS = ['shop', 'rest', 'mfg', 'build', 'trade', 'pro', 'subs', 'cap', 'trans'];
const GY_SET = {
  all: GY_ENGS,
  b2b: ['mfg', 'build', 'trade', 'pro'],
  b2c: ['shop', 'rest', 'subs', 'cap', 'trans'],
  stock: ['shop', 'rest', 'mfg', 'trade'],
  phys: ['shop', 'rest', 'mfg', 'build', 'trade', 'cap', 'trans'],
  plant: ['mfg', 'cap', 'trans', 'subs'],
  store: ['shop', 'rest', 'cap'],
  corp: ['mfg', 'build', 'trade', 'pro', 'subs', 'cap', 'trans'], // 法人の客がいる
  buy: ['shop', 'rest', 'mfg', 'trade', 'build'], // 仕入れが大きい
  labor: ['shop', 'rest', 'build', 'pro', 'cap', 'trans'], // 人の配置が大きい
};
/* 事業の型ごとの言葉（業種のデータに prod・cust・roles があれば、そちらを使う） */
const GY_W = {
  shop: { site: '店', sup: '問屋・メーカー', mat: '商品', crew: 'パート・アルバイト', item: '商品', unit: '点', ind: '小売の店', buy: '仕入れ', q: '品ぞろえと接客', prod: ['定番の商品', '季節の商品', '自社のPB商品'], cust: ['近所のお客', '家族連れ', '会社員'] },
  rest: { site: '店', sup: '食材の業者', mat: '食材', crew: 'アルバイト', item: 'メニュー', unit: '食', ind: '飲食店', buy: '食材の仕入れ', q: '料理の味と接客', prod: ['看板メニュー', '季節のメニュー', 'ランチ'], cust: ['会社員', '家族連れ', '観光客'] },
  mfg: { site: '工場', sup: '材料メーカー', mat: '材料・部品', crew: '製造の担当', item: '製品', unit: '個', ind: 'メーカー', buy: '材料の調達', q: '品質と納期', prod: ['主力の製品', '新しい製品', '特注品'], cust: ['大手メーカー', '商社', '販売店'] },
  build: { site: '現場', sup: '協力会社（専門工事）', mat: '資材', crew: '職人', item: '工事', unit: '件', ind: '建設会社', buy: '資材と外注', q: '施工の品質と工期', prod: ['新築の工事', '改修の工事', '設備の工事'], cust: ['施主', 'ゼネコン', '自治体'] },
  trade: { site: '倉庫', sup: '仕入先のメーカー', mat: '商品', crew: '倉庫・配送の担当', item: '商品', unit: 'ケース', ind: '卸売の会社', buy: '仕入れ', q: '品ぞろえと配送', prod: ['主力の商品', '輸入品', '季節の商品'], cust: ['小売店', '飲食店', 'メーカー'] },
  pro: { site: 'プロジェクト', sup: '協力会社（外注）', mat: '外注の作業', crew: '技術者', item: '案件', unit: '人月', ind: '専門サービスの会社', buy: '外注', q: '成果物の質と納期', prod: ['受託の案件', '保守・運用', 'コンサルティング'], cust: ['大手企業', '中小企業', '官公庁'] },
  subs: { site: 'サービス', sup: 'システム・回線の業者', mat: 'サーバーと回線', crew: '運用の担当', item: 'プラン', unit: '人', ind: '会員サービスの会社', buy: 'サーバー・回線の調達', q: '使いやすさと安定', prod: ['月額のプラン', '上位のプラン', '法人向けプラン'], cust: ['個人の会員', '法人の会員', '若い人'] },
  cap: { site: '施設', sup: '保守・清掃の業者', mat: '消耗品とエネルギー', crew: '運営スタッフ', item: '利用', unit: '件', ind: '施設を運営する会社', buy: '保守と消耗品の調達', q: '設備の状態と応対', prod: ['施設の利用', '年間の契約', '付帯のサービス'], cust: ['個人の利用者', '法人の契約先', '団体'] },
  trans: { site: '営業所', sup: '整備工場・燃料の業者', mat: '燃料と部品', crew: '乗務員', item: '便', unit: '便', ind: '運輸の会社', buy: '燃料と部品の調達', q: '定時性と安全', prod: ['定期の運行', '貸切', '法人の輸送'], cust: ['荷主の会社', '通勤・通学の客', '観光客'] },
};
const GY_CO_SFX = {
  sup: ['商事', '産業', '物産', '工業', '興業', '化成', 'トレーディング'],
  cust: ['工業', '電機', 'ホールディングス', '商事', 'ストア', '建設', 'システムズ', '精機', 'フーズ'],
  sub: ['工業', '建設', '工務店', 'テクノ', 'エンジニアリング', 'サービス'],
};

/* ---------- 小さな道具 ---------- */
function gyNice(x) { if (!isFinite(x) || x <= 0) return 0; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / p) * p; }
function gyStep(x) { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(Math.max(1, x))) - 1)); return p; }
/* 値の見せ方 */
function gyFmt(v, f, col) {
  if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return '―';
  if (col && col.lab) return col.lab[clamp(Math.round(v), 0, col.lab.length - 1)];
  switch (f) {
    case 'yen': return fmtYen(v);
    case 'en': return `${fmtNum(v, 0)}円`;
    case 'pct': return fmtPct(v * 100, Math.abs(v) < 0.1 ? 1 : 0);
    case 'pct1': return fmtPct(v * 100, 1);
    case 'day': return `${fmtNum(v, 0)}日`;
    case 'mo': return `${fmtNum(v, 0)}か月`;
    case 'hr': return `${fmtNum(v, 0)}時間`;
    case 'pt': return `${fmtNum(v, 0)}点`;
    case 'star': return '★'.repeat(clamp(Math.round(v), 1, 5)) + '☆'.repeat(5 - clamp(Math.round(v), 1, 5));
    case 'nin': return `${fmtNum(v, 0)}人`;
    case 'nd': return `${fmtNum(v, 0)}人日`;
    case 'man': return `${fmtNum(v, 0)}万円`;
    case 'kai': return `${fmtNum(v, 0)}回`;
    case 'bin': return `${fmtNum(v, 0)}便`;
    case 'ken': return `${fmtNum(v, 0)}件`;
    case 'x1': return fmtNum(v, 1);
    default: return typeof v === 'number' ? fmtNum(v, v % 1 ? 1 : 0) : String(v);
  }
}
/* 業務ごとの道具（乱数・名前・言葉） */
function gyKit(env, seed) {
  const R = seeded(seed);
  const pk = arr => arr[Math.floor(R() * arr.length)];
  const used = new Set();
  const E = Object.assign({}, env, {
    R,
    r: (a, b) => a + (b - a) * R(),
    ri: (a, b) => Math.floor(a + (b - a + 1) * R()),
    pk,
    ch: p => R() < p,
    shuf: arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    nm: () => { for (let i = 0; i < 20; i++) { const n = pk(FAMILY_NAMES); if (!used.has(n)) { used.add(n); return n; } } return pk(FAMILY_NAMES); },
    full: () => `${E.nm()} ${pk(GIVEN_NAMES)}`,
    coN: kind => { for (let i = 0; i < 20; i++) { const n = `${pk(CO_PREFIX)}${pk(GY_CO_SFX[kind] || GY_CO_SFX.cust)}`; if (!used.has(n)) { used.add(n); return n; } } return `${pk(CO_PREFIX)}${pk(GY_CO_SFX.cust)}`; },
    abc: n => 'ABCDEFG'.slice(0, n).split(''),
    nice: gyNice,
    yen: fmtYen,
  });
  E.w = gyWords(env.eng, env.S, env.co, R);
  return E;
}
function gyWords(eng, S, co, R) {
  const W = GY_W[eng] || GY_W.mfg;
  const pk = arr => arr[Math.floor(R() * arr.length)];
  const prods = S && Array.isArray(S.prod) && S.prod.length ? S.prod : W.prod;
  const custs = S && Array.isArray(S.cust) && S.cust.length ? S.cust : W.cust;
  const two = arr => { const a = pk(arr); let b = pk(arr); for (let i = 0; i < 8 && arr.length > 1 && b === a; i++) b = pk(arr); return [a, b]; };
  const [prod, prod2] = two(prods), [cust, cust2] = two(custs);
  const roles = S && Array.isArray(S.roles) ? S.roles : [];
  const crew = roles[0] ? roles[0].n : W.crew;
  const unit = (S && S.p && typeof S.p.unit === 'string' && S.p.unit) || W.unit;
  return Object.assign({}, W, { co: co || '当社', ind: S ? S.name : W.ind, prod, prod2, cust, cust2, prods, custs, crew, crew2: roles[1] ? roles[1].n : '事務の担当', unit, kf: S && S.kf ? S.kf : '', risk: S && S.risk ? S.risk : '' });
}

/* ---------- 業務の種類を登録する ----------
 *  gyFam(id, { t: 題（文字列か関数）, eng: 'all'・'b2b'…か配列, dept, lv: [出世モードの職位の下限, 上限], k: 会社経営で出るか, s: 出世で出るか,
 *              m: 型, imp: 大事さ1〜3, ab: 実行に効く能力の重み, fx: 会社経営モードの効き目 [[種類, 大きさ, 月数]…], who: 持ってくる人（会社経営）,
 *              g: E => ({ brief: [段落…], …型ごとの中身 }) }) */
function gyFam(id, def) {
  if (GY_F[id]) throw new Error(`業務の種類の重複：${id}`);
  const F = Object.assign({ id, eng: 'all', dept: 'ops', lv: [0, 11], k: true, s: true, imp: 1, ab: { exec: 0.5, anal: 0.5 }, fx: [], who: '{site}の責任者' }, def);
  F.engs = Array.isArray(F.eng) ? F.eng : GY_SET[F.eng] || [F.eng];
  if (!GY_MECH[F.m]) throw new Error(`業務の型がない：${id} ${F.m}`);
  GY_F[id] = F;
  return F;
}
function gyFill(s, w) { return String(s).replace(/\{([a-z0-9]+)\}/g, (a, k) => (w[k] !== undefined ? w[k] : a)); }

/* ---------- 業務をつくる ----------
 *  env = { mode: 'k'・'s', eng, S: 業種（なければ null）, co: 会社の名前, amt: 金額の目安（円。会社経営は事業の月の売上、出世は職位に応じた案件の大きさ）, lv: 立場 0 担当・1 係長・2 課長・3 部長以上 } */
function gyMake(fid, env, seed, id) {
  const F = GY_F[fid];
  const E = gyKit(env, seed);
  const g = F.g(E);
  const t = {
    id, fid, seed, m: F.m, dept: F.dept, imp: F.imp,
    t: gyFill(typeof F.t === 'function' ? F.t(E) : F.t, E.w),
    who: gyFill(g.who || F.who, E.w),
    brief: (g.brief || []).map(s => gyFill(s, E.w)),
    p: g, st: {},
  };
  delete t.p.brief; delete t.p.who;
  GY_MECH[F.m].init(t);
  return t;
}
/* 判断の出来と、ふり返り。{ dq, fb: [文…] } */
function gyJudge(t) {
  const r = GY_MECH[t.m].score(t) || { dq: 0, fb: [] };
  r.dq = clamp(isFinite(r.dq) ? r.dq : 0, 0, 1);
  return r;
}
/* 決められる状態か（理由を返す。決められるなら null） */
function gyReady(t) { const M = GY_MECH[t.m]; return M.ready ? M.ready(t) : null; }
/* 実行の出来（0〜1）：能力の重みつきの平均（特殊能力の判定の上乗せを含む）と、業務の種のゆらぎ */
function gyExec(t, abMix) {
  const R = seeded((t.seed ^ 0x2f6b) + 7);
  return clamp(0.5 + (abMix - 50) / 90 + (R() - 0.5) * 0.24, 0.05, 0.98);
}
function gyQ(dq, ex) { return clamp(dq * 0.8 + ex * 0.2, 0, 1); }
/* 効き目の向きと強さ（-1〜1）。q＝0.5で0 */
function gyV(q) { return clamp((q - 0.5) * 2, -1, 1); }
/* 任せたときの出来：任せた人の力（0〜100）から。真ん中あたり */
function gyDelegQ(seed, power) { const R = seeded((seed ^ 0x51ed) + 3); return clamp(0.5 + (power - 50) / 250 + (R() - 0.5) * 0.12, 0.25, 0.72); }
/* 出来の呼び名 */
function gyGrade(q) { return q >= 0.85 ? ['見事', 'good'] : q >= 0.65 ? ['よい', 'good'] : q >= 0.45 ? ['まずまず', ''] : q >= 0.25 ? ['いまひとつ', 'warn'] : ['まずい', 'bad']; }

/* =========================================================
 *  型ごとの中身と、判断の出来の計算
 * ========================================================= */
const GY_MECH = {};

/* ---- pick：比べて選ぶ ----
 *  p = { cols: [{ n, f, b: 'lo'・'hi'（小さい・大きいほど良い）, hid: 調べると見える, lab: 文字の段階 }], rows: [{ n, v: [値…], d: ひとこと }],
 *        w: [列ごとの重み], must: [列, 'le'・'ge', 値, 文] , inv: [{ l: 調べ方, col }], invN: 調べられる数, why: 重みの理由 } */
GY_MECH.pick = {
  init(t) { t.st = { sel: null, inv: [] }; },
  ready(t) { return t.st.sel === null ? '案を1つ選んでください' : null; },
  util(t) {
    const p = t.p, us = [];
    const norm = p.cols.map((c, ci) => { const vs = p.rows.map(r => r.v[ci]); return [Math.min(...vs), Math.max(...vs)]; });
    for (const r of p.rows) {
      let u = 0;
      p.cols.forEach((c, ci) => { const [lo, hi] = norm[ci]; const s = hi > lo ? (r.v[ci] - lo) / (hi - lo) : 0.5; u += (p.w[ci] || 0) * (c.b === 'lo' ? 1 - s : s); });
      if (p.must && !gyMustOk(p.must, r.v[p.must[0]])) u -= 10;
      us.push(u);
    }
    return us;
  },
  score(t) {
    const p = t.p, us = this.util(t);
    const best = us.indexOf(Math.max(...us)), lo = Math.min(...us), hi = Math.max(...us);
    const sel = t.st.sel;
    let dq = hi > lo ? (us[sel] - lo) / (hi - lo) : 1;
    if (p.must && !gyMustOk(p.must, p.rows[sel].v[p.must[0]])) dq = Math.min(dq, 0.05);
    dq = sel === best ? 1 : Math.min(0.9, dq) * 0.95;
    const fb = [];
    if (sel === best) fb.push(`いちばん合っていたのは、選んだ「${p.rows[best].n}」でした。`);
    else fb.push(`いちばん合っていたのは「${p.rows[best].n}」でした（選んだのは「${p.rows[sel].n}」）。`);
    if (p.why) fb.push(p.why);
    if (p.must && !gyMustOk(p.must, p.rows[sel].v[p.must[0]])) fb.push(`選んだ案は、外せない条件（${p.must[3]}）を満たしていませんでした。`);
    const hid = p.cols.map((c, ci) => (c.hid ? ci : -1)).filter(ci => ci >= 0 && !t.st.inv.includes(ci));
    if (hid.length) fb.push(`調べなかった「${hid.map(ci => p.cols[ci].n).join('・')}」：${p.rows.map(r => `${r.n} ${hid.map(ci => gyFmt(r.v[ci], p.cols[ci].f, p.cols[ci])).join('・')}`).join('／')}`);
    return { dq, fb };
  },
};
function gyMustOk(must, v) { return must[1] === 'le' ? v <= must[2] + 1e-9 : v >= must[2] - 1e-9; }

/* ---- num：数字を決める ----
 *  p = { model, par, x: { n: 何を決めるか, f, min, max, step, init, u: 単位の言葉 }, data: [[見出し, 値]…], note } */
GY_MECH.num = {
  init(t) { t.st = { x: t.p.x.init }; },
  grid(t) { const X = t.p.x, out = []; for (let x = X.min; x <= X.max + X.step * 0.001; x += X.step) out.push(+x.toFixed(6)); return out; },
  score(t) {
    const M = GY_NUM[t.p.model], par = t.p.par;
    const xs = this.grid(t), vs = xs.map(x => M.v(par, x));
    const hi = Math.max(...vs), lo = Math.min(...vs), xo = xs[vs.indexOf(hi)];
    const v = M.v(par, t.st.x);
    // いちばん良い値からの目減りで測る（目減りが幅の tol を超えると0）
    const tol = M.tol || 0.35;
    const dq = hi > lo ? Math.pow(clamp(1 - (hi - v) / ((hi - lo) * tol), 0, 1), 1.2) : 1;
    const fb = M.fb ? M.fb(par, xo, t.st.x, t.p) : [];
    fb.unshift(`いちばん良いのは${t.p.x.n}を${gyFmt(xo, t.p.x.f)}前後にすることでした（選んだのは${gyFmt(t.st.x, t.p.x.f)}）。`);
    return { dq, fb };
  },
};
/* 数字を決める型の、計算のしかた。v(par, x)：良さ（大きいほど良い） */
const GY_NUM = {
  // 値付け：数量 D0・(x/p0)^-e、原価 c。利益＝(x−c)×数量
  price: {
    tol: 0.18,
    v: (P, x) => (x - P.c) * P.D0 * Math.pow(x / P.p0, -P.e) - (P.fix || 0),
    fb: (P, xo) => [`値段を1割上げると数量はおよそ${fmtNum((1 - Math.pow(1.1, -P.e)) * 100, 0)}%減る、という手ごたえでした（試した結果から読み取れます）。利益は「（値段−原価）×数量」で、いちばん大きくなるのは${fmtNum(xo, 0)}円のあたりです。`],
  },
  // 仕入れ・発注の量：需要は平均 mu・ばらつき sd の正規分布。売れ残りは処分（1つあたり c−s の損）、品切れは売り逃し（p−c）
  order: {
    tol: 0.25,
    v: (P, x) => { let s = 0, ws = 0; for (let k = -3; k <= 3; k += 0.25) { const d = Math.max(0, P.mu + k * P.sd); const w = Math.exp(-k * k / 2); ws += w; s += w * (P.p * Math.min(x, d) - P.c * x + P.s * Math.max(0, x - d)); } return s / ws; },
    fb: (P) => [`売れ残りの損（1つ${fmtNum(P.c - P.s, 0)}円）と品切れの損（1つ${fmtNum(P.p - P.c, 0)}円）の比べ合いです。品切れの損が大きいほど、平均（${fmtNum(P.mu, 0)}）より多めに持つのが得になります。`],
  },
  // 見積の利幅：受注できる見込み＝1/(1+exp((x−m0)/k))。利益の見込み＝見込み×利幅×原価
  bid: {
    tol: 0.3,
    v: (P, x) => x * P.C / (1 + Math.exp((x - P.m0) / P.k)),
    fb: (P) => [`過去の結果からは、相手が受け入れる利幅の目安は${fmtNum(P.m0 * 100, 0)}%前後でした。利幅を厚くすると取れにくく、薄くすると取れても儲からない。その掛け算がいちばん大きくなる所です。`],
  },
  // 工数・原価の見積り：本当の値 T。少なく見積もると赤字（1.6倍の痛手）、多く見積もると失注しやすい（0.7倍）
  est: {
    v: (P, x) => (x < P.T ? -(P.T - x) * 1.6 : -(x - P.T) * 0.7),
    fb: (P, xo, x, p) => [`似た過去の仕事から読むと、本当の${p.x.n}は${gyFmt(P.T, p.x.f)}ほどでした。${P.tip || '大きさに比例して増える分と、決まってかかる分に分けて考えると近づけます。'}`],
  },
  // まとめて作る量（ロット）：段取りの費用 S×(D/x)＋置いておく費用 H×x/2
  batch: {
    v: (P, x) => -(P.S * P.D / Math.max(1, x) + P.H * x / 2),
    fb: (P, xo) => [`段取りの回数を減らす得と、置いておく費用の損がつり合う所（経済的な量）は${fmtNum(xo, 0)}ほどでした（√(2×年の量×段取り費用÷置く費用)）。`],
  },
  // 借入れ・手元資金の額：足りなければ大きな痛手、多すぎると利息のむだ
  cash: {
    tol: 0.3,
    v: (P, x) => { let s = 0, ws = 0; for (let k = -3; k <= 3; k += 0.25) { const d = Math.max(0, P.need + k * (P.sd || 0)); const w = Math.exp(-k * k / 2); ws += w; s += w * -(Math.max(0, d - x) * P.pen + x * P.rate); } return s / ws; },
    fb: (P) => [`見込みでいちばん苦しい月は${fmtYen(P.need)}ほど足りず、読みの幅は±${fmtYen(P.sd || 0)}ほどでした。足りなくなったときの痛手（急な借入れ・支払いの遅れ）は利息よりずっと重いので、読みの幅の分だけ余裕を持たせるのが正解です。`],
  },
  // 人数：足りないと売り逃し（1人足りないごとに L）、多いと人件費（1人 W）。必要な人数は平均 mu・ばらつき sd
  staff: {
    v: (P, x) => { let s = 0, ws = 0; for (let k = -3; k <= 3; k += 0.25) { const d = Math.max(0, P.mu + k * P.sd); const w = Math.exp(-k * k / 2); ws += w; s += w * (-Math.max(0, d - x) * P.L - x * P.W); } return s / ws; },
    fb: (P) => [`1人足りないときの損（${fmtYen(P.L)}）と、1人多いときの費用（${fmtYen(P.W)}）の比べ合いです。忙しさの読みとあわせて、どちらの損が重いかで決まります。`],
  },
};

/* ---- mix：提案を組み立てる ----
 *  p = { items: [{ n, c: 費用, tag: { 需要の印: 効き 0〜1 }, d }], needs: [{ tag, n, w, hid }], bud: 予算, k: 選べる数, cf: 費用の見せ方, inv: [{ l, need }], invN } */
GY_MECH.mix = {
  init(t) { t.st = { on: [], inv: [] }; },
  ready(t) { return t.st.on.length ? null : '少なくとも1つ選んでください'; },
  val(t, on) {
    const p = t.p, W = sum(p.needs, n => n.w) || 1;
    let cov = 0;
    for (const n of p.needs) cov += n.w * Math.min(1, sum(on, i => (p.items[i].tag[n.tag] || 0)));
    const waste = sum(on.filter(i => !p.needs.some(n => p.items[i].tag[n.tag])), i => p.items[i].c);
    return cov / W - 0.35 * waste / Math.max(1, p.bud);
  },
  best(t) {
    const p = t.p, n = p.items.length;
    let bv = -9, bs = [];
    for (let mask = 1; mask < 1 << n; mask++) {
      const on = []; for (let i = 0; i < n; i++) if (mask & (1 << i)) on.push(i);
      if (on.length > p.k || sum(on, i => p.items[i].c) > p.bud + 1e-6) continue;
      const v = this.val(t, on); if (v > bv + 1e-9) { bv = v; bs = on; }
    }
    return { v: bv, on: bs };
  },
  score(t) {
    const p = t.p, B = this.best(t), v = this.val(t, t.st.on);
    const dq = B.v > 0 ? clamp(v / B.v, 0, 1) : 0;
    const fb = [];
    const miss = p.needs.filter(n => sum(t.st.on, i => p.items[i].tag[n.tag] || 0) < 0.5);
    if (miss.length) fb.push(`応えきれなかった求め：${miss.map(n => `${n.n}${n.hid && !t.st.inv.includes(p.needs.indexOf(n)) ? '（聞き出していなかった）' : ''}`).join('・')}`);
    else fb.push('相手の求めに、ひととおり応えられていました。');
    const waste = t.st.on.filter(i => !p.needs.some(n => p.items[i].tag[n.tag]));
    if (waste.length) fb.push(`相手の求めに関係のない「${waste.map(i => p.items[i].n).join('・')}」に予算を使っていました。`);
    fb.push(`いちばん良い組み合わせ：${B.on.map(i => p.items[i].n).join('＋')}`);
    return { dq: Math.pow(dq, 1.4), fb };
  },
};

/* ---- rank：優先順位をつける（n 件から k 件を選ぶ） ----
 *  p = { items: [{ n, d, kv: [[見出し, 値]…], val }], k, why } */
GY_MECH.rank = {
  init(t) { t.st = { on: [] }; },
  ready(t) { return t.st.on.length === t.p.k ? null : `${t.p.k}件を選んでください`; },
  score(t) {
    const p = t.p, vs = p.items.map(x => x.val), srt = vs.slice().sort((a, b) => b - a);
    const bestS = sum(srt.slice(0, p.k), x => x), worstS = sum(srt.slice(-p.k), x => x), my = sum(t.st.on, i => vs[i]);
    const dq = bestS > worstS ? (my - worstS) / (bestS - worstS) : 1;
    const order = p.items.map((x, i) => i).sort((a, b) => vs[b] - vs[a]);
    const fb = [`先に手をつけるべきだったのは：${order.slice(0, p.k).map(i => `「${p.items[i].n}」`).join('・')}`];
    if (p.why) fb.push(p.why);
    return { dq: Math.pow(clamp(dq, 0, 1), 1.3), fb };
  },
};

/* ---- find：おかしな所を見抜く ----
 *  p = { head: [列の見出し…], rows: [{ c: [セル…], bad, why }], what: 何を探すか } */
GY_MECH.find = {
  init(t) { t.st = { on: [] }; },
  score(t) {
    const p = t.p, bad = p.rows.map((r, i) => (r.bad ? i : -1)).filter(i => i >= 0);
    const tp = t.st.on.filter(i => p.rows[i].bad).length, fp = t.st.on.length - tp;
    const dq = bad.length ? clamp((tp - 0.6 * fp) / bad.length, 0, 1) : (fp ? 0.3 : 1);
    const fb = [`おかしな所は${bad.length}か所。見つけたのは${tp}か所${fp ? `、問題のない所を${fp}か所選んでいました` : ''}。`];
    for (const i of bad) fb.push(`${t.st.on.includes(i) ? '○' : '×'} ${p.rows[i].c[0]}：${p.rows[i].why}`);
    for (const i of t.st.on.filter(i => !p.rows[i].bad)) fb.push(`△ ${p.rows[i].c[0]}：${p.rows[i].ok || 'ここは問題ありませんでした'}`);
    return { dq, fb };
  },
};

/* ---- nego：交渉する ----
 *  p = { side: 'sell'（高く）・'buy'（安く）, f, a0: 相手の最初の案, R: 相手が呑める線（隠れ）, B: こちらが引ける線, step, rounds,
 *        hint: 探ったときに分かること, say: { acc, cnt, walk, last }, unitN, inv: [{ l }] } */
GY_MECH.nego = {
  init(t) { const p = t.p; p.R = gyNiceTo(p.R, p.step); if (Math.abs(p.R - p.B) < p.step) p.R = p.B + (p.side === 'sell' ? 2 : -2) * p.step; t.st = { log: [['them', p.a0, p.say.open || '']], round: 0, x: p.x0 !== undefined ? p.x0 : p.B, end: null, inv: [] }; },
  ready(t) { return t.st.end ? null : 'まだ話がまとまっていません（受けるか、打ち切るか）'; },
  ok(p, x) { return p.side === 'sell' ? x <= p.R + 1e-9 : x >= p.R - 1e-9; },
  their(p, round) { const k = [0.3, 0.55, 0.78, 0.92, 1][Math.min(4, round)]; return p.a0 + (p.R - p.a0) * k; },
  offer(t, x) {
    const p = t.p, st = t.st;
    if (st.end) return;
    st.log.push(['us', x, '']);
    if (this.ok(p, x)) { st.end = { deal: true, x }; st.log.push(['them', x, p.say.acc]); return; }
    st.round++;
    const gap = Math.abs(x - p.R) / Math.max(1e-9, Math.abs(p.R - p.a0));
    const R = seeded((t.seed ^ 0x77) + st.round * 13);
    if (gap > 1.4 && R() < 0.45) { st.end = { deal: false, walk: true }; st.log.push(['them', null, p.say.walk]); return; }
    if (st.round >= p.rounds) { const o = gyNiceTo(this.their(p, 4), p.step); st.last = o; st.log.push(['them', o, p.say.last]); return; }
    const o = gyNiceTo(this.their(p, st.round), p.step);
    st.last = o; st.log.push(['them', o, p.say.cnt]);
  },
  accept(t) { const st = t.st; if (st.end) return; const o = st.last !== undefined ? st.last : t.p.a0; st.log.push(['us', o, 'その条件でお受けします']); st.end = { deal: true, x: o }; },
  quit(t) { const st = t.st; if (st.end) return; st.log.push(['us', null, '今回は見送ります']); st.end = { deal: false }; },
  score(t) {
    const p = t.p, e = t.st.end || { deal: false };
    const span = Math.abs(p.R - p.B) || 1;
    let dq;
    if (e.deal) dq = p.side === 'sell' ? (e.x - p.B) / (p.R - p.B) : (p.B - e.x) / (p.B - p.R);
    else dq = p.noDeal !== undefined ? p.noDeal : 0.25;
    dq = clamp(dq, 0, 1);
    const fb = [`相手が呑める線は${gyFmt(p.R, p.f)}、こちらが引ける線は${gyFmt(p.B, p.f)}でした（この間で、どれだけこちらに寄せられたかが出来です）。`];
    if (e.deal) fb.push(`${gyFmt(e.x, p.f)}でまとまりました。`);
    else fb.push(e.walk ? '強く出すぎて、相手が席を立ちました。' : 'まとまりませんでした。');
    if (p.tip) fb.push(p.tip);
    void span;
    return { dq, fb };
  },
};
function gyNiceTo(x, step) { return Math.round(x / step) * step; }

/* ---- resp：場面に応じて対応する ----
 *  p = { steps: [{ q: 問い, opts: [{ l, s: 出来 0〜1, r: その結果の文, nx: 次の段（なければ終わり） }] }], facts: 調べると分かる事実, inv: [{ l }] } */
GY_MECH.resp = {
  init(t) { t.st = { at: 0, path: [], inv: [] }; },
  ready(t) { return t.st.at === null ? null : '対応を選んでください'; },
  choose(t, i) {
    const st = t.st; if (st.at === null) return;
    const S = t.p.steps[st.at], o = S.opts[i]; if (!o) return;
    st.path.push([st.at, i]);
    st.at = o.nx !== undefined && o.nx !== null && t.p.steps[o.nx] ? o.nx : null;
  },
  score(t) {
    const p = t.p, ss = t.st.path.map(([s, i]) => p.steps[s].opts[i].s);
    const dq = ss.length ? sum(ss, x => x) / ss.length : 0;
    const fb = t.st.path.map(([s, i]) => p.steps[s].opts[i].r).filter(Boolean);
    for (const [s] of t.st.path) { const S = p.steps[s]; const b = S.opts.reduce((a, o, j) => (o.s > S.opts[a].s ? j : a), 0); if (S.opts[b].s > 0.9 && !t.st.path.some(x => x[0] === s && x[1] === b)) fb.push(`いちばん良かった対応：「${S.opts[b].l}」${S.opts[b].why ? `――${S.opts[b].why}` : ''}`); }
    return { dq, fb };
  },
};

/* ---- alloc：予算や人を配分する ----
 *  p = { ch: [{ n, a, s, d, pts: [[投入, 結果]…] }], tot, step, f（投入の見せ方）, yn（結果の名前）, yf（結果の見せ方） }
 *  結果＝Σ a×(1−exp(−x/s))（入れるほど効きが鈍る） */
GY_MECH.alloc = {
  init(t) { const p = t.p, n = p.ch.length; const each = Math.floor(p.tot / n / p.step) * p.step; t.st = { x: p.ch.map(() => each) }; const rest = p.tot - each * n; t.st.x[0] += rest; },
  ready(t) { const s = sum(t.st.x, x => x); return Math.abs(s - t.p.tot) > 1e-6 ? `合計を${gyFmt(t.p.tot, t.p.f)}にしてください（いま${gyFmt(s, t.p.f)}）` : null; },
  val(p, xs) { return sum(p.ch, (c, i) => c.a * (1 - Math.exp(-xs[i] / c.s))); },
  best(p) {
    const n = p.ch.length, xs = p.ch.map(() => 0);
    for (let left = p.tot; left > 1e-9; left -= p.step) {
      let bi = 0, bg = -1;
      for (let i = 0; i < n; i++) { const g = p.ch[i].a * (Math.exp(-xs[i] / p.ch[i].s) - Math.exp(-(xs[i] + p.step) / p.ch[i].s)); if (g > bg) { bg = g; bi = i; } }
      xs[bi] += p.step;
    }
    return xs;
  },
  score(t) {
    const p = t.p, bx = this.best(p), vb = this.val(p, bx), v = this.val(p, t.st.x);
    const n = p.ch.length, ev = this.val(p, p.ch.map(() => p.tot / n));
    const vmin = Math.min(...p.ch.map((c, i) => this.val(p, p.ch.map((d, j) => (i === j ? p.tot : 0)))));
    let dq = vb - ev < 1e-6 * Math.max(1, Math.abs(vb)) ? (v >= vb - 1e-6 * Math.max(1, Math.abs(vb)) ? 1 : 0.5 * (v - vmin) / Math.max(1e-9, vb - vmin))
      : v >= ev ? 0.5 + 0.5 * (v - ev) / (vb - ev) : 0.5 * (v - vmin) / Math.max(1e-9, ev - vmin);
    dq = clamp(dq, 0, 1);
    const fb = [`いちばん良い配分：${p.ch.map((c, i) => `${c.n} ${gyFmt(bx[i], p.f)}`).join('・')}（${p.yn} ${gyFmt(vb, p.yf)}。あなたの配分では ${gyFmt(v, p.yf)}）`];
    fb.push('過去の数字で、入れた量を増やしたときに結果がどれだけ伸びたか（効きの鈍り方）を比べると、どこに厚く入れるべきかが見えます。');
    return { dq, fb };
  },
};

/* ---- seq：順番を組む ----
 *  p = { jobs: [{ n, p: かかる日数, due: 期限（日）, w: 遅れ1日の重さ, d }], un: 単位, wn: 重さの呼び名 }
 *  遅れの重さの合計＝Σ w×max(0, 終わる日−期限) が小さいほど良い */
GY_MECH.seq = {
  init(t) { t.st = { ord: t.p.jobs.map((x, i) => i) }; },
  cost(p, ord) { let c = 0, s = 0; for (const i of ord) { s += p.jobs[i].p; c += p.jobs[i].w * Math.max(0, s - p.jobs[i].due); } return c; },
  perms(n) { const out = []; const a = [...Array(n).keys()]; const go = k => { if (k === n) { out.push(a.slice()); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; go(k + 1); [a[k], a[i]] = [a[i], a[k]]; } }; go(0); return out; },
  score(t) {
    const p = t.p, ps = this.perms(p.jobs.length), cs = ps.map(o => this.cost(p, o));
    const best = Math.min(...cs), worst = Math.max(...cs), c = this.cost(p, t.st.ord);
    const bo = ps[cs.indexOf(best)];
    const dq = worst > best ? (worst - c) / (worst - best) : 1;
    const fb = [`遅れの重さの合計は${fmtNum(c, 0)}（いちばん少ない並べ方では${fmtNum(best, 0)}）。`, `いちばん良い順番：${bo.map(i => p.jobs[i].n).join(' → ')}`];
    fb.push('期限の早いもの、遅れたときの痛手が大きいもの、すぐ終わるものを先に。重さ÷日数が大きい順に並べると近づけます。');
    return { dq: Math.pow(clamp(dq, 0, 1), 1.5), fb };
  },
};

/* ---------- 選び方：その場に合う業務の種類 ----------
 *  q = { mode: 'k'・'s', eng, dept（出世）, rank（出世の職位）, recent: { fid: 前に出た時 }, now, cd: 間をあける長さ } */
function gyCandidates(q) {
  const out = [];
  for (const F of Object.values(GY_F)) {
    if (q.mode === 'k' && !F.k) continue;
    if (q.mode === 's' && !F.s) continue;
    if (!F.engs.includes(q.eng)) continue;
    if (q.mode === 's') {
      if (!F.any && F.dept !== q.dept && !(q.dept === 'exec' && F.lv[1] >= 8) && !(F.dept === 'exec' && q.rank >= 8)) continue;
      if (q.rank < F.lv[0] || q.rank > F.lv[1]) continue;
    }
    if (q.recent && q.recent[F.id] !== undefined && q.now - q.recent[F.id] < (q.cd || 6)) continue;
    if (F.cond && !F.cond(q)) continue;
    out.push(F);
  }
  return out;
}
/* 業務の種類を、重みをつけて選ぶ（R：乱数） */
function gyPickFam(list, R, avoidDept) {
  if (!list.length) return null;
  const w = list.map(F => (F.w || 1) * (avoidDept && avoidDept.includes(F.dept) ? 0.4 : 1));
  let s = sum(w, x => x), r = R() * s;
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}
/* 業務の種類の数（画面と README 用）。{ fam: 種類, combos: 業種の型との組み合わせ } */
function gyStats() {
  const fs = Object.values(GY_F);
  return { fam: fs.length, combos: sum(fs, F => F.engs.length), byM: Object.fromEntries(Object.keys(GY_MECH).map(m => [m, fs.filter(F => F.m === m).length])), byD: Object.fromEntries(Object.keys(GY_DEPT).map(d => [d, fs.filter(F => F.dept === d).length])) };
}
