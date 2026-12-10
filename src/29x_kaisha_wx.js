'use strict';
/* =========================================================
 *  29x_kaisha_wx.js : 季節の出来事（会社経営モード）
 *   ・年ごとに、桜の早い・遅い、長梅雨・空梅雨、猛暑・冷夏、暖冬・厳冬が決まる（会社の乱数の種と年から。乱数の並びは使わない。
 *     グループの会社は、親会社の景気（G.eco）と同じ種を使うので、同じ天気になる）
 *   ・事業の季節の型（夏に売れる・冬に売れる・行楽・農業・太陽光…）ごとに、その月の需要に掛ける（猛暑で飲み物が売れる、花見でにぎわう など）
 *   ・見通しは前の月のニュースで知らせる。3Dマップの景色（雪・雨・桜・夏の日ざし）にも出す（29s_kaisha_3d.js の ks3dEnv）
 *  需要への掛け算 ksDemandAdj は、月次の営業（21_kaisha_core.js）と見込み（24_kaisha_ops.js）から呼ぶ
 * ========================================================= */

/* 出来事の名前・見通しの言い方・時期 */
const KS_WX_EV = {
  sakura: { early: ['桜が早い', '今年の桜は早く、3月に満開になりそうです', '3〜4月'], late: ['桜が遅い', '今年の桜は遅く、4月に入ってから満開になりそうです', '3〜4月'] },
  tsuyu: { long: ['長梅雨', '今年の梅雨は長く、雨の日が多くなりそうです', '6〜7月'], short: ['空梅雨', '今年の梅雨は雨が少なそうです', '6〜7月'] },
  summer: { hot: ['猛暑', '今年の夏は猛暑になりそうです', '7〜9月'], cool: ['冷夏', '今年の夏は気温の低い冷夏になりそうです', '7〜9月'] },
  winter: { warm: ['暖冬', 'この冬は暖かく、雪が少なそうです', '12〜2月'], cold: ['厳冬', 'この冬は寒さが厳しく、雪が多そうです', '12〜2月'] },
};
/* 季節の型ごとの、出来事のはね返り（いちばん強い月の、需要の増減の割合）。hot・cool 夏、rain 長梅雨（空梅雨は逆向きに半分）、cold・warm 冬、hanami 花見 */
const KS_WX_PROF = {
  summer: { hot: 0.10, cool: -0.08, rain: -0.04 },
  beach: { hot: 0.12, cool: -0.12, rain: -0.10 },
  winter: { cold: 0.08, warm: -0.08 },
  ski: { cold: 0.12, warm: -0.20 },
  power: { hot: 0.06, cool: -0.04, cold: 0.05, warm: -0.05 },
  cold: { hot: 0.05, cool: -0.03 },
  tourism: { rain: -0.06, hanami: 0.05 },
  travel: { rain: -0.05, hanami: 0.04 },
  leisure: { rain: -0.06, hanami: 0.04 },
  hotel: { rain: -0.03, hanami: 0.03 },
  food: { hot: 0.02, rain: -0.01, cold: 0.01 },
  retail: { rain: -0.02, hot: 0.01, cold: 0.01 },
  fashion: { hot: 0.04, cool: -0.04, cold: 0.05, warm: -0.06, rain: -0.03 },
  rice: { hot: -0.04, cool: -0.08, rain: -0.03 },
  veg: { hot: -0.04, cool: -0.03, rain: -0.04 },
  fruit: { hot: -0.03, cool: -0.04, rain: -0.05 },
  solar: { rain: -0.10, hot: 0.05, cool: -0.04 },
  con: { rain: -0.05, cold: -0.03 },
  rest: { hanami: 0.03, rain: -0.03, hot: 0.01, cold: 0.01 },
};
/* その年の出来事（暦の年。winter はその年の12月〜翌2月） */
function ksWxYear(y) {
  if (!G) return {};
  if (G.eco && G.eco.wxSeed === undefined && !G.isSub) G.eco.wxSeed = G.seed | 0;
  const seed = G.eco && G.eco.wxSeed !== undefined ? G.eco.wxSeed : G.seed | 0;
  const h = k => ksRvHash(`wx|${seed}|${y}|${k}`);
  const a = h('sakura'), b = h('tsuyu'), c = h('summer'), d = h('winter');
  return {
    sakura: a < 0.3 ? 'early' : a > 0.8 ? 'late' : '',
    tsuyu: b < 0.25 ? 'long' : b > 0.85 ? 'short' : '',
    summer: c < 0.35 ? 'hot' : c > 0.85 ? 'cool' : '',
    winter: d < 0.3 ? 'warm' : d > 0.8 ? 'cold' : '',
  };
}
/* 月 m にかかわる出来事 [{ s 季節, v 出来事, n 名前, wt その月の強さ, y 年 }] */
function ksWxAt(m) {
  const mo = calMonth(m), y = ymOf(m).y, out = [];
  const add = (s, Y, wt) => { const v = ksWxYear(Y)[s]; if (v) out.push({ s, v, y: Y, wt, n: KS_WX_EV[s][v][0] }); };
  if (mo === 3 || mo === 4) add('sakura', y, 1);
  if (mo === 6) add('tsuyu', y, 0.8);
  if (mo === 7) { add('tsuyu', y, 0.6); add('summer', y, 0.8); }
  if (mo === 8) add('summer', y, 1);
  if (mo === 9) add('summer', y, 0.5);
  if (mo === 12) add('winter', y, 0.6);
  if (mo === 1) add('winter', y - 1, 1);
  if (mo === 2) add('winter', y - 1, 0.9);
  return out;
}
/* 事業の季節の型（出来事の影響を受けないものは null） */
function ksWxProfKey(u) {
  const S = ksS(u);
  if (KS_WX_PROF[S.seasonKey]) return S.seasonKey;
  if (S.eng === 'rest') return 'rest';
  if (S.eng === 'build') return 'con';
  return null;
}
function ksWxEff(p, e, mo) {
  if (e.s === 'summer' || e.s === 'winter') return (p[e.v] || 0) * e.wt;
  if (e.s === 'tsuyu') return (p.rain || 0) * e.wt * (e.v === 'long' ? 1 : -0.5);
  if (e.s === 'sakura') { const h = p.hanami || 0; return e.v === 'early' ? (mo === 3 ? h : -0.5 * h) : (mo === 3 ? -0.5 * h : 0.5 * h); }
  return 0;
}
/* その月の、事業の需要への掛け算（季節の出来事の分）と、その中身 */
function ksWxAdjOf(u, m = G.m) {
  const k = ksWxProfKey(u), p = k ? KS_WX_PROF[k] : null;
  const parts = [];
  let f = 1;
  if (p) for (const e of ksWxAt(m)) { const x = ksWxEff(p, e, calMonth(m)); if (Math.abs(x) >= 0.005) { f += x; parts.push({ e, x }); } }
  return { f: clamp(f, 0.7, 1.3), parts };
}
function ksWxAdj(u, m = G.m) { return ksWxAdjOf(u, m).f; }
/* 需要への掛け算（ライバルの値下げ × 季節の出来事 × 幹部の出来 × 取締役会で承認した案件 × 新規事業の筋のよさ）。
 * 月次の営業と見込みで、季節の型（S.season）に掛ける。子会社は、親会社から出向した社長の出来（G.kanbuF）も */
function ksDemandAdj(u, m = G.m) {
  if (!G || G.hist) return 1;
  let f = (typeof ksRivalAdj === 'function' ? ksRivalAdj(u, m) : 1) * ksWxAdj(u, m);
  if (typeof ksKanbuAdj === 'function') f *= ksKanbuAdj(u);
  if (typeof ksDealAdj === 'function') f *= ksDealAdj(u, m);
  if (typeof ksNbdAdj === 'function') f *= ksNbdAdj(u, m);
  if (G.kanbuF) f *= G.kanbuF;
  if (typeof ksCeoAdj === 'function') f *= ksCeoAdj(u); // 社長のトップ営業・世間の評判
  return f;
}
/* 毎月（月末を締めたあと）：次に来る季節の出来事の見通しを、影響のある事業があればニュースで */
function ksWxMonth() {
  if (G.hist || G.isSub) return;
  const mo = calMonth(G.m), y = ymOf(G.m).y;
  const s = { 2: 'sakura', 5: 'tsuyu', 6: 'summer', 11: 'winter' }[mo];
  if (!s) return;
  const v = ksWxYear(y)[s];
  if (!v) return;
  // 影響のいちばん大きい月で、事業ごとの増減
  const months = { sakura: [3, 4], tsuyu: [6, 7], summer: [7, 8, 9], winter: [12, 13, 14] }[s].map(x => G.m + (x - mo));
  const hits = [];
  for (const u of ksActiveUnits()) {
    let best = 0;
    for (const m of months) { const a = ksWxAdjOf(u, m); for (const p of a.parts) if (p.e.s === s && Math.abs(p.x) > Math.abs(best)) best = p.x; }
    if (Math.abs(best) >= 0.01) hits.push(`${ksUName(u)} ${best > 0 ? '+' : '−'}${Math.round(Math.abs(best) * 100)}%`);
  }
  if (!hits.length) return;
  ksNews(`季節の見通し：${KS_WX_EV[s][v][1]}（${KS_WX_EV[s][v][2]}）。需要への影響の見込み：${hits.slice(0, 4).join('・')}${hits.length > 4 ? 'など' : ''}（いちばん大きい月）`, 'info');
}
