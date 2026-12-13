// 業務（会社経営・出世の両方）の種類を、すべての事業の型でつくって確かめる
//   node test/run_gyomu.js [種の数]
//   ・題と文に、置き換え忘れ（{…}）・undefined・NaN がない
//   ・いちばん良い判断なら出来が0.95以上、でたらめな判断なら平均で低い
//   ・業務の種類の数（型ごと・部門ごと）
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = path.join(__dirname, '..', 'src');
const files = ['00_util.js', '01_data.js'].concat(fs.readdirSync(src).filter(f => /^34[ghi]_gyomu_.*\.js$/.test(f)).sort());
const ctx = { console, Math, JSON, Date, Object, Array, Number, String, Set, Map, isFinite, isNaN, Infinity, NaN, parseInt, parseFloat, Error };
vm.createContext(ctx);
let code = files.map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n;\n').replace(/^(const|let) /gm, 'var ');
vm.runInContext(code, ctx, { filename: 'gyomu.js' });
const E = ctx;
const N = +process.argv[2] || 4;
let bad = 0;
const ng = m => { bad++; if (bad <= 40) console.log('NG', m); };
const st = E.gyStats();
console.log(`業務の種類 ${st.fam}・業種の型との組み合わせ ${st.combos}`);
console.log('型ごと', JSON.stringify(st.byM));
console.log('部門ごと', JSON.stringify(st.byD));

function textsOf(t) {
  const out = [t.t, t.who].concat(t.brief);
  const walk = v => { if (typeof v === 'string') out.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(t.p);
  return out;
}
const { solveBest: sb0, solveRand: sr0 } = require('./gy_solve');
const solveBest = t => sb0(E, t), solveRand = (t, R) => sr0(E, t, R);
const byFam = {};
let seed = 1;
for (const F of Object.values(E.GY_F)) {
  for (const eng of F.engs) {
    for (let k = 0; k < N; k++) {
      seed++;
      const env = { mode: k % 2 ? 's' : 'k', eng, S: null, co: '汐見ストア', amt: [3e6, 3e7, 3e8][k % 3], deal: [5e5, 5e6, 5e7][k % 3], lv: k % 4 };
      let t;
      try { t = E.gyMake(F.id, env, seed * 7919, 'gy' + seed); } catch (e) { ng(`${F.id}/${eng}：つくれない ${e.message}\n${e.stack.split('\n').slice(1, 3).join('\n')}`); continue; }
      for (const s of textsOf(t)) if (/\{[a-z0-9]+\}|undefined|NaN|\[object/.test(s)) ng(`${F.id}/${eng}：文がおかしい「${s.slice(0, 80)}」`);
      if (!t.brief.length) ng(`${F.id}/${eng}：説明がない`);
      // いちばん良い判断
      const tb = JSON.parse(JSON.stringify(t));
      try { solveBest(tb); } catch (e) { ng(`${F.id}/${eng}：解けない ${e.message}`); continue; }
      const rd = E.gyReady(tb);
      if (rd) ng(`${F.id}/${eng}：いちばん良い判断で決められない（${rd}）`);
      const jb = E.gyJudge(tb);
      if (!(jb.dq >= 0.95)) ng(`${F.id}/${eng}：いちばん良い判断の出来が低い ${jb.dq.toFixed(2)} ${t.m}`);
      if (!jb.fb.length) ng(`${F.id}/${eng}：ふり返りがない`);
      for (const s of jb.fb) if (/undefined|NaN|\{[a-z]+\}/.test(s)) ng(`${F.id}/${eng}：ふり返りの文がおかしい「${s.slice(0, 80)}」`);
      // でたらめな判断
      const R = E.seeded(seed * 31);
      let tot = 0;
      for (let j = 0; j < 6; j++) { const tr = JSON.parse(JSON.stringify(t)); solveRand(tr, R); const j2 = E.gyJudge(tr); if (!(j2.dq >= 0 && j2.dq <= 1)) ng(`${F.id}/${eng}：出来が範囲の外`); tot += j2.dq; }
      (byFam[F.id] = byFam[F.id] || []).push(tot / 6);
      // 保存できる（JSON）
      const back = JSON.parse(JSON.stringify(t));
      if (back.t !== t.t) ng(`${F.id}：保存すると変わる`);
    }
  }
}
const avg = Object.entries(byFam).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length]).sort((a, b) => b[1] - a[1]);
console.log('でたらめに決めたときの出来（高い順・上と下の5つ）');
for (const [k, v] of avg.slice(0, 5).concat([['…', NaN]], avg.slice(-5))) console.log(`  ${k} ${isNaN(v) ? '' : v.toFixed(2)}`);
for (const [k, v] of avg) if (v > 0.7) ng(`${k}：でたらめでも出来が高すぎる（${v.toFixed(2)}）`);
console.log(bad ? `NG ${bad}件` : 'OK');
process.exit(bad ? 1 : 0);
