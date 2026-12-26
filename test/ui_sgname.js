// 始め方の画面で、グループの会社の社名を決めるテスト
//   ・グループの各社の欄に、社名をその場で打ち込む（同じ社名は戻す）
//   ・持株会社で始めるときの事業会社にも社名をつけられる
//   ・「空欄の社名に、親会社の名前をつける」「社名をすべて空欄に戻す」
//   ・就任して、決めた社名のとおりにグループの会社ができているか（会社経営・出世モード）
//   node test/ui_sgname.js [--shots] [--mobile]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const url = 'file://' + path.join(__dirname, '..', 'index.html');
const shots = path.join(__dirname, 'shots');
const doShots = process.argv.includes('--shots');
const mobile = process.argv.includes('--mobile');
if (!fs.existsSync(shots)) fs.mkdirSync(shots);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 3).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.dismiss());
  await page.route('**/fonts.g*/**', r => r.abort());
  await page.goto(url);
  await page.waitForTimeout(200);
  const tag = mobile ? 'm' : 'd';
  const wait = ms => page.waitForTimeout(ms);
  const shot = async (name, full = true) => { if (doShots) await page.screenshot({ path: `${shots}/sgn${tag}_${name}.png`, fullPage: full }); };
  const hscroll = async where => { const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (w > 2) errors.push(`${where}: 横にはみ出し ${w}px`); };
  const click = async (sel, where) => { const b = await page.$(sel); if (!b) { errors.push(`${where || sel}: 見つからない`); return false; } await b.click(); await wait(100); return true; };
  const closeModals = async () => { for (let i = 0; i < 16; i++) { if (!(await page.$('#modal-root .modal'))) return; const b = await page.$('.modal .mf [data-act="closeModal"]'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); } };
  const grp = () => page.evaluate(() => (window.Toudori.ui().start.k.grp || []).map(e => ({ id: e.id, name: e.name, owner: e.owner, cc: e.cc, units: e.units.map(x => x.type) })));
  const addUnit = async q => { await page.fill('#sgQ', q); await wait(80); const b = await page.$('#tbb-sg .tbt:not(.on) .tbt-main'); if (!b) { errors.push(`業種「${q}」が見つからない`); return; } await b.click(); await wait(80); };
  const addCo = async ({ owner = 'root', own = '1', cc = null, units = [] }) => {
    if (!(await click(`[data-act="kSgAdd"][data-owner="${owner}"]`, `add under ${owner}`))) return;
    if (cc) { await page.selectOption('[data-ch="kSgCc"]', cc); await wait(80); }
    await click(`[data-act="kSgOwn"][data-v="${own}"]`, 'own ' + own);
    for (const q of units) await addUnit(q);
    await click('[data-act="kSgSave"]', 'save');
  };
  // ツリーの社名の欄に打ち込む（打ち込んで欄を離れると決まる）
  const typeName = async (sel, v) => { const el = await page.$(sel); if (!el) { errors.push(`社名の欄がない ${sel}`); return; } await el.fill(v); await el.dispatchEvent('change'); await wait(100); };
  const badToast = () => page.evaluate(() => [...document.querySelectorAll('.toast.bad')].map(x => x.textContent).join(' / '));
  const waitStart = async () => { for (let i = 0; i < 100 && !(await page.evaluate(() => !!window.Toudori.G)); i++) await wait(100); await wait(200); await closeModals(); };

  /* 1. 会社経営：子会社3社（国内・孫会社・海外） */
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(80);
  await page.fill('#kstCo', '汐見精工'); await page.dispatchEvent('#kstCo', 'change'); await wait(60);
  await addCo({ units: ['物流'] });
  let g = await grp();
  await addCo({ owner: g[0].id, units: ['ソフトウェア'] });
  await addCo({ cc: 'th', units: ['婦人服'] });
  g = await grp();
  const inputs = await page.$$eval('.sgfield [data-ch="kSgNm"]', es => es.length);
  if (inputs !== 3) errors.push(`ツリーに社名の欄が3つない（${inputs}）`);
  // その場で社名を入れる
  await typeName(`[data-ch="kSgNm"][data-id="${g[0].id}"]`, '汐見ロジスティクス');
  g = await grp();
  if (g[0].name !== '汐見ロジスティクス') errors.push(`ツリーで入れた社名が残らない（${g[0].name}）`);
  // 同じ社名は戻す
  await typeName(`[data-ch="kSgNm"][data-id="${g[1].id}"]`, '汐見ロジスティクス株式会社');
  g = await grp();
  if (g[1].name) errors.push(`同じ社名が入ってしまう（${g[1].name}）`);
  if (!/もう使っています/.test(await badToast())) errors.push('同じ社名のお知らせが出ない');
  const v1 = await page.$eval(`[data-ch="kSgNm"][data-id="${g[1].id}"]`, e => e.value);
  if (v1) errors.push(`同じ社名の欄が空に戻らない（${v1}）`);
  // 親会社と同じ名前も止める
  await typeName(`[data-ch="kSgNm"][data-id="${g[1].id}"]`, '汐見精工');
  g = await grp();
  if (g[1].name) errors.push('親会社と同じ社名が入ってしまう');
  // 空欄に親会社の名前をつける
  await click('[data-act="kSgFamily"]', '親会社の名前をつける');
  g = await grp();
  console.log('社名', JSON.stringify(g.map(e => e.name)));
  if (g[0].name !== '汐見ロジスティクス') errors.push('入れていた社名が書き換わった');
  if (!g[1].name || !/^汐見精工/.test(g[1].name)) errors.push(`空欄の社名に親会社の名前がつかない（${g[1].name}）`);
  if (!g[2].name || !/タイ/.test(g[2].name) || /株式会社/.test(g[2].name)) errors.push(`海外の会社の社名がおかしい（${g[2].name}）`);
  if (new Set(g.map(e => e.name)).size !== 3) errors.push('つけた社名が重なっている');
  await hscroll('start'); await shot('01_tree');
  const fld = await page.$('.sgfield'); if (fld && doShots) { await fld.scrollIntoViewIfNeeded(); await fld.screenshot({ path: `${shots}/sgn${tag}_tree.png` }); }
  // 設定のダイアログにも、ツリーで入れた社名が出る
  await click(`[data-act="kSgEdit"][data-id="${g[0].id}"]`, '設定');
  const dlg = await page.$eval('#sgName', e => e.value);
  if (dlg !== '汐見ロジスティクス') errors.push(`設定のダイアログに社名が出ない（${dlg}）`);
  await closeModals();
  // 就任する
  await page.fill('#kstSeed', '3');
  await click('[data-act="kStart"]', 'start');
  await waitStart();
  let subs = await page.evaluate(() => window.Toudori.G.group.subs.map(s => s.name));
  console.log('就任', JSON.stringify(subs));
  for (const e of g) {
    const want = e.cc === 'jp' && !/株式会社/.test(e.name) ? e.name + '株式会社' : e.name;
    if (!subs.includes(want)) errors.push(`決めた社名の会社がない（${want}）`);
  }
  let chk = await page.evaluate(() => window.Toudori.check());
  if (chk.length) errors.push('帳簿のチェック：' + chk[0]);

  /* 2. 持株会社：事業会社と、その下の会社の社名 */
  await page.evaluate(() => { localStorage.clear(); });
  await page.goto(url); await wait(200);
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(80);
  await page.fill('#kstCo', '港南'); await page.dispatchEvent('#kstCo', 'change'); await wait(60);
  await page.fill('#kstQ', 'ラーメン'); await wait(80); await click('#tbb-st [data-act="kStAdd"]', 'add unit');
  await page.evaluate(() => { const k = window.Toudori.ui().start.k; k.cu = { on: true, form: 'hd', pref: 13, capital: '', cash: '', debt: '', hqLand: false, eco: 'normal', fx: 148, founded: '' }; window.Toudori.render(); });
  await wait(100);
  const uIn = await page.$$eval('.sgfield [data-ch="kSgUNm"]', es => es.map(e => e.dataset.t));
  if (uIn.length !== 2) errors.push(`事業会社の社名の欄が2つない（${uIn.length}）`);
  await typeName(`[data-ch="kSgUNm"][data-t="${uIn[0]}"]`, '港南リテール');
  const uOwner = await page.$eval('[data-act="kSgAdd"][data-owner^="u:"]', e => e.dataset.owner);
  await addCo({ owner: uOwner, units: ['弁当'] });
  await click('[data-act="kSgFamily"]', '親会社の名前をつける（持株会社）');
  const k2 = await page.evaluate(() => { const k = window.Toudori.ui().start.k; return { un: Object.assign({}, k.cu.uNames), g: k.grp.map(e => e.name) }; });
  console.log('持株会社の社名', JSON.stringify(k2));
  if (k2.un[uIn[0]] !== '港南リテール') errors.push('事業会社に入れた社名が残らない');
  if (!k2.un[uIn[1]] || !/^港南/.test(k2.un[uIn[1]])) errors.push('空欄の事業会社に親会社の名前がつかない');
  if (!k2.g[0] || !/^港南/.test(k2.g[0])) errors.push('事業会社の下の会社に親会社の名前がつかない');
  // 持ち主の選択肢にも、事業会社の社名が出る
  await click(`[data-act="kSgEdit"]`, '設定（持株会社）');
  const ownOpts = await page.$$eval('[data-ch="kSgOwner"] option', os => os.map(o => o.textContent).join('|'));
  if (!/港南リテール株式会社/.test(ownOpts)) errors.push(`持ち主の選択肢に事業会社の社名が出ない（${ownOpts}）`);
  await closeModals();
  await hscroll('hd start'); await shot('02_hd');
  await page.fill('#kstSeed', '4');
  await click('[data-act="kStart"]', 'start hd');
  await waitStart();
  subs = await page.evaluate(() => window.Toudori.G.group.subs.map(s => ({ n: s.name, kind: s.kind, p: s.parent || null })));
  console.log('持株会社の就任', JSON.stringify(subs));
  if (!subs.some(s => s.kind === 'hd' && s.n === '港南リテール株式会社')) errors.push('事業会社が決めた社名でできない');
  if (!subs.some(s => s.kind === 'hd' && s.n === k2.un[uIn[1]])) errors.push('親会社の名前をつけた事業会社がない');
  if (!subs.some(s => s.kind === 'start' && s.p && s.n === k2.g[0])) errors.push('事業会社の下の会社が決めた社名でできない');
  chk = await page.evaluate(() => window.Toudori.check());
  if (chk.length) errors.push('持株会社の帳簿のチェック：' + chk[0]);
  // 社名をすべて空欄に戻す
  await page.evaluate(() => { localStorage.clear(); });
  await page.goto(url); await wait(200);
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(80);
  await addCo({ units: ['倉庫'] });
  await click('[data-act="kSgFamily"]', '名前をつける');
  await click('[data-act="kSgNmClear"]', '空欄に戻す');
  g = await grp();
  if (g.some(e => e.name)) errors.push('「社名をすべて空欄に戻す」で空にならない');

  /* 3. 出世モード：会社の概要をくわしく決めて、グループ会社に社名をつけて入る */
  await page.evaluate(() => { localStorage.clear(); });
  await page.goto(url); await wait(200);
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  const kcBox = await page.$('[data-act="shStKc"][data-v="1"]');
  if (!kcBox) errors.push('出世モードに「会社の概要をくわしく決める」がない');
  else {
    await kcBox.click(); await wait(120);
    await page.fill('#sstCo', '白銀電機'); await page.dispatchEvent('#sstCo', 'change'); await wait(60);
    await addCo({ units: ['物流'] });
    await addCo({ units: ['倉庫'] });
    g = await grp();
    await typeName(`[data-ch="kSgNm"][data-id="${g[0].id}"]`, '白銀ロジ');
    await click('[data-act="kSgFamily"]', '親会社の名前をつける（出世）');
    g = await grp();
    console.log('出世の社名', JSON.stringify(g.map(e => e.name)));
    if (g[0].name !== '白銀ロジ') errors.push('出世モードで社名が残らない');
    if (!/^白銀電機/.test(g[1].name || '')) errors.push(`出世モードで、履歴書の会社の名前から社名がつかない（${g[1].name}）`);
    const org = await page.$('[data-act="shStOrg"][data-v="sub"]');
    if (org) { await org.click(); await wait(80); }
    await hscroll('sh start'); await shot('03_sh');
    await page.fill('#sstName', '汐見 花子'); await page.fill('#sstSeed', '6');
    await click('[data-act="shStart"]', 'sh start'); await wait(400); await closeModals();
    const co = await page.evaluate(() => { const G = window.Toudori.G; return G && G.co ? (G.org === 'sub' ? G.co.sub : G.co.name) : null; });
    console.log('出世：入った会社', co);
    if (!co || !/白銀ロジ/.test(co)) errors.push(`出世モードで、決めた社名のグループ会社に入らない（${co}）`);
  }

  console.log(errors.length ? `NG ${errors.length}件\n` + errors.slice(0, 20).join('\n') : 'OK');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
