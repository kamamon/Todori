'use strict';
/* =========================================================
 *  35b_shusse_core.js : 出世モード（入社から社長へ）のエンジン（画面に依存しない）
 *   会社に入った一人の社員として、四半期ごとに動き方（3つ）を決め、成果・評価・出来事・人間関係・社内政治を経て、社長を目指す。
 *   ・能力（12）は、出自ごとの持ち点を割り振って決める（カスタムは自由）。仕事・研鑽・出来事で伸びる
 *   ・成果：部門ごとに効く能力・動き方・上司や取引先との関係・疲れ・チームの力（課長から）で決まる
 *   ・半期ごとに評価（S〜D）→ 昇格ポイント。年数・ポイント・能力がそろうと昇格。事業部長から上は、席を争う選考（年に一度）があり、
 *     推薦（役員の覚え・派閥・評判）が強いほど選ばれやすい。57歳までに役員になれないと役職定年
 *   ・出来事：選択肢ごとに能力の判定があり、能力が高いほどうまくいく（見込みの％を見て選べる）
 *   ・派閥・ライバル・上司・取引先・役員の覚え。社長の交代のときに、候補として選ばれれば社長に
 *   ・グループ会社（子会社）の社員から始めると、親会社への出向・転籍か、子会社の社長を経て親会社の役員へ
 *   1手番は四半期（3か月）。乱数の状態は G.rs
 * ========================================================= */

const SH_SAVE_VERSION = 1;
function isS() { return !!(G && G.mode === 'shusse'); }
const shG = x => Math.max(0.08, 1 - x / 150); // 能力は高いほど伸びにくい
/* 能力の上限（初め99。出来事で110・120に上がる。34v_abcap.js） */
function shCap(k) { return typeof abCapOf === 'function' && G ? abCapOf(G.abCap, k) : 99; }
function shAge(m = G.m) { return G.age0 + Math.floor(m / 12); }
function shRankName(r = G.rank, org = G.org) { return org === 'sub' && SH_RANK_SUB[r] ? SH_RANK_SUB[r] : SH_RANK[r].n; }
function shCoName() { return G.org === 'sub' ? G.co.sub : G.co.name; }
function shTitle() {
  if (G.rank >= 11) return '代表取締役社長';
  if (G.org === 'sub' && G.rank >= 7) return '代表取締役社長';
  if (G.rank >= 8 || (G.org === 'sub' && G.rank === 6)) return `${shRankName()}（${SH_DEPT[G.dept].n}担当）`;
  const d = SH_DEPT[G.dept].n;
  return G.rank === 7 ? `${d}本部長` : G.rank === 6 ? `${d}事業部長` : G.rank === 5 ? `${d}部長` : G.rank === 4 ? `${d}部 担当部長` : `${d}部 ${SH_RANK[G.rank].n}`;
}
function shPerson() { return `${pick(FAMILY_NAMES)} ${pick(GIVEN_NAMES)}`; }
/* 初めの能力：出自の上乗せ＋割り振り（alloc：能力ごとのポイント） */
function shAbStart(origin, alloc = {}) {
  const O = SH_ORIGIN[origin] || SH_ORIGIN.univ;
  const ab = {};
  for (const k of Object.keys(SH_AB)) ab[k] = clamp(SH_BASE + ((O.bonus || {})[k] || 0) + ((O.pen || {})[k] || 0) + (alloc[k] || 0) * SH_PT, 1, 99);
  return ab;
}
/* ひな形の割り振り（持ち点を重みで分ける） */
function shPresetAlloc(origin, key) {
  const O = SH_ORIGIN[origin] || SH_ORIGIN.univ, P = SH_PRESET[key] || SH_PRESET.bal;
  const ks = Object.keys(SH_AB);
  const w = ks.map(k => 1 + (P.w[k] || 0));
  const tot = sum(w, x => x);
  const alloc = {};
  let left = O.pts;
  ks.forEach((k, i) => { const cap = Math.floor((SH_MAX0 - SH_BASE - ((O.bonus || {})[k] || 0) - ((O.pen || {})[k] || 0)) / SH_PT); alloc[k] = Math.min(cap, Math.floor(O.pts * w[i] / tot)); left -= alloc[k]; });
  for (let i = 0; left > 0 && i < 200; i++) { const k = ks[i % ks.length]; const cap = Math.floor((SH_MAX0 - SH_BASE - ((O.bonus || {})[k] || 0) - ((O.pen || {})[k] || 0)) / SH_PT); if (alloc[k] < cap && (P.w[k] || i >= ks.length * 4)) { alloc[k]++; left--; } }
  return alloc;
}
/* 上司のタイプ：何を見て部下を評価するか（四半期ごとに、上司との関係が動く） */
const SH_BOSS_TYPE = {
  results: { n: '成果主義', d: '数字がすべて。期待を超える成果を出すと関係がよくなり、下回ると悪くなる。' },
  people: { n: '人情派', d: '付き合いを大事にする。「社内の付き合い」をすると関係がよくなりやすい。' },
  politics: { n: '派閥の人', d: '同じ派閥なら目をかけ、違う派閥なら冷たい。' },
  mentor: { n: '育て上手', d: '部下の成長を喜ぶ。自己研鑽の伸びが1割増える。' },
};
function shNewBoss() {
  if (G.boss && G.boss.name && G.boss.rel >= 58) { G.oldBosses = (G.oldBosses || []).filter(x => x.name !== G.boss.name).concat([{ name: G.boss.name, rel: Math.round(G.boss.rel), m: G.m, rank: G.rank }]).slice(-4); }
  const b = { name: shPerson(), rel: clamp(45 + (G.rep - 40) * 0.2 + (rand() - 0.5) * 10, 20, 70), type: pick(['results', 'people', 'politics', 'mentor']), fac: chance(0.5) ? pick(['A', 'B']) : null };
  if (G.fac.mine && b.fac) b.rel = clamp(b.rel + (b.fac === G.fac.mine ? 8 : -8), 5, 95);
  return b;
}
function shNewRivals() {
  return [0, 1, 2].map(i => ({ name: shPerson(), rank: Math.max(0, G.rank - (i === 2 ? 1 : 0)), pts: rand() * 4, pow: 0.9 + rand() * 0.38, rankM: G.m - Math.floor(rand() * 12), ally: false }));
}
/* ---------- 新しいゲーム ----------
 * o：{ name, origin, alloc（割り振り）, custom（自由に決めた能力）, ind, size, org（parent／sub）, coName, seed } */
function shNewGame(o) {
  const seed = (o.seed ?? Math.floor(Math.random() * 2 ** 31)) | 0;
  const origin = SH_ORIGIN[o.origin] ? o.origin : 'univ';
  const O = SH_ORIGIN[origin];
  // 会社の概要をくわしく決めたとき（o.kc：会社経営モードと同じ設定）は、事業の型から業種と規模を決める
  const kc = o.kc && Array.isArray(o.kc.units) && o.kc.units.length ? JSON.parse(JSON.stringify(o.kc)) : null;
  const kcEng = kc && typeof KS_TYPES !== 'undefined' && KS_TYPES[kc.units[0].type] ? KS_TYPES[kc.units[0].type].eng : null;
  const ind = kc ? SH_ENG_IND[kcEng] || 'mfg' : SH_IND[o.ind] ? o.ind : 'mfg';
  const size = kc ? shKcSize(kc) : SH_SIZE[o.size] ? o.size : 'm';
  G = { mode: 'shusse', version: SH_SAVE_VERSION, seed, rs: seed, m: 0, name: o.name || '山田 太郎', origin, custom: !!o.custom, age0: O.age, rank: O.rank || 0, rankM: 0, pts: 0, org: o.org === 'sub' ? 'sub' : 'parent',
    rel: { peers: 50, cli: 45, top: 22, out: 30 }, team: 45, fatigue: 15, rep: 40, slots: ['work', 'work', 'study:exec'], q: { sum: 0, n: 0, bonus: 0, last: null }, evals: [], ach: [], flags: {}, hist: [], seen: {}, earned: 0, away: null, pend: null, pendingModals: [], over: null };
  const ab = o.custom ? {} : shAbStart(origin, o.alloc || shPresetAlloc(origin, 'bal'));
  if (o.custom) for (const k of Object.keys(SH_AB)) ab[k] = clamp(Math.round(+o.custom[k] || SH_BASE), 1, AB_CAP_MAX);
  G.ab = ab; G.ab0 = Object.assign({}, ab);
  if (o.custom) G.abCap = abCapFromAb(ab); // 99を超えて決めた能力は、上限（110・120）を解放した形で始める
  G.face = Math.max(0, Math.min(5, +o.face || 0));
  const coName = (o.coName || '').trim() || `${pick(CO_PREFIX)}${pick(SH_IND[ind].co)}`;
  G.co = { name: coName, ind, size, emp: SH_SIZE[size].emp, sales: { s: 80, m: 900, l: 12000 }[size], perf: kc ? SH_KC_PERF[kc.cond] || 0 : 0, perfHist: [], sub: `${coName.replace(/(ホールディングス|株式会社)/g, '')}${pick(['サービス', 'テクノ', 'ロジスティクス', '販売', 'エンジニアリング'])}` };
  if (kc) {
    G.co.kc = kc;
    G.co.types = kc.units.map(x => x.type);
    const g0 = (kc.startGroup || [])[0];
    if (g0 && g0.name) G.co.sub = String(g0.name).replace(/株式会社|有限会社|合同会社/g, '').trim() || G.co.sub; // グループ会社に入るなら、決めたグループの会社
  }
  // 向いている部門に配属（成果に効く能力がいちばん高い部門）
  let best = 'sales', bv = -1;
  for (const [k, D] of Object.entries(SH_DEPT)) { const v = sum(Object.keys(D.w), a => D.w[a] * ab[a]) + rand() * 3; if (v > bv) { bv = v; best = k; } }
  G.dept = best; G.deptM = 0; G.depts = [best];
  G.fac = { A: { n: '専務派', head: shPerson(), pow: 52, line: '攻めの拡大路線' }, B: { n: '常務派', head: shPerson(), pow: 48, line: '堅実な管理路線' }, mine: null, loy: 0 };
  G.pres = { name: shPerson(), m0: -Math.floor(rand() * 48), term: 72, fac: chance(0.5) ? 'A' : 'B' };
  G.boss = shNewBoss();
  G.rivals = shNewRivals();
  G.org0 = G.org; G.co0 = shCoName();
  G.pay = Math.round((G.org === 'sub' ? 0.85 : 1) * SH_RANK[G.rank].pay * SH_SIZE[size].pay);
  G.rankAt = { [G.rank]: 0 };
  shHist(`${G.org === 'sub' ? `${G.co.name}グループの${G.co.sub}` : G.co.name}に入社（${O.n}・${O.age}歳）。${SH_DEPT[G.dept].n}部に配属`, 'start');
  return G;
}
function shSetRank(r) { G.rank = r; G.rankM = G.m; (G.rankAt = G.rankAt || {})[r] = G.m; }
function shHist(t, k = 'note') { G.hist.push({ m: G.m, t, k }); if (G.hist.length > 400) G.hist.shift(); }

/* ---------- 成果 ---------- */
/* 期待される成果：職位ごとの線＋同じ職位に長くいるほど上がる（年0.4、2.5まで） */
function shLine(rank = G.rank) { return SH_RANK[rank].line + (rank === G.rank ? Math.min(2.5, Math.max(0, (G.m - G.rankM) / 12) * 0.4) : 0); }
/* 自分の力とチームの力から決まる、成果のもと */
function shWorkBase() {
  const W = G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w;
  const own = sum(Object.keys(W), k => W[k] * G.ab[k]);
  if (G.rank < 3) return { own, base: own };
  const tl = G.ab.lead * 0.5 + G.ab.coach * 0.25 + G.ab.trust * 0.25;
  return { own, tl, base: own * 0.45 + (G.team * 0.6 + tl * 0.4) * 0.55 };
}
/* 今期の成果の見込み（運を除く）と、その中身 */
function shExpect() {
  const wb = shWorkBase();
  const nWork = G.slots.filter(s => s === 'work').length;
  const parts = [
    [G.rank >= 3 ? '自分とチームの力' : '自分の力', wb.base],
    ['仕事に打ち込む', [0, 5, 8, 10][nWork]], // 2つ目・3つ目は、効きが小さくなる
    ['取引先との関係', (G.dept === 'sales' ? (G.rel.cli - 50) * 0.09 : Math.max(0, G.rel.cli - 50) * 0.04) + G.slots.filter(s => s === 'client').length * (G.dept === 'sales' ? 2 : 0.8)],
    ['上司との関係', (G.boss.rel - 50) * 0.06],
    ['疲れ', -Math.max(0, G.fatigue - 55) * 0.35],
    ['新しい部門に慣れていない', G.m - G.deptM < 6 && G.depts.length > 1 ? -5 : 0],
    ['出来事', G.q.bonus],
  ];
  const nTeam = G.slots.filter(s => s === 'team').length;
  if (G.rank >= 3 && nTeam) parts.push(['部下の面倒を見る', nTeam * 1.2]);
  if (G.away) parts.push(['赴任先・出向先の仕事', -2]);
  return { parts, total: sum(parts, p => p[1]), line: shLine() };
}
function shGradeOf(diff) { return diff >= 14 ? 'S' : diff >= 6 ? 'A' : diff >= -2 ? 'B' : diff >= -10 ? 'C' : 'D'; }
/* 評価で得る昇格ポイント（見習いの割引の前）。S で期待の線との差が SH_OVER.at を超えると、5.0を超える。{ base, over, pts } */
function shGradePts(g, diff) {
  const base = SH_GRADE[g][0];
  const over = g === 'S' && diff > SH_OVER.at ? Math.min(SH_OVER.cap - base, (diff - SH_OVER.at) * SH_OVER.per) : 0;
  return { base, over: Math.round(over * 100) / 100, pts: base + Math.round(over * 100) / 100 };
}
/* 役員への推薦（役員の覚え・派閥・社外取締役・評判） */
function shFacScore() { return G.fac.mine ? clamp(G.fac[G.fac.mine].pow + G.fac.loy * 0.3, 0, 100) : 40; }
function shSupportParts() {
  const f = shFacScore();
  // 役員になる前は、社外取締役とはまだ縁がない（役員の覚え・派閥・評判で決まる）
  const p = G.rank >= 8 ? [['役員の覚え', 0.3 * G.rel.top], ['派閥の後ろ盾', 0.25 * f], ['社外取締役の信頼', 0.2 * G.rel.out], ['評判', 0.25 * G.rep]]
    : [['役員の覚え', 0.4 * G.rel.top], ['派閥の後ろ盾', 0.3 * f], ['評判', 0.3 * G.rep]];
  if (G.flags.mentor) p.push(['目をかけてくれる人', 3]);
  const al = sum(G.rivals, r => (r.ally ? 2 : 0));
  if (al) p.push(['味方になったライバル', al]);
  return p;
}
function shSupport() { return sum(shSupportParts(), x => x[1]); }
/* 次の職位への昇格の条件と、いまの進み具合 */
function shPromoInfo() {
  const cap = G.org === 'sub' ? 7 : 10;
  if (G.rank >= cap) return { top: true, why: G.org === 'sub' ? '子会社の社長です。親会社の役員への道は、実績と親会社の覚えで開けます' : '次は社長。社長の交代のときに、候補として選ばれます' };
  // 役職定年：役員になる前に57歳を過ぎると、そこから上には上がれない（子会社の役員は別）
  if (G.rank < 8 && !(G.org === 'sub' && G.rank >= 6) && shAge() >= SH_YAKUTEI) return { top: true, capped: true, why: `役職定年（${SH_YAKUTEI}歳）を過ぎたので、これより上の職位には上がれません。60歳の定年まで、いまの仕事をやり切りましょう` };
  const N = SH_RANK[G.rank + 1], O = SH_ORIGIN[G.origin];
  const need = Math.round(N.pts * (G.rank < 5 ? O.slow : 1) * (G.org === 'sub' && G.rank >= 5 ? 1.2 : 1) * ((G.flags.cold || 0) > G.m ? 1.2 : 1) * SH_SIZE[G.co.size].post * 10) / 10;
  const yrs = (G.m - G.rankM) / 12;
  const fast = G.pts >= need * 1.3 && G.rep >= 60;
  const needY = Math.max(1, N.yrs - (fast ? 1 : 0));
  const reqs = Object.entries(N.req || {}).map(([k, v]) => ({ k, v, ok: G.ab[k] >= v }));
  // 事業部長から上は、席を争う選考がある。推薦が強く、政治の力があるほど選ばれやすい。落ちるたびに、次は少し有利になる
  let sup = null;
  if (N.sup) {
    const v = shSupport(), ref = G.org === 'sub' ? 42 : N.sup;
    sup = { v, need: ref, p: clamp(0.35 + (v - ref) / 35 + (G.ab.pol - 50) / 250 + (G.flags.lostN || 0) * 0.06, 0.08, 0.95) };
  }
  const ok = G.pts >= need && yrs >= needY && reqs.every(r => r.ok);
  return { next: G.rank + 1, need, yrs, needY, fast, reqs, sup, ok };
}
/* ---------- 出来事 ---------- */
function shTopRival() { return G.rivals.slice().sort((a, b) => b.rank - a.rank || b.pts - a.pts)[0]; }
function shEventOk(ev) {
  if (G.rank < ev.min || G.rank > ev.max) return false;
  if (ev.org && ev.org !== G.org) return false;
  if (ev.once && G.seen[ev.id] !== undefined) return false;
  if (G.seen[ev.id] !== undefined && G.m - G.seen[ev.id] < 30) return false;
  if (ev.id === 'faction' && G.rank < 2) return false;
  if (ev.cond && !ev.cond(G)) return false;
  return true;
}
function shPickEvent() {
  if (rand() > 0.78) return null;
  const pool = SH_EVENTS.filter(shEventOk);
  if (!pool.length) return null;
  let r = rand() * sum(pool, e => e.w || 1), ev = pool[0];
  for (const e of pool) { r -= e.w || 1; if (r <= 0) { ev = e; break; } }
  const ctx = {};
  const js = JSON.stringify(ev); // 出来事が使うもの（派閥・異動先・目をかけてくれる人）だけ、決めておく
  if (ev.id === 'faction' || /joinFac|\{facName\}|\{facHead\}/.test(js) && !G.fac.mine) ctx.fac = rand() * 100 < G.fac.A.pow ? 'A' : 'B';
  if (/transfer|\{newDept\}/.test(js)) { const ds = Object.keys(SH_DEPT).filter(d => d !== G.dept); ctx.newDept = ds.find(d => !G.depts.includes(d) && rand() < 0.6) || pick(ds); }
  if (/"mentor"|\{mentor\}/.test(js)) ctx.mentor = shPerson();
  return { id: ev.id, ctx, m: G.m };
}
function shEvent(id) { return SH_EVENTS.find(e => e.id === id); }
function shEvText(s, ctx = {}) {
  const f = ctx.fac || G.fac.mine || 'A';
  return String(s).replace(/\{rival\}/g, shTopRival().name).replace(/\{boss\}/g, G.boss.name).replace(/\{facHead\}/g, G.fac[f].head).replace(/\{facName\}/g, G.fac[f].n)
    .replace(/\{newDept\}/g, ctx.newDept ? `${SH_DEPT[ctx.newDept].n}部` : '').replace(/\{mentor\}/g, ctx.mentor || '').replace(/\{pres\}/g, G.pres.name)
    .replace(/\{co\}/g, shCoName()).replace(/\{parent\}/g, G.co.name);
}
function shRelOf(k) { return k === 'boss' ? G.boss.rel : k === 'team' ? G.team : G.rel[k] ?? 50; }
/* 判定の値とむずかしさ、うまくいく見込み（0〜1） */
function shCheckOf(ch, ev = G.pend ? shEvent(G.pend.id) : null) {
  if (!ch.ck) return null;
  const val = sum(Object.keys(ch.ck), k => ch.ck[k] * G.ab[k]) + (ch.rk ? (shRelOf(ch.rk) - 50) * 0.15 : 0) - Math.max(0, G.fatigue - 60) * 0.2;
  const df = ch.df + Math.max(0, G.rank - (ev ? ev.min : G.rank)) * 1.2; // 職位が上がるほど、同じ出来事でも求められる水準が少し上がる
  return { val, df, p: clamp(0.5 + (val - df) / 26, 0.03, 0.97) };
}
/* 評判や関係は、高くなるほど上がりにくい（50までは額面どおり、そこから先は目減りする） */
function shGain(cur, v) { return v > 0 ? v * clamp((100 - cur) / 50, 0.15, 1) : v; }
function shAdd(obj, key, v) { obj[key] = clamp(obj[key] + shGain(obj[key], v), 0, 100); }
const SH_FX_N = { res: '今期の成果', pts: '昇格ポイント', rep: '評判', boss: '上司との関係', peers: '同僚との関係', team: 'チームの力', cli: '取引先との関係', top: '役員の覚え', fat: '疲れ' };
/* 結果を当てはめる。amp：'good' 大成功（良い変化が大きくなる）・'bad' 大失敗（悪い変化が大きくなる）。返り値：変化の一覧 [名前, 量, 良い変化か] */
function shApplyFx(fx, amp = null, ctx = {}) {
  const out = [];
  if (!fx) return out;
  for (const key of Object.keys(fx)) {
    const v0 = fx[key];
    if (key === 'xp') { for (const a of Object.keys(v0)) { const g = v0[a] * (amp === 'good' ? 1.2 : 1) * shG(G.ab[a]); G.ab[a] = Math.min(shCap(a), G.ab[a] + g); out.push([`${SH_AB[a].n}の力`, Math.round(g * 10) / 10, true]); } continue; }
    if (key === 'ach') { if (!G.ach.includes(v0)) { G.ach.push(v0); shHist(`実績：${v0}`, 'ach'); out.push([`実績「${v0}」`, null, true]); } continue; }
    if (key === 'do') { shSpecial(v0, ctx); continue; }
    const isGood = (v0 > 0) === (key !== 'fat');
    const v = v0 * ((isGood && amp === 'good') || (!isGood && amp === 'bad') ? 1.4 : 1); // 大成功は良い方だけ大きく、大失敗は悪い方だけ大きく
    if (key === 'res') G.q.bonus += v;
    else if (key === 'pts') G.pts += v;
    else if (key === 'rep') shAdd(G, 'rep', v);
    else if (key === 'boss') shAdd(G.boss, 'rel', v);
    else if (key === 'team') shAdd(G, 'team', v);
    else if (key === 'fat') G.fatigue = clamp(G.fatigue + v, 0, 100);
    else if (key in G.rel) shAdd(G.rel, key, key === 'top' && v > 0 && G.org === 'sub' ? v * 0.5 : v); // 子会社にいるあいだ、親会社の役員の覚えは上がりにくい
    if (v) out.push([SH_FX_N[key], Math.round(v * 10) / 10, isGood]);
  }
  return out;
}
function shSpecial(key, ctx) {
  if (key === 'joinFac') { G.fac.mine = ctx.fac || 'A'; G.fac.loy = 20; shHist(`${G.fac[G.fac.mine].n}に加わる`, 'fac'); }
  else if (key === 'facUp') G.fac.loy = clamp(G.fac.loy + 12, -20, 100);
  else if (key === 'facDown') { G.fac.loy -= 15; if (G.fac.loy < 0) { shHist(`${G.fac[G.fac.mine].n}を離れる`, 'fac'); G.fac.mine = null; G.fac.loy = 0; } }
  else if (key === 'newBoss') G.boss = shNewBoss();
  else if (key === 'flagFraud') G.flags.fraud = G.m;
  else if (key === 'away') G.away = { until: G.m + 24 };
  else if (key === 'mentor') { G.flags.mentor = true; if (ctx && ctx.mentor) G.flags.mentorName = ctx.mentor; }
  else if (key === 'hurtRival') { const r = shTopRival(); r.pts -= 4; r.ally = false; }
  else if (key === 'allyRival') shTopRival().ally = true;
  else if (key === 'heir') G.flags.heir = G.m;
  else if (key === 'outUp') shAdd(G.rel, 'out', 12);
  else if (key === 'coUp') G.co.perf = clamp(G.co.perf + 18, -100, 100);
  else if (key === 'coDown') G.co.perf = clamp(G.co.perf - 25, -100, 100);
  else if (key === 'sick') shHist('過労で倒れ、しばらく休む', 'bad');
  else if (key === 'transfer') { G.dept = ctx.newDept; G.deptM = G.m; if (!G.depts.includes(G.dept)) G.depts.push(G.dept); G.boss = shNewBoss(); G.team = clamp(G.team - 5, 0, 100); shHist(`${SH_DEPT[G.dept].n}部へ異動`, 'move'); }
  else if (key === 'toParent') { G.org = 'parent'; G.boss = shNewBoss(); G.rel.peers = 40; G.team = 45; G.rivals = shNewRivals(); G.rankM = Math.min(G.rankM, G.m - 12); shHist(`親会社の${G.co.name}へ出向。のちに転籍`, 'move'); }
  else if (key === 'jump') {
    const old = shCoName();
    G.co.name = `${pick(CO_PREFIX)}${pick(SH_IND[G.co.ind].co)}`; G.org = 'parent';
    // くわしく決めた会社を辞めたら、その設定は持っていかない（同じ業種のほかの会社。主な事業だけ残す）
    if (G.co.kc) { G.co.type0 = G.co.kc.units[0].type; delete G.co.kc; delete G.co.types; }
    shSetRank(G.rank < 7 ? G.rank + 1 : G.rank);
    G.pts = 0; G.rel.peers = 40; G.rel.top = 18; G.rel.out = 25; G.team = 45; G.rep = 45; G.fac.mine = null; G.fac.loy = 0;
    G.fac.A.head = shPerson(); G.fac.B.head = shPerson(); G.pres = { name: shPerson(), m0: G.m - Math.floor(rand() * 48), term: 72, fac: chance(0.5) ? 'A' : 'B' };
    G.boss = shNewBoss(); G.rivals = shNewRivals(); G.flags.jumped = (G.flags.jumped || 0) + 1;
    shHist(`${old}を辞め、${G.co.name}に${shRankName()}として移る`, 'move');
  }
}
/* 出来事の選択肢を選ぶ → 結果 { out: gr 大成功・ok・ng・bad 大失敗・sure, text, changes } */
function shResolve(idx) {
  const P = G.pend;
  if (!P) return null;
  const ev = shEvent(P.id), ch = ev.ch[idx];
  if (!ch) return null;
  let out = 'sure';
  const C = shCheckOf(ch, ev);
  if (C) { const margin = C.val + (rand() - 0.5) * 26 - C.df; out = margin >= 14 ? 'gr' : margin >= 0 ? 'ok' : margin < -16 ? 'bad' : 'ng'; }
  const good = out === 'sure' || out === 'ok' || out === 'gr';
  const changes = shApplyFx(good ? ch.ok : ch.ng, out === 'gr' ? 'good' : out === 'bad' ? 'bad' : null, P.ctx);
  const text = shEvText((ch.t || [])[good ? 0 : 1] || (good ? 'うまくいきました。' : 'うまくいきませんでした。'), P.ctx);
  G.seen[ev.id] = G.m;
  shHist(`${ev.t}：${shEvText(ch.l, P.ctx)} → ${out === 'gr' ? '大成功' : out === 'ok' ? '成功' : out === 'sure' ? '' : out === 'bad' ? '大失敗' : '失敗'}`.replace(/ → $/, ''), good ? 'ev' : 'bad');
  G.pend = null;
  return { out, text, changes, title: ev.t, label: shEvText(ch.l, P.ctx) };
}
/* ---------- 四半期を進める ---------- */
/* いまの動き方で進めたときの、次の四半期の疲れ */
function shFatNext() {
  const fat = sum(G.slots, s => (SH_ACT[String(s).split(':')[0]] || SH_ACT.work).fat);
  return clamp(G.fatigue + (fat > 0 ? fat * (1.25 - G.ab.stam / 200) * shTkFat() : fat) - 9, 0, 100);
}
/* 特殊能力（体力の系統）による疲れのたまり方 */
function shTkFat() { return typeof tkMul === 'function' && G.toku ? tkMul(G.toku, 'fat') : 1; }
function shActsAvail() { return Object.keys(SH_ACT).filter(k => (!SH_ACT[k].min || G.rank >= SH_ACT[k].min) && (!SH_ACT[k].fac || G.fac.mine)); }
function shSlotOk(s) { const [a, k] = String(s).split(':'); return shActsAvail().includes(a) && (a !== 'study' || !!SH_AB[k]); }
function shAdvance() {
  if (G.over || G.pend) return null;
  G.slots = G.slots.map(s => (shSlotOk(s) ? s : 'work'));
  const rep = { m: G.m, gains: {}, eval: null, promo: null, events: [] };
  const ab0 = Object.assign({}, G.ab);
  // 動き方
  const W = G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w;
  let fat = 0;
  for (const s of G.slots) {
    const [a, k] = s.split(':');
    fat += SH_ACT[a].fat;
    if (a === 'work') for (const x of Object.keys(W)) G.ab[x] += 0.3 * W[x] * shG(G.ab[x]);
    else if (a === 'study') G.ab[k] += 0.9 * shG(G.ab[k]) * (G.flags.mentor ? 1.15 : 1) * (G.boss.type === 'mentor' ? 1.1 : 1);
    else if (a === 'net') { const f = 0.7 + G.ab.pol / 160; shAdd(G.boss, 'rel', (G.boss.type === 'people' ? 6 : 4) * f); shAdd(G.rel, 'peers', 4 * f); shAdd(G.rel, 'top', (G.rank >= 4 ? 3 : 1) * f); G.ab.pol += 0.5 * shG(G.ab.pol); G.ab.trust += 0.2 * shG(G.ab.trust); }
    else if (a === 'client') { shAdd(G.rel, 'cli', 6 * (0.7 + G.ab.nego / 160)); G.ab.nego += 0.5 * shG(G.ab.nego); G.ab.pres += 0.2 * shG(G.ab.pres); }
    else if (a === 'team') { shAdd(G, 'team', 5 * (0.7 + G.ab.coach / 160)); G.ab.coach += 0.5 * shG(G.ab.coach); G.ab.trust += 0.3 * shG(G.ab.trust); G.ab.lead += 0.2 * shG(G.ab.lead); }
    else if (a === 'fac') { G.fac.loy = clamp(G.fac.loy + 8 * (0.7 + G.ab.pol / 160), -20, 100); shAdd(G.rel, 'top', 3); G.ab.pol += 0.4 * shG(G.ab.pol); }
  }
  // 今期の成果
  const ex = shExpect();
  const score = ex.total + (rand() - 0.5) * 14;
  G.q.sum += score; G.q.n++; G.q.last = { score, line: ex.line, m: G.m };
  rep.score = score; rep.line = ex.line; rep.parts = ex.parts;
  G.q.bonus = 0;
  // 上司のタイプごとの、関係の動き
  { const B = G.boss;
    if (B.type === 'results') shAdd(B, 'rel', clamp((score - ex.line) * 0.15, -2, 2));
    else if (B.type === 'people') { if (!G.slots.includes('net')) shAdd(B, 'rel', -0.4); }
    else if (B.type === 'politics') { if (G.fac.mine && B.fac) shAdd(B, 'rel', B.fac === G.fac.mine ? 0.8 : -0.8); }
    else if (B.type === 'mentor') shAdd(B, 'rel', 0.3); }
  // 役職の経験と、年齢
  if (G.rank >= 3) { G.ab.lead += 0.15 * shG(G.ab.lead); G.ab.coach += 0.1 * shG(G.ab.coach); }
  if (G.rank >= 5) G.ab.pol += 0.1 * shG(G.ab.pol);
  if (G.rank >= 8) G.ab.guts += 0.1 * shG(G.ab.guts);
  const age = shAge();
  if (age >= 45) G.ab.stam = Math.max(10, G.ab.stam - (age >= 55 ? 0.4 : 0.25));
  // 疲れ・関係の自然な動き
  G.fatigue = clamp(G.fatigue + (fat > 0 ? fat * (1.25 - G.ab.stam / 200) * shTkFat() : fat) - 9, 0, 100);
  if (G.rel.cli > 40) G.rel.cli -= 1; // 取引先は、顔を出さないと少しずつ遠のく
  // 役員の覚え：手入れをしないと薄れる。職位が上がるほど、名前は知られている（下限）
  { const floor = (G.org === 'sub' ? 6 : 10) + G.rank * (G.org === 'sub' ? 2.5 : 3.5); G.rel.top = clamp(G.rel.top > floor ? G.rel.top - (G.away ? 1.6 : 0.8) : G.rel.top + 0.5, 0, 100); }
  if (G.fac.mine) G.fac.loy = clamp(G.fac.loy - (G.away ? 3 : 1), -20, 100);
  if (G.rank >= 3) G.team = clamp(G.team + (G.ab.coach - 45) * 0.02 - 0.15, 0, 100);
  if (G.fatigue >= 92) { G.fatigue = 45; G.q.bonus -= 12; G.rep = clamp(G.rep - 2, 0, 100); shHist('過労で倒れ、しばらく休む', 'bad'); rep.sick = true; }
  // 会社の業績
  G.co.perf = clamp(G.co.perf * 0.82 + (rand() - 0.5) * 28 + (G.rank >= 6 ? (score - ex.line) * 0.25 : 0), -100, 100);
  G.co.sales *= 1 + G.co.perf / 1500;
  G.co.perfHist.push(Math.round(G.co.perf)); if (G.co.perfHist.length > 48) G.co.perfHist.shift();
  // 時間
  G.m += 3;
  const mo = calMonth(G.m); // 進んだあとの月（4・7・10・1）
  if (G.away && G.m >= G.away.until) { G.away = null; shHist('本社に戻る', 'move'); rep.back = true; }
  // 半期の評価（9月末・3月末）
  if (mo === 10 || mo === 4) rep.eval = shEval();
  // 年度の変わり目（4月）
  if (mo === 4) shYear(rep);
  if (!G.over) {
    if (rep.eval) rep.promo = shTryPromote();
    if (!G.over) shSuccession(rep);
  }
  for (const k of Object.keys(SH_AB)) { G.ab[k] = clamp(G.ab[k], 1, shCap(k)); const d = G.ab[k] - ab0[k]; if (Math.abs(d) >= 0.05) rep.gains[k] = d; }
  // 次の四半期の出来事
  if (!G.over) G.pend = shPickEvent();
  return rep;
}
/* 半期の評価 */
function shEval() {
  const avg = G.q.n ? G.q.sum / G.q.n : shLine();
  const diff = avg - shLine();
  const g = shGradeOf(diff);
  G.q.sum = 0; G.q.n = 0;
  // 22歳になるまでは見習いの扱いで、昇格ポイントはたまりにくい（高卒・短大卒・高専卒の、早く入社したぶんの年数）
  const young = shAge(G.m - 1) < SH_FULL_AGE;
  const GP = shGradePts(g, diff);
  // 見習いの割引（3割）は、S までの基本の分だけ。突き抜けた成果の上乗せは、見習いでもそのまま
  const yf = young && GP.base > 0 ? 0.3 : 1;
  const over = GP.over, pts = GP.base * yf + over;
  G.pts = Math.max(-3, G.pts + pts);
  shAdd(G, 'rep', { S: 5, A: 3, B: 0.5, C: -2, D: -4 }[g]);
  G.rep = clamp(G.rep - (G.rep - 50) * 0.03, 0, 100); // 評判は、少しずつ真ん中に戻る
  shAdd(G.boss, 'rel', { S: 4, A: 2, B: 0, C: -2, D: -4 }[g]);
  G.evals.push({ m: G.m, g, rank: G.rank, avg: Math.round(avg * 10) / 10, p: Math.round(pts * 10) / 10 });
  if (over >= 1) shHist(`半期の評価で、突き抜けた成果（昇格ポイント${fmtNum(pts, 1)}）`, 'ach');
  if (G.evals.length > 120) G.evals.shift();
  // ライバルも評価を受ける
  for (const r of G.rivals) {
    r.pts += r.pow * (1.5 + rand() * 1.8);
    if (r.rank < 10) { const N = SH_RANK[r.rank + 1]; if (r.pts >= N.pts && (G.m - r.rankM) / 12 >= N.yrs && (!N.sup || rand() < (N.top ? 0.3 : 0.45))) { r.rank++; r.rankM = G.m; r.pts = 0; } }
  }
  return { g, avg, diff, pts, over, young };
}
function shTryPromote() {
  const I = shPromoInfo();
  if (!I.ok) return null;
  if (I.sup && calMonth(G.m) !== 4) return null; // 席を争う選考は、年に一度（春の人事）
  const from = G.rank;
  if (I.sup && rand() >= I.sup.p) { // 選考で、ほかの人が選ばれた
    const rv = G.rivals.find(r => r.rank === G.rank) || null;
    const name = rv ? rv.name : shPerson();
    if (rv) { rv.rank++; rv.rankM = G.m; rv.pts = 0; }
    G.flags.lostN = (G.flags.lostN || 0) + 1;
    shHist(`${shRankName(I.next)}の選考で、${name}が選ばれる`, 'bad');
    return { from, to: I.next, lost: true, p: I.sup.p, rival: name, isRival: !!rv };
  }
  const contest = I.sup ? I.sup.p : null;
  G.flags.lostN = 0;
  shSetRank(I.next); G.pts = Math.max(0, (G.pts - I.need) * 0.3);
  G.boss = shNewBoss();
  if (G.rank === 3) G.team = 45 + (G.ab.coach - 40) * 0.2;
  shAdd(G, 'rep', 3); shAdd(G.rel, 'top', 3);
  shHist(`${shRankName()}に昇格${I.fast ? '（抜擢）' : ''}`, 'promo');
  return { from, to: G.rank, fast: I.fast, p: contest };
}
/* 子会社の社長が、親会社の役員に呼ばれる条件と見込み */
function shSubCall() {
  if (!(G.org === 'sub' && G.rank === 7)) return null;
  const yrs = (G.m - G.rankM) / 12;
  const p = clamp(0.08 + (G.rel.top - 58) / 70 + G.ach.length * 0.008 + (G.rep - 60) / 150, 0.04, 0.75);
  return { yrs, needY: 3, pts: G.pts, needP: 12, top: G.rel.top, needT: 58, ok: yrs >= 3 && G.pts >= 12 && G.rel.top >= 58 && shAge() < 61, p };
}
/* ---------- 社長になったとき、会社経営モードに引き継ぐもの ----------
 * 本人（能力・評判・見た目・経歴）と人脈（同期3人・前の社長・前の上司・恩師）。顔（look）は画面の側で足す */
function shCareerPack() {
  const O = SH_ORIGIN[G.origin], age = shAge();
  const cnt = {}; for (const e of G.evals) cnt[e.g] = (cnt[e.g] || 0) + 1;
  const at = G.rankAt || {};
  const path = Object.keys(at).map(Number).sort((a, b) => a - b).map(r => [SH_RANK[r].n, shAge(at[r])]);
  const people = [];
  const h = k => { let x = 0; for (const c of `${G.seed}|${k}`) x = (x * 31 + c.charCodeAt(0)) >>> 0; return (x % 1000) / 1000; };
  for (const r of G.rivals) {
    const rk = Math.min(10, r.rank);
    const race = G.flags.raceRival === r.name;
    people.push({ kind: 'doki', name: r.name, rank: rk, rankN: SH_RANK[rk].n, ally: !!r.ally, age: age + Math.round(h(r.name) * 2) - 1,
      rel: r.ally ? 78 : race ? 34 : 46 + Math.round(h(r.name + 'r') * 12), note: race ? '社長の座を争った' : '' });
  }
  if (G.flags.predName) people.push({ kind: 'pred', name: G.flags.predName, age: Math.max(age + 6, 64), rel: G.fac.mine && G.flags.predFac === G.fac.mine ? 68 : 52, title: '会長' });
  const ob = (G.oldBosses || []).slice().sort((a, b) => b.rel - a.rel)[0];
  if (ob) people.push({ kind: 'boss', name: ob.name, age: Math.min(80, age + 8 + Math.round((G.m - ob.m) / 12)), rel: clamp(ob.rel, 55, 85), title: `元の上司（${SH_RANK[Math.min(11, ob.rank + 2)].n}で退任）` });
  if (G.flags.mentorName) people.push({ kind: 'mentor', name: G.flags.mentorName, age: Math.min(82, age + 14), rel: 72, title: '恩師・元役員' });
  return {
    name: G.name, age, age0: O.age, origin: G.origin, originN: O.n, custom: !!G.custom, years: Math.floor(G.m / 12), face: G.face || 0,
    startOrg: G.org0 || G.org, startCo: G.co0 || '', fac: G.fac.mine ? G.fac[G.fac.mine].n : null,
    ach: G.ach.slice(), evals: cnt, path, depts: G.depts.map(d => SH_DEPT[d].n), hist: G.hist.map(x => ({ age: shAge(x.m), t: x.t, k: x.k })),
    ab: Object.assign({}, G.ab), ab0: Object.assign({}, G.ab0 || G.ab), rep: G.rep, raceRival: G.flags.raceRival || null,
    seed: G.seed, pay: G.pay, earned: G.earned || 0, ind: G.co.ind, size: G.co.size, coName: G.co.name, people,
    kc: G.co.kc ? JSON.parse(JSON.stringify(G.co.kc)) : null, type0: G.co.type0 || null, perf: Math.round(G.co.perf || 0),
  };
}
/* 年度の変わり目：年収・派閥の力・隠した不正・定年 */
function shYear(rep) {
  const last2 = G.evals.slice(-2).map(e => SH_GRADE[e.g][0]);
  const bonus = 1 + (sum(last2, x => x) / Math.max(1, last2.length) - 2) * 0.04;
  const base = G.org === 'sub' ? SH_RANK[Math.min(G.rank, 7)].pay * 0.85 : SH_RANK[G.rank].pay;
  G.pay = Math.round(base * SH_SIZE[G.co.size].pay * bonus);
  G.earned += G.pay;
  G.fac.A.pow = clamp(G.fac.A.pow + (rand() - 0.5) * 10, 25, 75); G.fac.B.pow = 100 - G.fac.A.pow;
  if (G.flags.fraud !== undefined && rand() < 0.12) { delete G.flags.fraud; G.rep = clamp(G.rep - 8, 0, 100); G.pts -= 1.5; shHist('見過ごした不正が明るみに出て、「知っていたはずだ」と責任を問われる', 'bad'); rep.fraud = true; }
  // 子会社の社長から、親会社の役員へ（3年の実績と、親会社の役員の覚え。毎年の春に、声がかかるかが決まる）
  const call = shSubCall();
  if (call && call.ok && rand() < call.p) {
    G.org = 'parent'; shSetRank(8); G.pts = 0; G.boss = shNewBoss(); G.rivals = shNewRivals(); G.rivals.forEach(r => { r.rank = 8 + Math.floor(rand() * 2); });
    shHist(`子会社の社長としての実績が認められ、親会社の${G.co.name}の取締役に`, 'promo'); rep.called = true;
  }
  const age = shAge();
  if ((G.rank < 8 && !(G.org === 'sub' && G.rank >= 6) && age >= 60) || age >= 65) shEnd('retire');
}
/* 社長の交代 */
function shSuccession(rep) {
  if (G.org !== 'parent' || G.m < G.pres.m0 + G.pres.term) return;
  const can = G.rank >= 9 || (G.rank === 8 && G.ach.length >= 9 && shSupport() >= 72);
  const rv = shTopRival();
  const rivalScore = rv.rank >= 9 ? 59.8 + rv.rank * 1.5 + rand() * 16 - (rv.ally ? 4 : 0) : 66.8 + rand() * 14; // 特殊能力のぶん、相手も手ごわい
  let mine = null;
  if (can) {
    const abil = (G.ab.lead + G.ab.guts + G.ab.plan + G.ab.pol) / 4;
    mine = 0.3 * Math.min(100, G.ach.length * 3.5 + G.rep * 0.3) + 0.3 * shSupport() + 0.25 * abil + 0.15 * G.rep + (rand() - 0.5) * 12 + (G.rank === 10 ? 4 : 0);
  }
  const old = G.pres.name;
  if (can && mine > rivalScore) {
    G.flags.predName = old; G.flags.predFac = G.pres.fac; G.flags.raceRival = rv.name; // 前の社長と、座を争った相手（会社経営モードに引き継ぐ）
    shSetRank(11); G.pres = { name: G.name, m0: G.m, term: 72, fac: G.fac.mine };
    shHist(`${old}社長の後任に選ばれ、${G.co.name}の代表取締役社長に就任`, 'promo');
    rep.race = { win: true, mine, rival: rivalScore, rivalName: rv.name };
    shEnd('president');
    return;
  }
  const winFac = rand() * 100 < G.fac.A.pow ? 'A' : 'B';
  const name = rv.rank >= 9 ? rv.name : shPerson();
  G.pres = { name, m0: G.m, term: 60 + Math.floor(rand() * 3) * 12, fac: winFac };
  G.fac[winFac].pow = clamp(G.fac[winFac].pow + 8, 25, 75); G.fac[winFac === 'A' ? 'B' : 'A'].pow = 100 - G.fac[winFac].pow;
  if (G.fac.mine) { if (G.fac.mine === winFac) shAdd(G.rel, 'top', 12); else { G.rel.top = clamp(G.rel.top - 10, 0, 100); G.flags.cold = G.m + 36; } }
  if (rv.rank >= 9 && rv.name === name) { rv.rank = 11; G.rivals = G.rivals.filter(r => r !== rv).concat([{ name: shPerson(), rank: Math.min(10, Math.max(G.rank, 8)), pts: 0, pow: 1 + rand() * 0.3, rankM: G.m, ally: false }]); }
  shHist(`社長が${old}から${name}に交代${can ? '。あなたは候補に挙がったが、選ばれなかった' : ''}`, can ? 'bad' : 'note');
  rep.race = { win: false, can, mine, rival: rivalScore, rivalName: name, cold: G.fac.mine && G.fac.mine !== winFac };
}
function shEnd(kind) {
  if (G.over) return;
  G.over = { kind, m: G.m, rank: G.rank, age: shAge(), org: G.org };
  if (kind === 'retire') shHist(`${shAge()}歳で定年。${shRankName()}として会社員生活を終える`, 'end');
}
/* 最後のまとめ（称号と点数） */
function shResult() {
  const r = G.over ? G.over.rank : G.rank;
  const pts = Math.round(r * 7 + G.ach.length * 3 + G.rep * 0.1 + (r >= 11 ? 12 : 0));
  const title = r >= 11 ? (shAge() <= 50 ? '異例の若さで社長に上りつめた' : '社長に上りつめた') : r >= 8 ? '役員として会社を支えた' : r >= 5 ? '部門を率いる幹部になった' : r >= 3 ? '課を預かる管理職になった' : '現場を支えるベテランになった';
  return { pts: Math.min(100, pts), title, rank: r };
}
/* ---------- 保存・整合性 ---------- */
function shSaveMeta() { return JSON.stringify({ co: shCoName(), ceo: G.name, m: G.m, rank: shRankName(), at: Date.now(), over: !!G.over }); }
function shDeserialize(s) {
  if (s.version !== SH_SAVE_VERSION || !s.ab || !s.co) throw new Error('セーブデータの形式が違います');
  G = s;
  G.pendingModals = [];
  G.flags = G.flags || {}; G.seen = G.seen || {};
  G.ab0 = G.ab0 || Object.assign({}, G.ab);
  G.rankAt = G.rankAt || { [G.rank]: G.rankM };
  return G;
}
function shCheck() {
  const out = [];
  for (const k of Object.keys(SH_AB)) if (!(G.ab[k] >= 1 && G.ab[k] <= shCap(k) + 1e-9)) out.push(`能力が範囲の外 ${k} ${G.ab[k]}`);
  for (const [k, v] of Object.entries(G.abCap || {})) if (!SH_AB[k] || !(v >= 99 && v <= 120)) out.push(`能力の上限がおかしい ${k} ${v}`);
  for (const [k, v] of Object.entries(G.rel)) if (!(v >= 0 && v <= 100)) out.push(`関係が範囲の外 ${k} ${v}`);
  for (const [k, v] of [['boss', G.boss.rel], ['team', G.team], ['fatigue', G.fatigue], ['rep', G.rep]]) if (!(v >= 0 && v <= 100)) out.push(`${k} が範囲の外 ${v}`);
  if (!(G.rank >= 0 && G.rank <= 11)) out.push('職位が範囲の外');
  if (!SH_DEPT[G.dept]) out.push('部門がない');
  if (G.pend && !shEvent(G.pend.id)) out.push('出来事がない ' + G.pend.id);
  if (!isFinite(G.pts) || !isFinite(G.co.sales)) out.push('数が壊れている');
  return out;
}
/* ---------- 自動で進める（テスト用の、ふつうに上手な遊び方） ---------- */
function shBotTurn() {
  if (G.pend) {
    const ev = shEvent(G.pend.id);
    const val = fx => (fx ? (fx.res || 0) + (fx.pts || 0) * 5 + (fx.rep || 0) * 0.6 + (fx.top || 0) * 0.4 + (fx.boss || 0) * 0.3 + (fx.team || 0) * 0.3 + (fx.cli || 0) * 0.2 - (fx.fat || 0) * 0.3 + (fx.ach ? 6 : 0) + sum(Object.values(fx.xp || {}), x => x) * 0.8 + (fx.do === 'jump' ? -50 : 0) : 0);
    let best = 0, bv = -1e9;
    ev.ch.forEach((ch, i) => { const C = shCheckOf(ch, ev); const v = C ? C.p * val(ch.ok) + (1 - C.p) * val(ch.ng) : val(ch.ok); if (v > bv) { bv = v; best = i; } });
    shResolve(best);
  }
  const W = G.rank >= 8 ? SH_EXEC_W : SH_DEPT[G.dept].w;
  const main = Object.keys(W).sort((a, b) => W[b] - W[a])[Math.floor(G.m / 3) % 2];
  const I = shPromoInfo();
  const lack = I.reqs && I.reqs.find(r => !r.ok);
  const turn = Math.floor(G.m / 3);
  const N2 = SH_RANK[Math.min(11, G.rank + 2)].req || {};
  const lack2 = Object.keys(N2).find(k => G.ab[k] < N2[k] + 4); // 二つ先の職位に要る能力も、早めに伸ばす
  const third = G.fatigue > 62 ? 'rest' : lack ? `study:${lack.k}` : I.sup && I.sup.p < 0.6 && turn % 3 ? (G.fac.mine && turn % 2 ? 'fac' : 'net') : G.dept === 'sales' && G.rel.cli < 48 ? 'client' : G.rank >= 3 && G.team < 62 ? 'team' : G.boss.rel < 45 ? 'net' : G.rank >= 4 && turn % 2 ? (G.fac.mine && turn % 4 === 1 ? 'fac' : 'net') : lack2 ? `study:${lack2}` : `study:${G.rank >= 2 && G.ab.lead < 55 ? 'lead' : main}`;
  G.slots = G.fatigue > 78 ? ['rest', 'rest', 'work'] : ['work', 'work', third];
  return shAdvance();
}
