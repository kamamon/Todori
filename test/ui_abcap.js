// 画面：突き抜けた成果（S+・昇格ポイント5.0超え）と、能力の上限の解放（上限の印・能力の棒・編集で上限を切り替え）
//   node test/ui_abcap.js [--mobile] [--shots]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tag = 'cap' + (mobile ? '_m' : '');
if (doShots && !fs.existsSync(out)) fs.mkdirSync(out);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/fonts.googleapis.com/**', r => r.abort());
  await page.route('**/fonts.gstatic.com/**', r => r.abort());
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForTimeout(250);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async n => { if (doShots) await page.screenshot({ path: path.join(out, `${tag}_${n}.png`), fullPage: true }); };
  const overflow = async n => { const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`); };
  const text = () => page.evaluate(() => document.querySelector('#main').textContent);
  const closeAll = async () => { for (let k = 0; k < 8; k++) { if (!(await page.$('#modal-root .modal'))) break; const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); } };

  /* 出世モード */
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  await page.fill('#sstName', '汐見 花子');
  await page.click('[data-act="shStart"]'); await wait(300);
  await closeAll();
  // 1. 突き抜けた成果の見込み（デスク）
  await page.evaluate(() => { const T = window.Toudori; T.G.q.gy = 40; T.ui().tab = 's_desk'; T.render(); });
  await wait(120);
  const d1 = await text();
  if (!/S\+/.test(d1) || !/突き抜けた成果/.test(d1)) errors.push('デスクに、突き抜けた成果（S+）の見込みが出ない');
  if (!(await page.$('.sh-g-z.gSp'))) errors.push('成果の目盛りに、S+の帯がない');
  await overflow('デスク'); await shot('desk');
  // 2. 半期の評価の知らせ
  await page.evaluate(() => { const T = window.Toudori; T.G.q.gy = 0; T.show('sQuarter', { rep: { eval: { g: 'S', avg: 80, diff: 26, pts: 7, over: 2, young: false }, gains: {}, parts: [], total: 80, line: 54 } }); });
  await wait(150);
  const q1 = await page.evaluate(() => document.querySelector('.modal') ? document.querySelector('.modal').textContent : '');
  if (!/S\+/.test(q1) || !/突き抜けた成果で\+2\.0/.test(q1)) errors.push(`半期の評価の知らせに、5.0を超えたポイントが出ない`);
  await shot('quarter');
  await closeAll();
  // 見習い（3割）でも、突き抜けた成果の上乗せはそのまま（1.5を超える）
  await page.evaluate(() => { window.Toudori.show('sQuarter', { rep: { eval: { g: 'S', avg: 80, diff: 26, pts: 3.5, over: 2, young: true }, gains: {}, parts: [], total: 80, line: 54 } }); });
  await wait(150);
  const q2 = await page.evaluate(() => document.querySelector('.modal') ? document.querySelector('.modal').textContent : '');
  if (!/\+3\.5/.test(q2) || !/上乗せはそのまま/.test(q2)) errors.push('見習いの半期の評価で、上乗せがそのまま入ることが出ない');
  await closeAll();
  // 3. 能力の上限
  await page.evaluate(() => { const T = window.Toudori; T.G.abCap = { nego: 110 }; T.G.ab.nego = 104; T.ui().tab = 's_abil'; T.render(); });
  await wait(120);
  const a1 = await text();
  if (!/上限110/.test(a1)) errors.push('能力の画面に、解放した上限が出ない');
  if (!(await page.$('.sh-ab-bar i.over'))) errors.push('99を超えた能力の棒の色が変わらない');
  await overflow('能力'); await shot('abil');
  // 4. 編集で上限を切り替える
  await page.click('[data-act="tkEdOpen"]'); await wait(150);
  const capBtn = await page.$('[data-act="tkEdCap"][data-k="plan"]');
  if (!capBtn) errors.push('編集に、上限の切り替えがない');
  else {
    await capBtn.click(); await wait(80);
    const lab = await page.evaluate(() => document.querySelector('[data-act="tkEdCap"][data-k="plan"]').textContent);
    if (!/110/.test(lab)) errors.push(`上限を押しても110にならない（${lab}）`);
    for (let i = 0; i < 6; i++) { const b = await page.$('[data-act="tkEdAb"][data-k="plan"][data-d="5"]'); if (b && await b.isEnabled()) { await b.click(); await wait(40); } }
    await shot('edit');
    await page.click('[data-act="tkEdSave"]'); await wait(150);
    const r = await page.evaluate(() => ({ cap: window.Toudori.G.abCap.plan, v: window.Toudori.G.ab.plan, chk: window.Toudori.check() }));
    if (r.cap !== (r.v > 110 ? 120 : 110)) errors.push(`編集で上限が能力に合わない（上限${r.cap}・能力${r.v}）`);
    if (!(r.v <= 120)) errors.push(`120を超えて能力を上げられる（${r.v}）`);
    if (r.chk.length) errors.push('整合性：' + r.chk[0]);
  }
  await closeAll();
  // 5. 壁の出来事
  await page.evaluate(() => { const T = window.Toudori; T.G.abCap = {}; T.G.ab.guts = 99; T.G.abCapTry = {}; T.G.pend = { id: 'abcap_guts_1', ctx: {}, m: T.G.m }; T.ui().modal = null; T.show('sEvent'); });
  await wait(150);
  const e1 = await page.evaluate(() => document.querySelector('.modal') ? document.querySelector('.modal').textContent : '');
  if (!/胆力の壁/.test(e1)) errors.push('壁の出来事が開かない');
  await shot('event');
  await closeAll();

  /* 会社経営モード（社長） */
  await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await wait(250);
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(150);
  await page.click('[data-act="kStart"]'); await wait(600);
  await closeAll();
  await page.evaluate(() => { const T = window.Toudori; T.G.ceoP.abCap = { pres: 120 }; T.G.ceoP.ab.pres = 115; T.ui().tab = 'k_ceo'; T.render(); });
  await wait(150);
  const k1 = await text();
  if (!/上限120/.test(k1)) errors.push('社長の手帳に、解放した上限が出ない');
  if (!(await page.$('.sh-ab-bar i.over'))) errors.push('社長の99を超えた能力の棒の色が変わらない');
  const kc = await page.evaluate(() => window.Toudori.check());
  if (kc.length) errors.push('会社経営の整合性：' + kc[0]);
  await overflow('社長の手帳'); await shot('ceo');

  console.log(errors.length ? `NG ${errors.length}件\n` + errors.join('\n') : `OK：突き抜けた成果と能力の上限の画面（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
