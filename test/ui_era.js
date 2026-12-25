// 時代の流れと幹部の自動人事の画面（会社経営モード）
//   node test/ui_era.js [--mobile] [--shots]
//   ・幹部人事の「自動人事」：入れる・方針・行うこと・案を見る・いま行う・固定
//   ・時代の流れ：2026年（まだ先進事業はない）と、時計を進めた姿（先進事業が並ぶ・始める・業種の一覧の印と説明）
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tg = 'era' + (mobile ? '_m' : '');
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
  const shot = async (n, full = false) => { if (doShots) await page.screenshot({ path: path.join(out, `${tg}_${n}.png`), fullPage: full }); };
  const overflow = async n => { const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`); };
  const click = async (sel, label) => { const e = await page.$(sel); if (!e) { errors.push(`${label}：${sel} が見つからない`); return false; } await e.click(); await wait(150); return true; };
  // 開いている画面（モーダル）を閉じる
  const closeM = async () => { for (let k = 0; k < 3; k++) { const b = await page.$('#modal-root [data-act="closeModal"]'); if (!b) break; await b.click(); await wait(120); } };
  // 新しい事業の画面の、業種を探す欄に入れる
  const search = async q => { const el = await page.$('#modal-root input.tb-q'); if (!el) { errors.push('業種を探す欄がない'); return; } await el.fill(q); await el.dispatchEvent('input'); await wait(250); };
  const bad = async (label, sel = 'body') => { const t = await page.evaluate(s => (document.querySelector(s) || document.body).textContent, sel); if (/undefined|NaN|\[object/.test(t)) errors.push(`${label}：文がおかしい（undefined/NaN）`); };

  /* 会社経営モードを始める */
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(150);
  await page.click('[data-act="kStart"]'); await wait(600);
  for (let k = 0; k < 6; k++) { const b = await page.$('.modal .mf .btn.primary'); if (!b) break; await b.click(); await wait(80); }
  await page.evaluate(() => { const T = window.Toudori; T.ui().modal = null; T.ui().tab = 'k_kanbu'; T.render(); window.scrollTo(0, 0); }); await wait(200);

  /* 1. 幹部人事の自動人事 */
  if (!(await page.$('[data-act="kKbAutoOn"]'))) errors.push('自動人事の欄がない');
  await click('[data-act="kKbAutoOn"][data-v="1"]', '自動人事を入れる');
  await click('[data-act="kKbAutoPol"][data-v="perf"]', '方針：実力主義');
  let st = await page.evaluate(() => { const A = window.Toudori.G.kanbu.auto; return { on: A.on, pol: A.pol, loanDis: !!document.querySelector('[data-ch="kKbAutoOpt"][data-k="loan"]:disabled') }; });
  if (!st.on || st.pol !== 'perf') errors.push(`自動人事の設定が入らない ${JSON.stringify(st)}`);
  if (!st.loanDis) errors.push('実力主義で出向の欄が選べてしまう');
  await click('[data-act="kKbAutoPol"][data-v="bal"]', '方針：バランス');
  // 行うことを外す・入れる
  await page.click('[data-ch="kKbAutoOpt"][data-k="hire"]'); await wait(120);
  st = await page.evaluate(() => window.Toudori.G.kanbu.auto.hire);
  if (st !== true) errors.push('中途採用の欄が入らない');
  await page.click('[data-ch="kKbAutoOpt"][data-k="hire"]'); await wait(120);
  await overflow('自動人事');
  await shot('kanbu_auto', true);
  // ポストを一つ空けて、案を見る → この案で行う
  await page.evaluate(() => { const G = window.Toudori.G; const p = G.kanbu.list.find(x => !x.gone && x.post && x.post.t === 'sec'); if (p) { p.post = null; } window.Toudori.render(); });
  await click('[data-act="kKbAutoPlan"]', '人事の案を見る');
  const plan = await page.evaluate(() => ({ n: document.querySelectorAll('.modal .kb-plan li').length, txt: document.querySelector('.modal') ? document.querySelector('.modal').textContent : '' }));
  if (!plan.txt) errors.push('人事の案が開かない');
  if (!plan.n) errors.push('空いたポストがあるのに、案が空');
  await bad('人事の案', '.modal');
  await shot('kanbu_plan');
  if (await page.$('.modal [data-act="kKbAutoNow"]')) { await page.click('.modal [data-act="kKbAutoNow"]'); await wait(200); }
  st = await page.evaluate(() => { const G = window.Toudori.G; return { log: G.kanbu.auto.log.length, vac: document.querySelectorAll('.kb-posts .neg').length, chk: window.Toudori.check() }; });
  if (!st.log) errors.push('案で行ったのに、記録が残らない');
  if (st.chk.length) errors.push('整合性：' + st.chk.slice(0, 2).join(' / '));
  // 一人の画面で固定する
  await page.evaluate(() => { const G = window.Toudori.G; const p = G.kanbu.list.find(x => !x.gone); window.Toudori.show('kKanbu', { id: p.id }); }); await wait(150);
  await click('.modal [data-act="kKbLock"]', '固定する');
  st = await page.evaluate(() => ({ lock: window.Toudori.G.kanbu.list.filter(x => x.lock).length, tag: /固定/.test(document.querySelector('.modal').textContent) }));
  if (st.lock !== 1 || !st.tag) errors.push(`固定できない ${JSON.stringify(st)}`);
  await closeM();
  await bad('幹部人事', '#main');

  /* 2. 時代の流れ（就任の時点） */
  await page.evaluate(() => { const T = window.Toudori; T.ui().tab = 'k_era'; T.render(); window.scrollTo(0, 0); }); await wait(200);
  st = await page.evaluate(() => ({ items: document.querySelectorAll('.ke-item').length, soon: document.querySelectorAll('.ke-soon li').length, fade: document.querySelectorAll('.ke-fade tbody tr').length }));
  if (st.items) errors.push('就任の時点なのに先進事業が並んでいる');
  if (st.soon < 5) errors.push('これから実用化される事業が出ない');
  if (st.fade < 3) errors.push(`衰えていく業種の表が出ない（${st.fade}）`);
  await click('[data-act="kEraFadeAll"]', '衰えていく業種をすべて表示');
  st.fade = await page.evaluate(() => document.querySelectorAll('.ke-fade tbody tr').length);
  if (st.fade < 80) errors.push(`すべて表示で、衰えていく業種が増えない（${st.fade}）`);
  await click('[data-act="kEraSoonMore"]', 'これからをもっと見る');
  st.soon = await page.evaluate(() => document.querySelectorAll('.ke-soon li').length);
  if (st.soon < 30) errors.push(`これからの技術がもっと見るで増えない（${st.soon}）`);
  await bad('時代の流れ（就任の時点）', '#main');
  await overflow('時代の流れ（就任の時点）');
  await shot('era_start0', true);
  // 新しい事業を始める：まだ生まれていない先進事業は、探しても出ない
  await page.evaluate(() => { const T = window.Toudori; T.ui().kNU = { sel: null, sc: 1, plan: null }; T.show('kNewUnit'); }); await wait(150);
  await search('核融合');
  st = await page.evaluate(() => [...document.querySelectorAll('.modal .tbt b')].map(b => b.textContent));
  if (!st.length) errors.push('「核融合」で探しても、業種が一つも出ない');
  if (st.some(t => /核融合発電所の運営（商用炉）/.test(t))) errors.push('まだ生まれていない先進事業が、一覧に出ている');
  await closeM();

  /* 3. 時計を進めた姿（2042年。画面を見るためだけに月を進める） */
  const m0 = await page.evaluate(() => window.Toudori.G.m);
  await page.evaluate(() => { const T = window.Toudori; T.G.m = 16 * 12; T.ui().tab = 'k_era'; T.render(); window.scrollTo(0, 0); }); await wait(250);
  st = await page.evaluate(() => ({ items: document.querySelectorAll('.ke-item').length, badge: !!document.querySelector('[data-tab="k_era"] .badge') }));
  if (st.items !== 10) errors.push(`2042年の先進技術の一覧が10件でない（${st.items}）`);
  // 技術の事業を開く（本業・製造・研究の受託など）
  await click('.ke-item [data-act="kEraOpen"]', '事業を見る');
  st.biz = await page.evaluate(() => ({ n: document.querySelectorAll('.ke-biz li').length, start: document.querySelectorAll('.ke-biz [data-act="kEraStart"]').length }));
  if (!(st.biz.n >= 8)) errors.push(`技術の事業が並ばない（${st.biz.n}）`);
  if (!st.biz.start) errors.push('技術の事業に「始める」がない');
  await shot('era_biz', true);
  await click('.ke-item [data-act="kEraOpen"]', '閉じる');
  await click('[data-act="kEraMore"]', 'もっと見る');
  st.items = await page.evaluate(() => document.querySelectorAll('.ke-item').length);
  if (st.items < 30) errors.push(`もっと見るで増えない（${st.items}）`);
  await bad('時代の流れ（2042年）', '#main');
  await overflow('時代の流れ（2042年）');
  await shot('era_2042', true);
  // 分野で絞る
  await click('[data-act="kEraF"][data-v="space"]', '分野：宇宙');
  st = await page.evaluate(() => document.querySelectorAll('.ke-item').length);
  if (!(st > 0 && st < 20)) errors.push(`分野で絞れない（${st}）`);
  // 始める → 新しい事業の画面で選ばれ、先進事業の説明が出る
  await click('.ke-item [data-act="kEraStart"]', '始める');
  st = await page.evaluate(() => ({ sel: window.Toudori.ui().kNU && window.Toudori.ui().kNU.sel, note: !!document.querySelector('.modal .ke-note.adv'), tag: [...document.querySelectorAll('.modal .tbt .tag')].some(t => /先進/.test(t.textContent)) }));
  if (!st.sel) errors.push('「始める」で新しい事業の画面が開かない');
  if (!st.note) errors.push('新しい事業の画面に、先進事業の説明が出ない');
  await bad('新しい事業（先進事業）', '.modal');
  await overflow('新しい事業（先進事業）');
  await shot('era_start');
  // 業種の一覧：探すと先進の印、衰退期の印
  await search('ガソリンスタンド');
  st = await page.evaluate(() => [...document.querySelectorAll('.modal .tbt .tag')].map(t => t.textContent));
  if (!st.some(t => /衰退期/.test(t))) errors.push(`衰退期の業種に印が出ない（${st.join('、')}）`);
  await search('印章店');
  st = await page.evaluate(() => [...document.querySelectorAll('.modal .tbt b')].map(b => b.textContent));
  if (st.some(t => /印章店/.test(t))) errors.push('役目を終えた業種（はんこ）が、新しい事業の一覧に出ている');
  await closeM();
  await page.evaluate(m => { const T = window.Toudori; T.G.m = m; T.ui().tab = 'k_dash'; T.render(); }, m0); await wait(150);

  /* 4. 1か月進めても崩れない */
  await page.evaluate(() => { const T = window.Toudori; T.ui().modal = null; T.advance(); T.ui().modal = null; T.render(); }); await wait(300);
  st = await page.evaluate(() => window.Toudori.check());
  if (st.length) errors.push('1か月進めたあとの整合性：' + st.slice(0, 2).join(' / '));

  console.log(errors.length ? 'NG\n' + errors.join('\n') : `OK（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
