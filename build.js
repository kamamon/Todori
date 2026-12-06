// src/ の各ファイルを1つの index.html（リポジトリ直下）にまとめる
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'src');
const js = fs.readdirSync(dir).filter(f => /^\d\d[a-z]?_.*\.js$/.test(f)).sort()
  .map(f => `/* ---- ${f} ---- */\n` + fs.readFileSync(path.join(dir, f), 'utf8').replace(/^'use strict';\n/, '')).join('\n');
// 同じ名前の関数が2つあると、あとのファイルの関数が前のものを上書きしてしまう。うっかり重ならないよう警告する
{
  const seen = {};
  for (const f of fs.readdirSync(dir).filter(f => /^\d\d[a-z]?_.*\.js$/.test(f))) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^function ([A-Za-z0-9_$]+)\(/gm)) { if (seen[m[1]]) console.warn(`警告：関数 ${m[1]} が ${seen[m[1]]} と ${f} の両方にある`); seen[m[1]] = f; }
}
// 構文の誤りがあると、ゲーム全体が開かなくなる。まとめる前に1ファイルずつ確かめて、どこが悪いかを示す
{
  const vm = require('vm');
  let bad = 0;
  for (const f of fs.readdirSync(dir).filter(f => /^\d\d[a-z]?_.*\.js$/.test(f)).sort()) {
    try { new vm.Script(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f }); } catch (e) { bad++; console.error(`構文エラー：${f}：${e.message}\n${String(e.stack || '').split('\n').slice(0, 3).join('\n')}`); }
  }
  if (bad) { console.error('index.html は作り直していません'); process.exit(1); }
}
const css = fs.readFileSync(path.join(dir, 'style.css'), 'utf8');
// img/ にある場面の画像（Canvaで生成）を登録する。ファイル名（拡張子なし）がキー
const imgDir = path.join(__dirname, 'img');
const art = {};
if (fs.existsSync(imgDir)) for (const f of fs.readdirSync(imgDir).sort()) { const m = f.match(/^([a-z0-9_-]+)\.(webp|jpe?g|png)$/i); if (m) art[m[1]] = 'img/' + f; }
const artJs = `const ART_FILES = ${JSON.stringify(art)};\n`;
const tpl = fs.readFileSync(path.join(dir, 'template.html'), 'utf8');
// 3Dマップの部品（three.js の必要な部分）は、ふだんは読み込まない文字として入れておき、3Dマップを初めて開いたときに動かす
const vendorDir = path.join(__dirname, 'vendor');
const libs = ['three-k'].filter(n => fs.existsSync(path.join(vendorDir, n + '.min.js'))).map(n => {
  const code = fs.readFileSync(path.join(vendorDir, n + '.min.js'), 'utf8');
  if (/<\/script|<!--/i.test(code)) { console.error(`vendor/${n}.min.js に HTML の中に入れられない文字列があります`); process.exit(1); }
  return `<script type="text/plain" id="lib-${n}">${code}</script>`;
}).join('\n');
const out = tpl.replace('/*__CSS__*/', () => css).replace('<!--__LIBS__-->', () => libs).replace('/*__JS__*/', () => "'use strict';\n(function () {\n" + artJs + js + '\n})();');
fs.writeFileSync(path.join(__dirname, 'index.html'), out);
console.log('index.html', (out.length / 1024).toFixed(0) + ' KB', '画像', Object.keys(art).length + '枚');
