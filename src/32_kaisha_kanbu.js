'use strict';
/* =========================================================
 *  32_kaisha_kanbu.js : 幹部人事（会社経営モード。画面は 32b_kaisha_kanbu_ui.js）
 *   ・課長・担当部長・部長・事業部長・本部長クラスの幹部を、名簿で一人ずつ持つ
 *     （力：統率・企画・営業・実務・人望。伸びしろ・やる気・年齢・在級年数）
 *   ・ポスト：事業の責任者（事業部長）と課長、社内の組織の長（ユニット長・部長・支店長：29p_kaisha_org.js）、
 *     新規事業開発室長（33_kaisha_nbd.js）、グループ会社の社長（出向）
 *   ・ポストに就いた人の力は数字に効く：事業の責任者と課長は事業の需要、部長は部の強さ（部長の腕前とやる気）、
 *     グループ会社の社長はその会社の需要（赤字の会社は、力のある人を送ると立て直しが進む）
 *   ・昇格と抜擢：在級年数を待たずに上げると本人は伸びてやる気も上がるが、追い越された人のやる気が下がる
 *   ・背伸びのポスト（職位より上のポスト）と出向（グループ会社・社外）では、人が早く育つ
 *   ・やる気の低いままの優秀な人は、会社を去ることがある。60歳で定年。毎年4月に新しい課長が上がってくる
 *  乱数は拡張の並び（rand2）。名簿の初めの顔ぶれは、会社の種から決める（並びを使わない）
 * ========================================================= */

/* 職位。min：一つ下の職位での在級年数（ふつうの昇格に要る年数） */
const KS_KANBU_RANK = [{ n: '課長', min: 0 }, { n: '担当部長', min: 3 }, { n: '部長', min: 3 }, { n: '事業部長', min: 4 }, { n: '本部長', min: 4 }];
const KS_KANBU_AB = { lead: '統率', plan: '企画', sales: '営業', ops: '実務', people: '人望' };
/* ポストの型ごとの、力の重み */
const KS_KANBU_W = {
  unit: { lead: 0.3, sales: 0.25, plan: 0.2, ops: 0.15, people: 0.1 },
  sec: { ops: 0.35, sales: 0.25, people: 0.2, lead: 0.2 },
  org: { lead: 0.3, ops: 0.3, people: 0.2, plan: 0.2 },
  nbd: { plan: 0.45, sales: 0.2, lead: 0.2, people: 0.15 },
  sub: { lead: 0.35, plan: 0.2, sales: 0.2, ops: 0.15, people: 0.1 },
  deal: { plan: 0.3, sales: 0.3, ops: 0.25, lead: 0.15 },
};
const KS_KANBU_SURN = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '松本', '井上', '木村', '林', '清水', '山口', '森', '池田', '橋本', '石川', '前田', '藤田', '岡田', '後藤', '長谷川', '村上', '近藤', '坂本', '遠藤', '青木', '西村', '福田', '太田', '三浦', '原田', '中川', '小野', '田村', '竹内', '金子', '和田', '中島', '石井', '上野', '大塚', '千葉', '久保'];
const KS_KANBU_GIVEN_M = ['健一', '誠', '大輔', '直樹', '浩二', '亮', '修', '翔太', '拓也', '真一', '剛', '和也', '隆', '洋平', '博之', '正人', '康弘', '聡', '徹', '達也', '雄一', '英樹', '淳', '慎吾'];
const KS_KANBU_GIVEN_F = ['恵子', '美穂', '裕子', '彩', '智子', '由美', '香織', '陽子', '千尋', '舞', '直子', '明美', '優子', '奈々', '真由美', '理恵'];

function ksKanbuBook() { return G.kanbu || null; }
function ksKanbuList() { return G.kanbu ? G.kanbu.list.filter(p => !p.gone) : []; }
function ksKanbuById(id) { return G.kanbu ? G.kanbu.list.find(p => p.id === id && !p.gone) || null : null; }
function ksKanbuAge(p, m = G.m) { return Math.floor((m - p.bm) / 12); }
function ksKanbuTenure(p, m = G.m) { return (m - p.rkM) / 12; }
function ksKanbuAvg(p) { return sum(Object.keys(KS_KANBU_AB), k => p.ab[k]) / 5; }
/* ポストの型 t での出来（力の重みつきの平均 × やる気）。50がふつう */
function ksKanbuScore(p, t) {
  const W = KS_KANBU_W[t] || KS_KANBU_W.org;
  let s = 0;
  for (const k of Object.keys(W)) s += W[k] * p.ab[k];
  return s * (0.82 + 0.36 * p.mot / 100);
}
/* 人をつくる。h：0〜1 を返す関数（初めの顔ぶれは会社の種から、途中で上がってくる人は乱数の並びから） */
function ksKanbuMake(B, rk, h) {
  const f = h('f') < 0.22;
  const used = new Set(B.list.map(p => p.name));
  let name = '';
  for (let i = 0; i < 12; i++) {
    const g = f ? KS_KANBU_GIVEN_F : KS_KANBU_GIVEN_M;
    name = `${KS_KANBU_SURN[Math.floor(h('s' + i) * KS_KANBU_SURN.length)]} ${g[Math.floor(h('g' + i) * g.length)]}`;
    if (!used.has(name)) break;
  }
  const age = [38, 44, 47, 50, 53][rk] + Math.floor(h('a') * 7) - 3;
  const base = 38 + rk * 4 + h('b') * 14; // 職位が上の人ほど、ならして力が高い
  const ab = {};
  for (const k of Object.keys(KS_KANBU_AB)) ab[k] = Math.round(clamp(base + (h(k) - 0.5) * 30, 18, 92));
  // 伸びしろ：若い人ほど大きいことが多い。ときどき逸材
  const pot = Math.round(clamp(0.55 + h('p') * 0.75 + (h('q') < 0.12 ? 0.45 : 0) - Math.max(0, age - 48) * 0.02, 0.3, 1.8) * 100) / 100;
  return { id: 'K' + (++B.seq), name, f, bm: G.m - age * 12 - Math.floor(h('m') * 12), rk, rkM: G.m - Math.floor((1 + h('t') * 4) * 12), ab, pot, mot: Math.round(52 + h('o') * 22), post: null, postM: G.m, loan: null, fast: 0, log: [] };
}
/* 名簿をそろえる（初めて開いたとき・月末）。社内の組織の長（部長など）は、そのまま名簿に入れる */
function ksKanbuEnsure() {
  if (!G || G.mode !== 'kaisha' || G.hist || G.isSub) return null;
  if (G.kanbu) { ksKanbuAdopt(); return G.kanbu; }
  const B = G.kanbu = { list: [], seq: 0, y: fyOf(G.m) };
  ksKanbuAdopt();
  const want = ksKanbuWant();
  const dist = [0.5, 0.14, 0.2, 0.11, 0.05];
  for (let i = B.list.length; i < want; i++) {
    const h = k => ksRvHash(`kanbu|${G.seed}|${i}|${k}`);
    let r = h('rk'), rk = 0;
    while (rk < 4 && r > dist[rk]) { r -= dist[rk]; rk++; }
    if (ksHeadcount() < 80) rk = Math.min(rk, 2); // 小さな会社に本部長はいない
    B.list.push(ksKanbuMake(B, rk, h));
  }
  // 初めのポスト：職位の高い順に、事業の責任者 → 課長
  const posts = ksKanbuPosts().filter(P => P.t === 'unit' || P.t === 'sec');
  const free = B.list.filter(p => !p.post).sort((a, b) => b.rk - a.rk || ksKanbuAvg(b) - ksKanbuAvg(a));
  for (const P of posts.filter(x => x.t === 'unit')) { const p = free.find(x => !x.post && x.rk >= 2); if (p) { p.post = { key: P.key, t: P.t }; p.postM = G.m - 12; } }
  for (const P of posts.filter(x => x.t === 'sec')) { const p = free.find(x => !x.post && x.rk <= 1); if (p) { p.post = { key: P.key, t: P.t }; p.postM = G.m - 12; } }
  return B;
}
/* 名簿の大きさの目安：ポストの数＋控え（会社が大きいほど多い） */
function ksKanbuWant() { return clamp(ksKanbuPosts().length + clamp(Math.round(Math.sqrt(Math.max(1, ksHeadcount())) * 0.3), 2, 8), 5, 30); }
/* 社内の組織の長で、まだ名簿にいない人を入れる */
function ksKanbuAdopt() {
  const B = G.kanbu;
  if (!B || !G.org) return;
  for (const n of G.org.nodes) {
    const hd = n.head;
    if (!hd || !hd.name || hd.acting) continue;
    if (hd.pid && B.list.some(p => p.id === hd.pid && !p.gone)) continue;
    const h = k => ksRvHash(`kanbuorg|${G.seed}|${n.id}|${hd.name}|${k}`);
    const kids = G.org.nodes.some(x => x.parent === n.id);
    const p = ksKanbuMake(B, n.kind === 'bu' ? (kids ? 4 : 3) : 2, h);
    p.name = hd.name;
    p.f = KS_KANBU_GIVEN_F.includes(hd.name.split(' ')[1] || '');
    const base = 26 + (hd.skill || 3) * 9; // 部長の腕前（1〜5）から
    for (const k of Object.keys(KS_KANBU_AB)) p.ab[k] = Math.round(clamp(base + (h('o' + k) - 0.5) * 20, 18, 92));
    p.mot = Math.round(hd.mot ?? 60);
    p.post = { key: `org:${n.id}`, t: 'org' };
    p.postM = hd.since ?? G.m;
    hd.pid = p.id;
    B.list.push(p);
  }
}
/* いまあるポスト。need：そのポストにふさわしい職位（これより下の人を就けると背伸びのポスト） */
function ksKanbuPosts() {
  const out = [];
  const big = ksHeadcount() >= 80;
  const hasOrg = !!(G.org && G.org.nodes.length);
  for (const u of ksActiveUnits()) {
    const runner = hasOrg && typeof ksDeptRunnerOf === 'function' ? ksDeptRunnerOf(u.id) : null;
    if (!runner) out.push({ key: `unit:${u.id}`, t: 'unit', id: u.id, n: `${ksUName(u)}の${big ? '事業部長' : '責任者'}`, need: big ? 3 : 2 });
    const nSec = ksUnitHead(u) >= 60 ? 2 : 1;
    for (let i = 0; i < nSec; i++) out.push({ key: `sec:${u.id}:${i}`, t: 'sec', id: u.id, i, n: `${ksUName(u)}の${nSec > 1 ? ['営業課長', '業務課長'][i] : '課長'}`, need: 0 });
  }
  if (hasOrg) for (const n of G.org.nodes) out.push({ key: `org:${n.id}`, t: 'org', id: n.id, n: `${n.name}の${typeof ksDeptHeadTitle === 'function' ? ksDeptHeadTitle(n) : '部長'}`, need: n.kind === 'bu' ? (G.org.nodes.some(x => x.parent === n.id) ? 4 : 3) : 2 });
  if (G.nbd && G.nbd.on) out.push({ key: 'nbd', t: 'nbd', n: '新規事業開発室長', need: 1 });
  if (typeof ksCSubs === 'function') for (const s of ksCSubs(G)) if ((s.cc || 'jp') === 'jp' && !s.parent) out.push({ key: `sub:${s.id}`, t: 'sub', id: s.id, n: `${s.name}の社長（出向）`, need: 2 });
  return out;
}
function ksKanbuPost(key) { return ksKanbuPosts().find(P => P.key === key) || null; }
function ksKanbuHolder(key) { return ksKanbuList().find(p => p.post && p.post.key === key) || null; }
/* 背伸びのポストか（職位がポストに届いていない） */
function ksKanbuStretch(p) { if (!p.post) return false; const P = ksKanbuPost(p.post.key); return !!P && p.rk < P.need; }
/* 事業の需要への掛け算（事業の責任者と課長の出来）。空席は代行（少し下がる） */
function ksKanbuAdj(u) {
  if (!G || !G.kanbu) return 1;
  if (G.isSub) return 1;
  let f = 1;
  for (const p of G.kanbu.list) {
    if (p.gone || !p.post || (p.post.t !== 'unit' && p.post.t !== 'sec')) continue;
    const k = p.post.key.split(':');
    if (k[1] !== u.id) continue;
    f *= 1 + (p.post.t === 'unit' ? 0.05 : 0.015) * clamp((ksKanbuScore(p, p.post.t) - 50) / 35, -1, 1);
  }
  return f;
}
/* ポストに就ける。years：グループ会社への出向の年数。o.quiet：知らせを出さない（自動人事はまとめて知らせる） */
function ksKanbuAssign(pid, key, years = 2, o = {}) {
  const p = ksKanbuById(pid), P = ksKanbuPost(key);
  if (!p || !P) return { ok: false, why: 'その人かポストが見つかりません' };
  if (p.loan && p.loan.to === 'out') return { ok: false, why: '社外へ出向中です。呼び戻してから異動します' };
  if (p.rk < P.need - 1) return { ok: false, why: `${P.n}は${KS_KANBU_RANK[P.need].n}クラスのポストです。${KS_KANBU_RANK[p.rk].n}には早すぎます（一つ上のポストまで）` };
  const prev = ksKanbuHolder(key);
  if (prev && prev.id !== p.id) ksKanbuVacate(prev, `${P.n}を外れた`, -6);
  ksKanbuVacate(p, null, 0);
  p.post = { key, t: P.t };
  p.postM = G.m;
  p.loan = P.t === 'sub' ? { to: P.id, m1: G.m + clamp(Math.round(years), 1, 5) * 12 } : null;
  const stretch = p.rk < P.need;
  p.mot = clamp(p.mot + (stretch ? 10 : p.rk > P.need ? -4 : 5), 0, 100);
  p.log.push([G.m, `${P.n}に就く${stretch ? '（背伸びのポスト）' : ''}${o.quiet ? '（自動人事）' : ''}`]);
  ksKanbuSync();
  if (!o.quiet) ksNews(`人事：${p.name}（${KS_KANBU_RANK[p.rk].n}）を${P.n}に${P.t === 'sub' ? `出向させました（${Math.round((p.loan.m1 - G.m) / 12)}年）` : '就けました'}${stretch ? '。背伸びのポストで、早く育つことを期待します' : ''}`, 'info');
  return { ok: true };
}
/* ポストを外す（人事部付に） */
function ksKanbuVacate(p, why, dMot) {
  if (!p.post) return;
  const key = p.post.key;
  if (p.post.t === 'sub') { const s = typeof ksSubById === 'function' ? ksSubById(key.slice(4), G) : null; if (s && s.st) delete s.st.kanbuF; }
  if (p.post.t === 'org' && G.org) { const n = G.org.nodes.find(x => `org:${x.id}` === key); if (n && n.head && n.head.pid === p.id && typeof ksDeptNewHead === 'function') { n.head = Object.assign(ksDeptNewHeadQuiet(n), { acting: true }); if (typeof ksDeptTouch === 'function') ksDeptTouch(); } }
  p.post = null; p.postM = G.m; p.loan = null;
  if (dMot) p.mot = clamp(p.mot + dMot, 0, 100);
  if (why) p.log.push([G.m, why]);
}
/* 部長がいなくなった部の代行（腕前はふつうより少し下。乱数の並びを使わない） */
function ksDeptNewHeadQuiet(n) {
  const h = ksRvHash(`acting|${G.seed}|${n.id}|${G.m}`);
  return { name: `${KS_KANBU_SURN[Math.floor(h * KS_KANBU_SURN.length)]} ${KS_KANBU_GIVEN_M[Math.floor(h * 997) % KS_KANBU_GIVEN_M.length]}`, skill: 2.5, style: 'solid', mot: 55, since: G.m };
}
/* カスタム：幹部の名前・力・伸びしろ・やる気・年齢を書き換える。o：{ name, ab, pot, mot, age } */
const KS_KANBU_POT = [0.5, 0.75, 1, 1.25, 1.6]; // 伸びしろの★1〜5
function ksKanbuEdit(pid, o = {}) {
  const p = ksKanbuById(pid);
  if (!p) return { ok: false, why: 'この人は、もう名簿にいません' };
  const nm = String(o.name ?? p.name).replace(/\s+/g, ' ').trim().slice(0, 12);
  if (!nm) return { ok: false, why: '名前を入れてください' };
  if (nm !== p.name && G.kanbu.list.some(x => x !== p && !x.gone && x.name === nm)) return { ok: false, why: '同じ名前の人が、名簿にいます' };
  p.name = nm;
  if (o.ab) for (const k of Object.keys(KS_KANBU_AB)) if (isFinite(o.ab[k])) p.ab[k] = clamp(Math.round(+o.ab[k]), 1, 99);
  if (isFinite(o.pot)) p.pot = clamp(+o.pot, 0.3, 1.8);
  if (isFinite(o.mot)) p.mot = clamp(Math.round(+o.mot), 5, 95);
  if (isFinite(o.age)) { const age = clamp(Math.round(+o.age), 28, 59); p.bm = G.m - age * 12 - ((G.m - p.bm) % 12 + 12) % 12; }
  p.edited = true;
  p.log.push([G.m, '力をカスタムで書き換え']);
  return { ok: true };
}
function ksKanbuUnassign(pid) {
  const p = ksKanbuById(pid);
  if (!p || !p.post) return { ok: false, why: 'ポストに就いていません' };
  const P = ksKanbuPost(p.post.key);
  ksKanbuVacate(p, `${P ? P.n : 'ポスト'}を外れる（人事部付）`, -8);
  return { ok: true };
}
/* 昇格（在級年数が足りていればふつうの昇格、足りなければ抜擢） */
function ksKanbuPromoInfo(p) {
  if (p.rk >= KS_KANBU_RANK.length - 1) return { can: false, why: 'いちばん上の職位です' };
  const need = KS_KANBU_RANK[p.rk + 1].min, ten = ksKanbuTenure(p);
  if (ten < 1) return { can: false, why: '昇格してから1年たっていません' };
  if (p.rk + 1 >= 3 && ksHeadcount() < 80) return { can: false, why: '事業部長より上の職位は、従業員80人以上の会社から' };
  return { can: true, fast: ten < need, need, ten };
}
function ksKanbuPromote(pid, o = {}) {
  const p = ksKanbuById(pid);
  if (!p) return { ok: false, why: 'その人が見つかりません' };
  const I = ksKanbuPromoInfo(p);
  if (!I.can) return { ok: false, why: I.why };
  const old = p.rk;
  let hurt = 0;
  if (I.fast) {
    // 追い越された人（同じ職位で、在級年数が長い人）のやる気が下がる
    for (const q of ksKanbuList()) if (q.id !== p.id && q.rk === old && ksKanbuTenure(q) > I.ten) { q.mot = clamp(q.mot - 5, 0, 100); hurt++; }
    p.fast++;
    p.boostM = G.m + 12; // 抜擢のあと1年は、よく伸びる
  }
  p.rk++; p.rkM = G.m;
  p.mot = clamp(p.mot + (I.fast ? 18 : 12), 0, 100);
  p.log.push([G.m, `${KS_KANBU_RANK[p.rk].n}に昇格${I.fast ? '（抜擢）' : ''}${o.quiet ? '（自動人事）' : ''}`]);
  if (!o.quiet) ksNews(`人事：${p.name}を${KS_KANBU_RANK[p.rk].n}に${I.fast ? `抜擢しました（在級${fmtNum(I.ten, 1)}年）${hurt ? `。追い越された${hurt}人のやる気が少し下がりました` : ''}` : '昇格させました'}`, 'info');
  ksKanbuSync();
  return { ok: true, fast: I.fast, hurt };
}
/* 社外への出向（取引先・関係会社で経験を積ませる）。ポストは外れる */
function ksKanbuLoanOut(pid, years, o = {}) {
  const p = ksKanbuById(pid);
  if (!p) return { ok: false, why: 'その人が見つかりません' };
  if (p.loan) return { ok: false, why: 'すでに出向中です' };
  ksKanbuVacate(p, null, 0);
  p.loan = { to: 'out', m1: G.m + clamp(Math.round(years), 1, 3) * 12 };
  p.mot = clamp(p.mot + 4, 0, 100);
  p.log.push([G.m, `社外へ出向（${Math.round((p.loan.m1 - G.m) / 12)}年）${o.quiet ? '（自動人事）' : ''}`]);
  if (!o.quiet) ksNews(`人事：${p.name}を社外へ出向させました（${Math.round((p.loan.m1 - G.m) / 12)}年。取引先で経験を積みます）`, 'info');
  return { ok: true };
}
/* 出向から呼び戻す */
function ksKanbuRecall(pid) {
  const p = ksKanbuById(pid);
  if (!p || !p.loan) return { ok: false, why: '出向していません' };
  const early = G.m < p.loan.m1;
  if (p.post) ksKanbuVacate(p, '出向から戻る', early ? -4 : 3); else { p.loan = null; p.mot = clamp(p.mot + (early ? -4 : 3), 0, 100); p.log.push([G.m, '出向から戻る']); }
  return { ok: true };
}
/* 社内の組織の長と、グループ会社の社長の力を、相手の側に写す */
function ksKanbuSync() {
  if (!G.kanbu) return;
  let touched = false;
  for (const p of G.kanbu.list) {
    if (p.gone || !p.post) continue;
    if (p.post.t === 'org' && G.org) {
      const n = G.org.nodes.find(x => `org:${x.id}` === p.post.key);
      if (!n) { ksKanbuVacate(p, '部がなくなった', -4); continue; }
      const skill = Math.round(clamp(3.5 + (ksKanbuScore(p, 'org') / (0.82 + 0.36 * p.mot / 100) - 50) / 13, 1, 5.5) * 10) / 10;
      if (!n.head || n.head.pid !== p.id || n.head.skill !== skill || Math.round(n.head.mot) !== Math.round(p.mot)) { n.head = Object.assign({ style: 'solid', since: p.postM }, n.head && n.head.pid === p.id ? n.head : {}, { name: p.name, skill, mot: Math.round(p.mot), pid: p.id }); touched = true; }
    }
    if (p.post.t === 'sub') {
      const s = typeof ksSubById === 'function' ? ksSubById(p.post.key.slice(4), G) : null;
      if (!s || s.gone) { ksKanbuVacate(p, 'その会社がグループを離れた', 0); continue; }
      const sc = ksKanbuScore(p, 'sub');
      let f = 1 + 0.07 * clamp((sc - 50) / 35, -1, 1);
      // 立て直し：赤字の会社は、力のある人が長くいるほど持ち直す
      const ms = (s.st.months || []).slice(-6);
      const red = ms.length >= 3 && sum(ms, x => x.mg.ord) < 0;
      if (red || p.turn) { p.turn = true; f += Math.min(0.06, 0.006 * (G.m - p.postM)) * clamp((sc - 42) / 30, 0, 1); }
      s.st.kanbuF = Math.round(f * 1000) / 1000;
    }
  }
  if (touched && typeof ksDeptTouch === 'function') ksDeptTouch();
}
/* 毎月（月末を締めたあと。ksExtMonth から）：育つ・やる気・退職・定年・出向の終わり・4月の新しい課長 */
function ksKanbuMonth() {
  if (G.hist || G.isSub) return;
  const B = ksKanbuEnsure();
  if (!B) return;
  const posts = ksKanbuPosts();
  const byKey = new Map(posts.map(P => [P.key, P]));
  for (const p of B.list) {
    if (p.gone) continue;
    if (p.post && !byKey.has(p.post.key)) ksKanbuVacate(p, 'ポストがなくなった', -4);
    const P = p.post ? byKey.get(p.post.key) : null;
    const age = ksKanbuAge(p);
    // 育つ：背伸びのポスト・出向・抜擢の直後はよく伸びる。ポストで使う力ほど伸びる
    const stretch = (p.loan ? (p.loan.to === 'out' ? 1.4 : 1.6) : !P ? 0.5 : p.rk < P.need ? 1.5 : 1) * (p.boostM && G.m < p.boostM ? 1.25 : 1);
    const ageF = (age <= 40 ? 1.2 : age <= 50 ? 1 : age <= 55 ? 0.6 : 0.2) * (typeof ksCeoKanbuGrowF === 'function' ? ksCeoKanbuGrowF() : 1); // 社長の育成の力でも変わる
    const W = P ? KS_KANBU_W[P.t] : null;
    for (const k of Object.keys(KS_KANBU_AB)) {
      const w = p.loan && p.loan.to === 'out' ? 0.2 : W ? W[k] || 0 : 0.1;
      p.ab[k] = Math.min(96, p.ab[k] + 0.16 * p.pot * stretch * ageF * (0.5 + 2 * w) * (1 - p.ab[k] / 110));
    }
    // やる気：ポストと処遇で決まる水準へ、少しずつ寄る
    const due = p.rk < KS_KANBU_RANK.length - 1 && ksKanbuTenure(p) > KS_KANBU_RANK[p.rk + 1].min + 2 && ksKanbuAvg(p) >= 55;
    const target = 60 + (!P ? (p.loan ? 4 : -16) : p.rk < P.need ? 12 : p.rk > P.need ? -8 : 4) - (due ? 10 : 0) + (typeof ksCeoKanbuMotT === 'function' ? ksCeoKanbuMotT() : 0); // 社長の統率と人望でも変わる
    p.mot = clamp(p.mot + (target - p.mot) * 0.07 + (rand2() - 0.5) * 3, 0, 100);
    // 出向の終わり
    if (p.loan && G.m >= p.loan.m1) {
      const sub = p.post && p.post.t === 'sub';
      ksNews(`人事：${p.name}が${sub ? `${(ksKanbuPost(p.post.key) || {}).n || 'グループ会社'}の任期を終えて` : '社外への出向から'}戻ります。ひと回り大きくなりました。次のポストを決めましょう`, 'info');
      ksKanbuRecall(p.id);
      p.mot = clamp(p.mot + 6, 0, 100);
    }
    // 退職（やる気の低い優秀な人ほど、引き抜かれやすい）
    if (p.mot < 32 && ksKanbuAvg(p) >= 56 && chance2(0.045)) {
      ksNews(`${p.name}（${KS_KANBU_RANK[p.rk].n}）が退職しました。処遇に不満があったようです。同業の会社に移るとのことです`, 'bad');
      ksKanbuVacate(p, null, 0);
      p.gone = G.m; p.log.push([G.m, '退職']);
    }
  }
  // 4月：定年（60歳）と、新しい課長
  if (calMonth(G.m) === 3) {
    for (const p of B.list) if (!p.gone && ksKanbuAge(p, G.m + 1) >= 60) {
      ksNews(`${p.name}（${KS_KANBU_RANK[p.rk].n}）が定年で退職します。長いあいだの働きに感謝します`, 'info');
      ksKanbuVacate(p, null, 0);
      p.gone = G.m; p.log.push([G.m, '定年']);
    }
    const live = B.list.filter(p => !p.gone);
    // 足りない分（多くて3人）。足りていても、1年おきに1人は上がってくる
    const add = clamp(ksKanbuWant() - live.length, fyOf(G.m) % 2 ? 1 : 0, 3);
    const names = [];
    for (let i = 0; i < add; i++) { const p = ksKanbuMake(B, 0, () => rand2()); p.rkM = G.m + 1; p.log.push([G.m + 1, '課長に昇格']); B.list.push(p); names.push(p.name); }
    if (names.length) ksNews(`人事：4月1日付で、${names.join('・')}が課長に上がりました。幹部人事でポストを決められます`, 'info');
    B.list = B.list.filter(p => !p.gone || G.m - p.gone < 36); // 去った人の記録は3年残す
  }
  ksKanbuSync();
}
/* 整合性（テスト用）：同じポストに2人いない・力が範囲内 */
function ksKanbuCheck() {
  const out = [];
  if (!G.kanbu) return out;
  const seen = new Set();
  for (const p of ksKanbuList()) {
    if (p.post) { if (seen.has(p.post.key)) out.push(`ポストが重なっている ${p.post.key}`); seen.add(p.post.key); }
    for (const k of Object.keys(KS_KANBU_AB)) if (!(p.ab[k] >= 0 && p.ab[k] <= 100)) out.push(`力が範囲の外 ${p.name} ${k} ${p.ab[k]}`);
    if (!(p.mot >= 0 && p.mot <= 100)) out.push(`やる気が範囲の外 ${p.name}`);
  }
  return out;
}
