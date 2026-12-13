// 出世モードの「突き抜けた成果」（昇格ポイントが5.0を超える）と、能力の上限の解放（限界突破：99 → 110 → 120）
//   node test/run_abcap.js
const { loadShusse } = require('./load_shusse');
const { loadKaisha } = require('./load_kaisha');
let bad = 0;
const ng = m => { bad++; console.log('  NG', m); };
const near = (a, b) => Math.abs(a - b) < 1e-6;

/* ---------- 出世モード ---------- */
{
  const E = loadShusse(), api = E.__api;
  // 1. 評価のポイント
  const P = (g, d) => E.shGradePts(g, d).pts;
  if (!near(P('S', 14), 5) || !near(P('S', 18), 5)) ng('S（差18まで）が5.0でない');
  if (!near(P('S', 22), 6)) ng(`差22で6.0にならない（${P('S', 22)}）`);
  if (!near(P('S', 80), 10)) ng(`上限の10.0で止まらない（${P('S', 80)}）`);
  if (!near(P('A', 13.9), 3.5) || !near(P('D', -30), -1)) ng('S以外のポイントが変わった');
  // 2. 半期の評価で5.0を超える
  E.shNewGame({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'grad', seed: 5 });
  const G = api.G;
  const line = E.shLine();
  G.q.sum = (line + 26) * 2; G.q.n = 2; G.pts = 0;
  const ev = E.shEval();
  if (ev.g !== 'S' || !near(ev.pts, 7) || !near(ev.over, 2)) ng(`差26の評価が S・7.0（上乗せ2.0）でない（${ev.g} ${ev.pts} ${ev.over}）`);
  if (!near(G.pts, 7)) ng(`昇格ポイントに7.0が入らない（${G.pts}）`);
  if (!(G.evals[G.evals.length - 1].p === 7)) ng('評価の記録にポイントが残らない');
  if (!G.hist.some(h => /突き抜けた成果/.test(h.t))) ng('経歴に突き抜けた成果が残らない');
  // 見習い（22歳まで）は3割
  E.shNewGame({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'hs', seed: 6 });
  api.G.q.sum = E.shLine() + 30; api.G.q.n = 1; api.G.pts = 0;
  const ev2 = E.shEval();
  // 見習いの3割は基本の5.0だけ。上乗せ（差30なら3.0）はそのまま → 1.5＋3.0＝4.5（1.5を超える）
  if (!(ev2.young && near(ev2.pts, 5 * 0.3 + 3) && near(ev2.over, 3))) ng(`見習いの突き抜けた成果が、基本の3割＋上乗せにならない（${ev2.pts}）`);
  if (!(api.G.pts > 1.5)) ng('見習いのとき、突き抜けた成果でも1.5を超えない');
  // 見習いの S（突き抜けていない）は1.5のまま
  E.shNewGame({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'hs', seed: 8 });
  api.G.q.sum = E.shLine() + 16; api.G.q.n = 1; api.G.pts = 0;
  const ev3 = E.shEval();
  if (!(ev3.young && near(ev3.pts, 1.5))) ng(`見習いの S（差16）が1.5でない（${ev3.pts}）`);
  // 3. 能力の上限
  E.shNewGame({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent', origin: 'univ', seed: 7 });
  const H = api.G;
  if (E.shCap('nego') !== 99) ng('初めの上限が99でない');
  const evOk = id => E.shEventOk(E.shEvent(id));
  H.ab.nego = 97;
  if (evOk('abcap_nego_1')) ng('上限に届いていないのに、壁の出来事が起きる');
  H.ab.nego = 99;
  if (!evOk('abcap_nego_1')) ng('上限に届いたのに、壁の出来事が起きない');
  if (evOk('abcap_nego_2')) ng('1つ目の壁の前に、2つ目の壁が起きる');
  // 見送ると2年半は起きない
  H.pend = { id: 'abcap_nego_1', ctx: {}, m: H.m };
  E.shResolve(1);
  if (evOk('abcap_nego_1')) ng('見送ったのに、すぐまた壁の出来事が起きる');
  H.m += 30;
  if (!evOk('abcap_nego_1')) ng('2年半たっても、壁の出来事が起きない');
  // 乗り越える
  E.shSpecial('abcap:nego', {});
  if (E.shCap('nego') !== 110 || !(H.ab.nego > 99)) ng(`乗り越えても上限が110にならない（${E.shCap('nego')} ${H.ab.nego}）`);
  for (let i = 0; i < 400; i++) E.shApplyFx({ xp: { nego: 2 } });
  if (!(H.ab.nego > 105 && H.ab.nego <= 110)) ng(`上限の110まで伸びない・超える（${H.ab.nego}）`);
  H.abCapTry = {};
  if (!evOk('abcap_nego_2')) ng('110に届いたのに、2つ目の壁（極み）が起きない');
  E.shSpecial('abcap:nego', {});
  if (E.shCap('nego') !== 120) ng('2つ目の壁で120にならない');
  E.shSpecial('abcap:nego', {});
  if (E.shCap('nego') !== 120) ng('120を超えて上がる');
  H.abCapTry = {}; H.ab.nego = 120;
  if (evOk('abcap_nego_1') || evOk('abcap_nego_2')) ng('120なのに、壁の出来事が起きる');
  if (E.shCheck().length) ng('整合性：' + E.shCheck()[0]);
  // 四半期を進めても、99を超えた能力が削られない
  H.ab.plan = 99; H.abCap.plan = 110; H.ab.plan = 104;
  E.shBotTurn(); E.shBotTurn();
  if (!(H.ab.plan >= 104)) ng(`四半期を進めると、上限を超えた能力が99に戻る（${H.ab.plan}）`);
  // 社長になると持ち越す
  const pack = E.shCareerPack();
  if (!pack.abCap || pack.abCap.nego !== 120 || pack.abCap.plan !== 110) ng('社長になるときの荷物に、能力の上限が入っていない');
  console.log(`出世：差26の評価 → ${ev.pts}ポイント（上乗せ${ev.over}）・交渉の上限 ${E.shCap('nego')}`);
}

/* ---------- 会社経営モード（社長） ---------- */
{
  const E = loadKaisha(), api = E.__api;
  E.ksNewGame({ ind: 'mfg', coName: '株式会社テスト', ceo: 'テスト 太郎', seed: 3 });
  const ab = Object.fromEntries(Object.keys(E.KS_CEO_AB).map(k => [k, 70]));
  ab.nego = 108; ab.plan = 104;
  const P = E.ksCeoAdopt({ name: 'テスト 太郎', age: 55, ab, abCap: { nego: 110, plan: 110 } });
  if (!P || P.ab.nego !== 108 || P.ab.plan !== 104) ng(`引き継いだ社長の能力が99に削られる（${P && P.ab.nego}）`);
  if (E.ksCeoCap('nego') !== 110 || E.ksCeoCap('anal') !== 99) ng('社長の上限が引き継がれない');
  if (E.ksCeoCheck().length) ng('社長の整合性：' + E.ksCeoCheck()[0]);
  P.ab.nego = 109;
  if (!E.KS_CEO_EV.abcap_nego_2.cond()) ng('社長の2つ目の壁が起きない');
  if (E.KS_CEO_EV.abcap_nego_1.cond()) ng('上限110の社長に、1つ目の壁が起きる');
  const r = E.ksCeoCapUp('nego', true);
  if (!r || E.ksCeoCap('nego') !== 120) ng('社長の壁を越えても、上限が120にならない');
  if (E.KS_CEO_EV.abcap_nego_2.cond()) ng('越えたあとも、壁の出来事が起きる');
  // カスタムの編集で上限を変える
  const ed = E.ksCeoTkEdit(Object.assign({}, P.ab, { anal: 115 }), [], Object.assign({}, P.abCap, { anal: 120 }));
  if (!ed.ok || P.ab.anal !== 115 || E.ksCeoCap('anal') !== 120) ng('編集で上限と能力を変えられない');
  E.ksCeoTkEdit(Object.assign({}, P.ab, { tech: 130 }), [], P.abCap);
  if (P.ab.tech !== 99) ng(`上限99の能力が、編集で99を超える（${P.ab.tech}）`);
  if (E.ksCeoCheck().length) ng('社長の整合性：' + E.ksCeoCheck()[0]);
  console.log(`社長：交渉の上限 ${E.ksCeoCap('nego')}・分析 ${P.ab.anal}（上限${E.ksCeoCap('anal')}）`);
}
console.log(bad ? `NG ${bad}件` : 'OK：突き抜けた成果と、能力の上限の解放');
process.exit(bad ? 1 : 0);
