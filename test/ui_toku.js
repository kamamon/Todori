// 特殊能力・幹部のカスタム編集・設備投資計画の画面を Playwright で操作し、エラーがないか確かめる
//   node test/ui_toku.js [--mobile] [--shots]
//   ・出世モード：カスタムで特殊能力を選んで入社 → 能力の画面の「特殊能力」→ 編集して書き換える → 身につけたときのお祝い
//   ・会社経営：社長を「自分で決める」で特殊能力を選ぶ → 社長の手帳の「特殊能力」と「経営への効き目」→ 編集
//   ・幹部人事：一人の力を編集する → 設備投資の計画を立てさせる → 翌月、取締役会の議案 → 説明・質問 → 承認
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tag = 'tk' + (mobile ? '_m' : '');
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
  };
  const closeModals = async () => { for (let i = 0; i < 8; i++) { const b = await page.$('#modal-root [data-act="closeModal"]'); if (!b) break; await b.click(); await wait(80); } };
  const tab = async t => { await page.evaluate(x => { window.Toudori.ui().tab = x; window.Toudori.render(); window.scrollTo(0, 0); }, t); await wait(150); await screenErr(t); };

  /* 1. 出世モード */
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  await page.check('[data-ch="shStCustom"]'); await wait(120);
  for (const id of ['nego2', 'nego3', 'stam4', 'kyoun']) { await page.click(`[data-act="shStTk"][data-v="${id}"]`); await wait(60); }
  await screenErr('sh start'); await shot('01_sh_start', true);
  await page.click('[data-act="shStart"]'); await wait(300); await closeModals();
  let have = await page.evaluate(() => window.Toudori.G.toku.have.slice().sort().join());
  if (have !== 'kyoun,nego3,stam4') errors.push(`入社のときの特殊能力が違う（${have}）`);
  await tab('s_abil'); await shot('02_sh_abil', true);
  if (!(await page.$('.tk-list .tk-S'))) errors.push('能力の画面に、S の特殊能力が出ていない');
  await page.click('[data-act="tkEdOpen"]'); await wait(150);
  await page.click('[data-act="tkEdTk"][data-v="pres4"]'); await wait(60);
  await page.click('[data-act="tkEdTk"][data-v="kyoun"]'); await wait(60);
  await page.click('[data-act="tkEdAb"][data-k="nego"][data-d="5"]'); await wait(60);
  await shot('03_sh_edit');
  const nego0 = await page.evaluate(() => Math.floor(window.Toudori.G.ab.nego));
  await page.click('[data-act="tkEdSave"]'); await wait(150);
  have = await page.evaluate(() => window.Toudori.G.toku.have.slice().sort().join());
  if (have !== 'nego3,pres4,stam4') errors.push(`編集した特殊能力が入らない（${have}）`);
  const nego1 = await page.evaluate(() => Math.floor(window.Toudori.G.ab.nego));
  if (nego1 !== nego0 + 5) errors.push(`編集した能力が入らない（${nego0} → ${nego1}）`);
  // 四半期を進めて、出来事にも答えられる
  for (let i = 0; i < 3; i++) {
    const go = await page.$('[data-act="shAdvanceGo"]');
    if (go) { await go.click(); await wait(200); }
    for (let k = 0; k < 6; k++) { const ch = await page.$('#modal-root [data-act="shChoose"]'); if (ch) { await ch.click(); await wait(120); } const b = await page.$('#modal-root [data-act="closeModal"]'); if (!b) break; await b.click(); await wait(80); }
  }
  await page.evaluate(() => window.Toudori.show('tkGet', { ids: ['pres4', 'nego2'] })); await wait(150);
  await shot('04_tkget');
  if (!(await page.$('.tk-get.tk-S'))) errors.push('お祝いの画面に、S の特殊能力が出ていない');
  await closeModals();
  const c1 = await page.evaluate(() => window.Toudori.check ? window.Toudori.check() : []);
  if (c1.length) errors.push('出世モードの整合性：' + c1[0]);

  /* 2. 会社経営：社長を自分で決める */
  await page.click('[data-act="menu"]'); await wait(60); await page.click('[data-act="newGameConfirm"]'); await wait(60); await page.click('[data-act="newGameGo"]'); await wait(150);
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(150);
  await page.click('[data-act="kStCeoBg"][data-v="custom"]'); await wait(80);
  for (const id of ['trust4', 'kami', 'nego1']) { await page.click(`[data-act="kStCeoTk"][data-v="${id}"]`); await wait(60); }
  await screenErr('ks start'); await shot('05_ks_start', true);
  await page.fill('#kstCeo', '山田 一郎');
  await page.fill('#kstSeed', '7');
  await page.click('[data-act="kStart"]'); await wait(500); await closeModals();
  have = await page.evaluate(() => window.Toudori.G.ceoP.toku.have.slice().sort().join());
  if (have !== 'kami,nego1,trust4') errors.push(`就任のときの特殊能力が違う（${have}）`);
  await tab('k_ceo'); await shot('06_ks_ceo', true);
  const txt = await page.evaluate(() => document.querySelector('#main').textContent);
  if (!/経営の神様/.test(txt) || !/人たらし/.test(txt)) errors.push('社長の手帳に、特殊能力が出ていない');
  await page.click('[data-act="tkEdOpen"]'); await wait(150);
  await page.click('[data-act="tkEdTk"][data-v="kami"]'); await wait(60);
  await page.click('[data-act="tkEdSave"]'); await wait(150);
  have = await page.evaluate(() => window.Toudori.G.ceoP.toku.have.slice().sort().join());
  if (have !== 'nego1,trust4') errors.push(`社長の特殊能力の編集が入らない（${have}）`);

  /* 3. 幹部の編集と、設備投資計画 */
  await tab('k_kanbu');
  // 事業の責任者がいなければ、ポストの画面から就ける
  if (!(await page.evaluate(() => window.Toudori.G.kanbu.list.some(x => !x.gone && x.post && String(x.post.key).startsWith('unit:'))))) {
    const pb = await page.$('[data-act="kKbPost"][data-v^="unit:"]');
    if (pb) { await pb.click(); await wait(150); const a = await page.$('#modal-root [data-act="kKbAssignTo"]'); if (a) { await a.click(); await wait(150); } await closeModals(); }
  }
  const head = await page.evaluate(() => { const G = window.Toudori.G; const p = G.kanbu.list.find(x => !x.gone && x.post && String(x.post.key).startsWith('unit:')); return p ? p.id : null; });
  if (!head) errors.push('事業の責任者の幹部がいない');
  else {
    await page.evaluate(id => window.Toudori.show('kKanbu', { id }), head); await wait(150);
    await page.click('#modal-root [data-act="kKbEdit"]'); await wait(150);
    await page.fill('#kbEdName', '設備 太郎');
    for (let i = 0; i < 3; i++) { await page.click('#modal-root [data-act="kKbEdAb"][data-k="plan"][data-d="5"]'); await wait(50); }
    await page.click('#modal-root [data-act="kKbEdPot"][data-v="4"]'); await wait(50);
    await shot('07_kb_edit');
    await page.click('#modal-root [data-act="kKbEdSave"]'); await wait(150);
    const p = await page.evaluate(id => { const x = window.Toudori.G.kanbu.list.find(q => q.id === id); return { n: x.name, pot: x.pot, edited: !!x.edited }; }, head);
    if (p.n !== '設備 太郎' || p.pot !== 1.6 || !p.edited) errors.push(`幹部の編集が入らない（${JSON.stringify(p)}）`);
    const cx = await page.$('#modal-root [data-act="kKbCapex"]');
    if (!cx) errors.push('事業の責任者に、設備投資の計画を頼むボタンがない');
    else {
      await cx.click(); await wait(150);
      await closeModals();
      // 月末を締める
      await page.click('[data-act="advance"]'); await wait(600);
      for (let i = 0; i < 6; i++) { const b = await page.$('#modal-root [data-act="kAdvanceNow"]'); if (b) { await b.click(); await wait(500); } await closeModals(); }
      const it = await page.evaluate(() => { const B = window.Toudori.G.board; const x = B && B.items.find(q => q.kind === 'capex' && q.status === 'open'); return x ? x.id : null; });
      if (!it) errors.push('頼んだ設備投資計画が、取締役会に上がっていない');
      else {
        await tab('k_board'); await shot('08_board', true);
        await page.evaluate(id => window.Toudori.show('kBoard', { id }), it); await wait(200);
        const mt = await page.evaluate(() => document.querySelector('#modal-root').textContent);
        if (!/設備投資計画/.test(mt) || !/稼働/.test(mt)) errors.push('設備投資計画の説明が出ていない');
        const q = await page.$('#modal-root [data-act="kBoardAsk"]'); if (q) { await q.click(); await wait(120); }
        await shot('09_board_capex');
        // お金を足して承認
        await page.evaluate(() => { const G = window.Toudori.G; G.bal.cash = (G.bal.cash || 0); });
        await page.click('#modal-root [data-act="kBoardDec"][data-d="ok"]'); await wait(200);
        const st = await page.evaluate(id => window.Toudori.G.board.items.find(x => x.id === id).status, it);
        if (st === 'open') { const toast = await page.evaluate(() => [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' / ')); if (!/現預金が足りません/.test(toast)) errors.push('設備投資計画を承認できない：' + toast); await closeModals(); }
      }
    }
  }
  const c2 = await page.evaluate(() => window.Toudori.check());
  if (c2.length) errors.push('会社経営の整合性：' + c2[0]);
  console.log(errors.length ? errors.join('\n') : `OK：特殊能力・幹部の編集・設備投資計画の画面（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
