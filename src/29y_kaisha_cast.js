'use strict';
/* =========================================================
 *  29y_kaisha_cast.js : 人物の顔と台詞（会社経営モード）
 *   ・専務（番頭役）・経理部長・現場の長（工場長・店長・支配人…）・総務部長・銀行の担当者が、報告や面談を話しことばで伝える
 *   ・顔は、その場で組み立てる小さな絵（SVG。肌・髪型と髪の色・眼鏡・服・表情）。会社の乱数の種から決まり、いつ見ても同じ人
 *   ・社内に「経理・財務」「総務」の部があれば、その部長が話す（29p_kaisha_org.js の部長の名前）
 *  使うところ：社長室（専務のひとこと）、月次決算（経理部長・現場の長）、融資の回答（銀行の担当者）、
 *  法令と安全（総務部長）、決算の確定（経理部長）、出来事（専務）
 * ========================================================= */

const KS_CAST_FEMALE = new Set(['恵子', '美穂', '裕子', '彩', '智子', '由美', '香織', '陽子', '千尋', '舞', '真由美', '直子', '由美子', '明美', '久美子', '恵美', 'さくら', '優子', '奈々']);
const KS_CAST_SURN = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '佐々木', '松本', '井上', '木村', '清水', '山口', '森', '池田', '橋本', '石川', '前田', '藤田', '岡田', '後藤', '長谷川', '村上', '近藤', '坂本', '遠藤', '青木', '西村', '福田', '太田', '三浦', '原田', '中川', '小野', '田村', '竹内'];
const KS_CAST_GIVEN = ['健一', '誠', '浩', '隆', '修', '大輔', '直樹', '和也', '剛', '博之', '正人', '康弘', '茂', '聡', '徹', '亮', '美穂', '恵子', '裕子', '直子', '智子', '陽子', '明美', '香織', '千尋', '彩', '優子'];
/* 役 → 肩書き・年のころ・服 */
const KS_CAST_ROLE = {
  banto: { title: '専務', age: 2, wear: 'suit' },
  keiri: { title: '経理部長', age: 1, wear: 'suit', glasses: 0.7 },
  genba: { title: '現場の長', age: 1, wear: 'work' },
  somu: { title: '総務部長', age: 1, wear: 'suit' },
  bank: { title: '担当者', age: 0, wear: 'bank' },
  out1: { title: '社外取締役（元銀行）', age: 3, wear: 'suit', glasses: 0.6 },
  out2: { title: '社外取締役（弁護士）', age: 2, wear: 'suit', glasses: 0.5 },
};
/* 現場の長の肩書きと服（いちばん大きい事業の型から） */
function ksCastGenba() {
  const us = ksActiveUnits().slice().sort((a, b) => (typeof ksUnitSales12 === 'function' ? ksUnitSales12(b) - ksUnitSales12(a) : 0));
  const u = us[0];
  if (!u) return { title: '現場の長', wear: 'suit' };
  const S = ksS(u), eng = S.eng;
  const kind = typeof ksFacKindOfUnit === 'function' ? ksFacKindOfUnit(u) : '';
  const stores = u.op && (u.op.stores || u.op.shops);
  if (eng === 'shop') return { title: `${stores && stores[0] ? stores[0].n : ''}の店長`, wear: 'apron', u };
  if (eng === 'rest') return { title: `${stores && stores[0] ? stores[0].n : ''}の料理長`, wear: 'chef', u };
  if (eng === 'mfg') return { title: '工場長', wear: 'work', u };
  if (eng === 'build') return { title: '工事部長', wear: 'helmet', u };
  if (eng === 'trade') return { title: '営業部長', wear: 'suit', u };
  if (eng === 'pro') return { title: '現場のリーダー', wear: 'suit', u };
  if (eng === 'subs') return { title: 'サービス責任者', wear: 'casual', u };
  if (eng === 'trans') return { title: '運行管理者', wear: 'uniform', u };
  return { title: { hotel: '支配人', ryokan: '支配人', hospital: '事務長', care: '施設長', school: '教室長' }[kind] || '所長', wear: kind === 'hotel' || kind === 'ryokan' ? 'suit' : 'work', u };
}
/* 社内の部（経理・財務、総務）の部長 */
function ksCastDept(fn) {
  if (!G.org || !G.org.nodes) return null;
  const n = G.org.nodes.find(x => x.fn === fn && x.head && x.head.name);
  if (!n) return null;
  const nm = String(n.name || '');
  return { name: n.head.name, title: /部$/.test(nm) ? `${nm}長` : `${nm}の${typeof ksDeptHeadTitle === 'function' ? ksDeptHeadTitle(n) : '部長'}` };
}
const KS_CAST_CACHE = new Map();
/* 役の人（名前・肩書き・顔の作り）。bank は銀行ごとの担当者 */
function ksCastOf(role, o = {}) {
  const R = KS_CAST_ROLE[role] || KS_CAST_ROLE.banto;
  const dept = role === 'keiri' ? ksCastDept('acct') : role === 'somu' ? ksCastDept('admin') : null;
  const gen = role === 'genba' ? ksCastGenba() : null;
  const bank = role === 'bank' ? KS_BANKS[o.bank || 'mirai'] || KS_BANKS.mirai : null;
  const key = `${G.seed}|${G.coName}|${role}|${o.bank || ''}|${dept ? dept.name : ''}|${gen ? gen.title + gen.wear : ''}`;
  if (KS_CAST_CACHE.has(key)) return KS_CAST_CACHE.get(key);
  const h = k => ksRvHash(`cast|${G.seed}|${role}|${o.bank || ''}|${k}`);
  // 名前（役どうしで名字が重ならないように）
  let name = dept ? dept.name : null;
  if (!name) {
    const taken = new Set(['banto', 'keiri', 'genba', 'somu'].filter(r => r !== role).map(r => Math.floor(ksRvHash(`cast|${G.seed}|${r}||s`) * KS_CAST_SURN.length)));
    let si = Math.floor(h('s') * KS_CAST_SURN.length);
    while (taken.has(si)) si = (si + 1) % KS_CAST_SURN.length;
    name = `${KS_CAST_SURN[si]} ${KS_CAST_GIVEN[Math.floor(h('g') * KS_CAST_GIVEN.length)]}`;
  }
  const female = KS_CAST_FEMALE.has(name.split(' ')[1] || '');
  const age = R.age + (h('a') < 0.3 ? 1 : 0); // 0 若い 1 中堅 2 ベテラン 3 年配
  const wear = gen ? gen.wear : R.wear;
  const look = {
    skin: ['#f3d2b8', '#eac3a4', '#e2b593', '#f6dcc7'][Math.floor(h('k') * 4)],
    hair: age >= 3 && h('gr') < 0.7 ? ['#8b8782', '#a8a49e'][Math.floor(h('hc') * 2)] : age === 2 && h('gr') < 0.4 ? '#5d5852' : ['#2b2420', '#3b2b22', '#4a3628'][Math.floor(h('hc') * 3)],
    style: female ? ['bob', 'long', 'bun', 'bob'][Math.floor(h('st') * 4)] : age >= 2 && h('st') < 0.35 ? 'thin' : ['short', 'part', 'short'][Math.floor(h('st') * 3)],
    glasses: h('gl') < (R.glasses ?? 0.3),
    wear, female,
    tie: ['#8a2f3b', '#2f5a8a', '#2f6b4f', '#6b5a2f'][Math.floor(h('t') * 4)],
    bg: { banto: '#e9dcc0', keiri: '#d7e3ea', genba: '#dbe6d3', somu: '#e6dde9', bank: '#d9e0ec', out1: '#dfe2e6', out2: '#e4e0d8' }[role] || '#e3e6e1',
  };
  const title = dept ? dept.title : gen ? gen.title : bank ? `${bank.short}の担当者` : R.title;
  const c = { name, title, look, role };
  KS_CAST_CACHE.set(key, c);
  return c;
}
/* 幹部（名簿の人：32_kaisha_kanbu.js）の顔の作り。その人ごとに決まる */
function ksLookOfPerson(p) {
  if (p.look) return p.look; // 出世モードから引き継いだ人は、そのときの顔のまま
  const h = k => ksRvHash(`look|${G.seed}|${p.id}|${p.name}|${k}`);
  const age = Math.floor((G.m - p.bm) / 12);
  return {
    skin: ['#f3d2b8', '#eac3a4', '#e2b593', '#f6dcc7'][Math.floor(h('k') * 4)],
    hair: age >= 55 && h('gr') < 0.7 ? ['#8b8782', '#a8a49e'][Math.floor(h('hc') * 2)] : age >= 48 && h('gr') < 0.35 ? '#5d5852' : ['#2b2420', '#3b2b22', '#4a3628'][Math.floor(h('hc') * 3)],
    style: p.f ? ['bob', 'long', 'bun', 'bob'][Math.floor(h('st') * 4)] : age >= 50 && h('st') < 0.3 ? 'thin' : ['short', 'part', 'short'][Math.floor(h('st') * 3)],
    glasses: h('gl') < 0.3, wear: 'suit', female: !!p.f,
    tie: ['#8a2f3b', '#2f5a8a', '#2f6b4f', '#6b5a2f'][Math.floor(h('t') * 4)],
    bg: ['#e3e6e1', '#dbe6d3', '#d7e3ea', '#e6dde9', '#e9dcc0'][p.rk] || '#e3e6e1',
  };
}
function ksFaceOfPerson(p, mood) { return ksFaceSvg(ksLookOfPerson(p), mood || (p.mot >= 66 ? 'smile' : p.mot < 36 ? 'worry' : 'neutral')); }
/* 名簿の人の台詞 */
function ksSayPerson(p, title, html, o = {}) {
  const mood = o.mood || 'smile';
  return `<div class="say say-${mood}${o.cls ? ' ' + o.cls : ''}"><div class="say-face">${ksFaceOfPerson(p, mood)}</div><div class="say-b"><div class="say-who"><b>${esc(p.name)}</b><span>${esc(title)}</span></div><div class="say-t">${html}</div></div></div>`;
}
/* 顔（64×64 の SVG）。mood：smile ふつうの笑顔・happy うれしい・worry 心配・neutral まじめ */
function ksFaceSvg(L, mood = 'smile') {
  const skin = L.skin, shade = ks3dMixSafe(skin, '#9c6b52', 0.35), hair = L.hair, hairD = ks3dMixSafe(hair, '#000000', 0.25);
  const back = { bob: `<path d="M17.5 37C16 21 21 11.5 32 11.5S48 21 46.5 37C46 40 43 41 41 39.5L23 39.5C21 41 18 40 17.5 37Z" fill="${hair}"/>`, long: `<path d="M17 35C15 18 22 10.5 32 10.5S49 18 47 35L48.5 51C44.5 54 40.5 53 39.5 49L24.5 49C23.5 53 19.5 54 15.5 51Z" fill="${hair}"/>`, bun: `<circle cx="32" cy="10" r="5" fill="${hair}"/>` }[L.style] || '';
  const front = {
    short: `<path d="M19.4 27.5C18.6 15 25.5 11.2 32 11.2S45.4 15 44.6 27.5C43 21 40 18.6 32 18.6S21 21 19.4 27.5Z" fill="${hair}"/>`,
    part: `<path d="M19.4 27C18.8 14 26.5 10.8 33 11.2C41 11.7 45.6 17 44.6 27C42.6 20.2 38.5 17.4 30 18.6C25 19.3 21.4 22 19.4 27Z" fill="${hair}"/><path d="M28 12.2C26.5 14.6 25.6 16.8 25.4 19" stroke="${hairD}" stroke-width=".8" fill="none"/>`,
    thin: `<path d="M19.6 29C19 23 20.4 19.6 23 18.2L23.4 26Z M44.4 29C45 23 43.6 19.6 41 18.2L40.6 26Z" fill="${hair}"/><path d="M22 18.5C25 15.6 39 15.6 42 18.5" stroke="${hair}" stroke-width="1.6" fill="none" opacity=".6"/>`,
    bob: `<path d="M19.4 27C19.4 16 25 12.6 32 12.6S44.6 16 44.6 27C40.5 20.4 35.5 19.2 32 21.4C28.5 19.2 23.5 20.4 19.4 27Z" fill="${hair}"/>`,
    long: `<path d="M19.4 28C19.4 16 25 12.4 32 12.4S44.6 16 44.6 28C42 21.5 37 18.6 31 19.8C26 20.8 22 23.5 19.4 28Z" fill="${hair}"/>`,
    bun: `<path d="M19.4 27C19.6 16 25 12.8 32 12.8S44.4 16 44.6 27C42 20.6 37 18.2 32 18.6S22 20.6 19.4 27Z" fill="${hair}"/>`,
  }[L.style] || '';
  // 服（スーツ・作業着・エプロン・白衣・ヘルメット・制服・ふだん着・銀行）
  const w = L.wear;
  const body = w === 'apron' ? `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="#f4f4f1"/><path d="M22 49L42 49L44 64L20 64Z" fill="#2f6b55"/><path d="M24 49L26 44M40 49L38 44" stroke="#2f6b55" stroke-width="1.6"/>`
    : w === 'chef' ? `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="#fbfbf8"/><path d="M32 47L32 64" stroke="#d9d9d3"/><circle cx="35" cy="52" r=".9" fill="#b9b9b2"/><circle cx="35" cy="57" r=".9" fill="#b9b9b2"/>`
    : w === 'work' || w === 'helmet' ? `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="#7d93a1"/><path d="M25 46L32 52L39 46L37 45L32 49L27 45Z" fill="#5e7381"/><rect x="38" y="53" width="7" height="4" rx="1" fill="#f1f1ec"/>`
    : w === 'uniform' ? `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="#33506b"/><path d="M26 46L32 55L38 46Z" fill="#f2f2ee"/><path d="M31 48H33L33.6 56L32 58L30.4 56Z" fill="#7a2f2f"/>`
    : w === 'casual' ? `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="#5b6b7a"/><path d="M25 46C27 50 37 50 39 46" stroke="#47545f" stroke-width="2" fill="none"/>`
    : `<path d="M7 64C9 50 19 46 32 46S55 50 57 64Z" fill="${w === 'bank' ? '#2c3a52' : '#3d4450'}"/><path d="M25.5 46L32 57L38.5 46Z" fill="#f6f6f2"/>${L.female ? '' : `<path d="M31 48.2H33L33.8 57L32 59.6L30.2 57Z" fill="${L.tie}"/>`}<path d="M25.5 46L32 57L29 64L21 64Z" fill="${ks3dMixSafe(w === 'bank' ? '#2c3a52' : '#3d4450', '#000000', 0.18)}" opacity=".5"/>${w === 'bank' ? '<circle cx="41" cy="52" r="1.3" fill="#c9a44a"/>' : ''}`;
  const helmet = w === 'helmet' ? `<path d="M18.6 25C18.6 13.5 25 9.6 32 9.6S45.4 13.5 45.4 25Z" fill="#f2f2ee"/><path d="M17 25H47" stroke="#d7d7d0" stroke-width="2.2" stroke-linecap="round"/><path d="M32 10V24" stroke="#d7d7d0" stroke-width="1.4"/><rect x="29" y="15" width="6" height="3" rx="1" fill="#2f6b55"/>` : '';
  const worry = mood === 'worry';
  const brows = worry
    ? `<path d="M24.2 24.2L29.6 22.8M34.4 22.8L39.8 24.2" stroke="${hairD}" stroke-width="1.4" stroke-linecap="round"/>`
    : `<path d="M24.2 23.6Q27 22 29.6 23.4M34.4 23.4Q37 22 39.8 23.6" stroke="${hairD}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  const eyes = mood === 'happy' ? `<path d="M25.4 28.6Q27 26.8 28.6 28.6M35.4 28.6Q37 26.8 38.6 28.6" stroke="#2a2a2a" stroke-width="1.5" fill="none" stroke-linecap="round"/>` : `<ellipse cx="27" cy="28.3" rx="1.35" ry="1.65" fill="#2a2a2a"/><ellipse cx="37" cy="28.3" rx="1.35" ry="1.65" fill="#2a2a2a"/>`;
  const glasses = L.glasses ? `<g stroke="#3a3a3a" stroke-width="1" fill="none"><rect x="22.8" y="25.4" width="8.4" height="6" rx="2"/><rect x="32.8" y="25.4" width="8.4" height="6" rx="2"/><path d="M31.2 28H32.8M22.8 27.6L20 26.8M41.2 27.6L44 26.8"/></g>` : '';
  const mouth = mood === 'happy' ? `<path d="M27.6 35.2Q32 40.4 36.4 35.2Z" fill="#8a4038"/>` : mood === 'worry' ? `<path d="M28.6 37.4Q32 35.2 35.4 37.4" stroke="#7a3b32" stroke-width="1.4" fill="none" stroke-linecap="round"/>` : mood === 'neutral' ? `<path d="M29 36.4H35" stroke="#7a3b32" stroke-width="1.4" stroke-linecap="round"/>` : `<path d="M28.4 35.6Q32 38.6 35.6 35.6" stroke="#7a3b32" stroke-width="1.4" fill="none" stroke-linecap="round"/>`;
  const cheek = mood === 'happy' || mood === 'smile' ? `<ellipse cx="24.4" cy="33" rx="2.1" ry="1.2" fill="#e8897a" opacity=".22"/><ellipse cx="39.6" cy="33" rx="2.1" ry="1.2" fill="#e8897a" opacity=".22"/>` : '';
  const sweat = worry ? '<path d="M45.5 20.5Q47.4 23.6 45.5 25Q43.6 23.6 45.5 20.5Z" fill="#8fc2e6" opacity=".9"/>' : '';
  return `<svg viewBox="0 0 64 64" class="face" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="32" fill="${L.bg}"/>${back}${body}<rect x="27.6" y="37" width="8.8" height="10" rx="3.4" fill="${shade}"/><ellipse cx="19.6" cy="29.6" rx="2.5" ry="3.4" fill="${skin}"/><ellipse cx="44.4" cy="29.6" rx="2.5" ry="3.4" fill="${skin}"/><ellipse cx="32" cy="28" rx="12.6" ry="14" fill="${skin}"/>${front}${helmet}${brows}${eyes}${glasses}<path d="M32.2 29.8Q31 32.6 32.8 33.2" stroke="${shade}" stroke-width="1.1" fill="none" stroke-linecap="round"/>${mouth}${cheek}${sweat}</svg>`;
}
/* 色を混ぜる（3Dの道具がないときも使えるように） */
function ks3dMixSafe(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const m = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0');
}
/* 台詞の吹き出し。html は、そのまま入れる（呼ぶ側で esc する） */
function ksSay(role, html, o = {}) {
  if (!G || G.mode !== 'kaisha') return '';
  const c = ksCastOf(role, o);
  const mood = o.mood || 'smile';
  return `<div class="say say-${mood}${o.cls ? ' ' + o.cls : ''}"><div class="say-face" title="${esc(c.name)}（${esc(c.title)}）">${ksFaceSvg(c.look, mood)}</div><div class="say-b"><div class="say-who"><b>${esc(c.name)}</b><span>${esc(c.title)}</span></div><div class="say-t">${html}</div></div></div>`;
}

/* ---------- 社長室：専務のひとこと ---------- */
function ksBantoLines() {
  const out = [];
  if (G.over) return out;
  if (G.closing) out.push({ p: 100, mood: 'neutral', t: '社長、決算整理の途中です。棚卸や減価償却など、残りの手続きを片付けて決算を確定させましょう。' });
  // 資金繰り（3か月の見込みで足りなくなる）
  const fc = typeof ksForecast === 'function' ? ksForecast(3) : [];
  const short = fc.find(f => f.bal < 0);
  if (short) out.push({ p: 90, mood: 'worry', t: `社長、このままだと${ymOf(short.m).mo}月に現預金が足りなくなりそうです（${fmtYen(short.bal)}）。早めに銀行に相談しましょう。` });
  // 近い予定（大きな支払い）
  const evs = typeof ksCalEvents === 'function' ? ksCalEvents(G.m, G.m + 1).filter(e => e.big) : [];
  if (evs.length) { const e = evs[0]; out.push({ p: 60, mood: 'neutral', t: `${e.m === G.m ? '今月' : '来月'}は${esc(e.t)}${e.amt ? `（${fmtYen(e.amt)}ほど）` : ''}があります。${e.tip ? esc(e.tip) : '資金繰り表で、支払いの月のお金を確かめておきましょう。'}` }); }
  // ライバルの値下げ
  if (typeof ksRivalEnsure === 'function') {
    const on = ksRivalEnsure().filter(v => ksRivalSaleOn(v) || (v.sale && v.sale.m0 === G.m));
    if (on.length) { const v = on[0], u = ksUnit(v.u); if (u) out.push({ p: 70, mood: 'worry', t: `ライバルの${esc(v.n)}が値下げをしています（${ymOf(v.sale.m1 - 1).mo}月まで）。${esc(ksUName(u))}の${ksRivalWord(u)}が${fmtNum(Math.max(1, Math.round(v.sale.d * ksRivalWeight(v, u) * 100)), 0)}%ほど減りそうです。売値で対抗するか、待つかを決めましょう。` }); }
  }
  // 季節の出来事（来月から）
  if (typeof ksWxAdjOf === 'function') {
    for (const u of ksActiveUnits()) {
      const a = ksWxAdjOf(u, G.m + 1);
      const p = a.parts.sort((x, y) => Math.abs(y.x) - Math.abs(x.x))[0];
      if (p && Math.abs(p.x) >= 0.03) { out.push({ p: 50, mood: p.x > 0 ? 'happy' : 'worry', t: `来月は${esc(p.e.n)}の影響で、${esc(ksUName(u))}の需要が${p.x > 0 ? '+' : '−'}${fmtNum(Math.round(Math.abs(p.x) * 100), 0)}%ほど${p.x > 0 ? '増えそうです。仕入と人手を早めに手配しましょう' : '減りそうです。仕入を控えめにしましょう'}。` }); break; }
    }
  }
  // 先月の結果
  const n = G.months.length, x = G.months[n - 1], pv = G.months[n - 2];
  if (x && pv) {
    const d = x.mg.ord - pv.mg.ord;
    out.push({ p: 20, mood: x.mg.ord < 0 ? 'worry' : d >= 0 ? 'happy' : 'smile', t: `${ymOf(x.m).mo}月の経常利益は${fmtYen(x.mg.ord)}でした（前の月より${d >= 0 ? '+' : '−'}${fmtYen(Math.abs(d))}）。${x.mg.ord < 0 ? '赤字が続かないよう、費用の大きいところから見直しましょう。' : d >= 0 ? 'この調子でいきましょう。' : '下がった理由は「経常利益が変わった理由」で確かめられます。'}` });
  } else out.push({ p: 10, mood: 'smile', t: '社長、よろしくお願いします。まずは「今月やること」から片付けて、月末を締めてみましょう。' });
  return out.sort((a, b) => b.p - a.p);
}
function ksBantoBrief() {
  const ls = ksBantoLines();
  if (!ls.length) return '';
  const top = ls.slice(0, 2);
  return ksSay('banto', top.map(l => `<p>${l.t}</p>`).join(''), { mood: top[0].mood, cls: 'brief' });
}
/* ---------- 月次決算：経理部長と現場の長 ---------- */
function ksMonthSay(x) {
  const i = G.months.indexOf(x), pv = i > 0 ? G.months[i - 1] : null;
  const head = `${ymOf(x.m).mo}月の経常利益は<b>${fmtYen(x.mg.ord)}</b>でした。${pv ? esc(ksBridgeText(pv.mg, x.mg)) : ''}`;
  let html = ksSay('keiri', `<p>${head}</p><p class="small">${esc(ksMonthTip(x))}</p>`, { mood: x.mg.ord < 0 ? 'worry' : pv && x.mg.ord >= pv.mg.ord ? 'happy' : 'smile' });
  // 現場の長：その月の季節の出来事・ライバルの値下げ
  const lines = [];
  for (const u of ksActiveUnits()) {
    const a = typeof ksWxAdjOf === 'function' ? ksWxAdjOf(u, x.m) : { parts: [] };
    for (const p of a.parts) if (Math.abs(p.x) >= 0.02) lines.push({ g: p.x > 0, t: `${esc(p.e.n)}で、${esc(ksUName(u))}の需要が${p.x > 0 ? '+' : '−'}${fmtNum(Math.round(Math.abs(p.x) * 100), 0)}%ほど${p.x > 0 ? '増えました' : '減りました'}。` });
    const r = typeof ksRivalAdj === 'function' ? ksRivalAdj(u, x.m) : 1;
    if (r < 0.995) lines.push({ g: false, t: `ライバルの値下げで、${esc(ksUName(u))}の${ksRivalWord(u)}が${fmtNum(Math.round((1 - r) * 100), 0)}%ほど減りました。` });
  }
  if (lines.length) html += ksSay('genba', lines.slice(0, 3).map(l => l.t).join(''), { mood: lines.some(l => !l.g) ? 'worry' : 'happy', cls: 'sm' });
  return `<div class="say-row" style="margin-top:12px">${html}</div>`;
}
/* ---------- 法令と安全：総務部長 ---------- */
function ksLawSay(tasks, insp, acc) {
  const over = tasks.filter(x => x.st === 'over').length, due = tasks.filter(x => x.st === 'due').length;
  const t = over ? `社長、期限を過ぎた手続きが<b>${over}件</b>あります。監督署の指導や罰則のもとになるので、すぐに済ませましょう。`
    : insp.length || acc.length ? `${acc.length ? '労災の手続き' : '立入検査の指摘への対応'}が残っています。期限までに対応して、報告を出しましょう。`
      : due ? `期限の近い手続きが<b>${due}件</b>あります。「まとめて済ませる」で片付けられます。`
        : '法令で決められた手続きは、いまのところ期限内です。この調子で続けましょう。';
  return ksSay('somu', t, { mood: over || insp.length || acc.length ? 'worry' : due ? 'neutral' : 'smile', cls: 'sm' });
}
/* ---------- 決算の確定：経理部長 ---------- */
function ksResultSay(fy, st, prev, gb, ga) {
  const ord = st.pl.ord, d = prev ? ord - prev.pl.ord : null;
  const t = `${ksFyLabel(fy)}の経常利益は<b>${fmtYen(ord)}</b>${d === null ? 'でした。' : `で、前期より${d >= 0 ? '+' : '−'}${fmtYen(Math.abs(d))}でした。`}${gb && ga < gb ? '銀行の格付が上がりました。お金を借りやすくなります。' : gb && ga > gb ? '銀行の格付が下がりました。借入の条件が厳しくなるかもしれません。' : ''}${ord < 0 ? '赤字の原因を、決算書の費用から確かめましょう。' : '今期の予算づくりに生かしましょう。'}`;
  return ksSay('keiri', t, { mood: ord < 0 || (gb && ga > gb) ? 'worry' : d !== null && d > 0 ? 'happy' : 'smile' });
}
