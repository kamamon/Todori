// 会社経営モード：施設の一覧と建物の更新（改修・建て替え）を確かめる
//   node test/run_bldg.js [業種,業種,...] [-v]
//   ・業種ごとに施設を組み立て、型・規模・状態に変な数がないか
//   ・改修と建て替えを始めて、完成まで進め、帳簿の整合性（台帳と元帳・貸借）を確かめる
//   ・建て替えでは古い建物が除却され、固定資産除却損が立つ。改修では建物の古さが改まる
const { loadKaisha } = require('./load_kaisha');
const E = loadKaisha();
const api = E.__api;
const verbose = process.argv.includes('-v');
const arg = process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : '';
const inds = arg ? arg.split(',') : ['mfg', 'ret', 'food', 'con', 'whl', 'it', 'ビジネスホテル（チェーン加盟）', '普通倉庫業（営業倉庫）', 'データセンター事業（コロケーション）', '太陽光発電事業（メガソーラー・FIT）', '一般病院（急性期・150床）', '中堅航空会社（国内線の新規参入系）', '外航コンテナ船社（アジア域内航路）', '米作農業（大規模・土地利用型）', '原子力発電事業（加圧水型・1基）', '第三セクター鉄道（並行在来線）', '特別養護老人ホーム（ユニット型）', 'テーマパーク（キャラクター・体験型）', 'エチレン・プロピレン製造業（ナフサ分解）', '陸上風力発電事業', '採卵養鶏業（成鶏10万羽）', '沿岸漁業（刺網・はえ縄・一本釣り）', '温泉旅館（大型・団体向け）', 'ケーブルテレビ局（放送・ネット・電話）', 'ゴルフ場（18ホール・会員制）'];
let bad = 0;
const ng = (m) => { bad++; console.log('  NG', m); };
const check = tag => { const e = E.ksCheck(); if (e.length) ng(`${tag}：${e.slice(0, 3).join(' / ')}`); };
const advance = n => {
  const G = api.G;
  for (let i = 0; i < n && !G.over; i++) {
    for (const u of E.ksActiveUnits()) { G.curU = u.id; E.KS_ENGINE[E.ksS(u).eng].auto(u); G.curU = null; }
    E.ksAutoFinance();
    E.ksAdvance();
    if (G.closing) E.ksAutoClose();
    G.pendingModals = [];
  }
};
const fund = amt => { if (E.ksB('cash') < amt * 1.2) { const need = Math.ceil((amt * 1.3 - E.ksB('cash')) / 1e6) * 1e6; E.ksPost('test', [['cash', need, 0], ['capital', 0, need]], { cf: 'fin' }); } };
function start(ind, seed) {
  const units = E.KS_LEGACY_TYPE[ind] ? null : [{ type: ind, sc: 1 }];
  E.ksNewGame({ ind: units ? undefined : ind, units, coName: 'テスト', ceo: 'テスト', seed, cond: 'normal' });
  return api.G;
}
for (const ind of inds) {
  if (!E.KS_LEGACY_TYPE[ind] && !E.KS_TYPES[ind]) { console.log(`（業種「${ind}」が見つからない）`); bad++; continue; }
  let G = start(ind, 3);
  check(`${ind} 開始`);
  const fs = E.ksFacilities();
  for (const f of fs) {
    for (const k of ['scale', 'cond', 'since', 'age', 'life']) if (!isFinite(f[k])) ng(`${ind} ${f.n} の ${k} がおかしい（${f[k]}）`);
    if (!E.KS_FAC_KINDS[f.kind]) ng(`${ind} ${f.n} の型 ${f.kind} がない`);
  }
  console.log(`${ind.slice(0, 18).padEnd(18)} ${fs.slice(0, 4).map(f => `${f.n.slice(0, 22)}[${f.kind}${f.k > 1 ? `×${f.k}` : ''}・築${f.age.toFixed(0)}/${f.life}年・${E.ksFacCondLabel(f)[0]}${f.owned ? '・自社' : ''}${f.veh ? `・${f.veh}` : ''}]`).join(' ')}${fs.length > 4 ? ` …ほか${fs.length - 4}` : ''}`);
  // 改修
  const ren = fs.find(f => E.ksFacRenewable(f));
  if (ren) {
    const q = E.ksBldgRenovQuote(ren); fund(q.total);
    const r = E.ksBldgStartWork(ren.id, 'renov');
    if (!r.ok) ng(`${ind} 改修を始められない：${r.why}`);
    else {
      check(`${ind} 改修の開始`);
      advance(r.w.m1 - G.m + 1);
      check(`${ind} 改修のあと`);
      const f = E.ksFacilities().find(x => x.id === ren.id);
      if (!r.w.done) ng(`${ind} 改修が終わらない`);
      else if (f && f.since > 2) ng(`${ind} 改修したのに古さが改まらない（${f.since.toFixed(1)}年）`);
      if (verbose || !f) console.log(`   改修：${ren.n} ${E.fmtYen(q.total)}・${q.dur}か月 → ${f ? E.ksFacCondLabel(f)[0] : '？'}`);
    }
  }
  // 建て替え（別のゲームで）
  G = start(ind, 4);
  const reb = E.ksFacilities().find(f => E.ksFacRebuildable(f));
  if (reb) {
    const q = E.ksBldgRebuildQuote(reb); fund(q.total + q.demol);
    const lossB = E.ksB('lossRetire');
    const capB = reb.kind ? null : null;
    const r = E.ksBldgStartWork(reb.id, 'rebuild');
    if (!r.ok) ng(`${ind} 建て替えを始められない：${r.why}`);
    else {
      check(`${ind} 建て替えの開始`);
      const u = reb.u && reb.u !== 'HQ' ? E.ksUnit(reb.u) : null;
      const capBefore = u && E.ksS(u).eng === 'cap' ? E.KS_ENGINE.cap.units(u) : null;
      const m1 = r.w.m1;
      advance(m1 - G.m + 1);
      G = api.G;
      check(`${ind} 建て替えのあと`);
      const olds = r.w.old.map(id => G.assets.find(a => a.id === id));
      if (!r.w.done) ng(`${ind} 建て替えが終わらない`);
      if (olds.some(a => a && a.soldM === undefined)) ng(`${ind} 建て替えた古い建物が残っている`);
      if (capBefore !== null) { const capAfter = E.KS_ENGINE.cap.units(u); if (Math.abs(capAfter - capBefore) > 1e-6 * Math.max(1, capBefore)) ng(`${ind} 建て替えで施設の能力が変わった（${capBefore} → ${capAfter}）`); }
      const f = E.ksFacilities().find(x => x.id === reb.id);
      if (f && f.age > 2) ng(`${ind} 建て替えたのに築年数が新しくならない（${f.age.toFixed(1)}年）`);
      const loss = E.ksB('lossRetire') - lossB;
      console.log(`   建て替え：${reb.n.slice(0, 24)} ${E.fmtYen(q.total)}・${q.dur}か月・除却損 ${E.fmtYen(loss)}${f ? `→ 築${f.age.toFixed(1)}年` : ''}`);
    }
  } else if (verbose) console.log('   （建て替えられる建物はない）');
}
// 古い建物の修繕費：工場の建物を古くして、修繕費が立つか
{
  E.ksNewGame({ ind: 'mfg', coName: 'テスト', ceo: 'テスト', seed: 5, cond: 'normal' });
  const G = api.G;
  const b = G.assets.find(a => a.acct === 'bldg' && a.n === '工場の建物');
  if (b) {
    b.acqM -= 30 * 12;
    const before = (G.flow.repairs || 0);
    E.ksBldgAgingRepairs();
    const after = (G.flow.repairs || 0);
    if (after <= before) ng('耐用年数を過ぎた工場の建物に修繕費が立たない');
    else console.log(`古い工場の建物の修繕費：月 ${E.fmtYen(after - before)}（取得価額 ${E.fmtYen(b.cost)}）`);
    check('古い建物の修繕費');
    const share = E.ksBldgOldShare(E.ksUnitPref(E.ksActiveUnits()[0]));
    if (!(share > 0)) ng('古い建物の割合が 0');
  }
}
console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
