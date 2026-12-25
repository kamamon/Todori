// カスタムスタートで時代を先取りして、先進事業から始める（会社経営モードの開始の画面）
//   node test/ui_era_start.js [--mobile] [--shots]
//   ・先取りを入れていないときは、業種を選ぶ一覧に先進事業が出ない
//   ・カスタムスタートの「先進事業でも始める」を入れると、一覧とおすすめに先進事業が出る（印・説明つき）
//   ・カスタムスタートを外すと、選んでいた先進事業は事業から外れる
//   ・先進事業で始めると、あなたの会社が先がけて手がけてきた形（先取り）になり、時代の流れの画面にも出る
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tg = 'erast' + (mobile ? '_m' : '');
if (doShots && !fs.existsSync(out)) fs.mkdirSync(out);
const T = '核融合発電所の運営（商用炉）';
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
  const shot = async (n, full = false) => { if (doShots) await page.screenshot({ path: path.join(out, `${tg}_${n}.png`), fullPage: full }); };
  const overflow = async n => { const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`); };
  const bad = async (label, sel = 'body') => { const t = await page.evaluate(s => (document.querySelector(s) || document.body).textContent, sel); if (/undefined|NaN|\[object/.test(t)) errors.push(`${label}：文がおかしい（undefined/NaN）`); };
  const search = async q => { const el = await page.$('#kstQ'); if (!el) { errors.push('業種を探す欄がない'); return; } await el.fill(q); await el.dispatchEvent('input'); await wait(250); };
  const names = () => page.evaluate(() => [...document.querySelectorAll('.tb[data-ctx="st"] .tbt b')].map(b => b.textContent));
  const chosen = () => page.evaluate(() => window.Toudori.ui().start.k.units.map(x => x.type));

  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(200);
  // 1. 先取りなし：先進事業は出ない
  await search('核融合');
  let st = await names();
  if (!st.length) errors.push('「核融合」で探しても、業種が出ない');
  if (st.includes(T)) errors.push('先取りを入れていないのに、先進事業が一覧に出る');
  // 2. カスタムスタートの「先進事業でも始める」
  await page.evaluate(() => { const d = document.querySelector('details.custom'); if (d) d.open = true; });
  const cb = await page.$('[data-ch="kCuAdv"]');
  if (!cb) errors.push('「先進事業でも始める」の欄がない');
  else { await cb.click(); await wait(250); } // 押すと画面を描き直す（check は使えない）
  st = await page.evaluate(() => ({ on: window.Toudori.ui().start.k.cu.on, adv: window.Toudori.ui().start.k.cu.adv, chips: [...document.querySelectorAll('.chips .chip')].filter(c => /年ごろ/.test(c.textContent)).length }));
  if (!st.on || !st.adv) errors.push(`先取りが入らない ${JSON.stringify(st)}`);
  if (st.chips < 6) errors.push(`先進事業のおすすめが出ない（${st.chips}）`);
  await search('核融合');
  st = await names();
  if (!st.includes(T)) errors.push('先取りを入れたのに、先進事業が一覧に出ない');
  const tagOk = await page.evaluate(t => [...document.querySelectorAll('.tb[data-ctx="st"] .tbt')].some(r => r.textContent.includes(t) && /先進・ふつうは2041年ごろ/.test(r.textContent)), T);
  if (!tagOk) errors.push('先進事業に「ふつうは◯年ごろ」の印がない');
  await overflow('開始の画面（先取り）');
  await shot('list', true);
  // くわしく：先取りの説明
  await page.evaluate(t => window.Toudori.show('kTypeInfo', { v: t, ctx: 'st' }), T); await wait(150);
  st = await page.evaluate(() => !!document.querySelector('#modal-root .ke-note.adv') && /先がけて/.test(document.querySelector('#modal-root .ke-note.adv').textContent));
  if (!st) errors.push('くわしくに、先取りの説明が出ない');
  await bad('くわしく（先進事業）', '#modal-root');
  { const b = await page.$('#modal-root [data-act="closeModal"]'); if (b) { await b.click(); await wait(120); } }
  // 選ぶ → カスタムスタートを外すと外れる → 入れ直して選ぶ
  await page.click(`.tb[data-ctx="st"] [data-act="kStPick"][data-v="${T}"]`); await wait(200);
  st = await chosen();
  if (!st.includes(T)) errors.push('先進事業を選べない');
  await page.evaluate(() => { const d = document.querySelector('details.custom'); if (d) d.open = true; });
  await page.click('[data-ch="kCuOn"]'); await wait(200); // 外す
  st = await chosen();
  if (st.includes(T)) errors.push('カスタムスタートを外しても、先進事業が事業に残る');
  await page.evaluate(() => { const d = document.querySelector('details.custom'); if (d) d.open = true; });
  await page.click('[data-ch="kCuOn"]'); await wait(200); // 入れ直す
  await page.click(`[data-act="kStPick"][data-v="${T}"]`); await wait(200);
  st = await chosen();
  if (st.join() !== T) errors.push(`先進事業だけで始められない（${st.join('・')}）`);
  await bad('開始の画面', '.setup');
  // 3. 始める
  await page.click('[data-act="kStart"]'); await wait(900);
  for (let k = 0; k < 6; k++) { const b = await page.$('.modal .mf .btn.primary'); if (!b) break; await b.click(); await wait(80); }
  st = await page.evaluate(t => { const G = window.Toudori.G; return { type: G.units.map(u => u.type), early: !!(G.era && G.era.early && G.era.early[t] !== undefined), news: G.news.some(n => /時代を先取り/.test(n.t)), chk: window.Toudori.check() }; }, T);
  if (!st.type.includes(T)) errors.push('先進事業の会社で始まらない');
  if (!st.early) errors.push('先取りの記録がない');
  if (!st.news) errors.push('先取りの知らせがない');
  if (st.chk.length) errors.push('整合性：' + st.chk.slice(0, 2).join(' / '));
  // 時代の流れ：先取りした事業が並ぶ
  await page.evaluate(() => { const T2 = window.Toudori; T2.ui().modal = null; T2.ui().tab = 'k_era'; T2.render(); window.scrollTo(0, 0); }); await wait(200);
  st = await page.evaluate(t => [...document.querySelectorAll('.ke-item')].filter(li => li.textContent.includes(`「${t}」`) && /先取り/.test(li.textContent)).length, T);
  if (st !== 1) errors.push('時代の流れの画面に、先取りした事業が出ない');
  await bad('時代の流れ（先取り）', '#main');
  await overflow('時代の流れ（先取り）');
  await shot('era', true);
  // 1か月進めても崩れない
  await page.evaluate(() => { const T2 = window.Toudori; T2.ui().modal = null; T2.ui().tab = 'k_dash'; T2.render(); T2.advance(); T2.ui().modal = null; T2.render(); }); await wait(300);
  st = await page.evaluate(() => window.Toudori.check());
  if (st.length) errors.push('1か月進めたあとの整合性：' + st.slice(0, 2).join(' / '));
  await bad('社長室', '#main');

  console.log(errors.length ? 'NG\n' + errors.join('\n') : `OK（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
