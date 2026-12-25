// カスタムで能力を120まで決められることと、遊んでいる途中の能力の編集を Playwright で確かめる
//   node test/ui_ab120.js [--mobile] [--shots]
//   ・出世モード：カスタムで「すべて120」→ 入社 → 上限120の形で始まる → 能力の画面の「編集」とメニューから書き換える
//   ・会社経営：社長を「自分で決める」で120まで → 就任 → 社長の手帳とメニューから書き換える
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tag = 'ab120' + (mobile ? '_m' : '');
if (doShots && !fs.existsSync(out)) fs.mkdirSync(out);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/fonts.googleapis.com/**', r => r.abort());
  await page.route('**/fonts.gstatic.com/**', r => r.abort());
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForTimeout(250);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async (n, full = false) => { if (doShots) await page.screenshot({ path: path.join(out, `${tag}_${n}.png`), fullPage: full }); };
  const screenErr = async n => {
    const t = await page.evaluate(() => { const e = document.querySelector('#main .callout.bad, #modal-root .mb'); return e && /エラー/.test(e.textContent) ? e.textContent.slice(0, 200) : ''; });
    if (t) errors.push(`${n}: ${t}`);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`);
    const bad = await page.evaluate(() => /undefined|NaN|\[object/.test((document.querySelector('#modal-root .modal') || document.querySelector('#main') || document.querySelector('.startwrap') || document.body).textContent));
    if (bad) errors.push(`${n}: 文がおかしい（undefined/NaN）`);
  };
  const closeModals = async () => { for (let i = 0; i < 8; i++) { const b = await page.$('#modal-root [data-act="closeModal"]'); if (!b) break; await b.click(); await wait(80); } };
  const tab = async t => { await page.evaluate(x => { window.Toudori.ui().tab = x; window.Toudori.render(); window.scrollTo(0, 0); }, t); await wait(150); await screenErr(t); };
  // 編集の画面で、能力の数字を打ち込む
  const typeAb = async (k, v) => { const el = await page.$(`#modal-root [data-ch="tkEdAbIn"][data-k="${k}"]`); if (!el) { errors.push(`編集に${k}の入力欄がない`); return; } await el.fill(String(v)); await el.dispatchEvent('change'); await wait(80); };
  const capLabel = k => page.evaluate(x => { const b = document.querySelector(`#modal-root [data-act="tkEdCap"][data-k="${x}"]`); return b ? b.textContent : ''; }, k);

  /* 1. 出世モード：カスタムで120まで */
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  await page.check('[data-ch="shStCustom"]'); await wait(120);
  if (!(await page.$('[data-act="shCuAll"][data-v="120"]'))) errors.push('出世のカスタムに「すべて120」がない');
  await page.click('[data-act="shCuAll"][data-v="110"]'); await wait(60);
  // ＋5を押していくと120で止まる
  for (let i = 0; i < 4; i++) { const b = await page.$('[data-act="shCu"][data-k="lead"][data-d="5"]'); if (b && await b.isEnabled()) { await b.click(); await wait(40); } }
  let st = await page.evaluate(() => ({ lead: window.Toudori.ui().start.s.cu.lead, dis: !!document.querySelector('[data-act="shCu"][data-k="lead"][data-d="5"]:disabled'), tag: /上限120/.test(document.querySelector('.sh-rireki').textContent) }));
  if (st.lead !== 120 || !st.dis) errors.push(`出世のカスタムで120まで上げられない／120を超えられる（${JSON.stringify(st)}）`);
  if (!st.tag) errors.push('出世のカスタムで、100を超えた能力に上限の印が出ない');
  await page.click('[data-act="shCu"][data-k="plan"][data-d="-5"]'); await wait(60); // 企画は105（上限110）
  await screenErr('sh start'); await shot('01_sh_start', true);
  await page.fill('#sstName', '汐見 花子'); await page.fill('#sstSeed', '5');
  await page.click('[data-act="shStart"]'); await wait(300); await closeModals();
  st = await page.evaluate(() => { const G = window.Toudori.G; return { lead: G.ab.lead, plan: G.ab.plan, cap: Object.assign({}, G.abCap), chk: window.Toudori.check() }; });
  if (st.lead !== 120 || st.plan !== 105) errors.push(`入社のときの能力が決めたとおりでない（統率${st.lead}・企画${st.plan}）`);
  if (st.cap.lead !== 120 || st.cap.plan !== 110 || st.cap.anal !== 110) errors.push(`100を超えた能力の上限が解放されていない（${JSON.stringify(st.cap)}）`);
  if (st.chk.length) errors.push('出世：入社のときの整合性：' + st.chk[0]);
  // 能力の画面：上に「編集する」がある
  await tab('s_abil'); await shot('02_sh_abil', true);
  if (!/上限120/.test(await page.evaluate(() => document.querySelector('#main').textContent))) errors.push('能力の画面に、上限120の印が出ない');
  if (!(await page.$('#main .row [data-act="tkEdOpen"]'))) errors.push('能力の画面の上に、編集のボタンがない');
  // 四半期を進めても、120を超えない・上限より下に戻らない
  for (let i = 0; i < 3; i++) {
    const go = await page.$('[data-act="shAdvanceGo"]');
    if (go) { await go.click(); await wait(200); }
    for (let k = 0; k < 6; k++) { const ch = await page.$('#modal-root [data-act="shChoose"]'); if (ch) { await ch.click(); await wait(120); } const b = await page.$('#modal-root [data-act="closeModal"]'); if (!b) break; await b.click(); await wait(80); }
  }
  st = await page.evaluate(() => { const G = window.Toudori.G; return { max: Math.max(...Object.values(G.ab)), lead: G.ab.lead, chk: window.Toudori.check() }; });
  if (!(st.max <= 120) || !(st.lead >= 115)) errors.push(`進めたあとの能力がおかしい（最大${st.max}・統率${st.lead}）`);
  if (st.chk.length) errors.push('出世：進めたあとの整合性：' + st.chk[0]);
  // 2. 途中から編集する：メニューから
  await tab('s_desk');
  await page.click('[data-act="menu"]'); await wait(100);
  if (!(await page.$('#modal-root [data-act="tkEdOpen"]'))) errors.push('出世：メニューに能力の編集がない');
  else {
    await page.click('#modal-root [data-act="tkEdOpen"]'); await wait(150);
    await typeAb('plan', 40);            // 下げる
    await typeAb('anal', 105);           // 99を超えると上限が110に上がる
    if (!/110/.test(await capLabel('anal'))) errors.push(`105にしても上限が110にならない（${await capLabel('anal')}）`);
    await typeAb('nego', 999);           // 120で止まる
    if (!/120/.test(await capLabel('nego'))) errors.push('120にしても上限が120にならない');
    await page.click('#modal-root [data-act="tkEdAb"][data-k="exec"][data-d="1"]'); await wait(60);
    await screenErr('sh edit'); await shot('03_sh_edit', false);
    const exec0 = await page.evaluate(() => +document.querySelector('#modal-root [data-ch="tkEdAbIn"][data-k="exec"]').value);
    await page.click('#modal-root [data-act="tkEdSave"]'); await wait(150);
    st = await page.evaluate(() => { const G = window.Toudori.G; return { plan: G.ab.plan, anal: G.ab.anal, nego: G.ab.nego, exec: Math.floor(G.ab.exec), cap: Object.assign({}, G.abCap), custom: G.custom, chk: window.Toudori.check() }; });
    if (st.plan !== 40 || st.anal !== 105 || st.nego !== 120 || st.exec !== exec0) errors.push(`途中の編集が入らない（${JSON.stringify(st)}・実行${exec0}）`);
    if (st.cap.anal !== 110 || st.cap.nego !== 120) errors.push(`途中の編集で上限が上がらない（${JSON.stringify(st.cap)}）`);
    if (!st.custom) errors.push('途中で編集したのに、カスタムの印がつかない');
    if (st.chk.length) errors.push('出世：編集したあとの整合性：' + st.chk[0]);
  }
  await closeModals();
  // 「すべて」と「もとに戻す」
  await tab('s_abil');
  await page.click('#main .row [data-act="tkEdOpen"]'); await wait(150);
  await page.click('#modal-root [data-act="tkEdAll"][data-v="120"]'); await wait(80);
  st = await page.evaluate(() => [...document.querySelectorAll('#modal-root [data-ch="tkEdAbIn"]')].every(e => +e.value === 120));
  if (!st) errors.push('「すべて120」が入らない');
  await page.click('#modal-root [data-act="tkEdReset"]'); await wait(80);
  st = await page.evaluate(() => +document.querySelector('#modal-root [data-ch="tkEdAbIn"][data-k="plan"]').value);
  if (st !== 40) errors.push(`「もとに戻す」で戻らない（${st}）`);
  await page.click('#modal-root [data-act="tkEdCancel"]'); await wait(120);

  /* 3. 会社経営：社長を120まで */
  await page.click('[data-act="menu"]'); await wait(60); await page.click('[data-act="newGameConfirm"]'); await wait(60); await page.click('[data-act="newGameGo"]'); await wait(150);
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(150);
  await page.click('[data-act="kStCeoBg"][data-v="custom"]'); await wait(80);
  if (!(await page.$('[data-act="kStCeoCuAll"][data-v="120"]'))) errors.push('社長のカスタムに「すべて120」がない');
  await page.click('[data-act="kStCeoCuAll"][data-v="110"]'); await wait(60);
  for (let i = 0; i < 4; i++) { const b = await page.$('[data-act="kStCeoCu"][data-k="nego"][data-d="5"]'); if (b && await b.isEnabled()) { await b.click(); await wait(40); } }
  st = await page.evaluate(() => window.Toudori.ui().start.k.ceoCu.nego);
  if (st !== 120) errors.push(`社長のカスタムで120まで上げられない（${st}）`);
  await screenErr('ks start'); await shot('04_ks_start', true);
  await page.fill('#kstCeo', '山田 一郎'); await page.fill('#kstSeed', '7');
  await page.click('[data-act="kStart"]'); await wait(500); await closeModals();
  st = await page.evaluate(() => { const P = window.Toudori.G.ceoP; return { nego: P.ab.nego, plan: P.ab.plan, cap: Object.assign({}, P.abCap), chk: window.Toudori.check() }; });
  if (st.nego !== 120 || st.plan !== 110) errors.push(`就任のときの社長の能力が決めたとおりでない（${st.nego}・${st.plan}）`);
  if (st.cap.nego !== 120 || st.cap.plan !== 110) errors.push(`社長の上限が解放されていない（${JSON.stringify(st.cap)}）`);
  if (st.chk.length) errors.push('会社：就任のときの整合性：' + st.chk[0]);
  // 社長の手帳の「能力」から編集
  await tab('k_ceo'); await shot('05_ks_ceo', true);
  if (!/上限120/.test(await page.evaluate(() => document.querySelector('#main').textContent))) errors.push('社長の手帳に、上限120の印が出ない');
  await page.click('#main [data-act="tkEdOpen"]'); await wait(150);
  await typeAb('nego', 60);
  await typeAb('stam', 118);
  await screenErr('ks edit'); await shot('06_ks_edit', false);
  await page.click('#modal-root [data-act="tkEdSave"]'); await wait(150);
  st = await page.evaluate(() => { const P = window.Toudori.G.ceoP; return { nego: P.ab.nego, stam: P.ab.stam, cap: Object.assign({}, P.abCap), chk: window.Toudori.check() }; });
  if (st.nego !== 60 || st.stam !== 118 || st.cap.stam !== 120) errors.push(`社長の途中の編集が入らない（${JSON.stringify(st)}）`);
  if (st.chk.length) errors.push('会社：編集したあとの整合性：' + st.chk[0]);
  // メニューからも開ける
  await page.click('[data-act="menu"]'); await wait(100);
  if (!(await page.$('#modal-root [data-act="tkEdOpen"]'))) errors.push('会社：メニューに社長の能力の編集がない');
  else { await page.click('#modal-root [data-act="tkEdOpen"]'); await wait(150); if (!(await page.$('#modal-root [data-ch="tkEdAbIn"]'))) errors.push('会社：メニューから編集の画面が開かない'); await page.click('#modal-root [data-act="tkEdCancel"]'); await wait(100); }
  // 1か月進めても崩れない
  await page.evaluate(() => { const T = window.Toudori; T.ui().modal = null; T.advance(); T.ui().modal = null; T.render(); }); await wait(300);
  st = await page.evaluate(() => { const P = window.Toudori.G.ceoP; return { max: Math.max(...Object.values(P.ab)), chk: window.Toudori.check() }; });
  if (!(st.max <= 120)) errors.push(`社長の能力が120を超えた（${st.max}）`);
  if (st.chk.length) errors.push('会社：1か月進めたあとの整合性：' + st.chk[0]);

  console.log(errors.length ? 'NG\n' + errors.join('\n') : `OK：能力120と途中の編集（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
