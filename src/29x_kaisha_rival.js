'use strict';
/* =========================================================
 *  29x_kaisha_rival.js : ライバル会社（会社経営モード）
 *   ・事業ごとに、同じ地域の主なライバルが1社（架空の会社）。店の近くに競合店が開店すると、その店もライバルになる
 *   ・ライバルはときどき値下げを始める（2〜4か月）。そのあいだ、かかわる事業の客足（需要）が数％減る
 *   ・競合店は、まれに閉店する（客足が戻る）
 *   ・3Dマップでは、ライバルの店や工場を自社の施設のとなりの区画に置き、値下げ中は赤い看板を出す（29w_kaisha_3d_town.js）
 *  需要への掛け算は ksDemandAdj（29x_kaisha_wx.js）から ksRivalAdj を呼ぶ
 * ========================================================= */

/* 文字から 0〜1 の決まった値（乱数の並びを使わない） */
function ksRvHash(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }

/* 架空の会社・店の名前（業種ごと） */
const KS_RIVAL_NAMES = {
  super: ['スーパーまるやす', 'フレッシュタカノ', 'ハートマート', 'さくらストア', 'ファミリーやまと', 'スーパーひかり', 'ベストフーズ', 'あおば生鮮館'],
  drug: ['ドラッグあおば', 'くすりのミドリ', 'ヘルスワン', 'ドラッグひまわり', 'くすりのコスモ'],
  conv: ['デイリーポケット', 'ミニマートいろは', 'クイックス', 'まちかどマート'],
  home: ['ホームプラザ大地', 'ホームセンターつばさ', 'DIYワールド'],
  shop: ['マルフク商店', 'ショップいちばん', 'みなと屋', 'ライフプラス', 'セレクトあさひ', 'まるまんストア'],
  rest: ['食堂まるや', 'キッチンことぶき', 'らーめん大吉', 'カフェ・モリノ', 'とんかつ勝山', 'そば処みやび', 'ファミリーダイニングひまわり', '洋食グリルたけだ'],
  mfg: ['カナメ精機', 'ツバサ工業', 'ミドリ製作所', 'ホクト精工', 'ヤマブキ工業', 'アサギ化成', 'コマツバラ製作所'],
  build: ['ヒノデ建設', 'アオイ組', 'マルタ工務店', 'ミナミ建設', 'サカキ土木'],
  trade: ['カネヨ商事', 'サカエ物産', 'トモエ商会', 'マルニ通商'],
  pro: ['アクシス総研', 'ミライ設計', 'リンクス会計事務所', 'ソウセイ企画'],
  subs: ['ネクストリンク', 'クラウドみなと', 'ツナグ', 'ポケットプラス'],
  hotel: ['ホテルサンライズ', 'シティホテル湊', 'ステーションイン', 'ホテル潮風'],
  ryokan: ['湯宿こもれび', '旅館やまぶき', '温泉宿つきみ'],
  care: ['ケアホームあおぞら', 'デイサービスひだまり', 'さくら苑'],
  med: ['みなみ総合病院', 'あおば記念病院', 'ひかりクリニック'],
  school: ['ひまわり学習塾', 'みらいスクール', 'あすなろ教室'],
  cap: ['ミナト倉庫', 'サンエイ興産', 'ツバサ開発', 'アサヒ不動産'],
  power: ['ミナトエナジー', 'ソラ電力', 'ヤマト新電力'],
  trans: ['ハヤテ運輸', 'ツバメ交通', 'アサヒ物流', 'カモメ急便'],
  farm: ['みどり農園', 'あおぞらファーム', '大地の会'],
};
function ksRivalGenre(u, kind) {
  const S = ksS(u), t = String(u.type || S.name || '');
  if (kind === 'store') return /ドラッグ|薬/.test(t) ? 'drug' : /コンビニ/.test(t) ? 'conv' : /ホームセンター/.test(t) ? 'home' : /スーパー|食品/.test(t) ? 'super' : 'shop';
  if (kind === 'restaurant') return 'rest';
  if (kind === 'hotel') return 'hotel';
  if (kind === 'ryokan') return 'ryokan';
  if (kind === 'care') return 'care';
  if (kind === 'hospital') return 'med';
  if (kind === 'school') return 'school';
  if (['solar', 'wind', 'thermal', 'hydro', 'nuclear', 'battery'].includes(kind)) return 'power';
  if (['farm', 'greenhouse', 'barn', 'forest'].includes(kind)) return 'farm';
  return KS_RIVAL_NAMES[S.eng] ? S.eng : S.eng === 'trans' ? 'trans' : 'cap';
}
/* 値下げで減るもの（業種ごとの言い方） */
function ksRivalWord(u) { return { shop: '客足', rest: '客足', cap: '利用', mfg: '注文', trade: '注文', build: '受注', pro: '依頼', subs: '新しい契約', trans: '荷動き' }[ksS(u).eng] || '需要'; }
function ksRivalBook() { if (!G.rv) G.rv = { list: [], seq: 0 }; return G.rv; }
function ksRivalMake(u, s, o = {}) {
  const B = ksRivalBook(), S = ksS(u);
  const kind = s ? (S.eng === 'rest' ? 'restaurant' : 'store') : (typeof ksFacKindOfUnit === 'function' ? ksFacKindOfUnit(u) : 'office');
  const names = KS_RIVAL_NAMES[ksRivalGenre(u, kind)];
  const used = new Set(B.list.filter(v => !v.gone).map(v => v.n));
  const i0 = Math.floor(ksRvHash(`${G.seed}|${u.id}|${s ? s.n : ''}|${B.seq}`) * names.length);
  let n = names[i0];
  for (let j = 1; j < names.length && used.has(n); j++) n = names[(i0 + j) % names.length];
  if (used.has(n)) n = `${n}・${['新館', '二号店', '本館', '別館'][B.seq % 4]}`;
  return { id: 'R' + (++B.seq), n, kind, u: u.id, store: s ? s.n : null, main: !!o.main, pow: o.pow || 0, m0: o.m0 ?? G.m, sale: null, last: null };
}
/* ライバルの一覧をそろえる（事業ごとの主なライバル・競合店。前のセーブで競合店の影響だけあるときも） */
function ksRivalEnsure() {
  if (!G || G.mode !== 'kaisha' || G.hist) return [];
  const B = ksRivalBook();
  const act = ksActiveUnits();
  for (const u of act) {
    const S = ksS(u);
    const stores = u.op && (u.op.stores || u.op.shops);
    const storeEng = stores && (S.eng === 'shop' || S.eng === 'rest');
    if (!B.list.some(v => v.u === u.id && v.main)) B.list.push(ksRivalMake(u, storeEng && stores.length ? stores[0] : null, { main: true, m0: G.m - 120 }));
    if (storeEng) for (const s of stores) if (s.comp < 0.995 && !B.list.some(v => v.u === u.id && v.store === s.n && !v.main)) B.list.push(ksRivalMake(u, s, { pow: 1 - s.comp, m0: G.m - 6 }));
  }
  // 事業をやめた・店がなくなったライバルは外す（主なライバルは、事業の最初の店へ移す）
  B.list = B.list.filter(v => {
    const u = act.find(x => x.id === v.u);
    if (!u) return false;
    const stores = u.op && (u.op.stores || u.op.shops);
    if (v.store && stores && !stores.some(s => s.n === v.store)) { if (!v.main || !stores.length) return false; v.store = stores[0].n; }
    return true;
  });
  return B.list;
}
/* 店の近くに競合店が開店したとき（22_kaisha_ind.js の店の出来事から）。eff は客数の減り（割合） */
function ksRivalOpen(u, s, eff) {
  const v = ksRivalMake(u, s, { pow: eff, m0: G.m });
  ksRivalBook().list.push(v);
  return v;
}
function ksRivalById(id) { return (G.rv && G.rv.list || []).find(v => v.id === id) || null; }
/* 値下げが、その事業の需要のどれだけに効くか（店のライバルは、その店の分。主なライバルは事業の大半） */
function ksRivalWeight(v, u) {
  const stores = u.op && (u.op.stores || u.op.shops);
  if (v.main) return stores ? 0.6 : 1;
  if (!stores || !stores.length) return 1;
  const s = stores.find(x => x.n === v.store);
  const tot = sum(stores.filter(x => !x.closed), ksStoreK) || 1;
  return s ? Math.min(1, ksStoreK(s) / tot) : 0;
}
function ksRivalSaleOn(v, m = G.m) { return !!(v.sale && m >= v.sale.m0 && m < v.sale.m1); }
/* その月の、事業の需要への掛け算（値下げ中のライバルの分） */
function ksRivalAdj(u, m = G.m) {
  if (!G || !G.rv) return 1;
  let f = 1;
  for (const v of G.rv.list) if (v.u === u.id && ksRivalSaleOn(v, m)) f *= 1 - v.sale.d * ksRivalWeight(v, u);
  return f;
}
/* 毎月（月末を締めたあと。ksExtMonth から）：値下げの始まりと終わり、競合店の閉店 */
function ksRivalMonth() {
  if (G.hist) return;
  const list = ksRivalEnsure();
  for (const v of list) {
    const u = ksUnit(v.u);
    if (!u) continue;
    const near = v.store ? `${v.store}の近くの` : '';
    if (v.sale && G.m + 1 >= v.sale.m1) {
      ksNews(`${ksUName(u)}：${near}${v.n}の値下げが終わります。${ksRivalWord(u)}が戻りそうです`, 'info');
      v.sale = null; v.last = G.m;
      continue;
    }
    if (!v.sale && G.m - (v.last ?? v.m0) >= 8 && chance2(v.main ? 0.03 : 0.02)) {
      const d = Math.round(uni2(0.03, 0.08) * 100) / 100, len = 2 + Math.floor(rand2() * 3);
      v.sale = { m0: G.m + 1, m1: G.m + 1 + len, d };
      const pct = Math.max(1, Math.round(d * ksRivalWeight(v, u) * 100));
      ksNews(`${ksUName(u)}：${near}${v.n}が値下げを始めます（${ymLabel(G.m + 1)}から${len}か月ほど）。${ksRivalWord(u)}が${pct}%ほど減りそうです。対抗するなら現場の画面で売値を見直します`, 'bad');
      continue;
    }
    // 競合店の閉店（まれに。客足が戻る）
    if (!v.main && v.pow > 0 && G.m - v.m0 >= 24 && chance2(0.004)) {
      const stores = u.op && (u.op.stores || u.op.shops);
      const s = stores && stores.find(x => x.n === v.store);
      if (s && s.comp) s.comp = Math.min(1, s.comp / (1 - v.pow));
      v.gone = true;
      ksNews(`${ksUName(u)}：${near}${v.n}が閉店しました。${v.store || 'その店'}の客足が戻りそうです`, 'good');
    }
  }
  G.rv.list = G.rv.list.filter(v => !v.gone);
}
/* 都道府県 p のライバル（3Dマップ用）。fid はとなりに置く自社の施設 */
function ksRivalsIn(p) {
  const out = [];
  for (const v of ksRivalEnsure()) {
    const u = ksUnit(v.u);
    if (!u) continue;
    const stores = u.op && (u.op.stores || u.op.shops);
    const s = v.store && stores ? stores.find(x => x.n === v.store) : null;
    const pref = s && s.pref ? s.pref : (typeof ksUnitPref === 'function' ? ksUnitPref(u) : null);
    if (pref !== p) continue;
    const fid = s ? `s:${u.id}:${s.n}` : `u:${u.id}`;
    const on = ksRivalSaleOn(v) || (v.sale && v.sale.m0 === G.m + 1);
    const w = ksRivalWeight(v, u);
    const eff = on ? `値下げ中 −${Math.max(1, Math.round(v.sale.d * w * 100))}%` : v.pow > 0 ? `客 −${Math.max(1, Math.round(v.pow * 100))}%` : '';
    out.push({ id: v.id, n: v.n, kind: v.kind, fid, pref, sale: !!on, eff, tag: v.kind === 'store' || v.kind === 'restaurant' ? '競合店' : 'ライバル', scale: v.kind === 'store' || v.kind === 'restaurant' ? 1 : 0.85, act: on ? 0.95 : 0.6, v });
  }
  return out;
}
