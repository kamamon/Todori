// 出世モード（会社で出世する）の画面を Playwright で一通り操作し、エラーがないか確かめる
//   node test/ui_shusse.js [--mobile] [--dark] [--shots]
//   ・開始画面：出自を替えるとひな形で持ち点を使い切る。ポイントが残っていると始められない。カスタムモード
//   ・入社 → 動き方を替える → 四半期を進める → 出来事を選ぶ → 評価・辞令。各画面とメニュー・遊び方
//   ・保存して読み込むと、同じところから続く
//   ・社長に就任すると、会社経営モードに引き継げる
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const dark = process.argv.includes('--dark');
const doShots = process.argv.includes('--shots');
const tag = 'sh' + (mobile ? '_m' : '') + (dark ? '_dk' : '');
if (doShots && !fs.existsSync(out)) fs.mkdirSync(out);
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: dark ? 'dark' : 'light' } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route('**/fonts.googleapis.com/**', r => r.abort());
  await page.route('**/fonts.gstatic.com/**', r => r.abort());
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForTimeout(250);
  const wait = ms => page.waitForTimeout(ms);
  const shot = async (n, full = true) => { if (doShots) await page.screenshot({ path: path.join(out, `${tag}_${n}.png`), fullPage: full }); };
  const screenErr = async n => {
    const t = await page.evaluate(() => { const e = document.querySelector('#main .callout.bad, #modal-root .mb'); return e && /エラー/.test(e.textContent) ? e.textContent.slice(0, 200) : ''; });
    if (t) errors.push(`${n}: ${t}`);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (ov > 2) errors.push(`${n}: 横にはみ出している（${ov}px）`);
  };
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(100);
  await screenErr('start'); await shot('01_start');
  // 割り振り：ひな形 → 手で動かす → 残りがあると始められない
  await page.click('[data-act="shStOrigin"][data-v="hs"]'); await wait(60);
  const left0 = await page.evaluate(() => document.querySelector('.sh-left b').textContent);
  if (left0 !== '0') errors.push('出自を替えたあと、ひな形で使い切っていない：残り ' + left0);
  await page.click('[data-act="shAl"][data-k="plan"][data-d="-1"]'); await wait(60);
  const left1 = await page.evaluate(() => document.querySelector('.sh-left b').textContent);
  if (left1 !== '1') errors.push('−を押しても残りが1にならない：' + left1);
  await page.click('[data-act="shStart"]'); await wait(120);
  if (await page.evaluate(() => !!window.Toudori.G)) errors.push('ポイントが残っているのに始められた');
  await page.click('[data-act="shAl"][data-k="guts"][data-d="1"]'); await wait(60);
  // カスタムモード
  await page.check('[data-ch="shStCustom"]'); await wait(80);
  await page.click('[data-act="shCuAll"][data-v="60"]'); await wait(60);
  await page.click('[data-act="shCu"][data-k="lead"][data-d="5"]'); await wait(60);
  await screenErr('start-custom'); await shot('02_start_custom');
  await page.uncheck('[data-ch="shStCustom"]'); await wait(80);
  await page.click('[data-act="shStOrigin"][data-v="univ"]'); await wait(60);
  await page.click('[data-act="shStPreset"][data-v="mgmt"]'); await wait(60);
  await page.click('[data-act="shStOrg"][data-v="parent"]'); await wait(60);
  await page.click('[data-act="shStFace"][data-v="3"]'); await wait(60);
  await page.fill('#sstName', '汐見 花子'); await page.fill('#sstCo', '汐見精工'); await page.fill('#sstSeed', '12');
  await page.click('[data-act="shStart"]'); await wait(250);
  await screenErr('intro'); await shot('03_intro', false);
  await page.click('.modal .mf .btn.primary'); await wait(150);
  await screenErr('desk'); await shot('04_desk');
  // 動き方を替える
  await page.click('[data-act="shSlot"][data-i="2"][data-v="study"]'); await wait(80);
  await page.selectOption('[data-ch="shStudySel"][data-i="2"]', 'lead'); await wait(80);
  const slots = await page.evaluate(() => window.Toudori.G.slots.join());
  if (slots !== 'work,work,study:lead') errors.push('動き方が替わらない：' + slots);
  // 進める → 出来事 → 選ぶ → 結果
  const G = () => page.evaluate(() => { const g = window.Toudori.G; return { m: g.m, rank: g.rank, pend: g.pend && g.pend.id, over: g.over, pts: g.pts, n: g.evals.length }; });
  let sawEvent = false, sawQuarter = false, sawPromo = false;
  for (let i = 0; i < 60; i++) {
    const g = await G();
    if (g.over) break;
    await page.click('[data-act="advance"]'); await wait(60);
    for (let k = 0; k < 8; k++) {
      const name = await page.evaluate(() => window.Toudori.ui().modal && window.Toudori.ui().modal.name);
      if (!name) break;
      if (name === 'sEvent') { if (!sawEvent) { await screenErr('event'); await shot('05_event', false); } sawEvent = true; const os = await page.$$('.modal .evopt'); await os[i % os.length].click(); await wait(60); const n2 = await page.evaluate(() => window.Toudori.ui().modal && window.Toudori.ui().modal.name); if (n2 === 'sEventRes' && i < 3) { await screenErr('eventres'); await shot(`06_eventres${i}`, false); } continue; }
      if (name === 'sQuarter') { const hasEval = await page.$('.modal .sh-eval'); if (hasEval && !sawQuarter) { sawQuarter = true; await screenErr('quarter'); await shot('07_quarter', false); } }
      if (name === 'sPromo' && !sawPromo) { sawPromo = true; await screenErr('promo'); await shot('08_promo', false); }
      const b = await page.$('.modal .mf .btn.primary, .modal .mf .btn.danger');
      if (b) await b.click(); else await page.keyboard.press('Escape');
      await wait(50);
    }
  }
  if (!sawEvent) errors.push('出来事のダイアログが一度も出なかった');
  if (!sawQuarter) errors.push('評価のダイアログが一度も出なかった');
  const chk = await page.evaluate(() => window.Toudori.check());
  if (chk.length) errors.push('整合性：' + chk[0]);
  const go = async tab => { await page.evaluate(t => { window.Toudori.ui().tab = t; window.Toudori.render(); window.scrollTo(0, 0); }, tab); await wait(150); };
  for (const [t, n] of [['s_desk', '09_desk2'], ['s_abil', '10_abil'], ['s_rel', '11_rel'], ['s_co', '12_co'], ['s_hist', '13_hist']]) { await go(t); await screenErr(t); await shot(n); }
  // メニュー（セーブ）と遊び方
  await page.click('[data-act="menu"]'); await wait(120); await screenErr('menu'); await shot('14_menu', false);
  await page.keyboard.press('Escape'); await wait(80);
  await page.click('[data-act="help"]'); await wait(120); await screenErr('help'); await page.keyboard.press('Escape'); await wait(80);
  // 保存して読み込む
  const before = await G();
  await page.evaluate(() => window.Toudori.show('menu')); await wait(100);
  await page.click('[data-act="saveSlot"][data-slot="1"]'); await wait(300);
  await page.reload(); await wait(300);
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(100);
  await page.evaluate(() => window.Toudori.show('menu')); await wait(100);
  await page.click('[data-act="loadSlot"][data-slot="1"]'); await wait(400);
  const after = await G();
  if (after.m !== before.m || after.rank !== before.rank) errors.push(`読み込んだら進み具合が違う：${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  for (let k = 0; k < 4; k++) { if (!(await page.$('#modal-root .modal'))) break; await page.keyboard.press('Escape'); await wait(60); }
  // 能力を高くして、社長まで自動で進める → 終わりの画面 → 会社経営モードへ
  await page.evaluate(() => { const g = window.Toudori.G; for (const k of Object.keys(g.ab)) g.ab[k] = 92; g.rep = 90; g.rel.top = 90; });
  let end = null;
  for (let i = 0; i < 400; i++) {
    end = await page.evaluate(() => { const T = window.Toudori; if (T.G.over) return T.G.over; T.ui().queue = []; T.ui().modal = null; T.advance(); return null; });
    if (end) break;
  }
  await wait(200);
  if (!end) errors.push('400四半期進めても終わらない');
  else {
    await page.evaluate(() => { window.Toudori.ui().queue = []; window.Toudori.show('sEnd', {}); }); await wait(150);
    await screenErr('end'); await shot('15_end', false);
    if (end.kind === 'president') {
      await page.click('[data-act="shToKaisha"]'); await wait(120);
      await page.click('.modal [data-act="shToKaishaGo"]'); await wait(800);
      const mode = await page.evaluate(() => ({ mode: window.Toudori.G.mode, co: window.Toudori.G.coName, ceo: window.Toudori.G.ceo, chk: window.Toudori.check().length }));
      if (mode.mode !== 'kaisha' || mode.ceo !== '汐見 花子' || mode.chk) errors.push('会社経営モードへの引き継ぎがおかしい：' + JSON.stringify(mode));
      await screenErr('kaisha'); await shot('16_kaisha', false);
      // 本人と人脈が引き継がれている
      const ceo = await page.evaluate(() => { const P = window.Toudori.G.ceoP; return P ? { name: P.name, career: !!P.career, path: P.career && P.career.path.length, people: P.people.map(x => x.kind + ':' + x.seat), face: P.face } : null; });
      if (!ceo || ceo.name !== '汐見 花子' || !ceo.career || !ceo.path || ceo.people.filter(k => k.startsWith('doki')).length !== 3 || !ceo.people.some(k => k === 'pred:chair') || ceo.face !== 3) errors.push('本人・同期・前の社長が引き継がれていない：' + JSON.stringify(ceo));
      for (let k = 0; k < 6; k++) { if (!(await page.$('#modal-root .modal'))) break; const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); }
      // 社長の手帳
      await page.evaluate(() => { window.Toudori.ui().tab = 'k_ceo'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(200);
      await screenErr('k_ceo'); await shot('17_ceo');
      if (!(await page.$('.ceo-head')) || !(await page.$('.ceo-people'))) errors.push('社長の手帳に、本人か人脈が出ていない');
      await page.click('[data-act="kCeoPlan"][data-i="1"][data-v="bank"]'); await wait(100);
      if (await page.evaluate(() => window.Toudori.G.ceoP.plan[1]) !== 'bank') errors.push('社長の時間を替えられない');
      // 一か月進めると、就任の所信表明が来る
      await page.evaluate(() => { window.Toudori.ui().queue = []; window.Toudori.ui().modal = null; }); 
      await page.click('[data-act="advance"]'); await wait(900);
      let sawCeoEv = false;
      for (let k = 0; k < 12; k++) {
        const name = await page.evaluate(() => window.Toudori.ui().modal && window.Toudori.ui().modal.name);
        if (!name) break;
        if (name === 'kCeoEv') {
          const choose = await page.$('.modal [data-act="kCeoEvCh"]');
          if (choose) { sawCeoEv = true; await screenErr('kCeoEv'); await shot('18_ceo_event', false); await choose.click(); await wait(150); await screenErr('kCeoEv-res'); await shot('19_ceo_event_res', false); }
        }
        const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(100);
      }
      if (!sawCeoEv) errors.push('就任の所信表明の出来事が出ない');
      // 取締役会と幹部人事に、同期と会長が出る
      await page.evaluate(() => { window.Toudori.ui().tab = 'k_board'; window.Toudori.render(); }); await wait(150); await screenErr('k_board');
      const boardTxt = await page.evaluate(() => document.querySelector('#main').textContent);
      if (!/会長（前社長）/.test(boardTxt)) errors.push('取締役会に会長（前社長）が出ていない');
      await page.evaluate(() => { window.Toudori.ui().tab = 'k_kanbu'; window.Toudori.render(); }); await wait(150); await screenErr('k_kanbu');
      const chk2 = await page.evaluate(() => window.Toudori.check());
      if (chk2.length) errors.push('引き継いだあとの整合性：' + chk2[0]);
      await page.evaluate(() => { window.Toudori.ui().tab = 'k_ceo'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(150); await shot('20_ceo_after');
    } else errors.push('能力を高くしたのに社長になれなかった（' + JSON.stringify(end) + '）');
  }
  console.log(errors.length ? errors.join('\n') : `OK：出世モードの画面（${mobile ? 'スマホ' : 'PC'}${dark ? '・ダーク' : ''}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
