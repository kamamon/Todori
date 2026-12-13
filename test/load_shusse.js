// 出世モードのエンジン（DOM非依存）を Node の vm で読み込む
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = path.join(__dirname, '..', 'src');
// 出来事の追加分（35c〜）も、名前の順に読む。特殊能力（34t_tokuno.js）は会社経営モードと共通
// 業務（34g〜34i）も会社経営モードと共通
const files = ['00_util.js', '01_data.js', '34g_gyomu_core.js', '34h_gyomu_fam_a.js', '34h_gyomu_fam_c.js', '34i_gyomu_fam_b.js', '34t_tokuno.js', '34v_abcap.js'].concat(fs.readdirSync(src).filter(f => /^35[a-z]?_shusse_/.test(f)).sort());
function loadShusse() {
  const ctx = { console, Math, JSON, Date, Object, Array, Number, String, Set, Map, isFinite, isNaN, Infinity, NaN, parseInt, parseFloat, Error };
  vm.createContext(ctx);
  let code = 'var G = null;\n' + files.map(f => fs.readFileSync(path.join(src, f), 'utf8')).join('\n;\n');
  code = code.replace(/^(const|let) /gm, 'var ');
  code += '\n;globalThis.__api = { get G(){return G;}, set G(v){G=v;} };';
  vm.runInContext(code, ctx, { filename: 'shusse.js' });
  return ctx;
}
module.exports = { loadShusse };
