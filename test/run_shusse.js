// 出世モード（入社から社長へ）：エンジンを自動で遊ばせて確かめる
//   node test/run_shusse.js [-v] [回数]
//   ・どの出自・入社先でも、定年か社長就任まで進み、数字が範囲の外に出ない
//   ・持ち点は、出自の並びの順に多い。ひな形の割り振りは、持ち点を使い切り、上限を超えない
//   ・能力が高いほど、遠くまで出世できる（持ち点の多い・少ない、カスタムの高い・低い）
//   ・同じシードなら同じ展開。途中で保存して読み込んでも、その先は同じ
//   ・出来事のデータが正しい（選択肢・判定の能力・結果の項目）
const { loadShusse } = require('./load_shusse');
const E = loadShusse();
const api = E.__api;
const verbose = process.argv.includes('-v');
const N = +(process.argv.find(a => /^\d+$/.test(a)) || 40);
let bad = 0;
const ng = m => { bad++; console.log('  NG', m); };
const PRESETS = ['sales', 'tech', 'mgmt', 'boss', 'bal'];

function play(o, max = 260) {
  E.shNewGame(Object.assign({ name: 'テスト 太郎', ind: 'mfg', size: 'm', org: 'parent' }, o));
  const G = api.G;
  let n = 0, mx = G.rank;
  while (!G.over && n++ < max) {
    E.shBotTurn();
    mx = Math.max(mx, G.rank);
    const c = E.shCheck();
    if (c.length) { ng(`${o.origin || 'custom'} seed${o.seed}：${c[0]}`); break; }
  }
  return { G, mx, turns: n };
}
function many(o, n = N) {
  const reach = new Array(12).fill(0);
  let pres = 0, over = 0;
  for (let seed = 1; seed <= n; seed++) {
    const alloc = o.custom ? undefined : E.shPresetAlloc(o.origin, PRESETS[seed % 5]);
    const r = play(Object.assign({ alloc, seed }, o));
    for (let k = 0; k <= r.mx; k++) reach[k]++;
    if (r.G.over) over++;
    if (r.G.over && r.G.over.kind === 'president') pres++;
  }
  return { reach: reach.map(x => x / n), pres: pres / n, over: over / n };
}
const pct = x => `${Math.round(x * 100)}%`.padStart(4);

/* 1. データ */
{
  const AB = Object.keys(E.SH_AB);
  if (AB.length !== 12) ng(`能力が12ではない（${AB.length}）`);
  const order = ['hs', 'jc', 'kosen', 'univ', 'grad', 'abroad', 'mid'];
  if (Object.keys(E.SH_ORIGIN).join() !== order.join()) ng('出自の並びが違う');
  for (let i = 1; i < order.length; i++) if (!(E.SH_ORIGIN[order[i]].pts > E.SH_ORIGIN[order[i - 1]].pts)) ng(`持ち点が並びの順に増えていない：${order[i - 1]} → ${order[i]}`);
  const FX = new Set(['res', 'pts', 'rep', 'boss', 'peers', 'team', 'cli', 'top', 'fat', 'xp', 'ach', 'do']);
  const DO = new Set(['joinFac', 'facUp', 'facDown', 'newBoss', 'flagFraud', 'away', 'mentor', 'hurtRival', 'allyRival', 'heir', 'outUp', 'coUp', 'coDown', 'sick', 'transfer', 'toParent', 'jump']);
  const ids = new Set();
  for (const ev of E.SH_EVENTS) {
    if (ids.has(ev.id)) ng(`出来事の id が重なっている ${ev.id}`);
    ids.add(ev.id);
    if (!(ev.min <= ev.max) || ev.max > 10) ng(`${ev.id}：職位の範囲がおかしい`);
    if (!ev.ch || !ev.ch.length) ng(`${ev.id}：選択肢がない`);
    for (const ch of ev.ch || []) {
      if (!ch.l || !ch.ok) ng(`${ev.id}：選択肢に見出しか結果がない`);
      if (ch.ck) {
        if (!(ch.df > 0)) ng(`${ev.id}：むずかしさがない`);
        if (!ch.ng) ng(`${ev.id}：失敗したときの結果がない`);
        const w = Object.values(ch.ck).reduce((a, b) => a + b, 0);
        if (Math.abs(w - 1) > 0.01) ng(`${ev.id}：判定の重みの合計が1でない（${w}）`);
        for (const k of Object.keys(ch.ck)) if (!E.SH_AB[k]) ng(`${ev.id}：知らない能力 ${k}`);
      }
      for (const fx of [ch.ok, ch.ng]) for (const k of Object.keys(fx || {})) {
        if (!FX.has(k)) ng(`${ev.id}：知らない結果の項目 ${k}`);
        if (k === 'do' && !DO.has(fx[k]) && !/^(tkS|abcap|abcapTry):/.test(String(fx[k]))) ng(`${ev.id}：知らない処理 ${fx[k]}`);
        if (k === 'xp') for (const a of Object.keys(fx.xp)) if (!E.SH_AB[a]) ng(`${ev.id}：知らない能力（伸び） ${a}`);
      }
    }
  }
  for (const D of Object.values(E.SH_DEPT)) { const w = Object.values(D.w).reduce((a, b) => a + b, 0); if (Math.abs(w - 1) > 0.01) ng(`部門 ${D.n}：重みの合計が1でない`); }
  for (let r = 1; r < E.SH_RANK.length; r++) if (!(E.SH_RANK[r].line >= E.SH_RANK[r - 1].line)) ng(`期待の線が職位の順に上がっていない（${E.SH_RANK[r].n}）`);
  console.log(`データ：出来事 ${E.SH_EVENTS.length}件・職位 ${E.SH_RANK.length}・出自 ${order.length}`);
}

/* 2. 割り振り */
for (const origin of Object.keys(E.SH_ORIGIN)) for (const pk of PRESETS) {
  const O = E.SH_ORIGIN[origin];
  const alloc = E.shPresetAlloc(origin, pk);
  const used = Object.values(alloc).reduce((a, b) => a + b, 0);
  if (used !== O.pts) ng(`${origin}/${pk}：持ち点 ${O.pts} のうち ${used} しか使っていない`);
  const ab = E.shAbStart(origin, alloc);
  for (const [k, v] of Object.entries(ab)) if (v > E.SH_MAX0 || v < 1) ng(`${origin}/${pk}：${k} が範囲の外（${v}）`);
  const sumAb = Object.values(ab).reduce((a, b) => a + b, 0);
  const want = 12 * E.SH_BASE + O.pts * E.SH_PT + Object.values(O.bonus || {}).reduce((a, b) => a + b, 0) + Object.values(O.pen || {}).reduce((a, b) => a + b, 0);
  if (Math.abs(sumAb - want) > 0.01) ng(`${origin}/${pk}：能力の合計 ${sumAb} が、あるはずの ${want} と違う`);
}

/* 3. どの出自・入社先でも最後まで進む */
console.log(`出自ごとの到達（${N}回ずつ）　　課長 部長 本部長 取締役 専務 社長`);
const res = {};
for (const org of ['parent', 'sub']) for (const origin of Object.keys(E.SH_ORIGIN)) {
  const r = many({ origin, org });
  res[`${org}/${origin}`] = r;
  if (r.over < 1) ng(`${org}/${origin}：終わらないゲームがある（${pct(r.over)}）`);
  if (r.reach[3] < 0.9) ng(`${org}/${origin}：ふつうに遊んで課長になれないことが多い（${pct(r.reach[3])}）`);
  console.log(`  ${org === 'sub' ? 'グループ会社' : '親会社　　　'} ${E.SH_ORIGIN[origin].n.padEnd(8, '　')} ${[3, 5, 7, 8, 10].map(k => pct(r.reach[k])).join(' ')} ${pct(r.pres)}`);
}
{
  const p = k => res[`parent/${k}`];
  // 細かい順番は運でぶれるので、はっきり差がつくはずの組だけを見る
  if (!(p('abroad').reach[8] > p('hs').reach[8])) ng('海外大卒のほうが高卒より役員になりにくい');
  if (!(p('grad').reach[8] + p('abroad').reach[8] > p('hs').reach[8] + p('jc').reach[8])) ng('持ち点の多い出自のほうが役員になりにくい');
  const all = Object.values(res);
  const presAll = all.reduce((a, r) => a + r.pres, 0) / all.length;
  if (!(presAll > 0.03 && presAll < 0.6)) ng(`社長になれる割合がおかしい（平均 ${pct(presAll)}）`);
}

/* 4. 能力が高いほど遠くまで行ける */
{
  const O = E.SH_ORIGIN.univ, keep = O.pts;
  O.pts = 32; const lo = many({ origin: 'univ' }, Math.max(N, 40));
  O.pts = 72; const hi = many({ origin: 'univ' }, Math.max(N, 40));
  O.pts = keep;
  console.log(`持ち点の効き方（大卒で）：32点 → 取締役 ${pct(lo.reach[8])}・社長 ${pct(lo.pres)}　／　72点 → 取締役 ${pct(hi.reach[8])}・社長 ${pct(hi.pres)}`);
  if (!(hi.reach[8] > lo.reach[8] + 0.3)) ng('持ち点を増やしても、役員になりやすくならない');
  if (!(hi.pres > lo.pres)) ng('持ち点を増やしても、社長になりやすくならない');
  const cu = v => Object.fromEntries(Object.keys(E.SH_AB).map(k => [k, v]));
  const strong = many({ origin: 'univ', custom: cu(85) }, 30), weak = many({ origin: 'univ', custom: cu(12) }, 30);
  console.log(`カスタム：すべて85 → 社長 ${pct(strong.pres)}・取締役 ${pct(strong.reach[8])}　／　すべて12 → 部長 ${pct(weak.reach[5])}・取締役 ${pct(weak.reach[8])}`);
  if (!(strong.pres > 0.5)) ng('能力がとても高いのに、社長になれないことが多い');
  if (!(weak.reach[8] < 0.1)) ng('能力がとても低いのに、役員になれる');
  // 判定の見込みは、能力が高いほど高い
  E.shNewGame({ origin: 'univ', custom: cu(30), seed: 5 });
  const ev = E.SH_EVENTS.find(e => e.ch.some(c => c.ck)), ch = ev.ch.find(c => c.ck);
  const p1 = E.shCheckOf(ch, ev).p;
  for (const k of Object.keys(ch.ck)) api.G.ab[k] = 70;
  const p2 = E.shCheckOf(ch, ev).p;
  if (!(p2 > p1)) ng('能力を上げても、出来事の見込みが上がらない');
}

/* 5. 同じシードなら同じ展開。保存して読み込んでも同じ */
{
  const sig = G => JSON.stringify([G.m, G.rank, G.org, Math.round(G.pts * 100), Math.round(G.rep * 100), G.ach.length, G.hist.length, G.over && G.over.kind]);
  const a = sig(play({ origin: 'grad', seed: 77, alloc: E.shPresetAlloc('grad', 'mgmt') }).G);
  const b = sig(play({ origin: 'grad', seed: 77, alloc: E.shPresetAlloc('grad', 'mgmt') }).G);
  if (a !== b) ng('同じシードなのに展開が違う');
  E.shNewGame({ origin: 'grad', seed: 77, alloc: E.shPresetAlloc('grad', 'mgmt') });
  for (let i = 0; i < 40; i++) E.shBotTurn();
  const saved = JSON.stringify(api.G);
  E.shDeserialize(JSON.parse(saved));
  let n = 0;
  while (!api.G.over && n++ < 260) E.shBotTurn();
  if (sig(api.G) !== a) ng('保存して読み込むと、その先の展開が変わる');
  let threw = false;
  try { E.shDeserialize({ mode: 'shusse', version: 999 }); } catch (e) { threw = true; }
  if (!threw) ng('形式の違うセーブデータを読み込めてしまう');
}

/* 6. 動き方：選べないものは「仕事」に直る。疲れすぎると倒れる。出来事が残っていると進めない */
{
  E.shNewGame({ origin: 'univ', seed: 9 });
  const G = api.G;
  G.pend = null;
  G.slots = ['fac', 'team', 'study:zzz'];
  E.shAdvance();
  if (G.slots.join() !== 'work,work,work') ng(`選べない動き方が直っていない（${G.slots.join()}）`);
  if (G.pend) { if (E.shAdvance() !== null) ng('出来事に答えていないのに、次の四半期へ進める'); G.pend = null; }
  G.fatigue = 95; G.slots = ['work', 'work', 'work'];
  const r = E.shAdvance();
  if (!r || !r.sick) ng('疲れが限界なのに倒れない');
  // 役職定年
  E.shNewGame({ origin: 'univ', seed: 9 });
  api.G.m = (E.SH_YAKUTEI - api.G.age0) * 12;
  const I = E.shPromoInfo();
  if (!I.capped) ng('役職定年を過ぎても昇格の対象になっている');
}

/* 7. 特殊能力：データ・身につく・効く・カスタム・社長への持ち越し */
{
  const L = E.TK_LIST;
  if (L.length < 50) ng(`特殊能力が少ない（${L.length}）`);
  for (const t of L) { if (!t.n || !(t.r >= 0 && t.r <= 3)) ng(`特殊能力 ${t.id}：名前かランクがない`); if (t.r === 3 && !E.tkSText(t.id)) ng(`S の特殊能力 ${t.id}：特別な出来事の文がない`); }
  if (new Set(L.map(t => t.n)).size !== L.length) ng('特殊能力の名前が重なっている');
  // 何人か最後まで進めて、身につく数を見る
  let tot = 0, rk = [0, 0, 0, 0], errs = 0;
  const M = Math.min(N, 30);
  for (let seed = 1; seed <= M; seed++) {
    const r = play({ origin: ['univ', 'hs', 'grad', 'abroad', 'mid', 'jc', 'kosen'][seed % 7], alloc: undefined, seed: 300 + seed });
    const T = r.G.toku;
    if (!T) { errs++; continue; }
    tot += T.have.length;
    for (const id of T.have) rk[E.TK_BY[id].r]++;
    const lines = T.have.map(id => E.TK_BY[id].line).filter(Boolean);
    if (new Set(lines).size !== lines.length) ng('同じ系統の特殊能力を、二つ持っている');
  }
  if (errs) ng('特殊能力の持ち主の記録がない');
  const avg = tot / M;
  if (avg < 2 || avg > 12) ng(`一生で身につく特殊能力の数が極端（平均 ${avg.toFixed(1)}）`);
  console.log(`特殊能力：一生で平均 ${avg.toFixed(1)}個（C ${rk[0]}・B ${rk[1]}・A ${rk[2]}・S ${rk[3]}／${M}人）`);
  // 判定に効く：交渉の系統の A を持つと、交渉の判定の見込みが上がる
  E.shNewGame({ origin: 'univ', seed: 77 });
  const ev = E.SH_EVENTS.find(e => e.ch.some(c => c.ck && c.ck.nego >= 0.5) && e.min <= api.G.rank);
  const ch = ev.ch.find(c => c.ck && c.ck.nego >= 0.5);
  const p0 = E.shCheckOf(ch, ev).p;
  E.tkGive(api.G.toku, 'nego3', api.G.m, '');
  const p1 = E.shCheckOf(ch, ev).p;
  if (!(p1 > p0)) ng(`交渉の達人なのに、交渉の判定が上がらない（${p0} → ${p1}）`);
  // 疲れ：不死身なら、ほとんどたまらない
  api.G.slots = ['work', 'work', 'work']; api.G.fatigue = 30;
  const f0 = E.shFatNext();
  E.tkGive(api.G.toku, 'stam4', api.G.m, '');
  const f1 = E.shFatNext();
  if (!(f1 < f0 - 4)) ng(`不死身なのに、疲れがたまる（${f0} → ${f1}）`);
  // 経験で身につく
  E.shNewGame({ origin: 'univ', seed: 78 });
  api.G.ab.anal = 70; api.G.toku.cnt.anal = 21;
  const got = E.shTkCheck();
  if (!got.includes('anal2')) ng(`経験と能力がそろっても、計数の鬼（B）が身につかない（${got.join()}）`);
  // S の特別な出来事
  api.G.ab.anal = 90; api.G.toku.cnt.anal = 50; E.tkGive(api.G.toku, 'anal3', api.G.m, '');
  const sev = E.SH_EVENTS.find(e => e.id === 'tkS_anal4');
  if (!sev || !sev.cond(api.G)) ng('条件がそろっても、千里眼（S）の出来事が起きない');
  else { api.G.pend = { id: sev.id, ctx: {}, m: api.G.m }; const R = E.shResolve(0); if (R.out === 'ok' || R.out === 'gr') { if (!api.G.toku.have.includes('anal4')) ng('S の出来事に勝っても、千里眼が身につかない'); } }
  // カスタム：入社のときに選ぶ。社長になったら持ち越す
  E.shNewGame({ origin: 'univ', seed: 79, custom: Object.fromEntries(Object.keys(E.SH_AB).map(k => [k, 60])), toku: ['nego4', 'nego2', 'kyoun'] });
  const have = api.G.toku.have.slice().sort().join();
  if (have !== 'kyoun,nego4') ng(`カスタムの特殊能力が正しく入らない（${have}）`);
  if (!E.shCareerPack().toku || !E.shCareerPack().toku.have.includes('nego4')) ng('社長になるときの荷物に、特殊能力が入っていない');
  // 外したものは、ひとりでには戻らない
  E.tkSet(api.G.toku, ['kyoun'], api.G.m);
  api.G.ab.nego = 99; api.G.toku.cnt.nego = 99;
  const back = E.shTkCheck();
  if (back.some(id => /^nego[123]$/.test(id) && api.G.toku.ban.includes(id))) ng('外した特殊能力が、ひとりでに戻った');
}

/* 会社の概要をくわしく決めて入社する（会社経営モードと同じ設定） */
{
  // ノードでは会社経営モードの業種の一覧を読まないので、使う型だけ入れる
  E.KS_TYPES = { '食品スーパー': { eng: 'shop' }, 'ラーメン店（個人店）': { eng: 'rest' }, '路線バス': { eng: 'trans' } };
  const kc = { units: [{ type: '食品スーパー', sc: 3, g: 0 }, { type: 'ラーメン店（個人店）', sc: 1, g: 0 }], cond: 'good', custom: { form: 'hd', pref: 27 }, startGroup: [{ id: 'g1', name: '汐見デリカ株式会社', owner: 'u:食品スーパー', own: 1, units: [{ type: '食品スーパー', sc: 1 }], cond: 'normal' }] };
  E.shNewGame({ origin: 'univ', seed: 81, org: 'sub', kc });
  let C = api.G.co;
  if (C.ind !== 'ret' || C.size !== 'l' || !(C.perf > 0)) ng(`くわしく決めた会社の業種・規模・業績がおかしい（${C.ind}・${C.size}・${C.perf}）`);
  if (!C.types || C.types.join() !== '食品スーパー,ラーメン店（個人店）') ng('くわしく決めた会社の事業が入っていない');
  if (C.sub !== '汐見デリカ') ng(`グループ会社に入るのに、決めたグループの会社でない（${C.sub}）`);
  kc.units[0].sc = 99; if (api.G.co.kc.units[0].sc === 99) ng('くわしい設定が、渡したものと同じものを指している（写していない）');
  const pk = E.shCareerPack();
  if (!pk.kc || pk.kc.units.length !== 2 || pk.kc.custom.form !== 'hd' || pk.kc.startGroup.length !== 1 || !(pk.perf > 0)) ng('社長になるときの荷物に、くわしい会社の設定が入っていない');
  // 規模：小さな1事業なら中小企業、グループの会社があれば中堅
  E.shNewGame({ origin: 'univ', seed: 82, kc: { units: [{ type: '路線バス', sc: 1 }], cond: 'bad' } });
  C = api.G.co;
  if (C.ind !== 'trans' || C.size !== 's' || !(C.perf < 0)) ng(`小さな運輸の会社がおかしい（${C.ind}・${C.size}・${C.perf}）`);
  if (E.shKcSize({ units: [{ sc: 1 }], startGroup: [{ units: [{ sc: 1 }] }] }) !== 'm') ng('グループの会社があるのに、中堅にならない');
  if (E.shKcSize({ units: [{ sc: 5 }, { sc: 2 }] }) !== 'l') ng('大きな事業が二つあるのに、大企業にならない');
  // 転職したら、くわしい設定は持っていかない（主な事業だけ残す）
  E.shNewGame({ origin: 'univ', seed: 83, kc });
  E.shSpecial('jump', {});
  if (api.G.co.kc || api.G.co.types || api.G.co.type0 !== '食品スーパー') ng('転職しても、前の会社のくわしい設定が残っている');
  if (E.shCareerPack().kc || E.shCareerPack().type0 !== '食品スーパー') ng('転職したあとの荷物がおかしい');
  // 保存して読み込んでも残る
  E.shNewGame({ origin: 'univ', seed: 84, kc });
  const sv = JSON.parse(JSON.stringify(api.G));
  api.G = sv;
  if (!api.G.co.kc || api.G.co.kc.startGroup[0].name !== '汐見デリカ株式会社') ng('保存したデータに、くわしい会社の設定がない');
  delete E.KS_TYPES;
}

console.log(bad ? `\n問題 ${bad}件` : '\nOK：出世モードのエンジンは正しく動いています');
process.exit(bad ? 1 : 0);
