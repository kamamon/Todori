'use strict';
/* =========================================================
 *  32c_kaisha_kanbu_auto.js : 幹部の自動人事（会社経営モード。画面は 32b_kaisha_kanbu_ui.js）
 *   ・自動人事を入れると、毎月末に空席のポストを力の合う人で埋め、退職のおそれのある人に手を打つ（昇格・ポスト）
 *   ・4月1日と10月1日の定期人事では、さらに昇格・抜擢、力の差が大きいポストの入れ替え、社外への出向まで行う
 *   ・方針：バランス／実力主義／育成重視。「固定」にした人と、出向中の人は動かさない
 *   ・社内にふさわしい人がいない重いポストは、中途採用で埋めることもできる（入れたときだけ。人材紹介の手数料）
 *   ・案は乱数の並びを使わずに決まる（同じ名簿なら同じ人事）。中途採用の人の顔ぶれだけ、拡張の並び（rand2）
 * ========================================================= */

/* 方針。swap：入れ替えに要る出来の差、swapMo：ポストに就いてから入れ替えまでの月数、promoAvg：ふつうの昇格に要る力の平均、
   fast：抜擢する人、loanPot・loanAge：社外へ出向させる人の伸びしろと年齢、loanMax：1回の定期人事で出向させる人数 */
const KS_KB_AUTO_POL = {
  bal: {
    n: 'バランス', d: '空席を力の合う人で埋め、在級年数が来て力のある人を昇格させます。入れ替えは、力の差がはっきりしているときだけ。ポストのない若手は社外で経験を積ませます。',
    swap: 10, swapMo: 24, promoAvg: 52, swapMax: 3, fast: null, loanPot: 1.05, loanAge: 48, loanMax: 1,
  },
  perf: {
    n: '実力主義', d: '出来の高い人を重いポストへ。力の差が小さくても入れ替え、力の抜きん出た人は在級年数を待たずに抜擢します。目先の数字に強い一方、外された人と追い越された人のやる気は下がりやすくなります。',
    swap: 6, swapMo: 12, promoAvg: 56, swapMax: 5, fast: p => ksKanbuAvg(p) >= 64, loanMax: 0,
  },
  grow: {
    n: '育成重視', d: '伸びしろの大きい若手を、職位より一つ上の背伸びのポストに就け、空いた人は社外へ出向させて育てます。目先の出来は少し下がりますが、数年後の幹部が厚くなります。',
    swap: 12, swapMo: 24, promoAvg: 48, swapMax: 3, stretch: true, fast: p => p.pot >= 1.25 && ksKanbuAge(p) <= 47 && ksKanbuAvg(p) >= 52, loanPot: 0.9, loanAge: 50, loanMax: 2,
  },
};
/* 自動で行うこと（入れる・外すを選べる） */
const KS_KB_AUTO_OPT = [
  ['fill', '空席を埋める', '毎月末'],
  ['retain', '退職のおそれのある人に手を打つ', '毎月末。昇格か、ふさわしいポスト'],
  ['promo', '昇格・抜擢', '4月と10月の定期人事'],
  ['swap', '力の差が大きいポストの入れ替え', '4月と10月の定期人事'],
  ['loan', 'ポストのない人を社外へ出向させて育てる', '4月と10月の定期人事'],
  ['hire', '社内にふさわしい人がいない重いポストは中途採用で埋める', '人材紹介の手数料がかかる'],
];
/* ポストの重さの順（重いポストから埋める） */
const KS_KB_ORD = { unit: 0, org: 1, sub: 2, nbd: 3, sec: 4 };
/* 中途採用の手数料（職位ごと。年収の3割ほど） */
const KS_KB_HIRE_FEE = [150e4, 220e4, 300e4, 420e4, 600e4];

function ksKbAuto() {
  const B = G && G.kanbu;
  if (!B) return null;
  return B.auto || (B.auto = { on: false, pol: 'bal', fill: true, retain: true, promo: true, swap: true, loan: true, hire: false, log: [] });
}
function ksKbAutoOn() { const A = G && G.kanbu && G.kanbu.auto; return !!(A && A.on); }
/* その人をそのポストに就けたときの見込み（方針で重みが変わる）。rk：計画の上の職位 */
function ksKbAutoFit(p, P, rk, POL) {
  let s = ksKanbuScore(p, P.t);
  if (rk < P.need) s += POL.stretch ? 4 : -3;
  if (rk > P.need + 1) s -= 4 * (rk - P.need - 1); // 職位の高すぎる人を軽いポストに置かない
  if (POL.stretch) s += (p.pot - 1) * 12 + (ksKanbuAge(p) <= 42 ? 3 : 0);
  return s;
}
/* 動かさない人：固定にした人・出向中の人 */
function ksKbAutoFixed(p) { return !!p.lock || !!(p.loan && (p.loan.to === 'out' || G.m < p.loan.m1)); }
/* 退職のおそれ */
function ksKbAtRisk(p) { return p.mot < 40 && ksKanbuAvg(p) >= 56; }

/* 案をつくる（まだ動かさない）。full：定期人事（昇格・入れ替え・出向も）
   → { acts: [{ k: 'promo'|'assign'|'loan'|'hire', pid, key, why, fast, prev }], vac: [埋められない空席のポスト] } */
function ksKbAutoPlan(full) {
  const A = ksKbAuto();
  if (!A) return { acts: [], vac: [] };
  const POL = KS_KB_AUTO_POL[A.pol] || KS_KB_AUTO_POL.bal;
  const list = ksKanbuList();
  const posts = ksKanbuPosts().slice().sort((a, b) => KS_KB_ORD[a.t] - KS_KB_ORD[b.t] || b.need - a.need);
  const postBy = new Map(posts.map(P => [P.key, P]));
  const rk = new Map(list.map(p => [p.id, p.rk]));
  const at = new Map(list.map(p => [p.id, p.post && postBy.has(p.post.key) ? p.post.key : null]));
  const holder = new Map();
  for (const p of list) if (at.get(p.id)) holder.set(at.get(p.id), p.id);
  const byId = new Map(list.map(p => [p.id, p]));
  const moved = new Set();
  const acts = [];
  const free = p => !ksKbAutoFixed(p) && !moved.has(p.id) && !p.loan;
  const elig = (p, P) => rk.get(p.id) >= P.need - 1 && !(P.t === 'sec' && rk.get(p.id) > 2);
  const lighter = (p, P) => { const k = at.get(p.id); return !!k && KS_KB_ORD[postBy.get(k).t] > KS_KB_ORD[P.t]; };
  const risk = new Set(A.retain ? list.filter(p => !p.lock && ksKbAtRisk(p)).map(p => p.id) : []);
  const assign = (p, P, why) => {
    const prev = holder.get(P.key) || null;
    if (prev) at.set(prev, null);
    const old = at.get(p.id);
    if (old) holder.delete(old);
    at.set(p.id, P.key); holder.set(P.key, p.id); moved.add(p.id);
    acts.push({ k: 'assign', pid: p.id, key: P.key, why, prev });
  };
  const promoted = new Set();
  const promote = (p, fast, why) => { acts.push({ k: 'promo', pid: p.id, fast: !!fast, why }); rk.set(p.id, p.rk + 1); promoted.add(p.id); };

  // 1. 昇格・抜擢（定期人事）：力の高い順に。ふつうの昇格は名簿の6分の1まで、抜擢は1人まで
  if (full && A.promo) {
    let nReg = 0, nFast = 0;
    const maxReg = Math.max(2, Math.ceil(list.length / 6));
    const cands = list.filter(p => !p.lock).map(p => ({ p, I: ksKanbuPromoInfo(p) })).filter(x => x.I.can).sort((a, b) => ksKanbuAvg(b.p) - ksKanbuAvg(a.p) || b.p.pot - a.p.pot);
    for (const { p, I } of cands) {
      if (!I.fast) { if (nReg < maxReg && ksKanbuAvg(p) >= POL.promoAvg) { nReg++; promote(p, false, '在級年数が来た'); } }
      else if (POL.fast && nFast < 1 && POL.fast(p)) { nFast++; promote(p, true, POL.stretch ? '伸びしろが大きい' : '力が抜きん出ている'); }
    }
  }
  // 2. 退職のおそれ（毎月）：昇格できる人は昇格させて引き留める
  for (const id of risk) {
    const p = byId.get(id);
    if (acts.some(a => a.k === 'promo' && a.pid === id)) continue;
    const I = ksKanbuPromoInfo(p);
    if (I.can && (!I.fast || ksKanbuAvg(p) >= 60)) promote(p, I.fast, 'やる気が下がっていたので引き留め');
  }
  // 3. 入れ替え（定期人事）：在任が長く、ずっと出来の良い人がいるポスト
  if (full && A.swap) {
    let n = 0;
    for (const P of posts) {
      if (n >= POL.swapMax) break;
      const hid = holder.get(P.key);
      if (!hid) continue;
      const h = byId.get(hid);
      if (ksKbAutoFixed(h) || moved.has(h.id) || G.m - h.postM < POL.swapMo) continue;
      const hs = ksKbAutoFit(h, P, rk.get(h.id), POL);
      let best = null, bs = -Infinity;
      for (const c of list) {
        if (c.id === h.id || !free(c) || !elig(c, P)) continue;
        if (at.get(c.id) && !lighter(c, P)) continue; // 空いている人か、軽いポストの人だけ
        const s = ksKbAutoFit(c, P, rk.get(c.id), POL);
        if (s > bs) { bs = s; best = c; }
      }
      if (best && bs >= hs + POL.swap) { assign(best, P, `入れ替え（出来の見込み ${Math.round(hs)} → ${Math.round(bs)}）`); n++; }
    }
  }
  // 4. 空席を埋める（毎月）：重いポストから。空いている人 → いなければ軽いポストの人を上げる（そのポストは後で埋める）
  const vac = [];
  if (A.fill) {
    for (const P of posts) {
      if (holder.get(P.key)) continue;
      const pick = pool => {
        let best = null, bs = -Infinity;
        for (const c of pool) { const s = ksKbAutoFit(c, P, rk.get(c.id), POL) + (risk.has(c.id) ? 6 : 0); if (s > bs) { bs = s; best = c; } }
        return best;
      };
      // 退職のおそれのある人で、職位より軽いポストにいる人は、ふさわしい重さの空席へ
      const under = c => risk.has(c.id) && at.get(c.id) && postBy.get(at.get(c.id)).need < rk.get(c.id) && P.need >= rk.get(c.id);
      let best = pick(list.filter(c => free(c) && elig(c, P) && (!at.get(c.id) || under(c))));
      if (!best && P.t !== 'sec') best = pick(list.filter(c => free(c) && elig(c, P) && lighter(c, P)));
      if (best) assign(best, P, at.get(best.id) ? '空席の補充（軽いポストから）' : '空席の補充');
      else vac.push(P);
    }
  }
  // 5. 中途採用（入れたときだけ）：部長クラス以上の空席を、2件まで
  if (A.hire) for (const P of vac.filter(x => x.need >= 2).slice(0, 2)) acts.push({ k: 'hire', key: P.key, rk: P.need, why: '社内にふさわしい人がいない' });
  // 6. 社外への出向（定期人事）：ポストのない、伸びしろの大きい人
  if (full && A.loan && POL.loanMax) {
    const left = list.filter(p => free(p) && !promoted.has(p.id) && !at.get(p.id) && p.pot >= POL.loanPot && ksKanbuAge(p) <= POL.loanAge).sort((a, b) => b.pot - a.pot || b.bm - a.bm).slice(0, POL.loanMax);
    for (const p of left) { acts.push({ k: 'loan', pid: p.id, why: '経験を積ませて育てる' }); moved.add(p.id); }
  }
  return { acts, vac: vac.filter(P => !acts.some(a => a.k === 'hire' && a.key === P.key)) };
}
/* 案の1行（画面と知らせ用） */
function ksKbAutoLine(a) {
  const p = a.pid ? ksKanbuById(a.pid) : null;
  const P = a.key ? ksKanbuPost(a.key) : null;
  if (a.k === 'promo' && p) return `${p.name}を${KS_KANBU_RANK[Math.min(p.rk + 1, KS_KANBU_RANK.length - 1)].n}に${a.fast ? '抜擢' : '昇格'}（${a.why}）`;
  if (a.k === 'assign' && p && P) { const prev = a.prev ? ksKanbuById(a.prev) : null; return `${p.name}を${P.n}に（${a.why}${prev ? `。${prev.name}は外れる` : ''}）`; }
  if (a.k === 'loan' && p) return `${p.name}を社外へ出向（2年。${a.why}）`;
  if (a.k === 'hire' && P) return `${P.n}に、${KS_KANBU_RANK[a.rk].n}クラスを中途採用（${a.why}。手数料 約${fmtYen(KS_KB_HIRE_FEE[a.rk] * ksPrice())}）`;
  return '';
}
/* 中途採用：外から幹部を一人迎えて、ポストに就ける */
function ksKbAutoHire(key, rk) {
  const B = G.kanbu, P = ksKanbuPost(key);
  if (!B || !P || ksKanbuHolder(key)) return null;
  const fee = Math.round(KS_KB_HIRE_FEE[rk] * ksPrice());
  if (ksB('cash') < fee * 3) return null; // 手元の資金が薄いときは見送る
  const p = ksKanbuMake(B, rk, () => rand2());
  p.rkM = G.m; p.mot = Math.max(p.mot, 66); p.hired = G.m;
  p.log.push([G.m, `中途採用で入社（${KS_KANBU_RANK[rk].n}）`]);
  B.list.push(p);
  ksPost('kbHire', [['recruit', fee, 0], ['cash', 0, fee]], { u: 'HQ', cf: 'exp', desc: `幹部の中途採用（${p.name}・人材紹介の手数料）` });
  ksKanbuAssign(p.id, key, 2, { quiet: true });
  return { p, fee };
}
/* 案のとおりに動かす。label：いつの人事か（「4月1日付」など） → { n, lines, vac } */
function ksKbAutoRun(full, label) {
  const A = ksKbAuto();
  if (!A) return { n: 0, lines: [], vac: [] };
  const plan = ksKbAutoPlan(full);
  const lines = [];
  const cnt = { promo: 0, assign: 0, loan: 0, hire: 0 };
  for (const a of plan.acts) {
    const line = ksKbAutoLine(a);
    let ok = false;
    if (a.k === 'promo') ok = ksKanbuPromote(a.pid, { quiet: true }).ok;
    else if (a.k === 'assign') ok = ksKanbuAssign(a.pid, a.key, 2, { quiet: true }).ok;
    else if (a.k === 'loan') ok = ksKanbuLoanOut(a.pid, 2, { quiet: true }).ok;
    else if (a.k === 'hire') { const h = ksKbAutoHire(a.key, a.rk); ok = !!h; if (h) { lines.push(`${h.p.name}（${KS_KANBU_RANK[a.rk].n}）を中途採用し、${(ksKanbuPost(a.key) || {}).n || 'ポスト'}に（手数料 ${fmtYen(h.fee)}）`); cnt.hire++; } continue; }
    if (ok) { lines.push(line); cnt[a.k]++; }
  }
  const vac = plan.vac.filter(P => !ksKanbuHolder(P.key)).map(P => P.n);
  if (lines.length || full) {
    A.log.unshift({ m: G.m, full: !!full, label, lines, vac });
    if (A.log.length > 12) A.log.length = 12;
  }
  if (lines.length) {
    const parts = [cnt.promo && `昇格${cnt.promo}人`, cnt.assign && `異動${cnt.assign}人`, cnt.loan && `出向${cnt.loan}人`, cnt.hire && `中途採用${cnt.hire}人`].filter(Boolean).join('・');
    ksNews(`人事（自動・${label}）：${parts}。${lines.slice(0, 2).join('。')}${lines.length > 2 ? ` ほか${lines.length - 2}件` : ''}。くわしくは幹部人事の「自動人事」で見られます`, 'info');
  }
  return { n: lines.length, lines, vac };
}
/* 毎月（月末。ksExtMonth から。ksKanbuMonth のあと）：空席の補充と引き留め。3月末と9月末は定期人事 */
function ksKanbuAutoMonth() {
  if (G.hist || G.isSub || !G.kanbu || !ksKbAutoOn()) return;
  const mo = calMonth(G.m);
  const full = mo === 3 || mo === 9;
  ksKbAutoRun(full, full ? `${mo === 3 ? 4 : 10}月1日付` : `${mo}月末`);
}
/* 固定（自動人事で動かさない）を切り替える */
function ksKanbuLock(pid, on) {
  const p = ksKanbuById(pid);
  if (!p) return { ok: false, why: 'その人が見つかりません' };
  p.lock = on === undefined ? !p.lock : !!on;
  if (!p.lock) delete p.lock;
  return { ok: true, lock: !!p.lock };
}
