'use strict';
/* =========================================================
 *  29t_kaisha_3d_ui.js : 「拠点と地図」の 3Dマップの画面
 *   ・全国の盤と拠点の模型（描くのは 29s_kaisha_3d.js）
 *   ・選んだ都道府県・建物のくわしい情報と、建物の更新（改修・建て替え。店と飲食店は改装）
 *   ・建物の一覧（状態の悪い順）と、社長室の「今月やること」への知らせ
 * ========================================================= */

Object.assign(UI, { k3d: { mode: 'jp', pref: null, sel: null }, k3dList: 'all', k3dCerDone: {}, k3dNight: (() => { try { return localStorage.getItem('toudori.k3d.night') === '1'; } catch (e) { return false; } })() });
let K3F = []; // いま描いている施設（画面を描くたびに組み立てる）

/* 描き直しのあと（23_kaisha_ui.js の renderK から） */
function ks3dAfterRender() {
  if (!document.getElementById('k3d-stage')) { if (UI.k3d) UI.k3d.hist = null; if (typeof ks3dSleep === 'function') ks3dSleep(); return; }
  const he = UI.k3d.hist && typeof ksHistById === 'function' ? ksHistById(UI.k3d.hist) : null;
  if (UI.k3d.hist && !he) UI.k3d.hist = null;
  const ok = ks3dMount(he ? ksHistFacs(he) : K3F);
  if (!ok) {
    const host = document.getElementById('k3d-stage');
    if (host && !host.querySelector('.k3d-fail')) host.innerHTML = '<div class="k3d-fail">この端末やブラウザでは3Dで表示できません（WebGL が使えません）。下の一覧で建物を確かめ、更新できます。</div>';
    return;
  }
  ks3dMaybeCeremony();
}
/* 竣工・開店の演出：拠点を開いたとき、締めたばかりの月に完成した建物があれば1度だけ（ダイアログが閉じてから） */
function ks3dMaybeCeremony() {
  const st = UI.k3d;
  if (UI.modal || !K3.ok || st.mode !== 'site' || st.hist || !document.getElementById('k3d-stage') || !isK()) return;
  const evs = ks3dNewEvents().filter(e => e.f.pref === st.pref && !UI.k3dCerDone[`${e.fid}|${G.m}`]);
  const ev = evs.find(e => e.fid === st.sel) || evs[0];
  if (!ev) return;
  UI.k3dCerDone[`${ev.fid}|${G.m}`] = true;
  setTimeout(() => ks3dCeremony(ev.fid, ev.kind, ev.name), 650);
}
const ks3dDrawModal0 = drawModal;
drawModal = () => { ks3dDrawModal0(); if (!UI.modal && typeof ks3dMaybeCeremony === 'function') ks3dMaybeCeremony(); };
/* 締めたばかりの月に完成・開店した建物（改修・建て替え・自社の建物の竣工・店の開店） */
function ks3dNewEvents() {
  const out = [];
  if (!G || G.over) return out;
  const fs = ksFacilities();
  const nm = f => f.store ? f.n : f.hq ? '本社' : f.n;
  for (const x of (G.bw && G.bw.log || []).filter(y => y.m === G.m - 1)) { const f = fs.find(y => y.id === x.fid); if (f) out.push({ fid: f.id, kind: x.kind === 'rebuild' ? 'rebuild' : 'renov', f, name: nm(f) }); }
  for (const f of fs) {
    if (out.some(e => e.fid === f.id)) continue;
    if (f.store && f.stage === 'ok' && f.builtM === G.m) out.push({ fid: f.id, kind: 'open', f, name: nm(f) });
    if (f.land && f.stage === 'ok' && G.loc) { const L = G.loc.lands.find(l => l.id === f.land); if (L && L.bldg && L.bldg.openM === G.m) out.push({ fid: f.id, kind: 'built', f, name: nm(f) }); }
  }
  return out;
}
function ks3dState() {
  const st = UI.k3d;
  if (!st.pref || !KS_PREFS[st.pref]) st.pref = G.loc ? G.loc.hq : KS_HOME_PREF;
  return st;
}
const KS_3D_STATE_CLS = { ok: 'ok', warn: 'warn', bad: 'bad', '': '' };
function ks3dStateTag(f) { const [t, c] = ksFacCondLabel(f); return tag(t, KS_3D_STATE_CLS[c] || ''); }
function ks3dKindName(f) { return f.hq ? (f.kind === 'tower' ? '本社（オフィスビル）' : '本社') : KS_FAC_KINDS[f.kind] ? KS_FAC_KINDS[f.kind].n : '施設'; }

/* ---------- 画面 ---------- */
function ks3dHtml() {
  K3F = ksFacilitiesAll();
  const st = ks3dState();
  const jp = K3F.filter(f => f.cc === 'jp' && KS_PREFS[f.pref]);
  const prefs = [...new Set(jp.map(f => f.pref))];
  if (st.mode === 'site' && !prefs.includes(st.pref) && prefs.length) st.pref = prefs.includes(G.loc && G.loc.hq) ? G.loc.hq : prefs[0];
  const he = st.hist && typeof ksHistById === 'function' ? ksHistById(st.hist) : null;
  if (he) { st.mode = 'site'; st.pref = he.pref; st.sel = null; }
  const site = st.mode === 'site';
  const sel = site ? K3F.find(f => f.id === st.sel && f.pref === st.pref) || null : null;
  // ライバル会社を選んだとき（3Dマップの赤い区画）
  const rvSel = site && !he && String(st.sel || '').startsWith('rv:') && typeof ksRivalsIn === 'function' ? ksRivalsIn(st.pref).find(x => 'rv:' + x.id === st.sel) || null : null;
  if (site && st.sel && !sel && !rvSel) st.sel = null;
  const P = KS_PREFS[st.pref];
  const crumbs = `<nav class="k3d-crumbs" aria-label="表示する範囲">${site ? btn('日本全体', 'k3dMode', { v: 'jp' }, 'sm ghost') + `<span aria-hidden="true">›</span><b>${esc(P.n)}</b>${he ? `<span class="tag brass">社史：${ymLabel(he.m)}の姿</span>` : ''}` : '<b>日本全体</b>'}</nav>`;
  const ctl = `<div class="k3d-ctl" role="group" aria-label="視点">${btn('＋', 'k3dNudge', { v: 'in' }, 'sm', { 'aria-label': '近づく' })}${btn('−', 'k3dNudge', { v: 'out' }, 'sm', { 'aria-label': '離れる' })}${btn('⟲', 'k3dNudge', { v: 'left' }, 'sm', { 'aria-label': '左へ回す' })}${btn('⟳', 'k3dNudge', { v: 'right' }, 'sm', { 'aria-label': '右へ回す' })}${btn('戻す', 'k3dNudge', { v: 'reset' }, 'sm', { 'aria-label': '視点を最初に戻す' })}${btn(UI.k3dNight ? '昼' : '夜', 'k3dNight', {}, `sm${UI.k3dNight ? ' on' : ''}`, { 'aria-pressed': String(!!UI.k3dNight), 'aria-label': UI.k3dNight ? '昼の姿にする' : '夜の姿にする（窓に明かり）' })}</div>`;
  const env = typeof ks3dEnv === 'function' ? (he ? ks3dEnv(he.pref, he.m, he.wx || null) : ks3dEnv(site ? st.pref : (G.loc ? G.loc.hq : st.pref), G.m)) : null;
  const envTxt = env ? `${env.mo}月・${['冬', '春', '夏', '秋'][Math.floor((env.mo % 12) / 3)]}${{ sakura: '（桜）', koyo: '（紅葉）', snow: '（雪）' }[env.tint] || ''}${(env.ev || []).map(e => `・${e.n}`).join('')}${site && env.dis ? `・${{ sn: '大雪', ty: '台風', fl: '豪雨', eq: '地震' }[env.dis.k] || '災害'}のあと` : ''}${UI.k3dNight ? '・夜' : ''}` : '';
  const legend = `<div class="k3d-legend" aria-label="見方"><span><i class="sw" style="background:var(--vault)"></i>${esc(G.coName)}</span>${K3F.some(f => f.mine === false) ? '<span><i class="sw" style="background:var(--brass)"></i>グループの会社</span>' : ''}<span><i class="sw k3d-sw-cip"></i>建設中・建て替え中</span><span><i class="sw k3d-sw-renov"></i>改修中</span><span><i class="sw k3d-sw-old"></i>耐用年数を過ぎた（旗）</span></div>`;
  const stage = `<div class="k3d-stage" id="k3d-stage">${K3.wrap && K3.ok ? '' : '<div class="k3d-ph">3Dマップを準備しています…</div>'}${ctl}${envTxt ? `<span class="k3d-env">${esc(envTxt)}</span>` : ''}<p class="k3d-hint${K3.touched ? ' off' : ''}">${site ? '建物を押すと、くわしく見られます' : '都道府県を押して選び、もう一度押すと近くで見られます'}。${window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? '2本の指で回す・広げて拡大' : 'ドラッグで回す・ホイールで拡大'}</p></div>`;
  const side = rvSel ? ks3dRivalPanel(rvSel) + ks3dSitePanel(st, null, true) : he ? panel('社史：当時の姿', `<p style="margin:0 0 4px"><b>${ymLabel(he.m)}</b>　${esc(he.t)}</p>${he.d ? `<p class="small muted" style="margin:0 0 8px">${esc(he.d)}</p>` : ''}<p class="small">${esc(P.n)}の、そのときの建物の姿です。建物を押しても、くわしい情報は出ません。</p><div class="row">${btn('いまの姿に戻る', 'k3dHistBack', {}, 'primary sm')}${btn('社史へ戻る', 'kGo', { tab: 'k_hist' }, 'sm ghost')}</div>`) : site ? ks3dSitePanel(st, sel) : ks3dJapanPanel(st, prefs);
  return `<div class="k3d-grid"><div class="k3d-main">${crumbs}${stage}${legend}</div><div class="stack k3d-side">${side}</div></div>${ks3dListPanel()}`;
}
/* 全国：選んだ都道府県と、拠点のある都道府県の一覧 */
function ks3dJapanPanel(st, prefs) {
  const P = KS_PREFS[st.pref];
  const here = K3F.filter(f => f.cc === 'jp' && f.pref === st.pref);
  const sum1 = here.length ? `<ul class="plain k3d-flist">${here.slice(0, 8).map(f => `<li><button type="button" class="linkish" data-act="k3dSel" data-v="${esc(f.id)}">${esc(f.store ? f.n : ks3dKindName(f))}</button>${f.k > 1 ? `<span class="small muted">（${fmtNum(f.k, 0)}店）</span>` : ''}${f.mine === false ? `<span class="small muted">・${esc(f.co)}</span>` : ''} ${ks3dStateTag(f)}</li>`).join('')}${here.length > 8 ? `<li class="small muted">ほか ${here.length - 8}か所</li>` : ''}</ul>` : '<p class="small muted" style="margin:0">この都道府県に、自社の拠点はありません。</p>';
  const pick = `<div class="field"><span>都道府県を選ぶ</span><select data-ch="k3dPrefSel">${prefs.sort((a, b) => a - b).map(p => `<option value="${p}"${p === st.pref ? ' selected' : ''}>${esc(KS_PREFS[p].n)}（${K3F.filter(f => f.cc === 'jp' && f.pref === p).length}か所）</option>`).join('')}${prefs.includes(st.pref) ? '' : `<option value="${st.pref}" selected>${esc(P.n)}（拠点なし）</option>`}</select></div>`;
  const counts = {};
  for (const f of K3F) { const n = f.hq ? '本社' : ks3dKindName(f).split('・')[0]; counts[n] = (counts[n] || 0) + (f.k || 1); }
  const sumAll = Object.entries(counts).sort((a, b) => (b[0] === '本社') - (a[0] === '本社') || b[1] - a[1]).map(([n, c]) => `${esc(n)} ${fmtNum(c, 0)}`).join('・');
  const foreign = typeof ksForeignSites === 'function' ? ksForeignSites() : [];
  const fx = K3F.filter(f => f.cc !== 'jp');
  const abroad = foreign.length || fx.length ? `<h3 class="fsh">海外の拠点</h3><ul class="plain small">${foreign.map(x => `<li>${esc(KS_COUNTRIES[x.cc] ? KS_COUNTRIES[x.cc].n : x.cc)}：${esc(x.n)}</li>`).join('')}${fx.filter(f => !foreign.some(x => x.kind === 'sub' && x.n === f.co)).slice(0, 6).map(f => `<li>${esc(KS_COUNTRIES[f.cc] ? KS_COUNTRIES[f.cc].n : f.cc)}：${esc(f.co)}の${esc(ks3dKindName(f))}</li>`).join('')}</ul><p class="small muted">海外の拠点は「海外」の地図で確かめられます。</p>` : '';
  const evs = ks3dNewEvents();
  const evH = evs.length ? panel('今月の竣工・開店', `<ul class="plain k3d-flist">${evs.slice(0, 6).map(e => `<li><span>${tag(e.kind === 'open' ? '開店' : e.kind === 'renov' ? '改修' : '竣工', 'ok')} ${esc(e.name)}<span class="small muted">（${esc(ksPrefName(e.f.pref))}）</span></span>${e.f.cc === 'jp' ? btn('見に行く', 'k3dGo', { v: e.fid }, 'sm primary') : ''}</li>`).join('')}</ul>`) : '';
  return `${evH}${panel(esc(P.n), `${sum1}<div class="row" style="margin-top:10px">${here.length ? btn('近くで見る', 'k3dMode', { v: 'site' }, 'primary sm') : ''}${btn('2Dの地図で見る', 'kMapSec', { v: 'jp' }, 'sm ghost')}</div>`, { aside: G.loc && G.loc.hq === st.pref ? tag('本社', 'brass') : '' })}
    ${panel('拠点のまとめ', `<p class="small" style="margin:0 0 8px">${sumAll || '拠点はまだありません'}</p>${pick}${abroad}`)}`;
}
/* 拠点：選んだ建物のくわしい情報と更新 */
function ks3dSitePanel(st, f, listOnly) {
  const here = K3F.filter(x => x.cc === 'jp' && x.pref === st.pref);
  // 近くのライバル（値下げ中のものを先に）
  const rvs = typeof ksRivalsIn === 'function' ? ksRivalsIn(st.pref).sort((a, b) => b.sale - a.sale) : [];
  const rvList = rvs.length ? `<h3 class="fsh">近くのライバル</h3><ul class="plain k3d-flist">${rvs.slice(0, 8).map(x => `<li${st.sel === 'rv:' + x.id ? ' class="on"' : ''}><button type="button" class="linkish" data-act="k3dSel" data-v="rv:${esc(x.id)}">${esc(x.n)}</button><span class="small muted">${esc(x.tag)}${x.v.store ? `・${esc(x.v.store)}の近く` : ''}</span>${x.eff ? ` ${tag(x.eff, x.sale ? 'bad' : 'warn')}` : ''}</li>`).join('')}</ul>` : '';
  const list = `<ul class="plain k3d-flist">${here.slice(0, 30).map(x => `<li${x === f ? ' class="on"' : ''}><button type="button" class="linkish" data-act="k3dSel" data-v="${esc(x.id)}">${esc(x.store ? x.n : x.hq ? '本社' : ks3dKindName(x))}</button>${x.k > 1 ? `<span class="small muted">（${fmtNum(x.k, 0)}店）</span>` : ''}${x.mine === false ? `<span class="small muted">・${esc(x.co)}</span>` : ''} ${ks3dStateTag(x)}</li>`).join('')}${here.length > 30 ? `<li class="small muted">ほか ${here.length - 30}か所</li>` : ''}</ul>`;
  if (listOnly) return panel(`${esc(KS_PREFS[st.pref].n)}の拠点`, `${list}${rvList}`);
  if (!f) return `${panel(`${esc(KS_PREFS[st.pref].n)}の拠点`, `<p class="small muted" style="margin:0 0 6px">建物を押すか、一覧から選ぶと、くわしい情報と更新の操作が出ます。施設は町の別々の場所にあります（赤い区画はライバル）。</p>${list}${rvList}`)}`;
  return `${panel(esc(f.store ? f.n : f.hq ? `本社${f.mine === false ? `（${f.co}）` : ''}` : f.n), ks3dFacDetail(f), { aside: ks3dStateTag(f) })}${panel(`${esc(KS_PREFS[st.pref].n)}の拠点`, `${list}${rvList}`)}`;
}
/* ライバル会社のくわしい情報（値下げ・客足への影響と、対抗のしかた） */
function ks3dRivalPanel(x) {
  const v = x.v, u = ksUnit(v.u);
  if (!u) return '';
  const w = ksRivalWeight(v, u), on = ksRivalSaleOn(v) || (v.sale && v.sale.m0 === G.m);
  const word = ksRivalWord(u);
  const kindN = v.kind === 'store' || v.kind === 'restaurant' ? '競合店' : `${KS_FAC_KINDS[v.kind] ? KS_FAC_KINDS[v.kind].n.split('・')[0] : '事業所'}（ライバル会社）`;
  const rows = [
    ['種類', esc(kindN)],
    ['競う事業', esc(ksUName(u))],
    v.store ? ['近くの自社の店', esc(v.store)] : null,
    ['出てきた時期', v.main ? '前から（同じ地域の主なライバル）' : ymLabel(v.m0)],
    v.pow > 0 ? ['いつもの影響', `${esc(v.store || 'その店')}の客数 −${fmtNum(v.pow * 100, 0)}%`] : null,
    on ? ['値下げ', `<b class="neg">${ymLabel(v.sale.m0)}〜${ymLabel(v.sale.m1 - 1)}</b>：${word} −${fmtNum(Math.max(1, Math.round(v.sale.d * w * 100)), 0)}%ほど`] : ['値下げ', 'いまはしていません'],
  ];
  const tip = on ? `値下げのあいだは${word}が減ります。売値を下げて対抗すると${word}は守れますが、粗利が減ります。終わるのを待つのも手です。` : v.pow > 0 ? '競合店が近くにあると、客数が少し減ったままになります。改装で店を新しくすると、客が戻りやすくなります。' : 'ライバルはときどき値下げをします。ニュースと3Dマップの赤い看板で分かります。';
  return panel(esc(v.n), `${kv(rows)}<p class="small" style="margin:8px 0">${tip}</p><div class="row">${btn('現場の画面へ', 'kGoUnit', { u: u.id }, 'sm primary')}${btn('自社の施設を見る', 'k3dSel', { v: x.fid }, 'sm ghost')}</div>`, { aside: tag(x.tag, 'bad') });
}
function ks3dFacDetail(f) {
  const u = f.u && f.u !== 'HQ' && f.mine !== false ? ksUnit(f.u) : null;
  const left = f.life - f.since;
  const condTxt = f.work ? (f.work.kind === 'rebuild' ? '完成すると新しい建物になります' : '完成すると古さが改まります') : f.stage === 'cip' ? '建設中' : left > 0.5 ? `${ksFacCondLabel(f)[0]}・あと約${fmtNum(left, 0)}年で耐用年数` : `耐用年数を約${fmtNum(Math.max(0, -left), 0)}年過ぎています`;
  const cond = f.kind === 'land' || f.stage === 'cip' ? '' : `<div class="k3d-cond">${meter(Math.round(f.cond * 100), 100, f.since > f.life ? 'bad' : f.cond <= 0.2 ? 'warn' : 'ok')}<span class="small">${condTxt}</span></div>`;
  const rows = [
    ['種類', `${esc(ks3dKindName(f))}${f.owned ? '（自社の建物）' : f.kind === 'land' ? '' : '（借りている建物・内装と設備は自社）'}`],
    f.mine === false ? ['会社', esc(f.co)] : null,
    ['事業', esc(u ? ksUName(u) : f.sub || '本社')],
    ['所在地', esc(ksPrefName(f.pref))],
    f.floor ? ['延床面積（目安）', `${fmtNum(f.floor, 0)}㎡${f.k > 1 ? '（1店）' : ''}`] : f.area ? ['面積', `${fmtNum(f.area, 0)}㎡`] : null,
    f.kind !== 'land' ? ['建てた時期', `${ymLabel(f.builtM)}${f.builtM < KS_HIST_START ? 'ごろ' : ''}（築${fmtNum(f.age, 0)}年・耐用年数${f.life}年）`] : null,
    f.renovM !== null && f.renovM !== undefined && f.renovM > f.builtM ? ['最後の改修', ymLabel(f.renovM)] : null,
    f.assets && f.assets.length ? ['帳簿価額（建物・内装）', fmtYen(f.book)] : null,
  ];
  let work = '';
  if (f.stage === 'cip') work = `<div class="callout warn small">建設中です。完成したら使い始めます（それまでは建設仮勘定）。</div>`;
  if (f.work) { const w = f.work, n = Math.max(1, w.m1 - w.m0), d = clamp(G.m - w.m0, 0, n); work = `<div class="callout warn small"><b>${w.kind === 'rebuild' ? '建て替え' : '改修'}の工事中</b>：${ymLabel(w.m1)}に完成の予定（${d}/${n}か月）${meter(d, n, 'warn')}</div>`; }
  return `${kv(rows)}${cond}${work}${ks3dFacActions(f)}`;
}
/* 更新の操作 */
function ks3dFacActions(f) {
  if (f.mine === false) {
    const can = typeof ksSwitchView === 'function' && f.coId && !(G.closing);
    return `<p class="small muted">グループの会社の建物です。更新はその会社の画面で行います。</p>${can ? `<div class="row">${btn('この会社の画面へ', 'k3dSwitch', { v: f.coId, f: f.id }, 'sm')}</div>` : ''}`;
  }
  const b = [];
  if (f.store && f.stage !== 'cip' && f.stage !== 'closed') {
    const u = ksUnit(f.u);
    if (u) b.push(btn(f.kind === 'restaurant' ? '改装する' : '改装する', f.kind === 'restaurant' ? 'kRestRenov' : 'kShopRenov', { u: u.id, s: f.store }, 'sm primary'));
  }
  if (ksFacRenewable(f)) b.push(btn('改修する（大規模修繕）', 'k3dWork', { v: f.id, k: 'renov' }, 'sm primary'));
  if (ksFacRebuildable(f)) b.push(btn('建て替える', 'k3dWork', { v: f.id, k: 'rebuild' }, 'sm'));
  if (f.u && f.u !== 'HQ' && ksUnit(f.u)) b.push(btn('現場の画面へ', 'kGoUnit', { u: f.u }, 'sm ghost'));
  if (f.kind === 'land' || (f.id || '').startsWith('L:')) b.push(btn('土地と建物の画面へ', 'kMapSec', { v: 'land' }, 'sm ghost'));
  const why = !b.length || (!ksFacRenewable(f) && !f.store && f.kind !== 'land' && f.stage === 'ok' && !f.work) ? `<p class="small muted" style="margin:6px 0 0">${f.assets && f.assets.length ? '' : 'この施設は建物を借りていて、自社の建物や内装の資産がありません。自社の建物にするには「土地と建物」で土地を買って建てます。'}</p>` : '';
  return `<div class="row k3d-acts">${b.join('')}</div>${why}`;
}
/* 建物の一覧（いまの会社。状態の悪い順） */
function ks3dListPanel() {
  const mine = K3F.filter(f => f.mine !== false && f.kind !== 'land');
  const flt = UI.k3dList || 'all';
  const isOld = f => f.since > f.life || f.cond <= 0.2;
  const list = mine.filter(f => flt === 'all' || (flt === 'old' && isOld(f) && f.stage === 'ok' && !f.work) || (flt === 'work' && (f.work || f.stage === 'cip')))
    .sort((a, b) => ((b.work || b.stage === 'cip') ? 1 : 0) - ((a.work || a.stage === 'cip') ? 1 : 0) || a.cond - b.cond || b.since - a.since);
  const nOld = mine.filter(f => isOld(f) && f.stage === 'ok' && !f.work).length, nWork = mine.filter(f => f.work || f.stage === 'cip').length;
  const seg = `<div class="seg sm" role="radiogroup" aria-label="一覧の絞り込み">${[['all', `すべて（${mine.length}）`], ['old', `更新の時期（${nOld}）`], ['work', `工事中（${nWork}）`]].map(([k, l]) => `<button type="button" data-act="k3dList" data-v="${k}" aria-pressed="${flt === k}">${l}</button>`).join('')}</div>`;
  const rows = list.slice(0, 60).map(f => `<tr><td><button type="button" class="linkish" data-act="k3dSel" data-v="${esc(f.id)}"><b>${esc(f.store ? f.n : f.hq ? '本社' : ks3dKindName(f))}</b></button>${f.k > 1 ? ` <span class="tag">${fmtNum(f.k, 0)}店</span>` : ''}<div class="small muted">${esc(f.store ? f.sub : f.n)}</div></td>
    <td>${esc(ksPrefName(f.pref))}</td><td class="n">${f.stage === 'cip' ? '―' : `築${fmtNum(f.age, 0)}年`}<div class="small muted">耐用${f.life}年</div></td><td>${ks3dStateTag(f)}${f.work ? `<div class="small muted">${ymLabel(f.work.m1)}完成</div>` : ''}</td>
    <td class="n nowrap">${f.store && f.stage === 'ok' ? btn('改装', f.kind === 'restaurant' ? 'kRestRenov' : 'kShopRenov', { u: f.u, s: f.store }, 'sm') : ''}${ksFacRenewable(f) ? btn('改修', 'k3dWork', { v: f.id, k: 'renov' }, 'sm') : ''}${ksFacRebuildable(f) ? btn('建て替え', 'k3dWork', { v: f.id, k: 'rebuild' }, 'sm') : ''}</td></tr>`).join('');
  const body = list.length ? `<div class="tbl-wrap"><table class="t"><thead><tr><th>建物</th><th>所在地</th><th class="n">築年数</th><th>状態</th><th class="n">更新</th></tr></thead><tbody>${rows}</tbody></table></div>${list.length > 60 ? `<p class="small muted">ほか ${list.length - 60}か所（状態のよいもの）</p>` : ''}` : '<div class="empty">当てはまる建物はありません</div>';
  return panel('建物の一覧と更新', `${seg}${body}<p class="note">耐用年数を過ぎた建物は、修繕費がかさみ、地震や台風の被害も大きくなります。改修（大規模修繕）は建て直す値段の3割ほどで古さを改め、建て替えは新しい建物にして、古い建物を除却します（帳簿価額と解体の費用は${term('固定資産除却損', 'extra')}）。店と飲食店は「改装」で新しくします。</p>`, { id: 'k3d-list' });
}

/* ---------- 3Dマップを押したとき ---------- */
function ks3dOnPick(ud) {
  const st = ks3dState();
  if (st.hist) return; // 社史の当時の姿では選ばない
  if (!ud) { if (st.mode === 'site' && st.sel) { st.sel = null; render(); } return; }
  if (st.mode === 'jp' && ud.pref) {
    if (st.pref === ud.pref && K3F.some(f => f.cc === 'jp' && f.pref === ud.pref)) { st.mode = 'site'; st.sel = null; }
    else st.pref = ud.pref;
    render();
    return;
  }
  if (st.mode === 'site' && ud.fid) { st.sel = ud.fid; render(); ks3dFocus(ud.fid); }
}
Object.assign(ACTIONS, {
  k3dMode: d => { const st = ks3dState(); st.mode = d.v === 'site' ? 'site' : 'jp'; st.sel = null; st.hist = null; render(); },
  k3dSel: d => {
    if (String(d.v).startsWith('rv:')) { const st = ks3dState(); st.sel = d.v; render(); setTimeout(() => ks3dFocus(d.v), 60); return; }
    const f = K3F.find(x => x.id === d.v);
    if (!f) return;
    const st = ks3dState();
    UI.tab = 'k_map'; UI.kMapSec = '3d';
    if (f.cc === 'jp') { st.pref = f.pref; st.mode = 'site'; st.sel = f.id; }
    render();
    const stage = document.getElementById('k3d-stage');
    if (stage && stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start', behavior: 'smooth' });
    setTimeout(() => ks3dFocus(f.id), 60);
  },
  k3dNudge: d => { if (d.v === 'reset') { ks3dView(UI.k3d.mode); ks3dWake(); } else ks3dNudge(d.v); },
  k3dList: d => { UI.k3dList = d.v; render(); },
  k3dNight: () => { UI.k3dNight = !UI.k3dNight; try { localStorage.setItem('toudori.k3d.night', UI.k3dNight ? '1' : '0'); } catch (e) { /* 保存できなくても動く */ } render(); },
  k3dGo: d => {
    UI.tab = 'k_map'; UI.kMapSec = '3d';
    const st = ks3dState();
    const f = d.v ? ksFacilitiesAll().find(x => x.id === d.v && x.mine !== false) : null;
    if (f && f.cc === 'jp') { st.mode = 'site'; st.pref = f.pref; st.sel = f.id; } else { st.mode = 'jp'; }
    UI.modal = null; drawModal();
    render(); scrollToMain();
  },
  k3dGoList: d => {
    UI.tab = 'k_map'; UI.kMapSec = '3d'; UI.k3dList = d.v || 'all';
    render();
    const el = document.getElementById('k3d-list');
    if (el) el.scrollIntoView({ block: 'start' }); else scrollToMain();
  },
  k3dSwitch: d => {
    const fid = d.f;
    ksSwitchView(d.v);
    UI.tab = 'k_map'; UI.kMapSec = '3d';
    const f = ksFacilities().find(x => x.id === fid);
    const st = ks3dState();
    if (f) { st.mode = 'site'; st.pref = f.pref; st.sel = f.id; }
    render();
  },
  k3dWork: d => {
    if (ksClosingBlock()) return;
    const f = ksFacById(d.v);
    if (!f || !(d.k === 'rebuild' ? ksFacRebuildable(f) : ksFacRenewable(f))) { toast('この建物はいま更新できません', 'bad'); return; }
    UI.k3dQ = d.k === 'rebuild' ? ksBldgRebuildQuote(f) : ksBldgRenovQuote(f);
    showModal('k3dWork');
  },
  k3dWorkGo: () => {
    const q = UI.k3dQ;
    if (!q) return;
    closeModal(true);
    const items = ksBldgWorkItems(q);
    const desc = q.kind === 'rebuild'
      ? `${esc(q.n)}を建て替えます。新しい建物は${ymLabel(q.m1)}に完成し、それまでは${term('建設仮勘定', 'cip')}です。完成したら古い建物を除却し、帳簿価額と解体の費用（${fmtYen(q.demol)}・完成のときに払う）を固定資産除却損にします。`
      : `${esc(q.n)}を改修します（${q.dur}か月・${ymLabel(q.m1)}に完成）。性能を上げ長く使えるようにする部分は${term('資本的支出', 'fa')}として建物に加え、元に戻す部分（${fmtYen(q.exp)}）は修繕費にします。`;
    ksCapexOpen({ title: `${q.n}の${q.kind === 'rebuild' ? '建て替え' : '改修'}`, desc, items, exp: q.kind === 'renov' && q.exp ? { amt: q.exp, n: '修繕費（元に戻す部分）', acct: '修繕費' } : null, fx: 'bldgWork', arg: { q } });
  },
});
CHANGES.k3dPrefSel = el => { const st = ks3dState(); st.pref = +el.value; render(); };
KS_CAPEX_FX.bldgWork = a => { const w = ksBldgRegisterWork(a.q); return `${ymLabel(w.m1)}に完成の予定です。工事の様子は3Dマップで見られます`; };
MODALS.k3dWork = () => {
  const q = UI.k3dQ;
  if (!q) return modalFrame('建物の更新', '', btn('閉じる', 'closeModal'));
  const f = ksFacById(q.fid);
  const rows = q.kind === 'rebuild' ? [
    ['新しい建物', `<b>${fmtYen(q.cost)}</b>（建てた時からの建築費の上がりを含む）`],
    ['工期', `${q.dur}か月（${ymLabel(q.m1)}に完成。それまでは今の建物で営業）`],
    ['解体の費用', `${fmtYen(q.demol)}（完成のときに払う）`],
    ['除却する建物の帳簿価額（今）', `${fmtYen(q.book)}（完成のときの帳簿価額を固定資産除却損に）`],
    ['新しい建物の減価償却', `年 約${fmtYen(sum(q.items, x => x.cost / Math.max(1, x.life)))}`],
  ] : [
    ['改修の費用', `<b>${fmtYen(q.total)}</b>`],
    ['うち資本的支出（建物に加える）', `${fmtYen(q.cap)}（${q.life}年で償却。年 約${fmtYen(q.cap / q.life)}）`],
    ['うち修繕費（今期の費用）', fmtYen(q.exp)],
    ['工期', `${q.dur}か月（${ymLabel(q.m1)}に完成。工事中も営業は続ける）`],
  ];
  const eff = q.kind === 'rebuild'
    ? '新しい建物になり、築年数がゼロに戻ります。耐用年数を過ぎた建物の修繕費がなくなり、地震・台風の被害も小さくなります。'
    : '古さが改まり（改修の月から数え直す）、耐用年数を過ぎた建物の修繕費がなくなります。ホテル・病院などの施設は、古い施設が選ばれにくくなる分が戻ります。';
  const body = `<p style="margin:0 0 8px">${esc(f ? f.n : q.n)}：築${f ? fmtNum(f.age, 0) : '―'}年・耐用年数${f ? f.life : '―'}年・${f ? ksFacCondLabel(f)[0] : ''}</p>${kv(rows)}<p class="small">${eff}</p><p class="small muted">次の画面で、手元の資金で払うか、銀行から設備資金を借りるかを決めます。</p>`;
  return modalFrame(`${esc(q.n)}の${q.kind === 'rebuild' ? '建て替え' : '改修'}`, body, btn('やめる', 'closeModal') + btn('資金の出し方を決める', 'k3dWorkGo', {}, 'primary'), { sub: '建物の更新' });
};

/* ---------- 社長室の「今月やること」 ---------- */
/* 社長室：拠点と建物のまとめ（3Dマップへの入口） */
function ks3dDashCard() {
  const fs = ksFacilities().filter(f => f.kind !== 'land');
  if (!fs.length) return '';
  const counts = {};
  for (const f of fs) { const n = f.hq ? '本社' : ks3dKindName(f).split('・')[0]; counts[n] = (counts[n] || 0) + (f.k || 1); }
  const sumTxt = Object.entries(counts).sort((a, b) => (b[0] === '本社') - (a[0] === '本社') || b[1] - a[1]).slice(0, 5).map(([n, c]) => `${esc(n)} ${fmtNum(c, 0)}`).join('・');
  const prefs = new Set(fs.filter(f => f.cc === 'jp').map(f => f.pref));
  const abroad = fs.filter(f => f.cc !== 'jp').length;
  const old = fs.filter(f => f.stage === 'ok' && !f.work && (f.since > f.life || f.cond <= 0.2)).length;
  // 状態ごとの数（工事中・耐用年数を過ぎた・更新の時期・古くなってきた・良い）
  const by = {};
  for (const f of fs) { const L = f.work || f.stage === 'cip' ? ['工事中', 'brass'] : ksFacCondLabel(f); const k = L[0] === '新しい' ? '良い' : L[0]; by[k] = by[k] || [0, L[1]]; by[k][0]++; }
  const order = ['工事中', '耐用年数を過ぎた', '更新の時期', '古くなってきた', '良い'];
  const tags = order.filter(k => by[k]).map(k => tag(`${k} ${by[k][0]}`, by[k][1])).join(' ');
  return panel('拠点と建物', `<p class="small" style="margin:0 0 6px">${sumTxt}<span class="muted">（${prefs.size}都道府県${abroad ? `・海外 ${abroad}か所` : ''}）</span></p><div class="row" style="gap:6px;margin-bottom:10px">${tags}</div><div class="row">${btn('3Dマップで見る', 'k3dGo', {}, 'sm primary')}${old ? btn('建物の一覧', 'k3dGoList', { v: 'old' }, 'sm') : ''}</div>`);
}
function ksBldgAlerts() {
  const out = [];
  if (G.over || G.closing) return out;
  const fs = ksFacilities();
  const old = fs.filter(f => f.kind !== 'land' && f.stage === 'ok' && !f.work && f.since > f.life && f.assets.length && (ksFacRenewable(f) || f.store));
  const due = fs.filter(f => f.kind !== 'land' && f.stage === 'ok' && !f.work && f.since <= f.life && f.cond <= 0.12 && f.assets.length && ksFacRenewable(f));
  const done = (G.bw && G.bw.log || []).filter(x => x.m === G.m - 1); // 締めたばかりの月に終わった工事
  for (const x of done) { const f = fs.find(y => y.id === x.fid); if (f) out.push({ ico: '建', cls: '', t1: `${esc(f.store ? f.n : f.hq ? '本社' : f.n)}の${x.kind === 'rebuild' ? '建て替え' : '改修'}が終わりました`, t2: '新しくなった建物を3Dマップで見られます', act: btn('3Dマップで見る', 'k3dGo', { v: f.id }, 'sm') }); }
  const list = old.length ? old : due;
  if (list.length) out.push({ ico: '建', cls: old.length ? 'warn' : '', t1: old.length ? `耐用年数を過ぎた建物が${old.length}か所あります` : `更新の時期が近い建物が${due.length}か所あります`, t2: `${list.slice(0, 3).map(f => esc(f.store ? f.n : f.hq ? '本社' : f.n)).join('・')}${list.length > 3 ? 'など' : ''}。${old.length ? '修繕費がかさみ、地震・台風の被害も大きくなります。改修か建て替えを考えましょう' : '耐用年数を過ぎる前に改修すると、修繕費と災害の被害を抑えられます'}`, act: btn('3Dマップで見る', 'k3dGo', { v: list[0].id }, 'sm') });
  return out;
}
