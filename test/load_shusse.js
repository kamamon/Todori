// 出世モードのエンジン（DOM非依存）を Node の vm で読み込む
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = path.join(__dirname, '..', 'src');
const files = ['00_util.js', '01_data.js', '35_shusse_data.js', '35b_shusse_core.js'];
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
