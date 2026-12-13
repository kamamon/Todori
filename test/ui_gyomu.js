// 業務の画面：会社経営モードのタブ「業務」と、出世モードのデスクの「今期の業務」で、9つの型の業務票を操作して決める
//   node test/ui_gyomu.js [--mobile] [--shots]
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tag = 'gy' + (mobile ? '_m' : '');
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
  const overflow = async n => { const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`); };
  // 描き直しで要素が入れ替わるので、1回ごとに探し直す（k 番目の押せるもの）
  const clickAll = async (sel, max = 1) => { let n = 0; for (let k = 0; k < max; k++) { const els = await page.$$(sel); const en = []; for (const e of els) if (await e.isEnabled()) en.push(e); const e = en[sel.includes('aria-pressed="false"') || sel.includes('not([disabled])') ? 0 : k]; if (!e) break; await e.click(); await wait(60); n++; } return n; };
  /* 業務票を型ごとに操作して決める */
  async function work(m, label) {
    await wait(120);
    if (!(await page.$('.modal .gy-brief'))) { errors.push(`${label}：業務票が開かない`); return false; }
    await clickAll('.gy-inv .btn', 1);
    if (m === 'pick') await clickAll('.gy-opt', 1);
    else if (m === 'num') { await clickAll('[data-act="gyNumStep"][data-d="1"]', 1); await clickAll('[data-act="gyNumStep"][data-d="1"]', 1); }
    else if (m === 'mix') await clickAll('.gy-item:not([disabled])', 1);
    else if (m === 'rank') { for (let i = 0; i < 4; i++) await clickAll('.gy-opt:not([disabled])[aria-pressed="false"]', 1); }
    else if (m === 'find') await clickAll('.gy-row', 2);
    else if (m === 'nego') { await clickAll('[data-act="gyNegoOffer"]', 1); if (await page.$('[data-act="gyNegoAcc"]')) await clickAll('[data-act="gyNegoAcc"]', 1); }
    else if (m === 'resp') { for (let i = 0; i < 3 && (await page.$('.gy-choice')); i++) await clickAll('.gy-choice', 1); }
    else if (m === 'alloc') { await clickAll('[data-act="gyAlloc"][data-i="0"][data-d="-1"]', 1); await clickAll('[data-act="gyAlloc"][data-i="1"][data-d="1"]', 1); }
    else if (m === 'seq') await clickAll('[data-act="gySeq"][data-k="0"][data-d="1"]', 1);
    await overflow(`${label} 業務票`);
    await shot(`${label}_form`);
    const doBtn = await page.$('[data-act="gyDo"]');
    if (!doBtn || !(await doBtn.isEnabled())) { const why = await page.evaluate(() => (document.querySelector('.gy-why') || {}).textContent); errors.push(`${label}：決められない（${why}）`); await page.click('.modal [data-act="closeModal"]'); return false; }
    await doBtn.click(); await wait(150);
    if (!(await page.$('.modal .gy-res'))) { errors.push(`${label}：決めたあとの結果が出ない`); return false; }
    const txt = await page.evaluate(() => document.querySelector('.modal').textContent);
    if (/undefined|NaN|\{[a-z]+\}/.test(txt)) errors.push(`${label}：結果の文がおかしい`);
    await overflow(`${label} 結果`);
    await shot(`${label}_res`);
    await page.click('.modal .mf [data-act="closeModal"]'); await wait(80);
    return true;
  }

  /* 1. 会社経営モード */
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(150);
  await page.click('[data-act="kStart"]'); await wait(600);
  for (let k = 0; k < 6; k++) { const b = await page.$('.modal .mf .btn.primary'); if (!b) break; await b.click(); await wait(80); }
  await page.evaluate(() => { window.Toudori.ui().tab = 'k_gyo'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(200);
  const kInfo = await page.evaluate(() => ({ cards: document.querySelectorAll('.gy-card').length, txt: document.querySelector('#main').textContent, badge: !!document.querySelector('[data-tab="k_gyo"] .badge') }));
  if (kInfo.cards < 4) errors.push(`会社経営：今月の業務が${kInfo.cards}件（4件のはず）`);
  if (!kInfo.badge) errors.push('会社経営：タブ「業務」に未決の数が出ない');
  await overflow('会社経営 業務の画面'); await shot('k_tab', true);
  const eng = await page.evaluate(() => { const G = window.Toudori.G; const u = G.units.find(x => !x.closedM); return window.Toudori.types && u ? null : null; });
  void eng;
  const fams = await page.evaluate(() => window.Toudori.gyFams());
  const mechs = ['pick', 'num', 'mix', 'rank', 'find', 'nego', 'resp', 'alloc', 'seq'];
  let doneK = 0;
  for (const m of mechs) {
    let ok = false;
    for (const F of fams.filter(x => x.m === m)) {
      const id = await page.evaluate(fid => window.Toudori.gyAdd(fid), F.id);
      if (!id) continue;
      await page.evaluate(id => window.Toudori.show('gyTask', { id }), id);
      ok = await work(m, `k_${m}`);
      if (ok) doneK++;
      break;
    }
    if (!ok && !fams.some(x => x.m === m)) errors.push(`型 ${m} の業務がない`);
  }
  if (doneK < 8) errors.push(`会社経営：決められた型が${doneK}つ`);
  // 一覧から開く（もともと回ってきた業務）・任せる
  await page.evaluate(() => { window.Toudori.render(); });
  const first = await page.$('.gy-card:not(.done)');
  if (first) { await first.click(); await wait(150); const dl = await page.$('[data-act="gyDeleg"]'); if (!dl) errors.push('会社経営：任せるボタンがない'); else { await dl.click(); await wait(150); if (!(await page.$('.modal .gy-res'))) errors.push('任せたあとの結果が出ない'); await page.click('.modal .mf [data-act="closeModal"]'); await wait(80); } }
  // 月を進めると、残りは任せたことになり、新しい月の業務が来る
  const before = await page.evaluate(() => window.Toudori.G.m);
  await page.evaluate(() => { const T = window.Toudori; T.ui().modal = null; T.advance(); T.ui().modal = null; T.render(); }); await wait(300);
  for (let k = 0; k < 8; k++) { if (!(await page.$('#modal-root .modal'))) break; const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); }
  const after = await page.evaluate(() => { const T = window.Toudori; T.ui().tab = 'k_gyo'; T.render(); return { m: T.G.m, n: T.G.gy.list.length, log: T.G.gy.log.length, chk: T.check() }; });
  if (after.m === before) errors.push('会社経営：月が進まない');
  if (after.n < 4) errors.push(`会社経営：新しい月の業務が${after.n}件`);
  if (after.log < 12) errors.push(`会社経営：業務の記録が少ない（${after.log}）`);
  if (after.chk.length) errors.push('会社経営：整合性 ' + after.chk[0]);
  await shot('k_tab2', true);
  // 社長室の今月やること
  await page.evaluate(() => { const T = window.Toudori; T.ui().tab = 'k_dash'; T.render(); }); await wait(150);
  if (!(await page.evaluate(() => /今月の業務が\d+件/.test(document.querySelector('#main').textContent)))) errors.push('社長室に、今月の業務が出ない');

  /* 2. 出世モード */
  await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await wait(250);
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  await page.fill('#sstName', '汐見 花子');
  await page.click('[data-act="shStart"]'); await wait(300);
  for (let k = 0; k < 6; k++) { const b = await page.$('.modal .mf .btn.primary'); if (!b) break; await b.click(); await wait(80); }
  await page.evaluate(() => { window.Toudori.ui().tab = 's_desk'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(150);
  const sCards = await page.$$('.gy-card');
  if (sCards.length !== 2) errors.push(`出世：今期の業務が${sCards.length}件（担当は2件のはず）`);
  await overflow('出世 デスク'); await shot('s_desk', true);
  let doneS = 0;
  for (const m of mechs) {
    const F = fams.find(x => x.m === m);
    const id = await page.evaluate(fid => window.Toudori.gyAdd(fid), F.id);
    if (!id) { errors.push(`出世：${m} の業務を足せない`); continue; }
    await page.evaluate(id => window.Toudori.show('gyTask', { id }), id);
    if (await work(m, `s_${m}`)) doneS++;
  }
  if (doneS < 9) errors.push(`出世：決められた型が${doneS}つ`);
  if (await page.$('[data-act="gyDeleg"]')) errors.push('出世で「任せる」が出ている');
  const sq = await page.evaluate(() => window.Toudori.G.q.gy);
  if (typeof sq !== 'number') errors.push('出世：業務の出来が今期の成果に入らない');
  await page.evaluate(() => { window.Toudori.render(); }); await wait(100);
  if (!(await page.evaluate(() => /今期の業務の出来/.test(document.querySelector('#main').textContent)))) errors.push('出世：デスクに今期の業務の出来が出ない');
  // 四半期を進める
  await page.evaluate(() => { const T = window.Toudori; T.ui().modal = null; T.advance(); }); await wait(300);
  for (let k = 0; k < 8; k++) { if (!(await page.$('#modal-root .modal'))) break; const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); }
  const s2 = await page.evaluate(() => { const T = window.Toudori; T.ui().tab = 's_desk'; T.render(); return { n: document.querySelectorAll('.gy-card').length, q: T.G.q.gy || 0, chk: T.check(), log: T.G.gy.log.length }; });
  if (s2.n !== 2) errors.push(`出世：次の四半期の業務が${s2.n}件`);
  if (s2.q !== 0) errors.push('出世：四半期を進めても、業務の出来が残っている');
  if (s2.chk.length) errors.push('出世：整合性 ' + s2.chk[0]);
  await page.evaluate(() => { const T = window.Toudori; T.ui().tab = 's_hist'; T.render(); }); await wait(120);
  if (!(await page.evaluate(() => /業務の記録/.test(document.querySelector('#main').textContent)))) errors.push('出世：経歴に業務の記録が出ない');
  await overflow('出世 経歴');

  console.log(errors.length ? `NG ${errors.length}件\n` + errors.slice(0, 25).join('\n') : `OK：業務の画面（${mobile ? 'スマホ' : 'PC'}）会社経営 ${doneK}型・出世 ${doneS}型`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
