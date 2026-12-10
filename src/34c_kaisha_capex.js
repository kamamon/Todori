'use strict';
/* =========================================================
 *  34c_kaisha_capex.js : 設備投資計画（会社経営モード。取締役会の議案 'capex'。画面は 34b_kaisha_board_ui.js と 32b）
 *   ・事業の責任者（事業部長・部長などの幹部）が、自分の事業の設備投資の計画を立てて、取締役会に上げる
 *     店の事業は新しい店、設備で能力が決まる事業（工場・施設・サブスク・運輸）は設備の増設、ほかの事業は仕組みの刷新（ソフトウェア）
 *   ・計画の出来（見込みに対する本当の出来）と隠れた難点は、立てた人の力（企画・営業・実務・統率）で変わる
 *     難点：需要の見込みが甘い（増やした能力が埋まらない）／工事の段取りに無理がある（完成が遅れる）
 *   ・承認すると、設備は固定資産（工事のあいだは建設仮勘定）になり、完成すると能力が増える。新しい能力を埋める営業の効き目は、需要への掛け算（ksDealAdj）
 *   ・社長が幹部に計画を立てさせることもできる（翌月の取締役会に上がる）。数か月に一度、稼働の高い事業から、ひとりでに上がってくる
 *  乱数は拡張の並び（rand2）
 * ========================================================= */

KS_DEAL.capex = { n: '設備投資計画', eng: [], /* ふつうの議案の抽選には入れない */ acct: null, by: 'genba', payN: '設備の取得（固定資産になり、何年かで償却）' };
KS_DEAL_TRAP.capex = ['需要の見込みが甘い', '増やした能力が埋まらず、効果が見込みの半分以下にとどまるおそれ'];
const KS_CAPEX_TRAP = {
  demand: ['需要の見込みが甘い', '増やした能力が埋まらず、効果が見込みの半分以下にとどまるおそれ'],
  delay: ['工事の段取りに無理がある', '完成が5か月ほど遅れ、そのあいだ能力が増えないおそれ'],
};
const KS_CAPEX_EQ = ['mfg', 'cap', 'subs', 'trans'];

/* 稼働の高さ（0〜1.2）。店の事業は客足、ほかは能力に対する使われ方 */
function ksCapexUtil(u) {
  const k = ksUKpi(u), eng = ksS(u).eng;
  if (eng === 'shop' || eng === 'rest') { try { return clamp(KS_ENGINE[eng].traffic(u) * 0.8, 0, 1.2); } catch (e) { return 0.8; } }
  if (eng === 'trade') return typeof k.capF === 'number' ? (k.capF < 0.97 ? 1 : 0.75) : 0.75;
  const v = k.util ?? k.occ ?? k.lf;
  return typeof v === 'number' && isFinite(v) ? clamp(v, 0, 1.2) : 0.75;
}
function ksCapexHead(u) { return typeof ksKanbuHolder === 'function' && G.kanbu ? ksKanbuHolder(`unit:${u.id}`) : null; }
/* その事業で、取締役会にかかっているか、工事中の設備投資があるか */
function ksCapexBusy(uid) { return !!ksCapexItemOf(uid) || !!(G.board && G.board.deals.some(d => d.kind === 'capex' && d.uid === uid && d.st === 'run' && G.m < d.m0)); }
function ksCapexItemOf(uid) { return G.board ? G.board.items.find(x => x.kind === 'capex' && x.uid === uid && x.status === 'open') || null : null; }
/* 計画の中身をつくる。p：立てる幹部（null なら事業の担当）。o.q：出来の上乗せ */
function ksCapexDraft(u, p, o = {}) {
  const S = ksS(u), eng = S.eng;
  const A = Math.max(ksUnitSales12(u), 1e7);
  const util = ksCapexUtil(u);
  let plan = null;
  if (eng === 'shop' || eng === 'rest') {
    const n = ksStoresN(eng === 'shop' ? u.op.stores.filter(s => !s.closed) : u.op.shops.filter(s => !s.closed));
    const pl = KS_ENGINE[eng].plan(u, 1);
    plan = { mode: 'store', title: pl.title, items: pl.items, deposit: pl.deposit || 0, s: pl.arg.s, lead: 3, capUp: 1 / Math.max(1, n), what: '新しい店を出す' };
  } else if (KS_CAPEX_EQ.includes(eng) && S.eq && S.eq.length) {
    const pct = util >= 0.92 ? pick2([0.25, 0.35]) : util >= 0.8 ? pick2([0.15, 0.25]) : pick2([0.1, 0.15]);
    const mult = pct * (u.sc || 1);
    const items = ksEqItems(u, S.eq, { mult, priceF: ksPrice(), numbered: true, start: ksEqN(ksUA(u).filter(a => a.eq === S.eq[0].k)) });
    const cost = sum(items, x => x.cost);
    if (items.length && cost > 0) {
      const lead = cost >= 30e8 ? 12 : cost >= 5e8 ? 8 : cost >= 1e8 ? 5 : 3;
      plan = { mode: 'eq', title: `設備の増設（${items[0].n.replace(/ \d+(〜\d+)?号$/, '')}ほか）`, items, deposit: 0, mult, lead, capUp: pct, what: `設備を${Math.round(pct * 100)}%ほど増やす` };
    }
  }
  if (!plan) {
    const cost = niceAmount(A * uni2(0.035, 0.07));
    plan = { mode: 'sys', title: '業務の仕組みの刷新（システムと設備）', items: [{ n: `${ksUName(u)}の業務システム`, acct: 'sw', cost, life: 5, part: 'C', u: u.id }], deposit: 0, lead: 0, capUp: 0, what: '仕組みを新しくして、受けられる仕事を増やす' };
  }
  const amt = sum(plan.items, x => x.cost) + (plan.deposit || 0);
  // 出来と難点：立てた人の力で変わる
  const sc = p && typeof ksKanbuScore === 'function' ? ksKanbuScore(p, 'deal') : 48;
  const q = clamp(0.8 + (sc - 50) / 90 + uni2(-0.15, 0.15) + (o.q || 0), 0.35, 1.4);
  const trap = chance2(clamp(0.32 - (sc - 50) / 150 - (o.q || 0), 0.06, 0.45));
  const trapK = trap ? (util < 0.82 && plan.mode !== 'sys' ? 'demand' : plan.mode === 'sys' ? 'demand' : 'delay') : null;
  // 新しい能力を埋める営業の効き目（需要への掛け算）。仕組みの刷新は、これが本体
  const f = plan.mode === 'sys' ? uni2(0.04, 0.08) : uni2(0.02, 0.05) * (util >= 0.85 ? 1 : 0.6);
  const dur = plan.mode === 'sys' ? 60 : 36;
  const ramp = plan.mode === 'sys' ? 6 : 6;
  // 見込み：増える売上（5年）と利益、回収の月数
  const fill = plan.mode === 'sys' ? 0 : clamp((util - 0.65) / 0.3, 0.2, 1);
  const extra = A * plan.capUp * fill * 5 + A * f * dur / 12;
  const c = KS_DEAL_C[eng] || 0.13;
  const gp = extra * c * 1.6; // 設備で増えた売上は、固定費が増えないぶん利益が残りやすい（償却は別）
  return Object.assign(plan, { amt, q, trap, trapK, f, dur, ramp, util: Math.round(util * 100), est: { extra: Math.round(extra), gp: Math.round(gp), pay: gp > 0 ? Math.min(99, Math.round(amt / (gp / 60))) : 99, util: Math.round(util * 100), build: eng === 'build' } });
}
/* 議案として取締役会に上げる */
function ksCapexPropose(u, p, o = {}) {
  if (ksCapexBusy(u.id)) return null;
  const B = ksBoardBook();
  const d = ksCapexDraft(u, p, o);
  const it = {
    id: 'B' + (++B.seq), kind: 'capex', m: G.m, due: G.m + 2, status: 'open', asked: [], back: 0, uid: u.id, by: 'genba',
    t: `${ksUName(u)}：設備投資計画（${d.title}）`, f: d.f, dur: d.dur, ramp: d.ramp, amt: d.amt, q: d.q, trap: d.trap, trapK: d.trapK, who: p ? p.name : '', pid: p ? p.id : null,
    plan: { mode: d.mode, title: d.title, items: d.items, deposit: d.deposit, s: d.s || null, lead: d.lead, capUp: d.capUp, mult: d.mult || 0, what: d.what },
    est: d.est,
  };
  B.items.push(it);
  B.capexM = G.m;
  if (p) p.log.push([G.m, `設備投資計画を立てる（${ksUName(u)}）`]);
  return it;
}
/* 社長が幹部に計画を立てさせる（翌月の取締役会に上がる） */
function ksCapexOrder(pid) {
  const p = typeof ksKanbuById === 'function' ? ksKanbuById(pid) : null;
  if (!p || !p.post || !String(p.post.key).startsWith('unit:')) return { ok: false, why: '事業の責任者（事業部長など）だけが、設備投資の計画を立てられます' };
  const uid = p.post.key.slice(5), u = ksUnit(uid);
  if (!u || u.closedM) return { ok: false, why: '事業がありません' };
  const B = ksBoardBook();
  B.capexOrd = B.capexOrd || [];
  if (ksCapexBusy(uid) || B.capexOrd.some(x => x.uid === uid)) return { ok: false, why: 'この事業の計画は、もう取締役会にかかっているか、工事中です' };
  B.capexOrd.push({ pid, uid, m: G.m });
  p.mot = clamp(p.mot + 3, 5, 95);
  return { ok: true };
}
/* 承認：設備を買い、店を出し、営業の効き目を案件にする。返り値：{ ok, amt } */
function ksCapexExec(it, half, lead) {
  const u = ksUnit(it.uid);
  if (!u || u.closedM) return { ok: false, why: '事業がありません' };
  const Pl = it.plan;
  let items = Pl.items.map(x => Object.assign({}, x));
  if (half && Pl.mode === 'eq') items = ksEqItems(u, ksS(u).eq, { mult: Pl.mult / 2, priceF: ksPrice(), numbered: true, start: ksEqN(ksUA(u).filter(a => a.eq === ksS(u).eq[0].k)) });
  const delay = it.trap && it.trapK === 'delay' ? 5 : 0;
  const open = G.m + (Pl.lead || 0) + delay;
  const amt = sum(items, x => x.cost) + (Pl.deposit || 0);
  if (ksB('cash') < amt) return { ok: false, why: `現預金が足りません（要る額 ${fmtYen(amt)}）。借入を先にするか、差し戻してください` };
  if (Pl.mode === 'store') {
    const s = Object.assign({}, Pl.s, { openM: open, renovM: open });
    if ('eqM' in s) s.eqM = open;
    if ('kitM' in s) s.kitM = open;
    items.forEach((x, i) => ksBuyAsset(Object.assign({}, x, { openM: open }, i === 0 && Pl.deposit ? { deposit: Pl.deposit } : {})));
    (ksS(u).eng === 'shop' ? u.op.stores : u.op.shops).push(s);
  } else {
    for (const x of items) ksBuyAsset(Object.assign({}, x, Pl.lead + delay > 0 ? { openM: open } : {}));
  }
  const B = ksBoardBook();
  let q = it.q;
  const p = lead && typeof ksKanbuById === 'function' ? ksKanbuById(lead) : it.pid && typeof ksKanbuById === 'function' ? ksKanbuById(it.pid) : null;
  if (p) { q += 0.1 * clamp((ksKanbuScore(p, 'deal') - 50) / 35, -1, 1); p.boostM = Math.max(p.boostM || 0, G.m + 9); p.log.push([G.m, `設備投資の責任者（${it.t}）`]); }
  B.deals.push({ id: it.id, kind: 'capex', uid: it.uid, t: it.t, m0: open, dur: it.dur, ramp: it.ramp, f: it.f * (half ? 0.55 : 1), q: clamp(q, 0.2, 1.6), trap: it.trap, trapK: it.trapK, delayM: delay ? open - delay : null, lead: p ? p.id : null, amt, st: 'run', told: false, mode: Pl.mode });
  const by = it.pid && typeof ksKanbuById === 'function' ? ksKanbuById(it.pid) : null;
  if (by) by.mot = clamp(by.mot + (half ? 3 : 7), 5, 95);
  return { ok: true, amt };
}
/* 承認しなかった・期限切れ：立てた人のやる気が下がる */
function ksCapexDenied(it, why) {
  const by = it.pid && typeof ksKanbuById === 'function' ? ksKanbuById(it.pid) : null;
  if (by) { by.mot = clamp(by.mot - (why === 'back' ? 2 : 6), 5, 95); by.log.push([G.m, `設備投資計画が${why === 'back' ? '差し戻された' : why === 'lapse' ? '取り下げになった' : '否決された'}`]); }
}
/* 稼働の高い事業を選ぶ（責任者がいて、まだ計画のないもの） */
function ksCapexCand() {
  const us = ksActiveUnits().filter(u => ksCapexHead(u) && !ksCapexBusy(u.id) && ksUnitSales12(u) > 0);
  return us.map(u => ({ u, p: ksCapexHead(u), util: ksCapexUtil(u) })).sort((a, b) => b.util - a.util);
}
/* 毎月：頼んだ計画を上げる・ひとりでに上がる計画・案件の難点 */
function ksCapexMonth() {
  if (G.hist || G.isSub) return;
  const B = ksBoardBook();
  // 頼んだ計画（翌月）
  for (const o of (B.capexOrd || []).slice()) {
    if (G.m < o.m) continue; // 頼んだ月の月末に立てて、翌月の取締役会に上がる
    B.capexOrd = B.capexOrd.filter(x => x !== o);
    const u = ksUnit(o.uid), p = typeof ksKanbuById === 'function' ? ksKanbuById(o.pid) : null;
    if (!u || u.closedM || !p) continue;
    const it = ksCapexPropose(u, p, { q: 0.03 });
    if (it) ksNews(`取締役会：${p.name}さんが「${it.t}」の議案を上げました（${fmtYen(it.amt)}）。${ymLabel(it.due)}までに決裁します`, 'info');
  }
  // ひとりでに上がる計画（稼働の高い事業から。数か月に一度）
  if (ksBoardOpen().length < 3 && G.m - (B.capexM ?? -99) >= 8 && chance2(0.15)) {
    const c = ksCapexCand().find(x => x.util >= 0.8);
    if (c) { const it = ksCapexPropose(c.u, c.p); if (it) ksNews(`取締役会：${c.p.name}さんから「${it.t}」の議案が上がりました（${fmtYen(it.amt)}）`, 'info'); }
  }
  // 進行中の設備投資：完成・難点
  for (const d of B.deals) {
    if (d.kind !== 'capex' || d.st !== 'run') continue;
    if (d.delayM !== null && d.delayM !== undefined && !d.trapDone && G.m >= d.delayM) {
      d.trapDone = true;
      B.trust = clamp(B.trust - 3, 0, 100);
      ksNews(`「${d.t}」は工事の段取りが遅れ、完成が${ymLabel(d.m0)}にずれ込みました`, 'bad');
    }
    if (d.trap && d.trapK === 'demand' && !d.trapDone && G.m >= d.m0 + 2) {
      d.trapDone = true; d.q *= 0.45;
      ksNews(`「${d.t}」：増やした能力が思うように埋まりません。需要の見込みが甘かったようです`, 'bad');
    }
    if (!d.opened && G.m >= d.m0) { d.opened = true; ksNews(`「${d.t}」が完成し、動き始めました`, 'good'); }
  }
}
if (typeof ksBoardMonth === 'function') {
  const ksBoardMonthCx0 = ksBoardMonth;
  ksBoardMonth = function () {
    const open = G.board ? G.board.items.filter(x => x.kind === 'capex' && x.status === 'open') : [];
    ksBoardMonthCx0();
    for (const it of open) if (it.status === 'lapse') ksCapexDenied(it, 'lapse');
    ksCapexMonth();
  };
}
if (typeof ksBoardDecide === 'function') {
  const ksBoardDecideCx0 = ksBoardDecide;
  ksBoardDecide = function (id, dec, lead) {
    const it = ksBoardItem(id);
    const r = ksBoardDecideCx0(id, dec, lead);
    if (r && r.ok && it && it.kind === 'capex' && (dec === 'no' || dec === 'back')) ksCapexDenied(it, dec);
    return r;
  };
}
if (typeof ksBoardAsk === 'function') {
  const ksBoardAskCx0 = ksBoardAsk;
  ksBoardAsk = function (id, q) {
    const it = ksBoardItem(id);
    if (it && it.kind === 'capex') KS_DEAL_TRAP.capex = KS_CAPEX_TRAP[it.trapK || 'demand'];
    return ksBoardAskCx0(id, q);
  };
}
/* 議案の説明（34b の画面から） */
function ksCapexExplain(it) {
  const Pl = it.plan, e = it.est || {};
  const u = ksUnit(it.uid);
  const util = e.util >= 88 ? `いまの稼働は<b>${e.util}%</b>。このままでは、注文を取りこぼします。` : e.util >= 75 ? `いまの稼働は${e.util}%。先を見て、手を打っておきたいと考えます。` : `いまの稼働は${e.util}%ですが、これから伸ばしていきたいと考えます。`;
  const what = Pl.mode === 'store' ? `${esc(u ? ksUName(u) : '')}で<b>${esc(Pl.title)}</b>計画です（${Pl.lead}か月で開店）。` : Pl.mode === 'eq' ? `${esc(u ? ksUName(u) : '')}の${esc(Pl.what)}計画です（完成まで${Pl.lead}か月。能力は約<b>${Math.round(Pl.capUp * 100)}%</b>増えます）。人の手当て（採用）も合わせて進めます。` : `${esc(u ? ksUName(u) : '')}の業務の仕組みを新しくして、受けられる仕事を増やします（需要 +${fmtNum(it.f * 100, 0)}%、5年）。`;
  return `${it.back ? '（練り直した案です）' : ''}${util}${what}設備に<b>${fmtYen(it.amt)}</b>かかり、${term('固定資産', 'fa')}になって何年かで償却します。見込みどおりなら、5年で売上が${fmtYen(e.extra)}ほど増え、回収の目安は${e.pay >= 99 ? '―' : `${e.pay}か月`}です。`;
}
