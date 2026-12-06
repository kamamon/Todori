'use strict';
/* =========================================================
 *  29w_kaisha_3d_town.js : 3Dマップの拠点を「町の地図」にする（会社経営モード）
 *   ・施設ごとに町の別の区画に置く。本社・本店は町の中心、駅前店は駅の前、北部店は北、南店は南…（名前の方角）、
 *     工場や倉庫は町はずれの工業地、農場や発電所は郊外、港は海ぞい
 *   ・施設と施設のあいだには少なくとも1区画、家やビル・公園・田畑の町並みをはさむ（別々の場所にあることが分かるように）
 *   ・区画のあいだは格子の道路。町の中心には大通りと線路・駅。道路を車やトラック、線路を電車が走る
 *   ・前からある施設ほど先に場所を決める（新しい施設が増えても、前からある施設は動かない）
 *   ・ライバル会社の店や工場は、かかわる自社の施設のとなりの区画に（29x_kaisha_rival.js）
 *  建物の形と描く道具は 29s_kaisha_3d.js（K3G・K3A）
 * ========================================================= */

/* 名前の方角（店の名前から、町のどのあたりか）。[ 名前, 東西（東が+）, 南北（南が+・画面の手前）, 町の中心からの区画数 ] */
const KS_3D_NAME_AT = [
  [/本店|本社|本館|中央|本町|総本/, 0, 0, 0],
  [/駅/, 0, -1, 2],
  [/空港/, 1, 1, 5],
  [/港南/, 0.5, 1, 4],
  [/浜|海岸|ベイ|臨海|マリーナ/, -0.6, 1, 4],
  [/港/, 0.1, 1, 4],
  [/工業団地|インター|バイパス/, 1, 0.3, 4],
  [/ニュータウン/, 0.8, -0.9, 4],
  [/丘|山手|高原/, -0.7, -1, 4],
  [/学園|大学/, -1, -0.4, 3],
  [/桜台/, -0.6, 0.6, 3],
  [/旭町/, 0.6, -0.5, 3],
  [/新町|新田/, 0.5, 0.5, 3],
  [/北/, 0, -1, 3], [/南/, 0, 1, 3], [/東/, 1, 0, 3], [/西/, -1, 0, 3],
];
/* 施設の型ごとの、町の中の場所（名前に方角がないとき）。[ 東西, 南北, 区画数 ] */
const KS_3D_ZONE = {
  hq: [0, 0, 0], tower: [0, 0, 0], office: [0.5, -0.5, 2], studio: [-0.5, -0.9, 2], telecom: [-0.9, -0.9, 3],
  factory: [1, 0.5, 3], plant: [1, 0.9, 4], warehouse: [1, -0.3, 4], depot: [0.9, 0.2, 3], yard: [0.9, 0.7, 3], tankfarm: [1, 1, 5], storage: [1, 0.9, 5],
  thermal: [1, 1, 5], nuclear: [-1, 1, 6], battery: [0.9, -0.6, 4], datacenter: [0.9, -0.9, 4], hangar: [1, 1, 5], launchpad: [1, 1, 6], rail: [-0.3, -1, 2],
  farm: [-1, -0.4, 4], greenhouse: [-1, 0.2, 4], barn: [-1, -0.8, 5], forest: [-0.9, -1, 5], quarry: [-1, -1, 5],
  solar: [-0.8, 0.9, 4], wind: [-1, 0.6, 5], hydro: [-0.8, -1, 6],
  hospital: [-0.5, 0.3, 2], care: [-0.7, 0.7, 3], school: [-0.6, -0.5, 2], dorm: [0.6, 0.6, 3], apartment: [-0.4, 0.6, 2],
  hotel: [0.5, -0.8, 2], ryokan: [-0.9, -0.9, 4], leisure: [-0.8, 0.3, 3], themepark: [-1, 0.8, 4], stadium: [-0.8, 0.4, 3], golf: [-1, -0.6, 5], ski: [-0.6, -1, 6],
  mall: [0.8, 0.8, 3], parking: [0.3, 0.4, 2], store: [0.5, 0.5, 2], restaurant: [-0.5, 0.5, 2], land: [-0.5, 0.9, 3],
  port: [0.3, 1, 4], fishery: [-0.4, 1, 4],
};
const KS_3D_WET = new Set(['port', 'fishery']);
const KS_3D_IND = new Set(['factory', 'plant', 'warehouse', 'depot', 'yard', 'tankfarm', 'storage', 'thermal', 'battery', 'hangar', 'datacenter', 'launchpad']);
const KS_3D_RURAL = new Set(['farm', 'greenhouse', 'barn', 'forest', 'quarry', 'solar', 'wind', 'hydro', 'nuclear', 'ski', 'golf', 'ryokan']);

/* 文字から 0〜1 の決まった値 */
function ks3dHashStr(s) { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100003) / 100003; }
/* 施設の行きたい区画（tx, tz）と、ふさがっていたときに広がる向き（pa） */
function ks3dPlaceOf(f) {
  const at = (dx, dz, r, key) => ({ tx: Math.round(dx * r), tz: Math.round(dz * r), pa: r ? Math.atan2(dz, dx) : (key === 'east' ? 0.35 : ks3dHashStr(key) * Math.PI * 2) });
  if (f.hq) return at(0, 0, 0, 'east');
  const nm = f.store ? String(f.n || '') : '';
  if (nm) for (const [re, dx, dz, r] of KS_3D_NAME_AT) if (re.test(nm)) return at(dx, dz, r, r ? nm : 'east');
  const z = KS_3D_ZONE[f.kind];
  if (z) return at(z[0], z[1], z[2], f.id);
  const h = ks3dHashStr(nm || f.id) * Math.PI * 2;
  return at(Math.cos(h), Math.sin(h), 3, f.id);
}
/* 区画を決める（DOM を使わない計算だけ）。own・riv は { w, d, tx, tz, pa, wet, near } の並び（自社は古い順）。
 * それぞれに c（列）・r（行）を入れ、町の広さ（c0〜c1・r0〜r1）・駅の区画・海の行を返す */
function ks3dTownPlan(own, riv, o = {}) {
  const key = (c, r) => `${c},${r}`;
  const occ = new Map();
  const pts = [];
  const station = o.rail ? [0, -1] : null;
  if (station) occ.set(key(0, -1), 'st');
  const cheb = (a, b, c, r) => Math.max(Math.abs(a - c), Math.abs(b - r));
  const free2 = (c, r) => !occ.has(key(c, r)) && pts.every(q => cheb(q[0], q[1], c, r) >= 2);
  const angDiff = (a, b) => { const d = Math.abs(a - b) % (Math.PI * 2); return d > Math.PI ? Math.PI * 2 - d : d; };
  // 行きたい区画に近い順（同じ近さなら、広がる向きに近いほう）に空いている区画を探す
  const find = (tx, tz, pa, test) => {
    for (let d = 0; d < 60; d++) {
      const ring = [];
      for (let c = tx - d; c <= tx + d; c++) for (let r = tz - d; r <= tz + d; r++) if (cheb(c, r, tx, tz) === d) ring.push([c, r]);
      ring.sort((a, b) => Math.hypot(a[0] - tx, a[1] - tz) - Math.hypot(b[0] - tx, b[1] - tz) || angDiff(Math.atan2(a[1] - tz, a[0] - tx), pa) - angDiff(Math.atan2(b[1] - tz, b[0] - tx), pa) || a[1] - b[1] || a[0] - b[0]);
      for (const q of ring) if (test(q[0], q[1])) return q;
    }
    return [tx, tz];
  };
  const put = (x, q) => { x.c = q[0]; x.r = q[1]; occ.set(key(q[0], q[1]), x); };
  const dry = own.filter(x => !x.wet), wet = own.filter(x => x.wet);
  for (const x of dry) { const q = find(x.tx, x.tz, x.pa, free2); put(x, q); pts.push(q); }
  // 港・漁港は海ぞいの行（いちばん南）に並べ、その先を海にする
  let seaRow = null;
  if (wet.length) {
    seaRow = Math.max(o.town ? 2 : 0, ...dry.map(x => x.r + 2), station ? 1 : -99);
    for (const x of wet) { const q = find(x.tx, seaRow, x.pa, (c, r) => r === seaRow && free2(c, r)); put(x, q); pts.push(q); }
  }
  // ライバル：かかわる施設のとなり（東・南東・南…の順）
  const nb = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [1, -1], [-1, -1], [0, -1]];
  for (const v of riv) {
    const b = v.near ? [v.near.c, v.near.r] : [v.tx, v.tz];
    const test = (c, r) => !occ.has(key(c, r)) && (seaRow === null || r < seaRow || (r === seaRow && !!(v.near && v.near.wet)));
    let q = null;
    for (const [dc, dr] of nb) if (test(b[0] + dc, b[1] + dr)) { q = [b[0] + dc, b[1] + dr]; break; }
    put(v, q || find(b[0], b[1], 0, test));
  }
  const all = own.concat(riv);
  const cs = all.map(x => x.c), rs = all.map(x => x.r);
  if (station) { cs.push(0); rs.push(-2, -1); }
  if (o.town) { cs.push(0); rs.push(0); }
  if (!cs.length) { cs.push(0); rs.push(0); }
  const c0 = Math.min(...cs) - 1, c1 = Math.max(...cs) + 1, r0 = Math.min(...rs) - 1;
  const r1 = seaRow === null ? Math.max(...rs) + 1 : seaRow;
  return { occ, station, seaRow, c0, c1, r0, r1, key };
}

/* ---------- 町並みの色 ---------- */
function ks3dSnowNow() { const e = K3.env || {}; return e.tint === 'snow' || e.wx === 'snow'; }
function ks3dSnowHex(hex) { return ks3dSnowNow() ? ks3dMix(hex, K3.P.dark ? '#cfd8dc' : '#ffffff', K3.P.dark ? 0.3 : 0.68) : hex; }
function ks3dGrassHex() { const P = K3.P, t = K3.env ? K3.env.tint : ''; return ks3dSnowHex(ks3dMix(P.ground, t === 'bare' || t === 'koyo' ? P.field2 : P.field, t === 'bare' ? 0.35 : 0.55)); }
/* 田畑：季節で色が変わる（5〜6月は水を張った田、夏は緑、秋は黄金色、冬は土） */
function ks3dFieldHex(h) {
  const P = K3.P, mo = K3.env ? K3.env.mo : 6;
  if (h < 0.3) return ks3dSnowHex(ks3dMix(P.field, P.tree, 0.4)); // 畑
  const soil = ks3dMix(P.sand, P.ground, 0.35);
  const c = mo === 5 || mo === 6 ? ks3dMix(P.water, P.field, 0.35) : mo === 7 || mo === 8 ? ks3dMix(P.field, P.tree, 0.2) : mo === 9 || mo === 10 ? (h < 0.65 ? P.field2 : soil) : soil;
  return ks3dSnowHex(c);
}
function ks3dTownPal() {
  const P = K3.P;
  return P.dark
    ? { bldg: ['#b9bdb6', '#aeb4ae', '#bdb5a8', '#a9b2b4'], wall: ['#c9c7bf', '#bfc2bb', '#cbc3b6'], roof: ['#56626b', '#6a5a4d', '#56665d'], yard: '#33403b', plaza: '#3a4541', gravel: '#3d433f', sleeper: '#4d4a44' }
    : { bldg: ['#e7e9e5', '#dde1dc', '#ebe5da', '#d9dfe1'], wall: ['#f2efe8', '#ebe7de', '#efe8dc'], roof: ['#8d99a1', '#a5897a', '#86978d'], yard: '#dfe3dc', plaza: '#e9e8e2', gravel: '#c3c1b9', sleeper: '#9b927f' };
}

/* ---------- 町並みの区画（施設のない区画） ----------
 * どれも (g, w, d, x, z, o)：区画の幅 w・奥行き d・中心 x, z */
const KS_3D_FILL = {
  /* 町の中心：中くらいのビル（夜は窓に明かり） */
  town(g, w, d, x, z, o) {
    const P = K3.P, C = ks3dTownPal();
    K3G.pave(g, w - 0.2, d - 0.2, C.plaza, x, z, -0.006);
    const nx = w > 4.6 ? 3 : 2, nz = d > 4.6 ? 3 : 2, lw = (w - 0.4) / nx, ld = (d - 0.4) / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const bx = x - w / 2 + 0.2 + lw * (i + 0.5), bz = z - d / 2 + 0.2 + ld * (j + 0.5);
      const h = ks3dHash(bx * 1.3, bz * 2.1);
      if (h < 0.08) { K3G.tree(g, bx, bz, 1); continue; }
      const bw = lw * (0.62 + 0.25 * ks3dHash(bx, 3)), bd = ld * (0.6 + 0.25 * ks3dHash(bz, 5));
      const bh = 0.55 + h * (o.core ? 2.6 : 1.4);
      K3.curLit = h < 0.5 ? 1 : 2;
      K3G.winBox(g, bw, bh, bd, C.bldg[Math.floor(h * 97) % C.bldg.length], Math.max(2, Math.round(bh / 0.36)), 0.42, 'win', bx, 0, bz);
      K3G.box(g, bw + 0.04, 0.05, bd + 0.04, P.roof, bx, bh, bz, { cast: false });
    }
    K3.curLit = 0;
  },
  /* 住宅地：小さな家（四角い屋根）と庭木 */
  house(g, w, d, x, z) {
    const C = ks3dTownPal(), sp = 1.08;
    const nx = Math.max(1, Math.floor((w - 0.3) / sp)), nz = Math.max(1, Math.floor((d - 0.3) / sp));
    const ox = x - (nx - 1) * sp / 2, oz = z - (nz - 1) * sp / 2;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const hx = ox + i * sp, hz = oz + j * sp, h = ks3dHash(hx * 1.7, hz * 2.3);
      if (h < 0.14) { K3G.tree(g, hx, hz, 0.9); continue; }
      const hw = 0.5 + h * 0.12, hd = 0.44 + (1 - h) * 0.08, hh = h > 0.72 ? 0.52 : 0.34;
      K3G.box(g, hw, hh, hd, C.wall[Math.floor(h * 31) % 3], hx, 0, hz);
      K3G.mesh(g, new K3.T.ConeGeometry(Math.hypot(hw, hd) / 2 + 0.05, 0.24, 4), ks3dMat(C.roof[Math.floor(h * 53) % 3]), hx, hh + 0.12, hz, { ry: Math.PI / 4 });
    }
  },
  /* 公園：芝生と木、池 */
  park(g, w, d, x, z) {
    const P = K3.P;
    K3G.pave(g, w - 0.3, d - 0.3, ks3dGrassHex(), x, z, -0.006);
    const n = Math.max(6, Math.round((w + d) * 1.4));
    for (let i = 0; i < n; i++) {
      const t = i / n * 2 * (w + d - 1.2), a = w - 0.6, b = d - 0.6;
      const [tx, tz] = t < a ? [-a / 2 + t, -b / 2] : t < a + b ? [a / 2, -b / 2 + t - a] : t < 2 * a + b ? [a / 2 - (t - a - b), b / 2] : [-a / 2, b / 2 - (t - 2 * a - b)];
      K3G.tree(g, x + tx, z + tz, 0.9 + ks3dHash(i, x) * 0.3);
    }
    if (ks3dHash(x, z) < 0.55) K3G.box(g, w * 0.34, 0.02, d * 0.26, P.water, x + w * 0.06, 0.004, z - d * 0.04, { cast: false });
    else { K3G.box(g, 0.7, 0.04, 0.7, P.roof, x, 0.4, z); for (const sx of [-0.3, 0.3]) for (const sz of [-0.3, 0.3]) K3G.box(g, 0.04, 0.4, 0.04, P.roofDark, x + sx, 0, z + sz, { cast: false }); }
  },
  /* 田畑：季節の色の田と畑、ときどき農家 */
  field(g, w, d, x, z) {
    const along = w >= d, L = (along ? w : d) - 0.3, n = Math.max(2, Math.round(L / 1.5)), s = L / n;
    for (let i = 0; i < n; i++) {
      const col = ks3dFieldHex(ks3dHash(x + i * 1.9, z - i));
      const c = -L / 2 + (i + 0.5) * s;
      if (along) K3G.box(g, s - 0.14, 0.02, d - 0.4, col, x + c, -0.004, z, { cast: false, map: 'paddy' });
      else K3G.box(g, w - 0.4, 0.02, s - 0.14, col, x, -0.004, z + c, { cast: false, map: 'paddy' });
    }
    if (ks3dHash(z, x) < 0.35) { const C = ks3dTownPal(), hx = x + w / 2 - 0.7, hz = z - d / 2 + 0.6; K3G.box(g, 0.6, 0.36, 0.48, C.wall[1], hx, 0, hz); K3G.mesh(g, new K3.T.ConeGeometry(0.44, 0.26, 4), ks3dMat(C.roof[1]), hx, 0.49, hz, { ry: Math.PI / 4 }); K3G.tree(g, hx - 0.6, hz, 1.1); }
  },
  /* 林 */
  forest(g, w, d, x, z) {
    K3G.pave(g, w - 0.3, d - 0.3, ks3dMix(ks3dGrassHex(), K3.P.tree, 0.3), x, z, -0.006);
    const sp = 0.62, nx = Math.max(1, Math.floor((w - 0.4) / sp)), nz = Math.max(1, Math.floor((d - 0.4) / sp));
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const tx = x - (nx - 1) * sp / 2 + i * sp + (ks3dHash(i, j + x) - 0.5) * 0.25, tz = z - (nz - 1) * sp / 2 + j * sp + (ks3dHash(j, i + z) - 0.5) * 0.25;
      const h = ks3dHash(tx, tz);
      if (h < 0.1) continue;
      K3G.tree(g, tx, tz, 0.95 + h * 0.55);
    }
  },
  /* 工業地：低い倉庫とコンテナ */
  works(g, w, d, x, z) {
    const P = K3.P, C = ks3dTownPal();
    K3G.pave(g, w - 0.3, d - 0.3, C.yard, x, z, -0.006);
    const n = w > 4.2 ? 2 : 1, sw = (w - 0.8) / n;
    for (let i = 0; i < n; i++) {
      const sx = x - (w - 0.8) / 2 + sw * (i + 0.5), h = ks3dHash(sx, z);
      const bw = sw * 0.85, bd = d * (0.38 + h * 0.15);
      K3G.box(g, bw, 0.62, bd, ks3dMix(P.wall2, P.roof, 0.3), sx, 0, z - d * 0.12);
      K3G.gable(g, bw, bd, 0.18, P.roof, sx, 0.62, z - d * 0.12, { cast: false });
    }
    const cc = P.dark ? ['#6f5a46', '#4f6272', '#5b6b52'] : ['#a98a6c', '#7d93a3', '#8fa07f'];
    for (let i = 0; i < 4; i++) K3G.box(g, 0.5, 0.22, 0.2, cc[i % 3], x - w / 2 + 0.7 + i * 0.62, 0, z + d / 2 - 0.5);
  },
  /* 海ぞい：砂浜と松 */
  beach(g, w, d, x, z) {
    const P = K3.P;
    K3G.pave(g, w - 0.2, d - 0.2, ks3dSnowHex(P.sand), x, z, -0.006);
    for (let i = 0; i < Math.max(3, Math.round(w / 0.8)); i++) K3G.tree(g, x - w / 2 + 0.5 + i * 0.8, z - d / 2 + 0.5 + ks3dHash(i, z) * 0.4, 1.0);
  },
  /* 駅：ホームと屋根、駅舎、駅前の広場（バスとタクシー） */
  station(g, w, d, x, z) {
    const P = K3.P, C = ks3dTownPal(), top = z - d / 2;
    K3G.box(g, w - 0.3, 0.1, 0.46, P.dark ? '#6b706c' : '#cfd1cb', x, 0, top + 0.25);
    K3G.box(g, (w - 0.3) * 0.6, 0.03, 0.4, P.roofDark, x, 0.42, top + 0.25, { cast: false });
    for (let i = 0; i < 4; i++) K3G.box(g, 0.03, 0.32, 0.03, P.roofDark, x - (w - 0.3) * 0.27 + i * (w - 0.3) * 0.18, 0.1, top + 0.25, { cast: false });
    K3G.winBox(g, 1.6, 0.66, 0.8, P.wall, 2, 0.4, 'win', x, 0, top + 0.95);
    K3G.box(g, 1.7, 0.06, 0.9, P.roof, x, 0.66, top + 0.95);
    K3G.box(g, 0.9, 0.16, 0.03, P.dark ? '#5f7f99' : '#3f6482', x, 0.42, top + 1.37, { cast: false });
    K3G.pave(g, w - 0.6, Math.max(0.8, d - 1.8), C.plaza, x, top + 1.45 + Math.max(0.8, d - 1.8) / 2, -0.004);
    K3G.box(g, 0.95, 0.3, 0.28, P.dark ? '#7f9a8f' : '#8fb0a3', x - 0.8, 0.02, top + 1.9);
    K3G.car(g, x + 0.6, top + 1.85, 0, '#e4c75a'); K3G.car(g, x + 1.15, top + 1.85, 0, '#e4c75a');
    for (const sx of [-1, 1]) K3G.tree(g, x + sx * (w / 2 - 0.45), z + d / 2 - 0.45, 1);
  },
};
/* 施設の区画のふち（自社は会社の色、グループの会社は真鍮、ライバルは赤） */
function ks3dLotFrame(g, w, d, x, z, hex) {
  const t = 0.07, o = { cast: false };
  K3G.box(g, w, 0.035, t, hex, x, 0, z - d / 2 + t / 2, o); K3G.box(g, w, 0.035, t, hex, x, 0, z + d / 2 - t / 2, o);
  K3G.box(g, t, 0.035, d - 2 * t, hex, x - w / 2 + t / 2, 0, z, o); K3G.box(g, t, 0.035, d - 2 * t, hex, x + w / 2 - t / 2, 0, z, o);
}
/* ライバルの「値下げ」の看板（建物の横に、赤い板の看板） */
function ks3dSaleSign(g, txt) {
  const T = K3.T, bb = new T.Box3().setFromObject(g), sz = bb.getSize(new T.Vector3());
  const x = bb.max.x - 0.2, z = bb.max.z - 0.1, h = Math.min(2.2, Math.max(1.1, sz.y + 0.5));
  K3G.box(g, 0.05, h, 0.05, K3.P.roofDark, x, 0, z, { cast: false });
  K3G.box(g, 0.96, 0.46, 0.05, K3.P.dark ? '#c4513f' : '#c0392b', x, h - 0.1, z);
  const m = new T.Mesh(new T.PlaneGeometry(0.9, 0.42), ks3dNameMat(txt, '#ffffff', 46));
  m.position.set(x, h + 0.13, z + 0.03);
  g.add(m);
}

/* ---------- 拠点（1つの都道府県の施設を、町の地図の区画に置く） ---------- */
function ks3dBuildSite(p, facs, opt = {}) {
  const T = K3.T, P = K3.P;
  ks3dClear();
  const R = K3.root;
  const all = facs.filter(f => f.cc === 'jp' && f.pref === p);
  // 店がとても多いときは、24店まで模型にして、残りは数だけ
  const stores = all.filter(f => f.store).sort((a, b) => (b.mine !== false) - (a.mine !== false) || (b.k || 1) - (a.k || 1) || (b.value || 0) - (a.value || 0));
  const keep = new Set(all.filter(f => !f.store).concat(stores.slice(0, 24)));
  const hidden = stores.length - Math.min(24, stores.length);
  // 場所を決める順：自社の本社 → 自社 → グループの会社。同じなら古い順（新しい施設が増えても、前からある施設は動かない）
  const ordered = all.map((f, i) => ({ f, i })).filter(x => keep.has(x.f))
    .sort((a, b) => !!(b.f.hq && b.f.mine !== false) - !!(a.f.hq && a.f.mine !== false) || (b.f.mine !== false) - (a.f.mine !== false) || (a.f.builtM ?? 0) - (b.f.builtM ?? 0) || a.i - b.i)
    .map(x => x.f);
  const measure = (f, extra) => { const m = ks3dFacModel(f, false); if (extra) extra(m); const bb = new T.Box3().setFromObject(m); const sz = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3()); return { f, m, w: sz.x + 1.1, d: sz.z + 1.1, h: sz.y, cx: c.x, cz: c.z }; };
  const items = ordered.map(f => Object.assign(measure(f), ks3dPlaceOf(f), { wet: KS_3D_WET.has(f.kind) }));
  // ライバル会社の店や工場（社史の当時の姿には出さない）
  const rItems = [];
  const rvs = !opt.hist && typeof ksRivalsIn === 'function' ? ksRivalsIn(p) : [];
  for (const v of rvs) {
    const near = items.find(it => it.f.id === v.fid) || null;
    if (v.fid && !near) continue;
    const f = { id: 'rv:' + v.id, kind: v.kind, n: v.n, rv: v, scale: v.scale || 1, cond: 0.85, since: 5, life: 30, act: v.act ?? 0.7, stage: 'ok', mine: false, k: 1, cc: 'jp', pref: p };
    rItems.push(Object.assign(measure(f, v.sale ? (m => ks3dSaleSign(m, '値下げ')) : null), { near, wet: false, tx: near ? near.tx : 2, tz: near ? near.tz : 2, pa: 0 }));
  }
  const town = items.some(it => it.f.hq || it.f.store) || items.length >= 2;
  const rail = town && (items.length >= 2 || items.some(it => it.f.store && /駅/.test(it.f.n || '')));
  const plan = ks3dTownPlan(items, rItems, { town, rail });
  const { c0, c1, r0, r1, seaRow, station } = plan;
  // 列の幅・行の奥行き（施設の大きさに合わせる）と、道路の幅（大通り・線路は広く）
  const FMIN = 3.2;
  const colW = {}, rowD = {};
  for (let c = c0; c <= c1; c++) colW[c] = FMIN;
  for (let r = r0; r <= r1; r++) rowD[r] = FMIN;
  for (const it of items.concat(rItems)) { colW[it.c] = Math.max(colW[it.c], it.w + 0.3); rowD[it.r] = Math.max(rowD[it.r], it.d + 0.3); }
  if (station) { colW[0] = Math.max(colW[0], 3.8); rowD[-1] = Math.max(rowD[-1], 3.3); }
  const gapX = c => (town && c === 0 ? 0.95 : 0.62);
  const gapZ = r => (station && r === -2 ? 1.5 : town && r === 0 ? 0.95 : 0.62);
  const xL = {}, zT = {};
  let W = 0, D = 0;
  for (let c = c0; c <= c1; c++) { xL[c] = W; W += colW[c] + (c < c1 ? gapX(c) : 0); }
  for (let r = r0; r <= r1; r++) { zT[r] = D; D += rowD[r] + (r < r1 ? gapZ(r) : 0); }
  const ox = -W / 2, oz = -D / 2, M = 2.4;
  const X = c => ox + xL[c] + colW[c] / 2, Z = r => oz + zT[r] + rowD[r] / 2;
  const G3 = new T.Group(); // 町並み（まとめて1つにする）
  R.add(G3);
  // 地面と海
  const sea = seaRow !== null;
  const zEnd = sea ? D / 2 : D / 2 + M;
  K3G.box(G3, W + 2 * M, 0.2, zEnd + D / 2 + M, ks3dGroundHex(), 0, -0.2, (zEnd - D / 2 - M) / 2, { cast: false });
  if (sea) {
    K3G.box(G3, W + 2 * M + 6, 0.06, 7, P.water, 0, -0.08, D / 2 + 3.5, { cast: false });
    K3G.box(G3, W + 2 * M, 0.05, 0.16, P.dark ? '#5d625e' : '#c9cbc4', 0, -0.03, D / 2 + 0.02, { cast: false }); // 岸壁
  }
  // 道路（区画のあいだの格子。町の中心の大通りには白い線）
  const zTop = oz, zBot = oz + D;
  for (let c = c0; c < c1; c++) {
    const gx = ox + xL[c] + colW[c] + gapX(c) / 2, gw = gapX(c);
    K3G.pave(G3, gw, D + (sea ? 0.6 : 1.2), P.road, gx, sea ? (zTop - 0.6 + zBot) / 2 : (zTop + zBot) / 2, -0.004);
    if (gw > 0.9) for (let z = zTop; z < zBot; z += 0.6) K3G.box(G3, 0.04, 0.005, 0.28, P.line, gx, 0.02, z + 0.15, { cast: false });
  }
  for (let r = r0; r < r1; r++) {
    if (station && r === -2) continue; // 線路
    const gz = oz + zT[r] + rowD[r] + gapZ(r) / 2, gw = gapZ(r);
    K3G.pave(G3, W + 1.2, gw, P.road, 0, gz, -0.004);
    if (gw > 0.9) for (let x = ox - 0.6; x < ox + W + 0.6; x += 0.6) K3G.box(G3, 0.28, 0.005, 0.04, P.line, x + 0.15, 0.02, gz, { cast: false });
  }
  // 線路と駅
  let zRail = null;
  if (station) {
    zRail = oz + zT[-2] + rowD[-2] + gapZ(-2) / 2;
    const C = ks3dTownPal(), L = W + 2 * M;
    K3G.box(G3, L, 0.04, 1.0, C.gravel, 0, -0.012, zRail, { cast: false });
    for (let x = -L / 2 + 0.15; x < L / 2; x += 0.34) K3G.box(G3, 0.07, 0.02, 0.5, C.sleeper, x, 0.026, zRail, { cast: false });
    for (const dz of [-0.15, 0.15]) K3G.box(G3, L, 0.03, 0.035, P.roofDark, 0, 0.03, zRail + dz, { cast: false });
    KS_3D_FILL.station(G3, colW[0], rowD[-1], X(0), Z(-1));
  }
  // 町並み：施設のない区画（町の中心はビル、そのまわりは住宅地、外は田畑と林。工場のそばは工業地）
  const near = (c, r, set) => items.some(it => set.has(it.f.kind) && Math.max(Math.abs(it.c - c), Math.abs(it.r - r)) <= 1);
  for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) {
    if (plan.occ.has(plan.key(c, r))) continue;
    const h = ks3dHash(c * 7.1 + 3, r * 3.7 + 11);
    const dc = town ? Math.max(Math.abs(c), Math.abs(r)) : 9;
    const edge = c === c0 || c === c1 || r === r0 || (!sea && r === r1);
    let t;
    if (sea && r === seaRow) t = h < 0.6 ? 'beach' : 'park';
    else if (near(c, r, KS_3D_IND)) t = h < 0.65 ? 'works' : 'field';
    else if (near(c, r, KS_3D_RURAL)) t = h < 0.6 ? 'field' : 'forest';
    else if (dc <= 1) t = 'town';
    else if (dc === 2) t = h < 0.45 ? 'town' : h < 0.9 ? 'house' : 'park';
    else if (edge && dc >= 4) t = h < 0.5 ? 'field' : h < 0.8 ? 'forest' : 'house';
    else if (dc <= 4) t = h < 0.12 ? 'park' : 'house';
    else t = h < 0.4 ? 'field' : h < 0.75 ? 'house' : 'forest';
    KS_3D_FILL[t](G3, colW[c], rowD[r], X(c), Z(r), { core: dc === 0 });
  }
  // 町のまわりの木
  const nT = Math.round((W + D) * 1.1);
  for (let i = 0; i < nT; i++) {
    const t = (i * 0.618) % 1, side = i % 4;
    if (side === 3 && sea) continue;
    const off = 0.9 + ks3dHash(i, 2) * 1.2;
    const tx = side < 2 ? (side ? ox + W + off : ox - off) : ox - 1 + t * (W + 2);
    const tz = side < 2 ? oz - 1 + t * (D + 2) : side === 2 ? oz - off : oz + D + off;
    K3G.tree(G3, tx, tz, 0.9 + (i % 3) * 0.18);
  }
  // 施設の区画（敷地とふち。町並みといっしょにまとめる）
  for (const it of items.concat(rItems)) {
    K3G.pave(G3, colW[it.c] - 0.1, rowD[it.r] - 0.1, P.lot, X(it.c), Z(it.r), -0.005);
    ks3dLotFrame(G3, colW[it.c] - 0.16, rowD[it.r] - 0.16, X(it.c), Z(it.r), it.f.rv ? P.rival : it.f.mine === false ? P.subAcc : P.accent);
  }
  ks3dBake(G3);
  // 施設（区画の真ん中に。港は海ぞいに寄せる）
  for (const it of items.concat(rItems)) {
    const cx = X(it.c), cz = it.wet ? oz + zT[it.r] + rowD[it.r] - it.d / 2 : Z(it.r);
    it.m.position.set(cx - it.cx, 0, cz - it.cz);
    R.add(it.m);
  }
  // 模型をまとめて、選べるように。名前の札
  const selId = UI.k3d && UI.k3d.sel;
  for (const it of items.concat(rItems)) {
    ks3dBake(it.m);
    it.m.traverse(o => { if (o.isMesh) { o.userData.fid = it.f.id; K3.picks.push(o); } if (o.userData.anim) K3.anims.push(o); });
    const top = new T.Vector3(it.m.position.x + it.cx, Math.min(it.h, 7) + 0.35, it.m.position.z + it.cz);
    it.top = top;
    const isSel = it.f.id === selId;
    if (it.f.rv) {
      const v = it.f.rv;
      ks3dAddLabel(`<b>${esc(v.n)}</b><span>${esc(v.tag || 'ライバル')}</span>${v.eff ? `<em class="bad">${esc(v.eff)}</em>` : ''}`, top, { pri: (isSel ? 100 : 0) + 2, fid: it.f.id, cls: `rv${isSel ? ' sel' : ''}` });
      continue;
    }
    const st = ksFacCondLabel(it.f);
    const nm = it.f.hq ? (it.f.mine === false ? `${it.f.co}の本社` : '本社') : it.f.store ? it.f.n : it.f.kind === 'land' ? '自社の土地' : (it.f.mine === false ? it.f.co : '') + KS_FAC_KINDS[it.f.kind].n.split('・')[0];
    ks3dAddLabel(`<b>${esc(nm)}</b>${it.f.k > 1 ? `<span>${fmtNum(it.f.k, 0)}店</span>` : ''}${st[1] === 'bad' || st[1] === 'warn' ? `<em class="${st[1]}">${esc(st[0])}</em>` : ''}`, top, { pri: (isSel ? 100 : 0) + (it.f.hq ? 30 : 0) + (it.f.scale || 1) * 5 + 5, fid: it.f.id, cls: isSel ? 'sel' : '' });
  }
  if (station) ks3dAddLabel('<span>駅</span>', new T.Vector3(X(0), 1.5, oz + zT[-1] + 0.95), { pri: -5, cls: 'place' });
  if (hidden > 0) ks3dAddLabel(`<span>ほか ${fmtNum(hidden, 0)}か所の店</span>`, new T.Vector3(ox + W - 1, 0.5, oz + D - 0.5), { pri: 1 });
  // 数字と連動する動き：煙突の煙（稼働率）・道を走るトラックと車（忙しさ）・線路の電車・災害のあとの雨や雪
  for (const it of items.concat(rItems)) for (const [tx, ty, tz] of it.m.userData.tops || []) { const sm = ks3dSmoke(it.m, tx, ty, tz, it.m.userData.act); if (sm) K3.anims.push(sm); }
  const roadBelow = r => (r < r1 && !(station && r === -2) ? oz + zT[r] + rowD[r] + gapZ(r) / 2 : r > r0 && !(station && r - 1 === -2) ? oz + zT[r] - gapZ(r - 1) / 2 : null);
  const lanes = [];
  for (const it of items) {
    const w = (KS_3D_TRAFFIC[it.f.kind] || 0) * (it.f.act ?? 0.7) * Math.min(3, it.f.k || 1) ** 0.5;
    const z = roadBelow(it.r);
    if (w > 0 && z !== null) lanes.push({ z, w, car: !!it.f.store || ['restaurant', 'hotel', 'ryokan', 'hospital', 'office', 'hq', 'tower', 'mall'].includes(it.f.kind) });
  }
  const flow = sum(lanes, l => l.w);
  const nV = clamp(Math.round(flow), lanes.length ? 1 : 0, 8);
  const L0 = ox - 1.4, L1 = ox + W + 1.4;
  for (let i = 0; i < nV; i++) {
    // 忙しい施設の前の道ほど多く走る
    let k = (i + 0.5) / nV * flow, ln = lanes[0];
    for (const l of lanes) { if (k <= l.w) { ln = l; break; } k -= l.w; }
    const east = i % 2 === 0, car = ln.car ? i % 3 !== 2 : i % 3 === 2;
    const v = car ? ks3dCarG(R) : K3G.truck(R, 0, 0, 0);
    v.rotation.y = east ? 0 : Math.PI;
    Object.assign(v.userData, { anim: 'drive', x0: east ? L0 : L1, x1: east ? L1 : L0, z0: ln.z + (east ? 0.15 : -0.15), z1: ln.z + (east ? 0.15 : -0.15), ph: i / nV, spd: 0.035 + (i % 3) * 0.008 });
    ks3dDriveStep(v, 0.4);
    K3.anims.push(v);
  }
  // 町の大通り（縦）にも車を少し
  if (town && c0 < 0 && c1 > 0) {
    const gx = ox + xL[0] + colW[0] + gapX(0) / 2;
    for (let i = 0; i < 2; i++) {
      const down = i === 0, v = ks3dCarG(R);
      v.rotation.y = down ? -Math.PI / 2 : Math.PI / 2;
      Object.assign(v.userData, { anim: 'drive', x0: gx + (down ? -0.2 : 0.2), x1: gx + (down ? -0.2 : 0.2), z0: down ? oz - 1 : zBot + (sea ? -0.3 : 1), z1: down ? zBot + (sea ? -0.3 : 1) : oz - 1, ph: i * 0.5, spd: 0.05 });
      ks3dDriveStep(v, 0.4);
      K3.anims.push(v);
    }
  }
  if (zRail !== null) {
    const tr = K3G.train(R, 0, 0, 3, 0);
    Object.assign(tr.userData, { anim: 'drive', x0: ox - M - 3, x1: ox + W + M + 3, z0: zRail, z1: zRail, ph: 0.3, spd: 0.025 });
    ks3dDriveStep(tr, 0.4);
    K3.anims.push(tr);
  }
  const env = K3.env || {};
  if (['rain', 'storm', 'snow', 'flurry'].includes(env.wx)) K3.anims.push(ks3dWeather(R, env.wx, W + 2, D + 2));
  K3.items = items.concat(rItems);
  K3.town = { W, D };
  K3.bounds = { cx: 0, cz: 0, r: Math.max(5, Math.hypot(W, D) / 2 + 1) };
  ks3dLightFit(Math.max(W, D) / 2 + 4);
  ks3dSelRing();
}
