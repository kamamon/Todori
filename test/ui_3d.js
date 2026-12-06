// 3Dマップと建物の更新、会社経営の画面の見やすさの工夫（まとまりのある画面一覧・大事な数字・設備のまとめ・目次）、
// 見込み・利益の増減の理由・健康診断・法令と安全の小見出し・3Dの昼と夜・竣工の演出・社史・町の地図とライバル・予定・推移のグラフ・人物の台詞のテスト
//   node test/ui_3d.js [--shots] [--mobile]
//   ・拠点と地図 → 3Dマップ：全国の盤と、拠点を近くで見る画面が描けるか（WebGL が使えないときは、その知らせが出るか）
//   ・建物を選んで、画面から改修を始め、月を進めて完成させる。帳簿が合っているか
//   ・社長室の「拠点と建物」、建物の一覧の絞り込み、設備をまとめた行、目次、スマホの画面一覧と大事な数字
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const url = 'file://' + path.join(__dirname, '..', 'index.html');
const shots = path.join(__dirname, 'shots');
const doShots = process.argv.includes('--shots');
const mobile = process.argv.includes('--mobile');
if (doShots && !fs.existsSync(shots)) fs.mkdirSync(shots);

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message + ' @ ' + String(e.stack || '').split('\n').slice(1, 4).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) errors.push('console: ' + m.text()); });
  page.on('dialog', d => d.dismiss());
  await page.route('**/fonts.googleapis.com/**', r => r.abort());
  await page.route('**/fonts.gstatic.com/**', r => r.abort());
  await page.goto(url);
  await page.waitForTimeout(250);
  const tag = mobile ? 'm' : 'd';
  const shot = async (name, full = false) => { if (doShots) await page.screenshot({ path: `${shots}/3d${tag}_${name}.png`, fullPage: full }); };
  const wait = ms => page.waitForTimeout(ms);
  const screenErr = async where => { const t = await page.evaluate(() => { const e = document.querySelector('#main .callout.bad'); return e && /エラー/.test(e.textContent) ? e.textContent : ''; }); if (t) errors.push(`${where}: ${t}`); };
  const modalErr = async where => { const t = await page.evaluate(() => { const e = document.querySelector('#modal-root .mb'); return e && /表示エラー/.test(e.textContent) ? e.textContent : ''; }); if (t) errors.push(`${where}: ${t}`); };
  const hscroll = async where => { const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (w > 2) errors.push(`${where}: 横にはみ出し ${w}px`); };
  const click = async (sel, where) => { const b = await page.$(sel); if (!b) { errors.push(`${where || sel}: 見つからない`); return false; } await b.click(); await wait(90); return true; };
  const check = async where => { const c = await page.evaluate(() => window.Toudori.check()); if (c.length) errors.push(`${where}: 整合性 ${c.slice(0, 3).join(' / ')}`); };
  const closeModals = async () => {
    for (let i = 0; i < 16; i++) {
      if (!(await page.$('#modal-root .modal'))) return;
      const ch = await page.$('.modal [data-act="kEvtCh"]');
      if (ch) { await ch.click(); await wait(80); continue; }
      for (const s of ['kRosaiPick', 'kRosaiNext', 'kRosaiDone']) { const b = await page.$(`.modal [data-act="${s}"]:not([disabled])`); if (b) { await b.click(); await wait(60); } }
      if (!(await page.$('#modal-root .modal'))) return;
      const b = await page.$('.modal .mf [data-act="closeModal"]');
      if (b) await b.click(); else await page.keyboard.press('Escape');
      await wait(80);
    }
  };
  const advance = async (n, label) => {
    for (let i = 0; i < n; i++) {
      await closeModals();
      await page.click('.btn-advance'); await wait(120);
      const cf = await page.$('[data-act="kAdvanceNow"]'); if (cf) { await cf.click(); await wait(120); }
      await modalErr(`${label} month ${i}`);
      let guard = 0;
      while (guard++ < 14) {
        if (!(await page.$('.modal .wiz'))) break;
        const q = await page.$('.qz-b:not([disabled])'); if (q) { await q.click(); await wait(50); }
        const fin = await page.$('[data-act="kCloseFinish"]'); if (fin) { await fin.click(); await wait(150); break; }
        const nx = await page.$('[data-act="kCloseNext"]:not([disabled])'); if (!nx) { errors.push(`${label}: 決算整理の次へが押せない`); break; }
        await nx.click(); await wait(80);
      }
      await closeModals();
    }
  };

  // ===== 始める：町工場と食品スーパー =====
  await page.click('[data-act="stMode"][data-v="kaisha"]'); await wait(80);
  const legacy = await page.evaluate(() => window.Toudori.legacy());
  const names = ['mfg', 'ret'].map(x => legacy[x] || x);
  for (let k = 0; k < names.length; k++) {
    await page.fill('#kstQ', names[k]); await wait(60);
    await click(`[data-act="${k === 0 ? 'kStPick' : 'kStAdd'}"][data-v="${names[k]}"]`, 'type ' + names[k]);
  }
  await page.fill('#kstCeo', '山田 一郎'); await page.fill('#kstSeed', '7');
  await click('[data-act="kStart"]', 'start'); await wait(250); await closeModals();

  // ===== 会社経営の画面の見やすさ =====
  // 左の列（PC）：まとまりの見出し。スマホ：一覧ボタンで画面を選ぶ
  const groups = await page.$$eval('.tabs .tabg', els => els.map(e => e.getAttribute('aria-label')));
  if (groups.join(',') !== '経営,現場,人と組織,お金,成長と学び') errors.push('画面のまとまりがおかしい：' + groups.join(','));
  const nTabs = await page.$$eval('.tabs .tab[data-tab]', els => els.length);
  if (nTabs < 14) errors.push(`タブが足りない（${nTabs}）`);
  if (mobile) {
    await click('.tab-all', 'nav all');
    const n = await page.$$eval('.modal .navbtn', els => els.length);
    if (n !== nTabs) errors.push(`画面の一覧の数が合わない（${n}・${nTabs}）`);
    await shot('nav');
    await click('.modal .navbtn[data-v="k_fs"]', 'nav fs');
    if ((await page.evaluate(() => window.Toudori.ui().tab)) !== 'k_fs') errors.push('画面の一覧から決算書へ移れない');
    if (await page.$('#modal-root .modal')) errors.push('画面の一覧が閉じない');
    // 大事な数字：4つだけ見え、「すべて」で8つ
    const vis = async () => page.$$eval('.kstrip > div', els => els.filter(e => getComputedStyle(e).display !== 'none').length);
    if ((await vis()) !== 4) errors.push(`スマホの大事な数字が4つでない（${await vis()}）`);
    await click('.strip-more', 'strip more');
    if ((await vis()) !== 8) errors.push(`「すべて」で8つにならない（${await vis()}）`);
    await shot('strip_all');
    await click('.strip-more', 'strip less');
    await hscroll('strip');
  }
  // 社長室の「拠点と建物」
  await page.click('.tab[data-tab="k_dash"]'); await wait(80);
  const card = await page.evaluate(() => [...document.querySelectorAll('#main section.panel h2')].some(h => h.textContent === '拠点と建物'));
  if (!card) errors.push('社長室に「拠点と建物」がない');
  // 健康診断と、経常利益が変わった理由
  const hl = await page.$$eval('.khealth .khl', els => els.map(e => e.className));
  if (hl.length !== 4) errors.push(`健康診断が4つでない（${hl.length}）`);
  const bridge = await page.evaluate(() => { const p = [...document.querySelectorAll('#main section.panel')].find(x => /経常利益が変わった理由/.test(x.querySelector('h2').textContent)); return p ? p.querySelectorAll('svg.wf rect.hit').length : -1; });
  if (bridge !== 9) errors.push(`利益の増減の図の行が9でない（${bridge}）`);
  if (hl.length) { await page.click('.khealth .khl:nth-child(3)'); await wait(100); if ((await page.evaluate(() => window.Toudori.ui().tab)) !== 'k_bank') errors.push('健康診断の資金繰りから資金と銀行へ移れない'); await page.click('.tab[data-tab="k_dash"]'); await wait(80); }
  const toc = await page.$$('.ktoc .chip');
  if (mobile && toc.length < 5) errors.push(`社長室の目次が出ない（${toc.length}）`);
  if (toc.length) { await toc[toc.length - 1].click(); await wait(500); const y = await page.evaluate(() => window.scrollY); if (y < 100) errors.push('目次を押しても移らない'); }
  // 現場：同じ設備をまとめた行
  await page.click('.tab[data-tab="k_ops"]'); await wait(80);
  const grp = await page.$('.eqgrp .eqtog');
  if (!grp) errors.push('現場：同じ設備がまとまっていない');
  else {
    const before = await page.$$eval('.eqsub', els => els.length);
    await grp.click(); await wait(100);
    const after = await page.$$eval('.eqsub', els => els.length);
    if (before !== 0 || after < 3) errors.push(`設備のまとまりが開かない（${before} → ${after}）`);
    await shot('eq', true);
    await click('.eqgrp .eqtog', 'eq close');
  }
  // 見込み：加工賃を上げると、月の初めの設定との差が出て、戻せる
  {
    const uid = await page.evaluate(() => window.Toudori.G.units[0].id);
    if (!(await page.$('.panel.whatif'))) errors.push('現場に見込みがない');
    const sl = await page.$(`input[type="range"][data-u="${uid}"][data-k="rate"]`);
    if (sl) {
      const max = await sl.getAttribute('max');
      await sl.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, max); await wait(150);
      const ch = await page.$eval('.panel.whatif', el => ({ ch: !!el.querySelector('.wi-ch'), dn: el.querySelectorAll('.wi-d.dn').length }));
      if (!ch.ch || !ch.dn) errors.push('加工賃を上げても、見込みの差が出ない ' + JSON.stringify(ch));
      await click(`[data-act="kWhatReset"][data-u="${uid}"]`, 'what reset');
      if (await page.$('.panel.whatif .wi-ch')) errors.push('月の初めの設定に戻せない');
    }
  }
  await screenErr('ops'); await hscroll('ops');
  // 法令と安全の小見出し
  await page.click('.tab[data-tab="k_law"]'); await wait(80);
  for (const v of ['todo', 'work', 'record', 'laws']) { await click(`[data-act="kLawSec"][data-v="${v}"]`, 'law ' + v); await screenErr('law ' + v); await hscroll('law ' + v); }
  await click('[data-act="kLawSec"][data-v="todo"]', 'law todo');

  // ===== 3Dマップ =====
  await page.click('.tab[data-tab="k_dash"]'); await wait(80);
  await click('#main section.panel [data-act="k3dGo"]:not([data-v])', 'dash → 3d'); await wait(1300);
  if ((await page.evaluate(() => window.Toudori.ui().tab)) !== 'k_map') errors.push('社長室から3Dマップへ移れない');
  const k3 = await page.evaluate(() => { const K = window.Toudori.k3(); return { ok: K && K.ok, canvas: !!document.querySelector('#k3d-stage canvas'), fail: !!document.querySelector('.k3d-fail'), labels: document.querySelectorAll('.k3d-lab').length, items: K && K.picks ? K.picks.length : 0 }; });
  console.log('3D 全国', JSON.stringify(k3));
  const gl = !!k3.ok;
  if (gl && !k3.canvas) errors.push('3Dマップのキャンバスがない');
  if (!gl && !k3.fail) errors.push('WebGL が使えないのに知らせが出ない');
  if (gl && k3.labels < 1) errors.push('3Dマップに札がない');
  await shot('jp');
  await screenErr('3d jp'); await hscroll('3d jp');
  // 視点のボタン
  for (const v of ['in', 'out', 'left', 'right', 'reset']) await click(`[data-act="k3dNudge"][data-v="${v}"]`, 'nudge ' + v);
  await wait(500);
  // 夜の姿
  await click('[data-act="k3dNight"]', 'night'); await wait(600);
  if (gl && !(await page.evaluate(() => window.Toudori.k3().night))) errors.push('夜の姿にならない');
  if (!(await page.$('.k3d-env'))) errors.push('季節の札がない');
  await shot('night');
  await click('[data-act="k3dNight"]', 'day'); await wait(400);
  // スマホ：1本の指で縦に滑らせるとページがスクロールし（地図は回らない）、2本の指で広げると近づく
  if (mobile && gl) {
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: i })) });
    const view = () => page.evaluate(() => { const K = window.Toudori.k3(); return { sy: window.scrollY, d: K.cam.position.distanceTo(K.ctl.target), az: Math.atan2(K.cam.position.x - K.ctl.target.x, K.cam.position.z - K.ctl.target.z) }; });
    let bb, v0, v1;
    for (let tr = 0; tr < 2; tr++) { // タッチの模擬は、まれにスクロールが始まらないことがあるので、1度だけやり直す
      await page.evaluate(() => document.getElementById('k3d-stage').scrollIntoView({ block: 'center' })); await wait(400);
      bb = await (await page.$('#k3d-stage')).boundingBox();
      v0 = await view();
      await touch('touchStart', [[bb.x + bb.width / 2, bb.y + bb.height * 0.7]]);
      for (let k = 1; k <= 8; k++) { await touch('touchMove', [[bb.x + bb.width / 2, bb.y + bb.height * 0.7 - k * 20]]); await wait(16); }
      await touch('touchEnd', []); await wait(500);
      v1 = await view();
      if (v1.sy >= v0.sy + 40) break;
    }
    if (v1.sy < v0.sy + 40) errors.push(`スマホ：1本の指で地図の上を滑らせても、ページがスクロールしない（${Math.round(v0.sy)} → ${Math.round(v1.sy)}・ページの高さ ${await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)}・${JSON.stringify(await page.evaluate(p => { const K = window.Toudori.k3(); const e = document.elementFromPoint(p[0], p[1]); return { coarse: K.coarse, ta: K.canvas.style.touchAction, at: e ? e.className || e.tagName : null, modal: !!document.querySelector('#modal-root .modal') }; }, [bb.x + bb.width / 2, bb.y + bb.height * 0.7]))}）`);
    if (Math.abs(v1.az - v0.az) > 0.01) errors.push('スマホ：1本の指で地図が回ってしまう');
    await page.evaluate(() => document.getElementById('k3d-stage').scrollIntoView({ block: 'center' })); await wait(200);
    bb = await (await page.$('#k3d-stage')).boundingBox();
    const cx = bb.x + bb.width / 2, cy = bb.y + bb.height / 2;
    await touch('touchStart', [[cx - 30, cy], [cx + 30, cy]]);
    for (let k = 1; k <= 8; k++) { await touch('touchMove', [[cx - 30 - k * 8, cy], [cx + 30 + k * 8, cy]]); await wait(16); }
    await touch('touchEnd', []); await wait(700);
    const v2 = await view();
    if (!(v2.d < v1.d - 0.3)) errors.push('スマホ：2本の指で広げても近づかない');
    await click('[data-act="k3dNudge"][data-v="reset"]', 'reset'); await wait(800);
  }
  // 盤を押す（真ん中あたり）。押しても壊れないこと
  if (gl) { const st = await page.$('#k3d-stage canvas'); const bb = await st.boundingBox(); await page.mouse.click(bb.x + bb.width * 0.6, bb.y + bb.height * 0.55); await wait(300); }
  // 本社のある都道府県を選び直す（盤を押すと、ほかの都道府県が選ばれていることがある）
  const hq = await page.evaluate(() => window.Toudori.G.loc.hq);
  await page.selectOption('[data-ch="k3dPrefSel"]', String(hq)); await wait(300);
  // 近くで見る
  await click('.k3d-side [data-act="k3dMode"][data-v="site"]', 'site'); await wait(1300);
  const site = await page.evaluate(() => ({ mode: window.Toudori.ui().k3d.mode, n: document.querySelectorAll('.k3d-side [data-act="k3dSel"]').length }));
  if (site.mode !== 'site' || site.n < 2) errors.push('拠点を近くで見る画面にならない ' + JSON.stringify(site));
  await shot('site');
  // 町の地図：施設はそれぞれ別の区画（あいだに1区画以上）。店の名前の方角（南店は南＝手前、北部店は北＝奥）。ライバルの区画と札
  if (gl) {
    await page.evaluate(() => {
      const G = window.Toudori.G;
      const u = G.units.find(x => x.op && (x.op.stores || x.op.shops));
      const list = u.op.stores || u.op.shops;
      window.__added = [];
      for (const [n, dm] of [['南店', -40], ['北部店', -20], ['駅前店', -10]]) if (!list.some(s => s.n === n)) { list.push({ n, openM: G.m + dm, renovM: G.m + dm }); window.__added.push(n); }
      window.Toudori.render();
    });
    await wait(1400);
    const town = await page.evaluate(() => { const K = window.Toudori.k3(); return { own: K.items.filter(it => !it.f.rv).map(it => [it.f.store ? it.f.n : it.f.hq ? '本社' : it.f.id, it.c, it.r]), rv: K.items.filter(it => it.f.rv).map(it => it.f.id), rvLab: document.querySelectorAll('.k3d-lab.rv').length, station: [...document.querySelectorAll('.k3d-lab.place')].some(e => /駅/.test(e.textContent)) }; });
    const at = n => town.own.find(x => x[0] === n);
    for (let i = 0; i < town.own.length; i++) for (let j = i + 1; j < town.own.length; j++) { const a = town.own[i], b = town.own[j]; if (Math.max(Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])) < 2) errors.push(`町の地図：${a[0]}と${b[0]}がとなり合っている`); }
    if (!at('南店') || !at('北部店') || !(at('南店')[2] > 0 && at('北部店')[2] < 0)) errors.push('町の地図：南店・北部店の方角がおかしい ' + JSON.stringify(town.own));
    if (!town.rv.length || !town.rvLab) errors.push('町の地図にライバルの区画か札がない ' + JSON.stringify(town));
    if (!town.station) errors.push('町の地図に駅がない');
    console.log('町の地図', JSON.stringify(town.own), 'ライバル', town.rv.length);
    await shot('town');
    // ライバルを選ぶと、くわしい情報（値下げ中なら値下げの期間）
    await page.evaluate(() => { const G = window.Toudori.G; const v = G.rv.list[0]; v.sale = { m0: G.m, m1: G.m + 2, d: 0.06 }; });
    await click(`.k3d-side [data-act="k3dSel"][data-v="${town.rv[0]}"]`, 'sel rival'); await wait(900);
    const rvp = await page.evaluate(() => ({ sel: window.Toudori.ui().k3d.sel, side: document.querySelector('.k3d-side').textContent }));
    if (!/^rv:/.test(rvp.sel || '') || !/ライバル|競合店/.test(rvp.side) || !/値下げ/.test(rvp.side)) errors.push('ライバルを選んでも、くわしい情報が出ない ' + JSON.stringify(rvp).slice(0, 200));
    await shot('rival');
    await page.evaluate(() => { const G = window.Toudori.G; G.rv.list[0].sale = null; const u = G.units.find(x => x.op && (x.op.stores || x.op.shops)); const list = u.op.stores || u.op.shops; for (const n of window.__added) list.splice(list.findIndex(s => s.n === n), 1); G.rv.list = G.rv.list.filter(v => !v.store || list.some(s => s.n === v.store)); window.Toudori.ui().k3d.sel = null; window.Toudori.render(); });
    await wait(1200);
  }
  // 工場を選んで改修
  const fac = await page.$$eval('.k3d-side [data-act="k3dSel"]', bs => bs.map(b => [b.dataset.v, b.textContent]).find(x => /工場/.test(x[1])));
  if (!fac) errors.push('工場が一覧にない');
  else {
    await click(`.k3d-side [data-act="k3dSel"][data-v="${fac[0]}"]`, 'sel factory'); await wait(800);
    if (!(await page.$('[data-act="k3dWork"][data-k="rebuild"]'))) errors.push('自社の工場なのに建て替えのボタンがない');
    await click(`[data-act="k3dWork"][data-v="${fac[0]}"][data-k="renov"]`, 'renov'); await modalErr('renov');
    await shot('renov_modal');
    await click('[data-act="k3dWorkGo"]', 'renov go'); await modalErr('renov capex');
    const cash = await page.$('[data-act="kCxFin"][data-v="cash"]'); if (cash) { await cash.click(); await wait(80); }
    let go = await page.$('[data-act="kCxGo"]');
    if (!go || await go.isDisabled()) {
      await click('[data-act="kCxFin"][data-v="loan"]', 'loan'); await click('[data-act="kCxEval"]', 'eval');
      go = await page.$('[data-act="kCxGo"]');
    }
    if (!go || await go.isDisabled()) errors.push('改修の投資を実行できない');
    else { await go.click(); await wait(900); }
    const w = await page.evaluate(() => { const G = window.Toudori.G; return (G.bw && G.bw.works || []).map(x => ({ k: x.kind, m1: x.m1, done: !!x.done })); });
    console.log('工事', JSON.stringify(w), 'いま', await page.evaluate(() => window.Toudori.G.m));
    if (w.length !== 1 || w[0].k !== 'renov') errors.push('改修の工事が登録されない');
    await check('改修の開始');
    const lab = await page.evaluate(() => [...document.querySelectorAll('.k3d-side .tag')].map(t => t.textContent).join(','));
    if (!/改修中/.test(lab)) errors.push('改修中の印が出ない：' + lab);
    await shot('renov_site');
    // 建物の一覧：工事中で絞る
    await click('[data-act="k3dList"][data-v="work"]', 'list work');
    const rows = await page.$$eval('#k3d-list tbody tr', els => els.length);
    if (rows !== 1) errors.push(`工事中の一覧が1件でない（${rows}）`);
    await click('[data-act="k3dList"][data-v="all"]', 'list all');
    // 完成まで進める（社長室で月末を締める）
    await page.click('.tab[data-tab="k_dash"]'); await wait(80);
    const m1 = w.length ? w[0].m1 : 0;
    for (let k = 0; k < 8 && (await page.evaluate(() => window.Toudori.G.m)) <= m1; k++) await advance(1, 'renov');
    const after = await page.evaluate(id => { const G = window.Toudori.G; const x = (G.bw.works || [])[0]; return { done: x && !!x.done, m: G.m, news: G.news.slice(0, 12).some(n => /改修/.test(n.t)) }; }, fac[0]);
    console.log('完成', JSON.stringify(after));
    if (!after.done) errors.push('改修が完成しない');
    await check('改修のあと');
    // 竣工の演出：社長室の知らせから3Dマップへ
    await page.click('.tab[data-tab="k_dash"]'); await wait(80);
    const ib = await page.$('.inbox [data-act="k3dGo"][data-v]');
    if (!ib) errors.push('改修が終わった知らせがない');
    else { await ib.click(); await wait(1300); if (gl && !(await page.$('.k3d-cer'))) errors.push('改修の完了の演出が出ない'); await shot('ceremony'); await wait(3500); }
    await screenErr('3d after'); await hscroll('3d after');
    // 社史：決算と改修の完了が残り、当時の姿を3Dで見られる
    await page.click('.tab[data-tab="k_hist"]'); await wait(gl ? 2500 : 300);
    const hs = await page.evaluate(() => ({ n: document.querySelectorAll('.shi-e').length, img: [...document.querySelectorAll('img[data-shi]')].filter(i => !i.hidden).length, kinds: window.Toudori.G.shashi.list.map(e => e.k) }));
    console.log('社史', JSON.stringify(hs));
    if (hs.n < 3 || !hs.kinds.includes('fy') || !hs.kinds.includes('build')) errors.push('社史に決算・改修の完了が残っていない ' + JSON.stringify(hs));
    if (gl && hs.img < 1) errors.push('社史に当時の姿の画像がない');
    await screenErr('hist'); await hscroll('hist');
    await shot('hist', true);
    const th = await page.$('.shi-th');
    if (th) {
      await th.click(); await wait(1200);
      const hv = await page.evaluate(() => ({ tab: window.Toudori.ui().tab, hist: window.Toudori.ui().k3d.hist, side: /当時の姿/.test(document.querySelector('.k3d-side').textContent) }));
      if (hv.tab !== 'k_map' || !hv.hist || !hv.side) errors.push('社史から当時の姿を見られない ' + JSON.stringify(hv));
      await click('[data-act="k3dHistBack"]', 'hist back'); await wait(600);
      if (await page.evaluate(() => window.Toudori.ui().k3d.hist)) errors.push('いまの姿に戻れない');
    }
    await page.click('.tab[data-tab="k_map"]'); await wait(1000);
  }
  // ===== 予定（月のカレンダー） =====
  await page.click('.tab[data-tab="k_cal"]'); await wait(200);
  await screenErr('cal'); await hscroll('cal');
  const cal = await page.evaluate(() => ({ days: document.querySelectorAll('.cal-body .cal-d:not(.pad)').length, cells: document.querySelectorAll('.cal-body .cal-d').length, ev: document.querySelectorAll('.cal-list li').length, pay: /給料日/.test((document.querySelector('.cal-list') || {}).textContent || ''), say: !!document.querySelector('#main .say'), year: document.querySelectorAll('.cal-year li').length }));
  if (cal.days < 28 || cal.days > 31 || cal.cells % 7 || cal.ev < 3 || !cal.pay || !cal.say || cal.year < 3) errors.push('予定の画面がおかしい ' + JSON.stringify(cal));
  await shot('cal', true);
  const t0 = await page.$eval('.cal-nav b', e => e.textContent);
  await click('[data-act="kCalOff"][data-v="1"]', 'cal next'); await wait(150);
  if (t0 === await page.$eval('.cal-nav b', e => e.textContent)) errors.push('予定：次の月へ進めない');
  await click('[data-act="kCalOff"][data-v="0"]', 'cal back');
  // ===== 表の行から推移のグラフへ =====
  for (const [tab, setup] of [['k_fs', 'month'], ['k_fs', 'pl'], ['k_bank', null], ['k_budget', null]]) {
    await page.evaluate(([tab, v]) => { const U = window.Toudori.ui(); U.tab = tab; if (v) U.kFsView = v; window.Toudori.render(); }, [tab, setup]);
    await wait(150);
    const tb = await page.$('#main .trend-b');
    if (!tb) { if ((tab === 'k_fs' && setup === 'month') || tab === 'k_bank') errors.push(`推移の印がない（${tab} ${setup || ''}）`); continue; }
    await tb.click(); await wait(250);
    await modalErr('trend ' + tab);
    const tm = await page.evaluate(() => ({ title: (document.querySelector('#modal-root .modal h2') || {}).textContent || '', charts: document.querySelectorAll('#modal-root svg.chart').length }));
    if (!/推移/.test(tm.title) || tm.charts < 1) errors.push(`推移のグラフが出ない（${tab}） ` + JSON.stringify(tm));
    if (tab === 'k_fs' && setup === 'month') await shot('trend');
    await closeModals();
  }
  // ===== 人物の台詞：社長室の専務、月次決算の経理部長、融資の担当者 =====
  await page.click('.tab[data-tab="k_dash"]'); await wait(150);
  if (!(await page.$('#main .say.brief .say-face svg'))) errors.push('社長室に専務のひとことがない');
  await page.evaluate(() => window.Toudori.show('kMonth', { m: window.Toudori.G.months[window.Toudori.G.months.length - 1].m })); await wait(200);
  if (!(await page.$('#modal-root .say'))) errors.push('月次決算に経理部長の台詞がない');
  await closeModals();
  await page.click('.tab[data-tab="k_bank"]'); await wait(150);
  if (await click('[data-act="kLoanNew"]', 'loan new')) { await click('[data-act="kLoanEval"]', 'loan eval'); await wait(150); if (!(await page.$('#modal-root .say'))) errors.push('融資の回答に銀行の担当者が出ない'); await shot('loan_say'); }
  await closeModals();
  await page.click('.tab[data-tab="k_map"]'); await wait(1000);
  // 全国へ戻る
  await click('[data-act="k3dMode"][data-v="jp"]', 'back jp'); await wait(900);
  // ほかの地図の小見出し（2D）も壊れていない
  for (const v of ['jp', 'world', 'land', 'risk', '3d']) { await click(`[data-act="kMapSec"][data-v="${v}"]`, 'sec ' + v); await wait(v === '3d' ? 900 : 120); await screenErr('map ' + v); await hscroll('map ' + v); }
  // 保存して読み込み直しても3Dマップが出る（工事の記録も残る）
  await closeModals();
  await page.click('[data-act="menu"]'); await wait(80);
  await click('[data-act="saveSlot"][data-slot="1"]', 'save'); await wait(300);
  await click('[data-act="loadSlot"][data-slot="1"]', 'load'); await wait(400);
  await closeModals();
  const re = await page.evaluate(() => ({ mode: window.Toudori.G.mode, works: (window.Toudori.G.bw && window.Toudori.G.bw.works || []).length }));
  if (re.mode !== 'kaisha' || re.works < 1) errors.push('読み込み直したら工事の記録が消えた ' + JSON.stringify(re));
  await page.click('.tab[data-tab="k_map"]'); await wait(1200);
  const ok = await page.evaluate(() => !!document.querySelector('#k3d-stage canvas') || !!document.querySelector('.k3d-fail'));
  if (!ok) errors.push('読み込み直したあと3Dマップが出ない');
  await check('読み込み');
  console.log(errors.length ? errors.join('\n') : 'エラーなし');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
