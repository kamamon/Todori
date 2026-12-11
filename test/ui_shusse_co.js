// 出世モード：会社の概要を「くわしく（会社経営モードと同じ）」決めて入社し、社長になったらその会社を会社経営モードで経営する
//   node test/ui_shusse_co.js [--mobile] [--shots]
//   ・開始画面で「くわしく」にすると、事業（いくつも）・規模・会社の状態・グループの会社・カスタムスタートが出る。名前は消えない
//   ・持株会社・事業2つ・グループの会社つきで入社 → 業種・規模・業績・事業が出世モードの会社に入る。会社の画面に出る
//   ・社長まで進めて引き継ぐと、決めた事業・持株会社・グループの会社のまま会社経営モードが始まる
//   ・「かんたん」に戻すと、業種と規模の選び方に戻る
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const out = path.join(__dirname, 'shots');
const mobile = process.argv.includes('--mobile');
const doShots = process.argv.includes('--shots');
const tag = 'shco' + (mobile ? '_m' : '');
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
  const click = async (sel, what) => { const b = await page.$(sel); if (!b) { errors.push(`${what}：ボタンがない（${sel}）`); return false; } await b.click(); await wait(90); return true; };
  const name = () => page.evaluate(() => (document.querySelector('#sstName') || {}).value);

  /* 1. 開始画面：くわしく */
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(120);
  await page.fill('#sstName', '汐見 花子');
  if (await page.$('#kstQ')) errors.push('「かんたん」なのに、事業の業種を探す欄が出ている');
  await click('[data-act="shStKc"][data-v="1"]', 'くわしく');
  if (await name() !== '汐見 花子') errors.push('「くわしく」にしたら、名前が消えた');
  if (!(await page.$('#kstQ'))) errors.push('「くわしく」にしても、事業の業種を探す欄が出ない');
  if (await page.$('[data-act="shStSize"]')) errors.push('「くわしく」なのに、かんたんな規模の選び方が残っている');
  await page.fill('#kstQ', 'ラーメン'); await wait(90);
  await click('#tbb-st [data-act="kStAdd"]', '事業を加える');
  if (await name() !== '汐見 花子') errors.push('事業を加えたら、名前が消えた');
  await click('[data-act="kStCond"][data-v="good"]', '業績：好調');
  // 持株会社で始める（カスタムスタート）
  await page.evaluate(() => { const k = window.Toudori.ui().start.k; k.cu = { on: true, form: 'hd', pref: 27, capital: '', cash: '', debt: '', hqLand: false, eco: 'normal', fx: 148, founded: '' }; window.Toudori.render(); });
  await wait(100);
  if (await page.evaluate(() => window.Toudori.ui().start.mode) !== 'shusse') errors.push('カスタムスタートを変えたら、出世モードの画面でなくなった');
  // 事業会社の下に、グループの会社を一つ
  const uBtn = await page.$('[data-act="kSgAdd"][data-owner^="u:"]');
  if (!uBtn) errors.push('持株会社のときに、事業会社の下に加えるボタンがない');
  else {
    await uBtn.click(); await wait(120);
    await page.fill('#sgName', '汐見デリカ');
    await page.fill('#sgQ', '弁当'); await wait(90);
    const b = await page.$('#tbb-sg .tbt:not(.on) .tbt-main');
    if (b) { await b.click(); await wait(90); } else errors.push('グループの会社の業種が見つからない');
    await click('[data-act="kSgSave"]', 'グループの会社を保存');
  }
  await screenErr('start kc'); await shot('01_start', true);
  const st = await page.evaluate(() => { const T = window.Toudori, k = T.ui().start.k; return { units: k.units.map(x => x.type), grp: (k.grp || []).length, txt: document.body.textContent }; });
  if (st.units.length !== 2) errors.push(`事業が2つにならない（${st.units.join()}）`);
  if (st.grp !== 1) errors.push(`グループの会社が1社にならない（${st.grp}）`);
  if (!/大企業/.test(st.txt)) errors.push('持株会社なのに、社員から見た規模が大企業になっていない');
  if (await name() !== '汐見 花子') errors.push('グループの会社を加えたら、名前が消えた');

  /* 2. 入社 */
  await click('[data-act="shStart"]', '入社する');
  await wait(200);
  const co = await page.evaluate(() => { const g = window.Toudori.G; return g && g.co ? { name: g.co.name, ind: g.co.ind, size: g.co.size, perf: g.co.perf, types: g.co.types, form: g.co.kc && g.co.kc.custom && g.co.kc.custom.form, grp: g.co.kc && g.co.kc.startGroup && g.co.kc.startGroup.length } : null; });
  if (!co) errors.push('入社できない');
  else {
    console.log('入社した会社', JSON.stringify(co));
    if (co.ind !== 'ret') errors.push(`食品スーパーの会社なのに、業種が小売でない（${co.ind}）`);
    if (co.size !== 'l') errors.push(`持株会社なのに、規模が大企業でない（${co.size}）`);
    if (!(co.perf > 0)) errors.push(`業績を好調にしたのに、業績がふつう以下（${co.perf}）`);
    if (!co.types || co.types.length !== 2) errors.push('会社の事業が入っていない');
    if (co.form !== 'hd' || co.grp !== 1) errors.push('持株会社かグループの会社が入っていない');
    if (!/ストア|スーパー|マート|商店/.test(co.name)) errors.push(`社名が事業から決まっていない（${co.name}）`);
  }
  for (let i = 0; i < 6; i++) { const b = await page.$('.modal .mf .btn.primary'); if (!b) break; await b.click(); await wait(80); }
  await page.evaluate(() => { window.Toudori.ui().tab = 's_co'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(150);
  await screenErr('s_co'); await shot('02_s_co', true);
  const coTxt = await page.evaluate(() => document.querySelector('#main').textContent);
  if (!/持株会社/.test(coTxt) || !/グループの会社/.test(coTxt) || !/ラーメン/.test(coTxt)) errors.push('会社の画面に、事業・持株会社・グループの会社が出ていない');

  /* 3. 保存して読み込んでも、会社の設定が残る */
  await page.evaluate(() => window.Toudori.show('menu')); await wait(100);
  await page.click('[data-act="saveSlot"][data-slot="1"]'); await wait(300);
  await page.reload(); await wait(300);
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(100);
  await page.evaluate(() => window.Toudori.show('menu')); await wait(100);
  await page.click('[data-act="loadSlot"][data-slot="1"]'); await wait(400);
  const kc2 = await page.evaluate(() => { const g = window.Toudori.G; return g && g.co && g.co.kc ? g.co.kc.units.length : 0; });
  if (kc2 !== 2) errors.push('保存して読み込んだら、会社の設定が消えた');
  for (let k = 0; k < 4; k++) { if (!(await page.$('#modal-root .modal'))) break; await page.keyboard.press('Escape'); await wait(60); }

  /* 4. 社長まで進めて、会社経営モードへ */
  await page.evaluate(() => { const g = window.Toudori.G; for (const k of Object.keys(g.ab)) g.ab[k] = 92; g.rep = 90; g.rel.top = 90; });
  let end = null;
  for (let i = 0; i < 400; i++) {
    end = await page.evaluate(() => { const T = window.Toudori; if (T.G.over) return T.G.over; if (T.G.pend && T.G.pend.id === 'headhunt') return { hh: true }; T.ui().queue = []; T.ui().modal = null; T.advance(); return null; });
    // 引き抜きの話は断る（転職すると、くわしく決めた会社を離れる）
    if (end && end.hh) { end = null; await page.evaluate(() => { const T = window.Toudori; T.ui().queue = []; T.ui().modal = null; T.show('sEvent'); }); await wait(80); const os = await page.$$('.modal .evopt'); if (os[2]) await os[2].click(); else errors.push('引き抜きの話の選択肢がない'); await wait(80); continue; }
    if (end) break;
  }
  if (!end || end.kind !== 'president') errors.push('社長になれなかった：' + JSON.stringify(end));
  else {
    const perf = await page.evaluate(() => Math.round(window.Toudori.G.co.perf));
    await page.evaluate(() => { window.Toudori.ui().queue = []; window.Toudori.show('sEnd', {}); }); await wait(150);
    await click('[data-act="shToKaisha"]', '会社経営へ');
    await click('.modal [data-act="shToKaishaGo"]', '会社経営へ（確かめ）');
    await wait(900);
    const K = await page.evaluate(() => {
      const G = window.Toudori.G;
      const subs = (G.group && G.group.subs) || [];
      const types = []; for (const u of G.units || []) types.push(u.type); for (const s of subs) for (const u of (s.st && s.st.units) || []) types.push(u.type);
      return { mode: G.mode, co: G.coName, cond: G.cond0 || null, ceo: G.ceoP && G.ceoP.name, subs: subs.map(s => s.name), types, chk: window.Toudori.check() };
    });
    console.log('引き継いだ会社', JSON.stringify(Object.assign({}, K, { chk: K.chk.length })), '業績', perf);
    if (K.mode !== 'kaisha') errors.push('会社経営モードにならない');
    if (K.ceo !== '汐見 花子') errors.push('社長が引き継がれていない');
    if (!/ホールディングス/.test(K.co)) errors.push(`持株会社で始まっていない（${K.co}）`);
    for (const t of ['食品スーパー', 'ラーメン', '弁当']) if (!K.types.some(x => x.includes(t))) errors.push(`決めた事業「${t}」がない（${K.types.join()}）`);
    if (!K.subs.some(n => /汐見デリカ/.test(n))) errors.push(`グループの会社「汐見デリカ」がない（${K.subs.join()}）`);
    if (K.chk.length) errors.push('引き継いだあとの整合性：' + K.chk[0]);
    for (let k = 0; k < 6; k++) { if (!(await page.$('#modal-root .modal'))) break; const b = await page.$('.modal .mf .btn.primary'); if (b) await b.click(); else await page.keyboard.press('Escape'); await wait(80); }
    await screenErr('kaisha'); await shot('03_kaisha');
    await page.evaluate(() => { window.Toudori.ui().tab = 'k_group'; window.Toudori.render(); window.scrollTo(0, 0); }); await wait(200);
    await screenErr('k_group'); await shot('04_group', true);
  }

  /* 5. 「かんたん」に戻す */
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await wait(250);
  await page.click('[data-act="stMode"][data-v="shusse"]'); await wait(100);
  await click('[data-act="shStKc"][data-v="1"]', 'くわしく');
  await click('[data-act="shStKc"][data-v="0"]', 'かんたん');
  if (await page.$('#kstQ')) errors.push('「かんたん」に戻しても、事業の業種を探す欄が残っている');
  await click('[data-act="shStart"]', '入社する（かんたん）');
  const simple = await page.evaluate(() => { const g = window.Toudori.G; return g && g.co ? { kc: !!g.co.kc, ind: g.co.ind } : null; });
  if (!simple || simple.kc) errors.push('「かんたん」で入社したのに、くわしい会社の設定が入った');

  console.log(errors.length ? `NG ${errors.length}件\n` + errors.slice(0, 20).join('\n') : `OK：出世モードの会社の概要（${mobile ? 'スマホ' : 'PC'}）`);
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
