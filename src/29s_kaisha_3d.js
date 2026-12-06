'use strict';
/* =========================================================
 *  29s_kaisha_3d.js : 3Dマップの描画（会社経営モード「拠点と地図」）
 *   ・全国：都道府県のタイル（2Dの地図と同じ並び）を台帳の紙の上の盤にし、自社の拠点を小さな建物で表す
 *   ・拠点：その都道府県の施設を、種類ごとの形の建物で区画に並べる。古さ（色のくすみ）・建設中（鉄骨と足場とクレーン）・
 *     改修中（養生シート）・耐用年数切れ（印）・新しい建物（きらめき）を見た目で表す
 *   ・描くのは three.js（MIT。vendor/three-k.min.js。index.html に文字として入れてあり、初めて開いたときに動かす）
 *   ・画面を描き直しても（render）キャンバスは作り直さず、新しい置き場所（#k3d-stage）に付け替える
 *   ・数字と連動：稼働率で煙突の煙と道を走るトラック、客足で駐車場の車、季節（桜・紅葉・雪）、夜の窓の明かり、災害のあとの雨・雪
 *  画面の文字・ボタン・一覧は 29t_kaisha_3d_ui.js
 * ========================================================= */

const K3 = { T: null, ok: null, wrap: null, canvas: null, lab: null, renderer: null, scene: null, cam: null, ctl: null, sun: null,
  root: null, mode: 'jp', pref: null, key: '', picks: [], labels: [], anims: [], ring: null, tween: null, raf: 0, dirty: true, last: 0,
  mats: new Map(), tex: new Map(), P: null, down: null, bounds: null, ro: null, theme: '' };

/* ---------- 部品の読み込み ---------- */
function ks3dLib() {
  if (K3.T) return K3.T;
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  if (!window.THREE_K) {
    const src = document.getElementById('lib-three-k');
    if (!src) return null;
    try { const s = document.createElement('script'); s.textContent = src.textContent; document.head.appendChild(s); } catch (e) { console.error(e); }
  }
  K3.T = window.THREE_K || null;
  return K3.T;
}
/* 色：画面の色（帳票の紙と金庫の緑）から3Dの色を決める。暗い表示にも合わせる */
function ks3dPalette() {
  const cs = getComputedStyle(document.documentElement);
  const v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
  const sheet = v('--sheet', '#fbfcfa');
  const dark = (() => { const c = sheet.replace('#', ''); if (c.length < 6) return false; const n = parseInt(c.slice(0, 6), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) < 110; })();
  const P = dark ? {
    bg: '#101a17', board: '#17231f', sea: '#14232b', seaDeep: '#0f1b21', tile: '#2a3833', tileSide: '#202c28', tileOn: '#2f5747', tileSel: '#4fa585', name: '#d6e2dc', nameOn: '#eaf4ef',
    ground: '#25332e', lot: '#2c3b36', road: '#1b2522', line: '#55665f', wall: '#d8d9d2', wall2: '#c9ccc4', roof: '#9aa7a1', roofDark: '#5f6c67', glass: '#7e98a6',
    accent: '#4fa585', subAcc: '#d3a650', brass: '#d3a650', tree: '#5f7f63', trunk: '#6b5a48', water: '#1e3440', field: '#3f5a3a', field2: '#5a6a3a', sand: '#6f6650',
    grime: '#7d7568', rust: '#8a5a32', sheetMesh: '#6fae92', warn: '#e0a543', dark: true }
    : {
    bg: '#e7ece7', board: '#edf1ec', sea: '#cdd9de', seaDeep: '#bfced5', tile: '#fbfcfa', tileSide: '#d9e1dc', tileOn: '#cfe3d8', tileSel: '#1d5240', name: '#4a5a5e', nameOn: '#17242b',
    ground: '#e4e8e1', lot: '#f2f4ef', road: '#c9cec7', line: '#f7f8f4', wall: '#f7f7f2', wall2: '#e9ebe6', roof: '#d3d8d3', roofDark: '#9aa6a0', glass: '#7f99a8',
    accent: '#1d5240', subAcc: '#8a6316', brass: '#b48a2c', tree: '#a7bfa2', trunk: '#8f7a62', water: '#bfd0d8', field: '#b9cc9f', field2: '#d8d49a', sand: '#e2d6b5',
    grime: '#a39b8c', rust: '#9c6a3f', sheetMesh: '#8fc0a8', warn: '#9a640f', dark: false };
  return P;
}
function ks3dMix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const m = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return '#' + ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0');
}
/* 古さで壁と屋根をくすませる（1 が新しい、0 は耐用年数に達した。過ぎたものはもっと） */
function ks3dAged(hex, o) { const t = clamp((1 - (o.cond ?? 1)) * 0.42 + (o.over ? 0.18 : 0), 0, 0.6); return t > 0.02 ? ks3dMix(hex, K3.P.grime, t) : hex; }

/* ---------- 材質とテクスチャ ---------- */
function ks3dMat(hex, o = {}) {
  const T = K3.T;
  const key = `${hex}|${o.map || ''}|${o.op || ''}|${o.em || ''}|${o.side ? 2 : 1}|${o.night || 0}`;
  let m = K3.mats.get(key);
  if (m) return m;
  const p = { color: new T.Color(hex) };
  if (o.map) p.map = ks3dTex(o.map);
  if (o.op) { p.transparent = true; p.opacity = o.op; p.depthWrite = false; }
  if (o.em) p.emissive = new T.Color(o.em);
  if (o.side) p.side = T.DoubleSide;
  // 夜：窓に明かり（明かりのつく窓の割合は忙しさの段階 o.night = 1〜3）
  if (o.night && o.map && KS_3D_WIN.includes(o.map)) { p.emissive = new T.Color(K3.P.dark ? '#ffcf7a' : '#ffd88f'); p.emissiveMap = ks3dTex(`${o.map}:n:${o.night}`); p.emissiveIntensity = 1.15; }
  m = new T.MeshLambertMaterial(p);
  K3.mats.set(key, m);
  return m;
}
/* 窓などの模様（白地に窓。材質の色を掛けて使う） */
const KS_3D_WIN = ['win', 'band', 'curtain', 'shop', 'balc'];
/* 窓の形（64×64 の1区画の中）。夜の明かりの模様と同じ位置にそろえる */
function ks3dWinRects(kind) {
  return kind === 'win' ? [[10, 16, 44, 30]] : kind === 'band' ? [[0, 22, 16, 18], [16, 22, 16, 18], [32, 22, 16, 18], [48, 22, 16, 18]] : kind === 'curtain' ? [[0, 0, 64, 64]] : kind === 'shop' ? [[0, 10, 64, 54]] : kind === 'balc' ? [[8, 8, 48, 30]] : [];
}
function ks3dTex(kind) {
  const T = K3.T;
  if (K3.tex.has(kind)) return K3.tex.get(kind);
  // 夜の明かり（黒地に、明かりのついた窓。4×4 区画をまぜて、窓ごとに明かりがついたり消えたり）
  const nm = /^([a-z]+):n:(\d)$/.exec(kind);
  if (nm) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#000000'; x.fillRect(0, 0, 256, 256);
    const pOn = nm[2] === '3' ? (nm[1] === 'shop' ? 1 : 0.78) : nm[2] === '2' ? 0.52 : 0.26;
    let sd = 7 + nm[1].length * 13 + +nm[2] * 101;
    const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) for (const [rx, ry, rw, rh] of ks3dWinRects(nm[1])) {
      if (rnd() > pOn) continue;
      const k = 0.65 + rnd() * 0.35;
      x.fillStyle = `rgb(${Math.round(255 * k)},${Math.round(236 * k)},${Math.round(190 * k)})`;
      x.fillRect(cx * 64 + rx, cy * 64 + ry, rw, rh);
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(0.25, 0.25);
    t.colorSpace = T.SRGBColorSpace;
    K3.tex.set(kind, t);
    return t;
  }
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
  const glass = K3.P.dark ? '#5b7380' : '#8aa4b1';
  if (kind === 'win') { x.fillStyle = glass; x.fillRect(10, 16, 44, 30); x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(10, 16, 44, 7); x.fillStyle = '#c8cdc8'; x.fillRect(31, 16, 2, 30); }
  else if (kind === 'band') { x.fillStyle = glass; x.fillRect(0, 22, 64, 18); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(0, 22, 64, 5); x.fillStyle = '#cfd4cf'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 22, 2, 18); }
  else if (kind === 'curtain') { x.fillStyle = glass; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(255,255,255,.22)'; x.fillRect(0, 0, 64, 18); x.fillStyle = '#b7c3c6'; x.fillRect(0, 0, 64, 2); x.fillRect(0, 0, 2, 64); }
  else if (kind === 'shop') { x.fillStyle = glass; x.fillRect(0, 10, 64, 54); x.fillStyle = 'rgba(255,255,255,.3)'; x.fillRect(0, 10, 64, 10); x.fillStyle = '#d4d8d4'; for (let i = 0; i < 64; i += 21) x.fillRect(i, 10, 2, 54); }
  else if (kind === 'dock') { x.fillStyle = '#7b837f'; x.fillRect(12, 20, 40, 44); x.fillStyle = '#9aa29e'; for (let i = 24; i < 64; i += 6) x.fillRect(12, i, 40, 1); }
  else if (kind === 'balc') { x.fillStyle = glass; x.fillRect(8, 8, 48, 30); x.fillStyle = '#e8ebe6'; x.fillRect(0, 40, 64, 10); x.fillStyle = '#b9bfba'; x.fillRect(0, 49, 64, 2); }
  else if (kind === 'solar') { x.fillStyle = '#2f4a6b'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#8fa6bd'; x.lineWidth = 1; for (let i = 0; i <= 64; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); } }
  else if (kind === 'park') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#e9ece8'; x.fillRect(0, 0, 3, 40); x.fillRect(31, 0, 2, 40); }
  else if (kind === 'paddy') { x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 64; i += 8) x.fillRect(0, i, 64, 2); }
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  K3.tex.set(kind, t);
  return t;
}
/* 文字のテクスチャ（タイルの上の都道府県の名前） */
function ks3dTextTex(text, color, px = 40) {
  const T = K3.T;
  const key = `t|${text}|${color}|${px}`;
  if (K3.tex.has(key)) return K3.tex.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  const fam = getComputedStyle(document.body).fontFamily || 'sans-serif';
  x.font = `700 ${px * 2}px ${fam}`;
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color;
  const w = x.measureText(text).width;
  if (w > 240) x.font = `700 ${Math.floor(px * 2 * 240 / w)}px ${fam}`;
  x.fillText(text, 128, 68);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  K3.tex.set(key, t);
  return t;
}

function ks3dNameMat(text, color, px) {
  const key = `name|${text}|${color}|${px}`;
  let m = K3.mats.get(key);
  if (!m) { m = new K3.T.MeshBasicMaterial({ map: ks3dTextTex(text, color, px), transparent: true, depthWrite: false }); K3.mats.set(key, m); }
  return m;
}

/* ---------- 形をつくる道具 ---------- */
const K3G = {
  mesh(g, geo, mat, x, y, z, o = {}) {
    const m = new K3.T.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.ry) m.rotation.y = o.ry;
    if (o.rx) m.rotation.x = o.rx;
    if (o.rz) m.rotation.z = o.rz;
    m.castShadow = o.cast !== false; m.receiveShadow = true;
    if (o.anim) m.userData.anim = o.anim;
    g.add(m);
    return m;
  },
  box(g, w, h, d, hex, x = 0, y = 0, z = 0, o = {}) { return K3G.mesh(g, new K3.T.BoxGeometry(w, h, d), ks3dMat(hex, o), x, y + h / 2, z, o); },
  /* 窓のある箱：横の面だけ模様を繰り返す（bay 1つの幅、floors 階） */
  winBox(g, w, h, d, hex, floors, bay, tex, x = 0, y = 0, z = 0, o = {}) {
    const geo = new K3.T.BoxGeometry(w, h, d);
    const uv = geo.attributes.uv;
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
      const k = f * 4 + i, u = uv.getX(k), v = uv.getY(k);
      if (f === 2 || f === 3) { uv.setXY(k, 0.02, 0.02); continue; }
      const span = f < 2 ? d : w;
      uv.setXY(k, u * Math.max(1, Math.round(span / bay)), v * floors);
    }
    uv.needsUpdate = true;
    return K3G.mesh(g, geo, ks3dMat(hex, { map: tex, night: K3.night ? (tex === 'shop' ? 3 : K3.curLit || 2) : 0 }), x, y + h / 2, z, o);
  },
  cyl(g, rt, rb, h, hex, x = 0, y = 0, z = 0, o = {}) { return K3G.mesh(g, new K3.T.CylinderGeometry(rt, rb, h, o.seg || 16, 1, !!o.open), ks3dMat(hex, o), x, y + h / 2, z, o); },
  /* 切妻の屋根（棟は x の向き。w 長さ、d 奥行き、h 高さ） */
  gable(g, w, d, h, hex, x = 0, y = 0, z = 0, o = {}) {
    const T = K3.T;
    const s = new T.Shape([new T.Vector2(-d / 2, 0), new T.Vector2(d / 2, 0), new T.Vector2(0, h)]);
    const geo = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    geo.translate(0, 0, -w / 2); geo.rotateY(Math.PI / 2);
    return K3G.mesh(g, geo, ks3dMat(hex, o), x, y, z, o);
  },
  /* のこぎり屋根（北に向いた明かり取り。n 山） */
  saw(g, w, d, n, h, hex, x = 0, y = 0, z = 0) {
    const T = K3.T, p = d / n;
    const s = new T.Shape([new T.Vector2(0, 0), new T.Vector2(p, 0), new T.Vector2(0, h)]);
    for (let i = 0; i < n; i++) {
      const geo = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
      geo.translate(0, 0, -w / 2); geo.rotateY(Math.PI / 2);
      K3G.mesh(g, geo, ks3dMat(hex), x, y, z - d / 2 + i * p);
    }
  },
  /* かまぼこ屋根（格納庫・温室・体育館） */
  arch(g, len, r, hex, x = 0, y = 0, z = 0, o = {}) {
    const geo = new K3.T.CylinderGeometry(r, r, len, 20, 1, false, -Math.PI / 2, Math.PI);
    geo.rotateZ(Math.PI / 2);
    return K3G.mesh(g, geo, ks3dMat(hex, o), x, y, z, o);
  },
  dome(g, r, hex, x = 0, y = 0, z = 0) { return K3G.mesh(g, new K3.T.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), ks3dMat(hex), x, y, z); },
  ball(g, r, hex, x = 0, y = 0, z = 0) { return K3G.mesh(g, new K3.T.SphereGeometry(r, 16, 12), ks3dMat(hex), x, y + r, z); },
  tree(g, x, z, s = 1) { const P = K3.P; K3G.cyl(g, 0.04 * s, 0.05 * s, 0.22 * s, P.trunk, x, 0, z, { seg: 6 }); K3G.mesh(g, new K3.T.IcosahedronGeometry(0.24 * s, 0), ks3dMat(ks3dTreeHex(x, z)), x, 0.42 * s, z); },
  car(g, x, z, ry = 0, hex = null) { const P = K3.P; const cols = ['#8c9aa3', '#b9b4aa', '#6d7f8a', '#d8d4cc', '#7a8a7c']; const c = hex || cols[Math.abs(Math.round(x * 7 + z * 13)) % cols.length]; K3G.box(g, 0.42, 0.13, 0.2, c, x, 0, z, { ry }); K3G.box(g, 0.22, 0.09, 0.17, ks3dMix(c, P.glass, 0.4), x, 0.13, z, { ry }); },
  truck(g, x, z, ry = 0) { const P = K3.P; const c = new K3.T.Group(); K3G.box(c, 0.75, 0.32, 0.26, P.wall, -0.1, 0.05, 0); K3G.box(c, 0.24, 0.24, 0.26, P.accent, 0.4, 0.05, 0); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); return c; },
  plane(g, x, z, s = 1, ry = 0) {
    const P = K3.P, c = new K3.T.Group();
    K3G.mesh(c, new K3.T.CylinderGeometry(0.11 * s, 0.09 * s, 1.6 * s, 12), ks3dMat(P.wall), 0, 0.3 * s, 0, { rz: Math.PI / 2 });
    K3G.box(c, 0.36 * s, 0.03 * s, 1.5 * s, P.wall2, 0.05 * s, 0.26 * s, 0);
    K3G.box(c, 0.22 * s, 0.03 * s, 0.6 * s, P.wall2, -0.7 * s, 0.36 * s, 0);
    K3G.box(c, 0.2 * s, 0.32 * s, 0.03 * s, P.accent, -0.72 * s, 0.38 * s, 0);
    c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); return c;
  },
  ship(g, x, z, s = 1, ry = 0, cargo = true) {
    const P = K3.P, c = new K3.T.Group();
    const T = K3.T, L = 3.2 * s, W = 0.7 * s;
    const sh = new T.Shape([new T.Vector2(-L / 2, -W / 2), new T.Vector2(L / 2 - 0.5 * s, -W / 2), new T.Vector2(L / 2, 0), new T.Vector2(L / 2 - 0.5 * s, W / 2), new T.Vector2(-L / 2, W / 2)]);
    const geo = new T.ExtrudeGeometry(sh, { depth: 0.32 * s, bevelEnabled: false }); geo.rotateX(-Math.PI / 2);
    K3G.mesh(c, geo, ks3dMat(P.dark ? '#33404a' : '#56636c'), 0, -0.08, 0);
    K3G.box(c, 0.45 * s, 0.5 * s, W * 0.9, P.wall, -L / 2 + 0.35 * s, 0.24 * s, 0);
    if (cargo) { const cc = ['#9c6a3f', '#3f6b8a', '#6f8a5a', '#b48a2c', '#7d7568']; for (let i = 0; i < 5; i++) K3G.box(c, 0.36 * s, 0.22 * s, W * 0.8, cc[i % cc.length], -L / 2 + (0.95 + i * 0.42) * s, 0.24 * s, 0); }
    c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); return c;
  },
  train(g, x, z, n = 3, ry = 0) { const P = K3.P, c = new K3.T.Group(); for (let i = 0; i < n; i++) { K3G.winBox(c, 1.0, 0.3, 0.26, P.wall, 1, 0.25, 'band', (i - (n - 1) / 2) * 1.06, 0.06, 0); K3G.box(c, 1.0, 0.04, 0.265, P.accent, (i - (n - 1) / 2) * 1.06, 0.12, 0); } c.position.set(x, 0, z); c.rotation.y = ry; g.add(c); return c; },
  /* 鉄骨と足場とクレーン（建設中・建て替え中） */
  construction(g, w, d, h) {
    const P = K3.P, fl = Math.max(1, Math.round(h / 0.36));
    const nx = Math.max(2, Math.round(w / 0.8)), nz = Math.max(2, Math.round(d / 0.8));
    const hh = h * 0.7;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (i === 0 || j === 0 || i === nx || j === nz || (i % 2 === 0 && j % 2 === 0)) K3G.box(g, 0.05, hh, 0.05, P.roofDark, -w / 2 + i * w / nx, 0, -d / 2 + j * d / nz);
    for (let f = 1; f <= Math.ceil(fl * 0.7); f++) K3G.box(g, w, 0.04, d, P.roof, 0, Math.min(hh, f * 0.36) - 0.02, 0, { cast: f === 1 });
    K3G.box(g, w + 0.16, hh * 0.75, d + 0.16, P.brass, 0, 0, 0, { op: 0.16, cast: false });
    // タワークレーン
    const cx = w / 2 + 0.35, cz = -d / 2 + 0.2, ch = Math.max(h, 1.2) + 0.9;
    K3G.box(g, 0.12, ch, 0.12, P.brass, cx, 0, cz);
    K3G.box(g, Math.max(2.4, w * 0.9), 0.08, 0.1, P.brass, cx - Math.max(2.4, w * 0.9) / 2 + 0.5, ch, cz);
    K3G.box(g, 0.25, 0.18, 0.22, P.brass, cx + 0.45, ch - 0.12, cz);
    K3G.box(g, 0.015, ch * 0.45, 0.015, P.roofDark, cx - w * 0.55, ch * 0.55, cz);
  },
  /* 改修中の養生シート */
  sheets(g, w, d, h) { const P = K3.P; K3G.box(g, w + 0.14, h + 0.06, d + 0.14, P.sheetMesh, 0, 0, 0, { op: 0.55, cast: false }); for (let i = 0; i < 3; i++) K3G.box(g, w + 0.15, 0.025, d + 0.15, P.roofDark, 0, (h + 0.06) * (i + 1) / 3.5, 0, { cast: false }); },
  /* 耐用年数を過ぎた印（真鍮の小さな旗） */
  flag(g, x, y, z) { const P = K3.P; K3G.box(g, 0.025, 0.55, 0.025, P.roofDark, x, y, z, { cast: false }); K3G.box(g, 0.26, 0.16, 0.02, P.warn, x + 0.14, y + 0.37, z, { cast: false }); },
  pave(g, w, d, hex, x = 0, z = 0, y = 0) { return K3G.box(g, w, 0.025, d, hex, x, y, z, { cast: false }); },
  /* 駐車場：止まっている車の数は、お客さんの多さ（K3.curFill）で変わる */
  lot(g, w, d, x = 0, z = 0) {
    const P = K3.P, n = Math.max(2, Math.floor(w / 0.32));
    const fill = K3.curFill ?? 0.6;
    K3G.pave(g, w, d, P.dark ? '#3a4642' : '#d6dad3', x, z);
    for (let i = 0; i <= n; i++) K3G.box(g, 0.015, 0.006, d * 0.42, P.line, x - w / 2 + i * w / n, 0.025, z - d * 0.25, { cast: false });
    for (let i = 0; i < n; i++) if (ks3dHash(i * 3.1 + w * 7.7, z * 5.3 + x) < fill) K3G.car(g, x - w / 2 + (i + 0.5) * w / n, z - d * 0.25, Math.PI / 2);
  },
};

/* ---------- 施設の形 ----------
 * o: { s 規模（0.7〜3.2）, cond 状態, over 耐用年数切れ, acc 会社の色, mini 全国の盤の上の小さな模型, veh 乗り物 }
 * 1 の長さは約10m。足もとの中心が原点 */
const K3A = {
  office(g, o, tall = 0) {
    const P = K3.P, fl = clamp(Math.round(2 + o.s * 2.2 + tall), 2, 24), w = 2 + o.s * 0.8, d = 1.5 + o.s * 0.45, h = fl * 0.36;
    if (!o.mini) K3G.pave(g, w + 1.4, d + 1.4, P.dark ? '#34413c' : '#e6e9e3');
    K3G.winBox(g, w, h, d, ks3dAged(P.wall, o), fl, 0.42, fl > 10 ? 'curtain' : 'win');
    K3G.box(g, w + 0.06, 0.07, d + 0.06, ks3dAged(P.roof, o), 0, h, 0);
    K3G.box(g, w * 0.32, 0.22, d * 0.34, P.roofDark, w * 0.18, h + 0.07, 0);
    K3G.box(g, w * 0.55, 0.16, 0.03, o.acc, 0, h - 0.24, d / 2 + 0.02, { cast: false });
    K3G.box(g, 0.9, 0.05, 0.45, o.acc, 0, 0.34, d / 2 + 0.22);
    if (!o.mini) { K3G.tree(g, -w / 2 - 0.4, d / 2 + 0.4); K3G.tree(g, w / 2 + 0.4, d / 2 + 0.4); }
  },
  hq(g, o) {
    const P = K3.P, fl = clamp(Math.round(3 + o.s * 3), 3, 16), w = 2.4 + o.s * 0.7, d = 1.8 + o.s * 0.4, h = fl * 0.36;
    if (!o.mini) K3G.pave(g, w + 2, d + 2, P.dark ? '#34413c' : '#e3e7e0');
    K3G.box(g, w + 0.6, 0.5, d + 0.4, ks3dAged(P.wall2, o), 0, 0, 0);
    K3G.winBox(g, w, h, d, ks3dAged(P.wall, o), fl, 0.4, fl > 8 ? 'curtain' : 'win', 0, 0.5, 0);
    K3G.box(g, w * 0.7, 0.5, d * 0.7, ks3dAged(P.roof, o), 0, h + 0.5, 0);
    K3G.box(g, w * 0.72, 0.2, 0.03, o.acc, 0, h + 0.62, d * 0.35 + 0.02, { cast: false });
    K3G.box(g, 1.3, 0.06, 0.6, o.acc, 0, 0.5, d / 2 + 0.45);
    if (!o.mini) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) K3G.tree(g, sx * (w / 2 + 0.7), sz * (d / 2 + 0.7), 1.1); K3G.box(g, 0.05, 0.9, 0.05, P.roofDark, -w / 2 - 0.3, 0, d / 2 + 0.8); K3G.box(g, 0.3, 0.18, 0.02, o.acc, -w / 2 - 0.15, 0.72, d / 2 + 0.8); }
  },
  tower(g, o) {
    const P = K3.P, fl = clamp(Math.round(10 + o.s * 6), 10, 40), w = 1.8 + o.s * 0.4, d = 1.6 + o.s * 0.3, h = fl * 0.36;
    if (!o.mini) K3G.pave(g, w + 2.2, d + 2.2, P.dark ? '#34413c' : '#e3e7e0');
    K3G.box(g, w + 1.2, 0.7, d + 1, ks3dAged(P.wall2, o), 0, 0, 0);
    K3G.winBox(g, w, h * 0.62, d, ks3dAged(P.wall, o), Math.round(fl * 0.62), 0.36, 'curtain', 0, 0.7, 0);
    K3G.winBox(g, w * 0.78, h * 0.38, d * 0.78, ks3dAged(P.wall, o), Math.round(fl * 0.38), 0.36, 'curtain', 0, 0.7 + h * 0.62, 0);
    K3G.box(g, w * 0.5, 0.3, d * 0.5, P.roofDark, 0, 0.7 + h, 0);
    K3G.box(g, 0.04, 0.9, 0.04, P.roofDark, 0, 1.0 + h, 0, { cast: false });
    K3G.box(g, w * 0.6, 0.18, 0.03, o.acc, 0, 0.7 + h - 0.3, d * 0.39 + 0.02, { cast: false });
  },
  factory(g, o) {
    const P = K3.P, w = 3.4 + o.s * 1.6, d = 2.4 + o.s * 0.8, h = 0.85 + o.s * 0.12;
    if (!o.mini) K3G.pave(g, w + 2.2, d + 1.8, P.dark ? '#33403b' : '#dfe3dc', 0, 0.2);
    K3G.winBox(g, w, h, d, ks3dAged(P.wall2, o), 1, 0.5, 'band');
    K3G.saw(g, w, d, Math.max(3, Math.round(d / 0.55)), 0.38, ks3dAged(P.roof, o), 0, h, 0);
    K3G.box(g, w, 0.07, 0.04, o.acc, 0, h - 0.12, d / 2 + 0.02, { cast: false });
    K3G.winBox(g, 1.3, 0.72, 0.9, ks3dAged(P.wall, o), 2, 0.4, 'win', -w / 2 + 0.75, 0, d / 2 + 0.45);
    K3G.cyl(g, 0.11, 0.15, h + 1.5, ks3dAged(P.wall2, o), w / 2 - 0.4, 0, -d / 2 + 0.4);
    K3G.box(g, 0.32, 0.04, 0.34, o.acc, w / 2 - 0.4, h + 1.32, -d / 2 + 0.4, { cast: false });
    if (o.tops) o.tops.push([w / 2 - 0.4, h + 1.5, -d / 2 + 0.4]);
    if (!o.mini) { if ((o.act ?? 0.7) > 0.3) K3G.truck(g, w / 2 + 0.7, d / 2 - 0.2, Math.PI / 2); K3G.tree(g, -w / 2 - 0.6, -d / 2 + 0.2); }
  },
  plant(g, o) {
    const P = K3.P, s = o.s, w = 3.6 + s, d = 2.6 + s * 0.5;
    if (!o.mini) K3G.pave(g, w + 1.6, d + 1.4, P.dark ? '#33403b' : '#dde1da');
    for (let i = 0; i < 3; i++) K3G.cyl(g, 0.45, 0.45, 0.7 + i * 0.1, ks3dAged(P.wall, o), -w / 2 + 0.7 + i * 1.05, 0, -d / 2 + 0.6, { seg: 20 });
    K3G.cyl(g, 0.14, 0.14, 1.8 + s * 0.4, ks3dAged(P.wall2, o), w / 2 - 0.9, 0, -d / 2 + 0.5);
    if (o.tops) o.tops.push([w / 2 - 0.9, 1.8 + s * 0.4, -d / 2 + 0.5]);
    K3G.cyl(g, 0.2, 0.2, 1.4 + s * 0.3, ks3dAged(P.wall, o), w / 2 - 0.4, 0, -d / 2 + 0.8);
    K3G.box(g, w * 0.8, 0.06, 0.12, P.roofDark, 0, 0.9, 0.1);
    K3G.box(g, w * 0.8, 0.06, 0.12, P.roofDark, 0, 0.7, 0.4);
    for (let i = 0; i < 5; i++) K3G.box(g, 0.05, 0.9, 0.05, P.roofDark, -w * 0.4 + i * w * 0.2, 0, 0.25);
    K3G.cyl(g, 0.04, 0.05, 2.6 + s * 0.5, P.roofDark, w / 2 + 0.2, 0, d / 2 - 0.3, { seg: 8 });
    K3G.winBox(g, 1.2, 0.5, 0.8, ks3dAged(P.wall, o), 1, 0.4, 'band', -w / 2 + 0.8, 0, d / 2 - 0.5);
    K3G.box(g, 0.9, 0.12, 0.03, o.acc, -w / 2 + 0.8, 0.32, d / 2 - 0.09, { cast: false });
  },
  warehouse(g, o) {
    const P = K3.P, w = 3.8 + o.s * 1.8, d = 2.8 + o.s * 0.9, h = 0.95 + o.s * 0.1;
    if (!o.mini) K3G.pave(g, w + 1.2, d + 2.6, P.dark ? '#33403b' : '#dde1da', 0, 0.6);
    K3G.box(g, w, h, d, ks3dAged(P.wall2, o));
    K3G.gable(g, w, d, 0.22, ks3dAged(P.roof, o), 0, h, 0);
    const n = Math.max(3, Math.round(w / 0.7));
    for (let i = 0; i < n; i++) K3G.box(g, 0.42, 0.55, 0.03, P.roofDark, -w / 2 + (i + 0.5) * w / n, 0, d / 2 + 0.015, { cast: false });
    K3G.box(g, w, 0.06, 0.5, P.roof, 0, 0.62, d / 2 + 0.25);
    K3G.box(g, w * 0.4, 0.12, 0.03, o.acc, -w * 0.25, h - 0.2, d / 2 + 0.02, { cast: false });
    if (!o.mini) { const nt = Math.max(1, Math.round(Math.min(4, n) * clamp(o.act ?? 0.7, 0.25, 1))); for (let i = 0; i < nt; i += 1) K3G.truck(g, -w / 2 + (i * 2 + 0.5) * w / n, d / 2 + 0.95, Math.PI / 2 * 3); }
  },
  store(g, o) {
    const P = K3.P, w = 2.2 + o.s * 0.5, d = 1.6 + o.s * 0.3, h = 0.55;
    K3G.box(g, w, h, d, ks3dAged(P.wall, o));
    K3G.winBox(g, w * 0.86, 0.36, 0.03, P.wall, 1, 0.5, 'shop', 0, 0.02, d / 2 + 0.015, { cast: false });
    K3G.box(g, w + 0.04, 0.14, d + 0.04, o.acc, 0, h - 0.06, 0);
    K3G.box(g, w + 0.04, 0.04, d + 0.04, ks3dAged(P.roof, o), 0, h + 0.08, 0);
    if (!o.mini) { K3G.lot(g, w + 0.4, 1.3, 0, d / 2 + 0.75); K3G.box(g, 0.05, 0.9, 0.05, P.roofDark, w / 2 + 0.3, 0, d / 2 + 1.25); K3G.box(g, 0.34, 0.24, 0.05, o.acc, w / 2 + 0.3, 0.9, d / 2 + 1.25); }
  },
  restaurant(g, o) {
    const P = K3.P, w = 1.5 + o.s * 0.3, d = 1.2 + o.s * 0.2, h = 0.5;
    K3G.box(g, w, h, d, ks3dAged(P.wall, o));
    K3G.winBox(g, w * 0.7, 0.3, 0.03, P.wall, 1, 0.4, 'shop', 0, 0.03, d / 2 + 0.015, { cast: false });
    K3G.gable(g, w + 0.15, d + 0.2, 0.34, ks3dAged(P.dark ? '#5c4f45' : '#7c6a5c', o), 0, h, 0);
    K3G.box(g, w * 0.8, 0.04, 0.3, o.acc, 0, 0.42, d / 2 + 0.15);
    if (!o.mini) { K3G.lot(g, w + 0.6, 1.0, 0.1, d / 2 + 0.7); K3G.box(g, 0.05, 0.75, 0.05, P.roofDark, -w / 2 - 0.25, 0, d / 2 + 0.2); K3G.box(g, 0.26, 0.26, 0.05, o.acc, -w / 2 - 0.25, 0.75, d / 2 + 0.2); }
  },
  hotel(g, o) {
    const P = K3.P, fl = clamp(Math.round(5 + o.s * 3.5), 5, 22), w = 2.6 + o.s * 0.8, d = 1.1 + o.s * 0.15, h = fl * 0.33;
    if (!o.mini) K3G.pave(g, w + 1.6, d + 2.2, P.dark ? '#34413c' : '#e3e7e0', 0, 0.3);
    K3G.box(g, w + 0.8, 0.6, d + 0.9, ks3dAged(P.wall2, o), 0, 0, 0.2);
    K3G.winBox(g, w, h, d, ks3dAged(P.wall, o), fl, 0.32, 'balc', 0, 0.6, 0);
    K3G.box(g, w + 0.05, 0.08, d + 0.05, ks3dAged(P.roof, o), 0, h + 0.6, 0);
    K3G.box(g, w * 0.5, 0.26, 0.04, o.acc, 0, h + 0.68, 0);
    K3G.box(g, 1.1, 0.05, 0.6, o.acc, 0, 0.55, d / 2 + 0.95);
  },
  ryokan(g, o) {
    const P = K3.P, w = 3 + o.s * 0.9, d = 1.8 + o.s * 0.3;
    if (!o.mini) { K3G.pave(g, w + 1.6, d + 2.0, P.dark ? '#2f3b37' : '#e2e5de', 0, 0.3); K3G.mesh(g, new K3.T.CircleGeometry(0.55, 20), ks3dMat(P.water), w / 2 - 0.3, 0.03, d / 2 + 0.7, { rx: -Math.PI / 2, cast: false }); K3G.tree(g, -w / 2 + 0.2, d / 2 + 0.7, 1.2); K3G.tree(g, w / 2 + 0.5, d / 2 + 0.2, 0.9); }
    K3G.winBox(g, w, 0.72, d, ks3dAged(P.dark ? '#b9b2a4' : '#efe8da', o), 2, 0.4, 'win');
    K3G.gable(g, w + 0.3, d + 0.4, 0.55, ks3dAged(P.dark ? '#3e4a55' : '#5e6b76', o), 0, 0.72, 0);
    K3G.box(g, 0.8, 0.5, 0.6, ks3dAged(P.dark ? '#b9b2a4' : '#efe8da', o), -w / 2 + 0.6, 0, d / 2 + 0.3);
    K3G.gable(g, 0.9, 0.75, 0.3, P.dark ? '#3e4a55' : '#5e6b76', -w / 2 + 0.6, 0.5, d / 2 + 0.3);
    K3G.box(g, 0.5, 0.18, 0.02, o.acc, -w / 2 + 0.6, 0.34, d / 2 + 0.61, { cast: false });
  },
  hospital(g, o) {
    const P = K3.P, fl = clamp(Math.round(3 + o.s * 2), 3, 10), w = 2.6 + o.s * 0.8, d = 1.3, h = fl * 0.34;
    if (!o.mini) K3G.pave(g, w + 1.4, w + 0.8, P.dark ? '#34413c' : '#e3e7e0');
    K3G.winBox(g, w, h, d, ks3dAged(P.wall, o), fl, 0.4, 'win', 0, 0, -0.4);
    K3G.winBox(g, d, h * 0.7, w * 0.7, ks3dAged(P.wall, o), Math.round(fl * 0.7), 0.4, 'win', -w / 2 + d / 2, 0, w * 0.35 - 0.4 + d / 2);
    K3G.mesh(g, new K3.T.CylinderGeometry(0.42, 0.42, 0.03, 20), ks3dMat(P.roofDark), w / 4, h + 0.015, -0.4, { cast: false });
    K3G.box(g, 0.34, 0.1, 0.1, o.acc, w / 2 - 0.4, h - 0.2, d / 2 - 0.35, { cast: false });
    K3G.box(g, 0.1, 0.34, 0.1, o.acc, w / 2 - 0.4, h - 0.32, d / 2 - 0.35, { cast: false });
    K3G.box(g, 1.0, 0.05, 0.5, o.acc, 0.3, 0.4, d / 2);
  },
  care(g, o) {
    const P = K3.P, w = 3 + o.s * 0.6, d = 1.4;
    if (!o.mini) { K3G.pave(g, w + 1.4, d + 2.2, P.dark ? '#2f3b37' : '#e3e7e0', 0, 0.4); K3G.pave(g, 1.6, 0.9, P.field, w / 2 - 0.9, d / 2 + 0.9, 0.025); K3G.tree(g, -w / 2 + 0.3, d / 2 + 0.9); }
    K3G.winBox(g, w, 1.0, d, ks3dAged(P.wall, o), 3, 0.42, 'balc');
    K3G.gable(g, w + 0.15, d + 0.25, 0.32, ks3dAged(P.dark ? '#5c4f45' : '#9a8a7a', o), 0, 1.0, 0);
    K3G.box(g, 0.9, 0.05, 0.45, o.acc, -w / 4, 0.36, d / 2 + 0.22);
  },
  school(g, o) {
    const P = K3.P, w = 3.6 + o.s * 0.6, d = 1.0;
    if (!o.mini) { K3G.pave(g, w + 1, 2.6, P.sand, 0, d / 2 + 1.6, 0.0); for (let i = 0; i < 2; i++) K3G.box(g, w * 0.7, 0.006, 0.03, P.line, 0, 0.026, d / 2 + 1.0 + i * 1.2, { cast: false }); }
    K3G.winBox(g, w, 1.05, d, ks3dAged(P.wall, o), 3, 0.42, 'win');
    K3G.box(g, w + 0.05, 0.06, d + 0.05, ks3dAged(P.roof, o), 0, 1.05, 0);
    K3G.box(g, 1.5, 0.55, 1.1, ks3dAged(P.wall2, o), w / 2 + 0.85, 0, -0.1);
    K3G.arch(g, 1.5, 0.55, ks3dAged(P.roof, o), w / 2 + 0.85, 0.55, -0.1);
    K3G.cyl(g, 0.12, 0.12, 0.12, o.acc, 0, 0.88, d / 2 + 0.02, { rx: Math.PI / 2 });
  },
  datacenter(g, o) {
    const P = K3.P, w = 3.6 + o.s * 1.2, d = 2.4 + o.s * 0.6, h = 1.0;
    if (!o.mini) { K3G.pave(g, w + 1.8, d + 1.8, P.dark ? '#33403b' : '#dde1da'); for (let i = 0; i < 10; i++) K3G.box(g, 0.03, 0.4, 0.03, P.roofDark, -w / 2 - 0.8 + i * (w + 1.6) / 9, 0, d / 2 + 0.85, { cast: false }); }
    K3G.box(g, w, h, d, ks3dAged(P.wall2, o));
    K3G.box(g, w, 0.05, 0.04, o.acc, 0, h - 0.2, d / 2 + 0.02, { cast: false });
    const n = Math.max(3, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { K3G.box(g, 0.36, 0.2, 0.36, P.roof, -w / 2 + (i + 0.5) * w / n, h, -d / 4 + j * d / 2); K3G.cyl(g, 0.12, 0.12, 0.03, P.roofDark, -w / 2 + (i + 0.5) * w / n, h + 0.2, -d / 4 + j * d / 2, { seg: 12 }); }
    for (let i = 0; i < 3; i++) K3G.box(g, 0.5, 0.35, 0.3, P.wall, w / 2 + 0.45, 0, -d / 2 + 0.4 + i * 0.5);
  },
  farm(g, o) {
    const P = K3.P, n = clamp(Math.round(3 + o.s * 2), 3, 9), fw = 1.4, fd = 1.0;
    const cols = Math.ceil(n / 2);
    for (let i = 0; i < n; i++) { const x = -cols * (fw + 0.1) / 2 + (i % cols) * (fw + 0.1) + fw / 2, z = Math.floor(i / cols) * (fd + 0.1) - 0.2; K3G.box(g, fw, 0.04, fd, (i % 3 === 1 ? P.field2 : P.field), x, 0, z, { map: 'paddy', cast: false }); }
    const bx = cols * (fw + 0.1) / 2 + 0.7;
    K3G.box(g, 0.9, 0.42, 0.7, ks3dAged(P.wall, o), bx, 0, 0);
    K3G.gable(g, 1.0, 0.82, 0.3, ks3dAged(P.dark ? '#5c4f45' : '#8b7262', o), bx, 0.42, 0);
    K3G.box(g, 0.32, 0.18, 0.2, o.acc, bx, 0, 0.75);
  },
  greenhouse(g, o) {
    const P = K3.P, n = clamp(Math.round(3 + o.s * 2), 3, 9), len = 2.6 + o.s * 0.6;
    for (let i = 0; i < n; i++) K3G.arch(g, len, 0.32, P.dark ? '#a9b8b0' : '#eef3f0', 0, 0, -n * 0.36 + i * 0.72, { op: 0.75 });
    K3G.box(g, 0.8, 0.45, 0.6, ks3dAged(P.wall2, o), len / 2 + 0.7, 0, 0);
    K3G.box(g, 0.5, 0.1, 0.02, o.acc, len / 2 + 0.7, 0.3, 0.31, { cast: false });
  },
  barn(g, o) {
    const P = K3.P, n = clamp(Math.round(2 + o.s), 2, 5), w = 3 + o.s * 0.5;
    for (let i = 0; i < n; i++) { K3G.box(g, w, 0.4, 0.7, ks3dAged(P.wall2, o), 0, 0, -n * 0.5 + i * 1.0); K3G.gable(g, w + 0.1, 0.84, 0.28, ks3dAged(P.roof, o), 0, 0.4, -n * 0.5 + i * 1.0); }
    K3G.cyl(g, 0.28, 0.28, 1.3, ks3dAged(P.wall, o), w / 2 + 0.55, 0, -0.2); K3G.dome(g, 0.28, o.acc, w / 2 + 0.55, 1.3, -0.2);
  },
  fishery(g, o) {
    const P = K3.P, w = 4 + o.s;
    K3G.box(g, w, 0.18, 1.2, P.dark ? '#5d6762' : '#c5cbc5', 0, -0.1, -0.6);
    K3G.winBox(g, 1.8, 0.5, 0.8, ks3dAged(P.wall, o), 1, 0.4, 'band', -w / 2 + 1.1, 0.08, -0.8);
    K3G.box(g, 1.2, 0.12, 0.02, o.acc, -w / 2 + 1.1, 0.38, -0.39, { cast: false });
    for (let i = 0; i < 3; i++) K3G.ship(g, -0.3 + i * 1.1, 0.75, 0.32, -Math.PI / 2, false);
    if (!o.mini) for (let i = 0; i < 2; i++) K3G.mesh(g, new K3.T.TorusGeometry(0.42, 0.03, 6, 20), ks3dMat(P.roofDark), w / 2 - 0.3 - i * 1.0, 0.0, 1.6, { rx: Math.PI / 2, cast: false });
  },
  forest(g, o) {
    const P = K3.P, n = clamp(Math.round(10 + o.s * 6), 10, 30);
    K3G.mesh(g, new K3.T.ConeGeometry(2.4, 0.8, 24), ks3dMat(P.field), 0, 0.4, -0.4, { cast: false });
    for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 0.3 + 1.9 * Math.sqrt((i + 0.5) / n); const x = Math.cos(a) * r, z = Math.sin(a) * r * 0.8 - 0.4; K3G.tree(g, x, z, 1.1); g.children[g.children.length - 1].position.y += 0.8 * (1 - r / 2.4) * 0.9; g.children[g.children.length - 2].position.y += 0.8 * (1 - r / 2.4) * 0.9; }
    for (let i = 0; i < 4; i++) K3G.cyl(g, 0.06, 0.06, 0.9, P.trunk, 2.4, 0.06 + i * 0.12, 0.8 + (i % 2) * 0.12, { rz: Math.PI / 2, seg: 8 });
    K3G.box(g, 0.6, 0.35, 0.5, ks3dAged(P.wall2, o), 2.6, 0, -0.2);
  },
  quarry(g, o) {
    const P = K3.P;
    for (let i = 0; i < 4; i++) K3G.box(g, 4 - i * 0.8, 0.22, 3 - i * 0.6, ks3dMix(P.sand, P.roofDark, i * 0.12), 0, i * 0.22, -0.3, { cast: false });
    K3G.box(g, 0.9, 0.8, 0.7, ks3dAged(P.wall2, o), 2.6, 0, 0.6); K3G.box(g, 0.12, 0.12, 1.4, P.roofDark, 2.0, 0.6, 0.6, { rx: 0.4 });
    for (let i = 0; i < 2; i++) { K3G.box(g, 0.5, 0.25, 0.3, P.brass, 1.4 + i * 0.6, 0, 1.6); }
  },
  solar(g, o) {
    const P = K3.P, rows = clamp(Math.round(4 + o.s * 2), 4, 10), cols = clamp(Math.round(3 + o.s), 3, 7);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) K3G.box(g, 0.9, 0.03, 0.42, P.wall, -cols * 0.5 + j * 1.0 + 0.5, 0.18, -rows * 0.32 + i * 0.64, { rx: -0.45, map: 'solar' });
    K3G.box(g, 0.5, 0.35, 0.4, ks3dAged(P.wall2, o), cols * 0.5 + 0.5, 0, 0);
    K3G.box(g, 0.3, 0.08, 0.02, o.acc, cols * 0.5 + 0.5, 0.25, 0.21, { cast: false });
  },
  wind(g, o) {
    const P = K3.P, n = clamp(Math.round(1 + o.s), 1, 4), H = 2.6 + o.s * 0.5;
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 1.8, z = (i % 2) * 0.6;
      K3G.cyl(g, 0.05, 0.1, H, ks3dAged(P.wall, o), x, 0, z, { seg: 10 });
      K3G.box(g, 0.32, 0.14, 0.14, P.wall, x, H, z);
      const rot = new K3.T.Group(); rot.position.set(x + 0.18, H + 0.07, z);
      for (let b = 0; b < 3; b++) { const m = K3G.box(rot, 0.025, 0.95, 0.06, P.wall, 0, 0, 0); m.position.set(0, 0.47 * Math.cos(b * 2.094), 0.47 * Math.sin(b * 2.094)); m.rotation.x = -b * 2.094; }
      rot.userData.anim = 'spin'; rot.userData.spd = 0.9 + i * 0.13;
      g.add(rot);
    }
    K3G.box(g, 0.5, 0.3, 0.4, ks3dAged(P.wall2, o), 0, 0, 1.3); K3G.box(g, 0.3, 0.08, 0.02, o.acc, 0, 0.2, 1.51, { cast: false });
  },
  thermal(g, o) {
    const P = K3.P, w = 3 + o.s * 0.8;
    K3G.winBox(g, w, 1.4, 1.5, ks3dAged(P.wall2, o), 3, 0.5, 'band');
    K3G.box(g, w, 0.08, 0.04, o.acc, 0, 1.2, 0.77, { cast: false });
    K3G.cyl(g, 0.16, 0.24, 3.2 + o.s * 0.4, ks3dAged(P.wall, o), w / 2 - 0.4, 0, -1.2);
    if (o.tops) o.tops.push([w / 2 - 0.4, 3.2 + o.s * 0.4, -1.2]);
    K3G.cyl(g, 0.17, 0.17, 0.25, o.acc, w / 2 - 0.4, 2.6 + o.s * 0.4, -1.2);
    for (let i = 0; i < 2; i++) K3G.ball(g, 0.42, ks3dAged(P.wall, o), -w / 2 + 0.5 + i * 1.0, 0, 1.6);
    for (let i = 0; i < 4; i++) K3G.box(g, 0.3, 0.35, 0.3, P.roofDark, w / 2 + 0.6, 0, -0.9 + i * 0.6);
  },
  hydro(g, o) {
    const P = K3.P, w = 3.4 + o.s;
    K3G.mesh(g, new K3.T.ConeGeometry(1.6, 1.4, 16), ks3dMat(P.field), -w / 2 - 0.6, 0.7, -0.5, { cast: false });
    K3G.mesh(g, new K3.T.ConeGeometry(1.6, 1.4, 16), ks3dMat(P.field), w / 2 + 0.6, 0.7, -0.5, { cast: false });
    K3G.box(g, w, 1.1, 0.5, ks3dAged(P.wall2, o), 0, 0, -0.5);
    K3G.box(g, w + 0.8, 0.05, 2.0, P.water, 0, 0.95, -1.8, { cast: false });
    K3G.box(g, 1.1, 0.5, 0.7, ks3dAged(P.wall, o), 0, 0, 0.6); K3G.box(g, 0.6, 0.1, 0.02, o.acc, 0, 0.35, 0.96, { cast: false });
    K3G.box(g, w * 0.5, 0.03, 1.4, P.water, 0, 0, 1.2, { cast: false });
  },
  nuclear(g, o) {
    const P = K3.P, n = o.s > 2 ? 2 : 1;
    for (let i = 0; i < n; i++) { const x = -0.9 + i * 2.2; K3G.cyl(g, 0.8, 0.8, 1.3, ks3dAged(P.wall, o), x, 0, -0.6, { seg: 24 }); K3G.dome(g, 0.8, ks3dAged(P.wall, o), x, 1.3, -0.6); }
    K3G.winBox(g, 2.6 + n * 0.8, 1.0, 1.0, ks3dAged(P.wall2, o), 2, 0.5, 'band', 0.4, 0, 0.9);
    K3G.box(g, 2.6, 0.08, 0.04, o.acc, 0.4, 0.8, 1.41, { cast: false });
    K3G.cyl(g, 0.12, 0.16, 2.6, ks3dAged(P.wall2, o), 2.0, 0, -1.2);
    K3G.box(g, 6, 0.6, 0.18, P.roof, 0.2, 0, 2.0);
  },
  battery(g, o) {
    const P = K3.P, n = clamp(Math.round(4 + o.s * 3), 4, 14);
    for (let i = 0; i < n; i++) K3G.box(g, 1.0, 0.42, 0.42, ks3dAged(P.wall, o), -1.2 + (i % 3) * 1.15, 0, -1 + Math.floor(i / 3) * 0.6);
    K3G.box(g, 0.6, 0.5, 0.5, P.roofDark, 2.4, 0, 0); K3G.box(g, 0.4, 0.08, 0.02, o.acc, 2.4, 0.4, 0.26, { cast: false });
  },
  depot(g, o) {
    const P = K3.P, w = 3.4 + o.s * 1.2, d = 1.4;
    K3G.pave(g, w + 1.4, d + 3.2, P.dark ? '#33403b' : '#dde1da', 0, 0.9);
    K3G.box(g, w, 0.7, d, ks3dAged(P.wall2, o), 0, 0, -0.4);
    K3G.box(g, w + 0.1, 0.06, d + 0.6, ks3dAged(P.roof, o), 0, 0.7, -0.1);
    K3G.winBox(g, 1.2, 0.95, 0.8, ks3dAged(P.wall, o), 2, 0.4, 'win', -w / 2 - 0.5, 0, -0.4);
    K3G.box(g, 0.8, 0.14, 0.02, o.acc, -w / 2 - 0.5, 0.75, 0.01, { cast: false });
    const n = clamp(Math.round(3 + o.s * 2), 3, 8);
    for (let i = 0; i < n; i++) { if (o.veh === 'bus') K3G.box(g, 0.32, 0.36, 1.1, P.wall, -w / 2 + 0.4 + i * (w / n), 0.02, 1.4, {}); else K3G.truck(g, -w / 2 + 0.4 + i * (w / n), 1.4, -Math.PI / 2); }
  },
  hangar(g, o) {
    const P = K3.P, len = 3 + o.s * 0.8;
    K3G.pave(g, len + 3, 5.4, P.dark ? '#2c3632' : '#cfd4cd', 0, 1.2);
    K3G.box(g, len, 0.25, 2.4, ks3dAged(P.wall2, o), 0, 0, -0.8);
    K3G.arch(g, len, 1.2, ks3dAged(P.roof, o), 0, 0.25, -0.8);
    K3G.box(g, len * 0.6, 0.1, 0.02, o.acc, 0, 0.9, 0.45, { cast: false });
    K3G.plane(g, 0.2, 2.3, 1 + o.s * 0.15, 0.2);
    K3G.box(g, 0.05, 1.2, 0.05, P.roofDark, len / 2 + 1.0, 0, 0.6); K3G.box(g, 0.4, 0.25, 0.4, P.glass, len / 2 + 1.0, 1.2, 0.6);
  },
  port(g, o) {
    const P = K3.P, w = 5 + o.s;
    K3G.box(g, w, 0.2, 2.2, P.dark ? '#5d6762' : '#c5cbc5', 0, -0.1, -1.0);
    const cc = ['#9c6a3f', '#3f6b8a', '#6f8a5a', '#b48a2c', '#7d7568', '#8a5a6a'];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 1 + ((i + j) % 3); k++) K3G.box(g, 0.6, 0.24, 0.24, cc[(i * 3 + j + k) % cc.length], -w / 2 + 0.6 + i * 0.68, 0.1 + k * 0.24, -1.6 + j * 0.3);
    for (let i = 0; i < 2; i++) { const x = -0.6 + i * 1.8; K3G.box(g, 0.08, 1.6, 0.08, P.brass, x - 0.3, 0.1, -0.15); K3G.box(g, 0.08, 1.6, 0.08, P.brass, x + 0.3, 0.1, -0.15); K3G.box(g, 0.08, 0.1, 1.8, P.brass, x, 1.7, 0.3); K3G.box(g, 0.7, 0.1, 0.1, P.brass, x, 1.6, -0.15); }
    K3G.winBox(g, 1.0, 0.6, 0.7, ks3dAged(P.wall, o), 2, 0.4, 'win', w / 2 - 0.7, 0.1, -1.6);
    K3G.box(g, 0.7, 0.12, 0.02, o.acc, w / 2 - 0.7, 0.55, -1.24, { cast: false });
    if (o.veh !== 'none') K3G.ship(g, 0, 0.9, 0.7 + o.s * 0.15, 0, true);
  },
  rail(g, o) {
    const P = K3.P, len = 5 + o.s;
    for (let i = 0; i < 3; i++) K3G.box(g, len, 0.02, 0.18, P.roofDark, 0, 0, -0.7 + i * 0.7, { cast: false });
    K3G.box(g, len * 0.7, 0.14, 0.35, P.roof, 0, 0, -0.35);
    K3G.box(g, len * 0.7, 0.04, 0.4, ks3dAged(P.roof, o), 0, 0.42, -0.35);
    for (let i = 0; i < 5; i++) K3G.box(g, 0.03, 0.3, 0.03, P.roofDark, -len * 0.3 + i * len * 0.15, 0.14, -0.35);
    K3G.winBox(g, 2.0, 0.7, 0.9, ks3dAged(P.wall, o), 2, 0.4, 'win', 0, 0, -1.4);
    K3G.box(g, 1.2, 0.14, 0.02, o.acc, 0, 0.5, -0.94, { cast: false });
    K3G.train(g, -0.4, 0.0, clamp(Math.round(2 + o.s), 2, 5));
    if (!o.mini) K3G.train(g, 0.9, 0.7, 2);
  },
  yard(g, o) {
    const P = K3.P;
    K3G.pave(g, 4.6, 3.2, P.dark ? '#3b3a33' : '#ddd6c6', 0, 0.2);
    K3G.winBox(g, 1.6, 0.66, 0.8, ks3dAged(P.wall, o), 2, 0.4, 'band', -1.3, 0, -0.9);
    K3G.box(g, 1.2, 0.12, 0.02, o.acc, -1.3, 0.5, -0.49, { cast: false });
    for (let i = 0; i < 3; i++) K3G.box(g, 1.0, 0.08, 0.3, i === 1 ? P.trunk : P.roofDark, 1.0, 0.0 + i * 0.08, -0.9);
    K3G.mesh(g, new K3.T.ConeGeometry(0.5, 0.45, 12), ks3dMat(P.sand), 1.4, 0.22, 0.6, { cast: true });
    K3G.box(g, 0.5, 0.28, 0.34, P.brass, -0.5, 0, 0.8); K3G.box(g, 0.22, 0.2, 0.26, P.brass, -0.42, 0.28, 0.8); K3G.box(g, 0.7, 0.06, 0.08, P.brass, -0.05, 0.5, 0.8, { rz: -0.4 });
  },
  stadium(g, o) {
    const P = K3.P, r = 2.2 + o.s * 0.4;
    const pts = [new K3.T.Vector2(r * 0.72, 0), new K3.T.Vector2(r, 0), new K3.T.Vector2(r * 1.02, 0.9), new K3.T.Vector2(r * 0.95, 0.95), new K3.T.Vector2(r * 0.72, 0.12)];
    const geo = new K3.T.LatheGeometry(pts, 32); geo.scale(1, 1, 0.72);
    K3G.mesh(g, geo, ks3dMat(ks3dAged(P.wall, o), { side: true }), 0, 0, 0);
    K3G.mesh(g, new K3.T.CircleGeometry(r * 0.72, 32), ks3dMat(P.field), 0, 0.03, 0, { rx: -Math.PI / 2, cast: false }).scale.set(1, 0.72, 1);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; K3G.box(g, 0.06, 1.8, 0.06, P.roofDark, Math.cos(a) * r * 1.08, 0, Math.sin(a) * r * 0.8); }
    K3G.box(g, r * 0.6, 0.16, 0.04, o.acc, 0, 0.7, r * 0.73, { cast: false });
  },
  golf(g, o) {
    const P = K3.P;
    K3G.mesh(g, new K3.T.CircleGeometry(3.2, 32), ks3dMat(P.field), 0, 0.03, 0, { rx: -Math.PI / 2, cast: false }).scale.set(1.25, 0.8, 1);
    for (let i = 0; i < 3; i++) { K3G.mesh(g, new K3.T.CircleGeometry(0.35, 16), ks3dMat(P.sand), -2 + i * 1.8, 0.04, -0.6 + (i % 2) * 1.3, { rx: -Math.PI / 2, cast: false }); K3G.box(g, 0.02, 0.45, 0.02, P.roofDark, -1.5 + i * 1.8, 0, -0.2 + (i % 2) * 1.0, { cast: false }); K3G.box(g, 0.14, 0.09, 0.01, o.acc, -1.43 + i * 1.8, 0.36, -0.2 + (i % 2) * 1.0, { cast: false }); }
    K3G.box(g, 1.4, 0.45, 0.8, ks3dAged(P.wall, o), 2.6, 0, 1.6); K3G.gable(g, 1.5, 0.9, 0.3, ks3dAged(P.roof, o), 2.6, 0.45, 1.6);
    for (let i = 0; i < 8; i++) K3G.tree(g, -3.6 + i * 1.0, -2.3 + (i % 2) * 0.3, 1.1);
  },
  leisure(g, o) {
    const P = K3.P, w = 2.6 + o.s * 0.6, d = 1.8;
    K3G.box(g, w, 0.8, d, ks3dAged(P.wall, o));
    K3G.box(g, w * 0.9, 0.28, 0.04, o.acc, 0, 0.45, d / 2 + 0.02, { cast: false });
    K3G.box(g, w + 0.05, 0.05, d + 0.05, ks3dAged(P.roof, o), 0, 0.8, 0);
    if (!o.mini) K3G.lot(g, w + 0.4, 1.3, 0, d / 2 + 0.75);
  },
  themepark(g, o) {
    const P = K3.P;
    K3G.pave(g, 6, 4.6, P.dark ? '#2f3b37' : '#e6e4da');
    const wh = new K3.T.Group(); wh.position.set(-1.4, 1.45, -0.6);
    K3G.mesh(wh, new K3.T.TorusGeometry(1.2, 0.04, 8, 40), ks3dMat(P.wall), 0, 0, 0, { cast: true });
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; K3G.box(wh, 0.03, 1.2, 0.03, P.wall2, Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0, { rz: a + Math.PI / 2 }); K3G.box(wh, 0.16, 0.16, 0.16, i % 2 ? o.acc : P.brass, Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0); }
    wh.userData.anim = 'wheel'; g.add(wh);
    K3G.box(g, 0.06, 1.45, 0.06, P.roofDark, -1.4, 0, -0.45); K3G.box(g, 0.06, 1.45, 0.06, P.roofDark, -1.4, 0, -0.75);
    K3G.cyl(g, 0.35, 0.42, 1.6, ks3dAged(P.wall, o), 1.4, 0, -0.5); K3G.mesh(g, new K3.T.ConeGeometry(0.45, 0.8, 16), ks3dMat(o.acc), 1.4, 2.0, -0.5);
    for (let i = 0; i < 3; i++) { K3G.box(g, 0.8, 0.4, 0.6, ks3dAged(P.wall2, o), -1.6 + i * 1.6, 0, 1.4); K3G.gable(g, 0.9, 0.7, 0.24, i % 2 ? P.brass : o.acc, -1.6 + i * 1.6, 0.4, 1.4); }
  },
  ski(g, o) {
    const P = K3.P;
    K3G.mesh(g, new K3.T.ConeGeometry(2.6, 2.4, 20), ks3dMat(P.field), 0, 1.2, -0.8, { cast: true });
    K3G.mesh(g, new K3.T.ConeGeometry(1.2, 1.1, 20), ks3dMat('#f6f7f4'), 0, 1.86, -0.8);
    for (let i = 0; i < 6; i++) K3G.box(g, 0.04, 0.4, 0.04, P.roofDark, 0.3 + i * 0.32, i * 0.36, 1.2 - i * 0.36, { cast: false });
    K3G.box(g, 1.2, 0.45, 0.7, ks3dAged(P.wall, o), -1.5, 0, 1.6); K3G.gable(g, 1.3, 0.8, 0.4, ks3dAged(P.dark ? '#5c4f45' : '#8b7262', o), -1.5, 0.45, 1.6);
    K3G.box(g, 0.6, 0.12, 0.02, o.acc, -1.5, 0.3, 1.96, { cast: false });
  },
  apartment(g, o) {
    const P = K3.P, fl = clamp(Math.round(3 + o.s * 2.5), 3, 15), w = 2.4 + o.s * 0.6, d = 1.0, h = fl * 0.3;
    K3G.winBox(g, w, h, d, ks3dAged(P.wall, o), fl, 0.4, 'balc');
    K3G.box(g, w + 0.05, 0.06, d + 0.05, ks3dAged(P.roof, o), 0, h, 0);
    K3G.box(g, 0.5, 0.12, 0.03, o.acc, -w / 2 + 0.4, 0.25, d / 2 + 0.02, { cast: false });
    if (!o.mini) { K3G.tree(g, w / 2 + 0.4, 0.4); K3G.lot(g, w, 1.0, 0, d / 2 + 0.65); }
  },
  mall(g, o) {
    const P = K3.P, w = 4.4 + o.s * 1.2, d = 2.6 + o.s * 0.4;
    K3G.box(g, w, 1.0, d, ks3dAged(P.wall, o));
    K3G.winBox(g, 1.4, 0.8, 0.05, P.wall, 1, 0.5, 'shop', 0, 0, d / 2 + 0.03, { cast: false });
    K3G.box(g, w * 0.8, 0.22, 0.04, o.acc, 0, 0.8, d / 2 + 0.03, { cast: false });
    K3G.box(g, w + 0.05, 0.06, d + 0.05, ks3dAged(P.roof, o), 0, 1.0, 0);
    if (!o.mini) K3G.lot(g, w + 0.6, 2.0, 0, d / 2 + 1.1);
  },
  parking(g, o) {
    const P = K3.P, fl = clamp(Math.round(2 + o.s), 2, 6), w = 2.6 + o.s * 0.5, d = 1.8;
    for (let f = 0; f <= fl; f++) { K3G.box(g, w, 0.06, d, ks3dAged(P.wall2, o), 0, f * 0.32, 0); if (f < fl) for (let i = 0; i < 4; i++) K3G.car(g, -w / 2 + 0.4 + i * 0.6, -0.4 + (i % 2) * 0.8, Math.PI / 2); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) K3G.box(g, 0.08, fl * 0.32, 0.08, P.roof, -w / 2 + 0.1 + i * (w - 0.2) / 3, 0, -d / 2 + 0.1 + j * (d - 0.2));
    K3G.box(g, 0.6, 0.6, 0.05, o.acc, w / 2 - 0.4, 0.3, d / 2 + 0.03, { cast: false });
  },
  telecom(g, o) {
    const P = K3.P, H = 2.4 + o.s * 0.6;
    for (let i = 0; i < 4; i++) K3G.box(g, 0.035, H, 0.035, P.roofDark, (i % 2 ? 0.18 : -0.18), 0, (i < 2 ? 0.18 : -0.18), { cast: false });
    for (let k = 1; k < 6; k++) K3G.box(g, 0.4, 0.025, 0.4, P.roofDark, 0, k * H / 6, 0, { cast: false });
    K3G.box(g, 0.14, 0.4, 0.06, P.wall, 0.25, H - 0.5, 0); K3G.box(g, 0.14, 0.4, 0.06, P.wall, -0.25, H - 0.5, 0);
    K3G.box(g, 1.2, 0.5, 0.8, ks3dAged(P.wall2, o), 1.2, 0, 0); K3G.box(g, 0.8, 0.1, 0.02, o.acc, 1.2, 0.35, 0.41, { cast: false });
    K3G.mesh(g, new K3.T.SphereGeometry(0.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), ks3dMat(P.wall, { side: true }), -1.2, 0.5, 0.5, { rx: -0.9 });
  },
  studio(g, o) {
    const P = K3.P, w = 2.8 + o.s * 0.6;
    K3G.winBox(g, w, 1.0, 1.8, ks3dAged(P.wall, o), 3, 0.42, 'band');
    K3G.box(g, w * 0.6, 0.2, 0.04, o.acc, 0, 0.78, 0.92, { cast: false });
    K3G.box(g, 0.04, 1.6, 0.04, P.roofDark, w / 2 - 0.3, 1.0, -0.4, { cast: false });
    K3G.mesh(g, new K3.T.SphereGeometry(0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.2), ks3dMat(P.wall, { side: true }), -w / 2 + 0.5, 1.15, -0.3, { rx: -0.9 });
  },
  launchpad(g, o) {
    const P = K3.P;
    K3G.pave(g, 4.6, 3.4, P.dark ? '#3a3a35' : '#d9d6cc');
    for (let i = 0; i < 4; i++) K3G.box(g, 0.05, 3.2, 0.05, P.brass, (i % 2 ? 0.25 : -0.25) - 0.9, 0, (i < 2 ? 0.25 : -0.25), { cast: true });
    for (let k = 1; k < 8; k++) K3G.box(g, 0.55, 0.03, 0.55, P.brass, -0.9, k * 0.4, 0, { cast: false });
    K3G.cyl(g, 0.17, 0.17, 2.6, P.wall, -0.35, 0.2, 0); K3G.mesh(g, new K3.T.ConeGeometry(0.17, 0.45, 16), ks3dMat(P.wall), -0.35, 3.02, 0); K3G.cyl(g, 0.175, 0.175, 0.2, o.acc, -0.35, 1.6, 0);
    K3G.box(g, 1.2, 2.2, 1.0, ks3dAged(P.wall2, o), 1.4, 0, -0.4); K3G.box(g, 0.8, 0.14, 0.02, o.acc, 1.4, 1.9, 0.11, { cast: false });
  },
  tankfarm(g, o) {
    const P = K3.P, n = clamp(Math.round(4 + o.s * 2), 4, 10);
    K3G.pave(g, 5.4, 3.6, P.dark ? '#33403b' : '#dde1da');
    for (let i = 0; i < n; i++) K3G.cyl(g, 0.5, 0.5, 0.6, ks3dAged(P.wall, o), -2 + (i % 4) * 1.3, 0, -1 + Math.floor(i / 4) * 1.3, { seg: 24 });
    K3G.box(g, 0.8, 0.4, 0.6, ks3dAged(P.wall2, o), 2.2, 0, 1.2); K3G.box(g, 0.5, 0.1, 0.02, o.acc, 2.2, 0.3, 1.51, { cast: false });
  },
  storage(g, o) {
    const P = K3.P;
    for (let i = 0; i < 3; i++) K3G.box(g, 1.2, 0.5, 2.4, ks3dAged(P.wall2, o), -1.4 + i * 1.4, 0, 0);
    K3G.box(g, 0.8, 0.12, 0.02, o.acc, -1.4, 0.35, 1.21, { cast: false });
  },
  dorm(g, o) { K3A.apartment(g, Object.assign({}, o, { s: o.s * 0.8 })); },
  land(g, o) {
    const P = K3.P, w = 2.4 * o.s, d = 1.8 * o.s;
    K3G.pave(g, w, d, P.dark ? '#3b3a33' : '#e3dccb');
    const n = Math.round((w + d) * 2 / 0.4);
    for (let i = 0; i < n; i++) { const t = i / n * 2 * (w + d); let x, z; if (t < w) { x = -w / 2 + t; z = -d / 2; } else if (t < w + d) { x = w / 2; z = -d / 2 + t - w; } else if (t < 2 * w + d) { x = w / 2 - (t - w - d); z = d / 2; } else { x = -w / 2; z = d / 2 - (t - 2 * w - d); } K3G.box(g, 0.03, 0.22, 0.03, P.roofDark, x, 0, z, { cast: false }); }
    K3G.box(g, 0.03, 0.45, 0.03, P.roofDark, -w / 2 + 0.4, 0, d / 2 - 0.2); K3G.box(g, 0.5, 0.3, 0.03, P.wall, -w / 2 + 0.4, 0.38, d / 2 - 0.2);
    K3G.box(g, 0.4, 0.06, 0.035, o.acc, -w / 2 + 0.4, 0.5, d / 2 - 0.19, { cast: false });
  },
};
/* 型の名前のぶれ（同じ形で描くもの） */
const K3_ALIAS = { store2: 'store' };
/* 道を走る車の多さ（施設の型ごと。忙しさを掛ける） */
const KS_3D_TRAFFIC = { factory: 1.1, plant: 0.9, warehouse: 1.6, depot: 1.3, port: 1.2, yard: 0.8, store: 0.5, restaurant: 0.3, mall: 0.9, hotel: 0.4, ryokan: 0.3, hospital: 0.5, datacenter: 0.2, office: 0.3, hq: 0.4, tower: 0.5, farm: 0.4, quarry: 0.7, leisure: 0.4, themepark: 0.8, stadium: 0.6 };
/* 0〜1 の決まった乱れ（同じ場所では同じ値） */
function ks3dHash(a, b) { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); }
/* 季節と天気（全国の盤は本社の都道府県、拠点はその都道府県で）。m は「いま」の月 */
function ks3dEnv(pref, m, wxOver) {
  const mo = calMonth(m);
  const P = KS_PREFS[pref];
  const snowy = !!P && (P.risk.sn || 0) >= 2;
  const tint = mo === 3 || mo === 4 ? 'sakura' : mo === 10 || mo === 11 ? 'koyo' : mo === 12 || mo <= 2 ? (snowy ? 'snow' : 'bare') : mo >= 6 && mo <= 8 ? 'summer' : '';
  const dis = G && G.loc && G.loc.dis ? G.loc.dis.find(x => x.pref === +pref && x.m >= m - 1 && x.m <= m) : null; // 締めたばかりの月の災害
  let wx = dis ? ({ sn: 'snow', ty: 'storm', fl: 'rain', eq: 'quake' }[dis.k] || null) : tint === 'snow' ? 'flurry' : null;
  if (wxOver !== undefined) wx = wxOver || (tint === 'snow' ? 'flurry' : null);
  return { mo, tint, snowy, wx, dis: wxOver !== undefined ? null : dis };
}
function ks3dTreeHex(x, z) {
  const P = K3.P, t = K3.env ? K3.env.tint : '', h = ks3dHash(x, z);
  if (t === 'sakura') return h < 0.55 ? (P.dark ? '#c48b9c' : '#f3c3cf') : P.tree;
  if (t === 'koyo') return h < 0.35 ? (P.dark ? '#b5643c' : '#e38f58') : h < 0.65 ? (P.dark ? '#b38c3e' : '#e8c165') : P.tree;
  if (t === 'snow' || (K3.env && K3.env.wx === 'snow')) return P.dark ? '#c6d0d4' : '#f2f5f6';
  if (t === 'bare') return ks3dMix(P.tree, P.dark ? '#5a5548' : '#a8a28a', 0.5);
  if (t === 'summer') return ks3dMix(P.tree, P.dark ? '#3f7a4a' : '#86b97f', 0.35);
  return P.tree;
}
function ks3dGroundHex() {
  const P = K3.P, e = K3.env || {};
  return e.tint === 'snow' || e.wx === 'snow' ? ks3dMix(P.ground, P.dark ? '#cfd8dc' : '#ffffff', P.dark ? 0.32 : 0.72) : P.ground;
}
/* 煙突の煙（ふわっとした玉を上へ流す。多さと濃さは稼働率） */
function ks3dPuffTex() {
  if (K3.tex.has('puff')) return K3.tex.get('puff');
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new K3.T.CanvasTexture(c);
  t.colorSpace = K3.T.SRGBColorSpace;
  K3.tex.set('puff', t);
  return t;
}
function ks3dSmoke(parent, x, y, z, act) {
  if (!(act > 0.08)) return null;
  const T = K3.T, n = Math.round(3 + 6 * Math.min(1.2, act));
  const g = new T.Group();
  g.position.set(x, y, z);
  const col = K3.night ? '#8d95a4' : K3.P.dark ? '#b4bbb8' : '#eef0ee';
  for (let i = 0; i < n; i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: ks3dPuffTex(), color: col, transparent: true, depthWrite: false, opacity: 0 })); sp.userData.ph = i / n; g.add(sp); }
  Object.assign(g.userData, { anim: 'smoke', act, spd: 0.11 + 0.09 * Math.min(1.2, act) });
  parent.add(g);
  ks3dSmokeStep(g, 0.37);
  return g;
}
function ks3dSmokeStep(g, t) {
  const a = g.userData.act, wind = K3.env && K3.env.wx === 'storm' ? 2.4 : 1;
  for (const sp of g.children) {
    const p = (t * g.userData.spd + sp.userData.ph) % 1;
    sp.position.set(p * 0.9 * wind, p * 2.0, p * 0.3);
    const sc = 0.22 + p * 0.95;
    sp.scale.set(sc, sc, sc);
    sp.material.opacity = Math.sin(Math.PI * p) * (0.3 + 0.35 * Math.min(1, a));
  }
}
/* 道を走る車（乗用車） */
function ks3dCarG(R) { const g = new K3.T.Group(); K3G.car(g, 0, 0, 0); R.add(g); return g; }
function ks3dDriveStep(o, t) {
  const u = o.userData, p = (t * u.spd + u.ph) % 1;
  o.position.set(u.x, 0, u.z0 + (u.z1 - u.z0) * p);
}
/* 災害のあとの雨・雪（雪は点の粒、雨は短い線を降らせる） */
function ks3dWeather(R, kind, W, D) {
  const T = K3.T;
  const snow = kind === 'snow' || kind === 'flurry';
  const n = kind === 'flurry' ? 260 : kind === 'snow' ? 700 : 760, H = 9;
  const per = snow ? 1 : 2;
  const pos = new Float32Array(n * 3 * per), base = new Float32Array(n * 2), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { base[i * 2] = (ks3dHash(i, 1) - 0.5) * (W + 7); base[i * 2 + 1] = (ks3dHash(i, 2) - 0.5) * (D + 7); ph[i] = ks3dHash(i, 3); }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const col = snow ? '#ffffff' : (K3.P.dark ? '#a7bdd2' : '#5f7891');
  const obj = snow
    ? new T.Points(geo, new T.PointsMaterial({ color: col, size: 0.11, transparent: true, opacity: 0.92, depthWrite: false, sizeAttenuation: true }))
    : new T.LineSegments(geo, new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.55, depthWrite: false }));
  obj.frustumCulled = false;
  obj.userData = { anim: 'wx', kind, ph, base, H, per, spd: snow ? (kind === 'snow' ? 0.12 : 0.07) : 0.85, wind: kind === 'storm' ? 1.8 : kind === 'rain' ? 0.3 : 0.25 };
  R.add(obj);
  ks3dWxStep(obj, 0.5);
  return obj;
}
function ks3dWxStep(o, t) {
  const u = o.userData, a = o.geometry.attributes.position, arr = a.array, n = u.ph.length, sway = u.per === 1;
  const len = 0.42, dx = u.wind * 0.12;
  for (let i = 0; i < n; i++) {
    const p = (u.ph[i] + t * u.spd) % 1;
    const y = u.H * (1 - p), x = u.base[i * 2] + p * u.wind * 3 + (sway ? Math.sin(t * 1.3 + i) * 0.15 : 0), z = u.base[i * 2 + 1];
    if (u.per === 1) { arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z; }
    else { const k = i * 6; arr[k] = x; arr[k + 1] = y; arr[k + 2] = z; arr[k + 3] = x - dx; arr[k + 4] = y + len; arr[k + 5] = z; }
  }
  a.needsUpdate = true;
}
/* 昼と夜・天気の明るさ */
function ks3dApplyLight() {
  const n = K3.night, wx = K3.env && K3.env.wx, wet = wx === 'rain' || wx === 'storm' || wx === 'snow';
  K3.hemi.color.set(n ? '#7e93c4' : '#ffffff');
  K3.hemi.groundColor.set(n ? '#1a2030' : '#8a9a92');
  K3.hemi.intensity = n ? 0.42 : wet ? 1.3 : 1.7;
  K3.sun.color.set(n ? '#a9b8ff' : '#fff6e8');
  K3.sun.intensity = n ? 0.5 : wet ? 1.0 : 2.4;
}

/* 1つの施設の模型（ksFacilities の f から） */
function ks3dFacModel(f, mini) {
  const T = K3.T, P = K3.P;
  const g = new T.Group();
  const act = f.act ?? 0.7;
  const o = { s: f.scale || 1, cond: f.cond, over: f.since > f.life && f.kind !== 'land', acc: f.mine === false ? P.subAcc : P.accent, mini, veh: f.veh, act, tops: [] };
  // 夜の窓の明かり・駐車場の車は、忙しさで（建物を組み立てるあいだだけ使う）
  K3.curLit = act < 0.35 ? 1 : act < 0.8 ? 2 : 3;
  K3.curFill = clamp(0.12 + 0.72 * act, 0.08, 1);
  const fn = K3A[f.kind] || K3A[K3_ALIAS[f.kind]] || K3A.office;
  const building = f.stage === 'cip' || (f.work && f.work.kind === 'rebuild');
  if (building) {
    // 完成したときの大きさを測ってから、鉄骨と足場の姿にする
    const tmp = new T.Group(); fn(tmp, Object.assign({}, o, { mini: true }));
    const bb = new T.Box3().setFromObject(tmp);
    ks3dDispose(tmp);
    const sz = bb.getSize(new T.Vector3());
    K3G.pave(g, sz.x + 0.6, sz.z + 0.6, P.dark ? '#3b3a33' : '#e0d9c8');
    K3G.construction(g, Math.max(0.8, sz.x * 0.8), Math.max(0.8, sz.z * 0.8), Math.max(0.5, sz.y));
  } else {
    fn(g, o);
    const bb = new T.Box3().setFromObject(g);
    const sz = bb.getSize(new T.Vector3());
    if (f.work && f.work.kind === 'renov') { const h = Math.min(sz.y, 4); K3G.sheets(g, Math.min(sz.x, 6) * 0.7, Math.min(sz.z, 5) * 0.6, h); }
    if (o.over && !mini) K3G.flag(g, bb.max.x * 0.6, Math.min(sz.y, 5), bb.max.z * 0.3);
    if (!mini && f.stage === 'ok' && !(f.work && f.work.kind === 'renov')) g.userData.tops = o.tops;
  }
  g.userData.fid = f.id;
  g.userData.act = act;
  K3.curLit = 0; K3.curFill = null;
  return g;
}

/* ---------- 盤（全国）と拠点 ---------- */
function ks3dClear() {
  if (K3.root) { ks3dDispose(K3.root); K3.scene.remove(K3.root); }
  K3.root = new K3.T.Group();
  K3.scene.add(K3.root);
  K3.picks = []; K3.anims = []; K3.ring = null; K3.items = [];
  for (const L of K3.labels) L.el.remove();
  K3.labels = [];
}
function ks3dDispose(obj) {
  obj.traverse(o => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if ((o.isSprite || o.isPoints || o.isLineSegments) && o.material) o.material.dispose(); });
}
/* 同じ材質の部品を1つにまとめる（描く回数を減らす）。動く部品（風車など）はそのまま */
function ks3dBake(g) {
  const T = K3.T;
  g.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(g.matrixWorld).invert();
  const by = new Map(), keep = [];
  g.traverse(o => {
    if (!o.isMesh) return;
    let p = o, anim = false;
    while (p && p !== g) { if (p.userData.anim) { anim = true; break; } p = p.parent; }
    if (anim) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const k = o.material.uuid + (o.castShadow ? 'c' : 'n');
    if (!by.has(k)) by.set(k, { mat: o.material, cast: o.castShadow, geos: [] });
    by.get(k).geos.push(geo);
    keep.push(o);
  });
  for (const o of keep) { o.parent.remove(o); o.geometry.dispose(); }
  for (const { mat, cast, geos } of by.values()) {
    const merged = T.mergeGeometries(geos, false);
    for (const x of geos) x.dispose();
    if (!merged) continue;
    const m = new T.Mesh(merged, mat);
    m.castShadow = cast; m.receiveShadow = true;
    g.add(m);
  }
  return g;
}
function ks3dAddLabel(html, pos, o = {}) {
  const el = document.createElement('div');
  el.className = `k3d-lab${o.cls ? ' ' + o.cls : ''}`;
  el.innerHTML = html;
  K3.lab.appendChild(el);
  K3.labels.push({ el, pos, pri: o.pri || 0, fid: o.fid || null, pref: o.pref || null, w: 0, h: 0 });
}
function ks3dTilePos(P) { return { x: (P.x - 6.2) * 1.14, z: (P.y - 5.4) * 1.14 }; }
/* 全国の盤 */
function ks3dBuildJapan(facs) {
  const T = K3.T, P = K3.P;
  ks3dClear();
  const R = K3.root;
  K3G.box(R, 90, 0.2, 90, P.sea, 0, -0.32, 0, { cast: false });
  const by = {};
  for (const f of facs) if (f.cc === 'jp' && KS_PREFS[f.pref]) (by[f.pref] = by[f.pref] || []).push(f);
  const sel = UI.k3d && UI.k3d.pref;
  for (const p of Object.keys(KS_PREFS).map(Number)) {
    const Pf = KS_PREFS[p], at = ks3dTilePos(Pf), list = by[p] || [];
    const on = list.length > 0, isSel = sel === p;
    const h = isSel ? 0.42 : on ? 0.3 : 0.16;
    const top = isSel ? P.tileSel : on ? P.tileOn : P.tile;
    // 角を丸めた台に、上の面の色の板をのせる
    const tile = new T.Mesh(new T.RoundedBoxGeometry(1.0, h, 1.0, 2, 0.07), ks3dMat(isSel ? ks3dMix(P.tileSel, '#000000', 0.25) : P.tileSide));
    tile.position.set(at.x, h / 2 - 0.22, at.z);
    tile.castShadow = true; tile.receiveShadow = true;
    tile.userData.pref = p;
    R.add(tile);
    K3.picks.push(tile);
    // 夜は、拠点のある都道府県の板をほのかに光らせる
    const plate = new T.Mesh(new T.BoxGeometry(0.9, 0.02, 0.9), ks3dMat(top, K3.night && (on || isSel) ? { em: isSel ? '#1f6b52' : '#6b5420' } : {}));
    plate.position.set(at.x, h - 0.22 + 0.002, at.z);
    plate.receiveShadow = true;
    plate.userData.pref = p;
    R.add(plate);
    K3.picks.push(plate);
    // 名前（拠点のないところは小さく薄く）
    const nmCol = isSel ? '#ffffff' : K3.night ? (on ? '#f6efd8' : '#9fb0c8') : on ? P.nameOn : P.name;
    const nm = new T.Mesh(new T.PlaneGeometry(0.92, 0.46), ks3dNameMat(Pf.s, nmCol, on ? 40 : 34));
    nm.rotation.x = -Math.PI / 2;
    nm.position.set(at.x, h - 0.22 + 0.016, at.z + (on ? 0.27 : 0));
    nm.renderOrder = 2;
    R.add(nm);
    if (!on) continue;
    // 小さな模型（大事な順に4つまで）
    const pick = list.slice().sort((a, b) => (b.hq ? 1 : 0) - (a.hq ? 1 : 0) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || b.value - a.value).slice(0, 4);
    const slots = pick.length === 1 ? [[0, -0.1]] : pick.length === 2 ? [[-0.22, -0.1], [0.22, -0.1]] : [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.05], [0.22, 0.05]];
    pick.forEach((f, i) => {
      const m = ks3dFacModel(f, true);
      const bb = new T.Box3().setFromObject(m), sz = bb.getSize(new T.Vector3());
      const k = Math.min(0.44 / Math.max(sz.x, sz.z, 0.1), 0.78 / Math.max(sz.y, 0.1)) * (pick.length === 1 ? 1.35 : 1);
      m.scale.setScalar(k);
      m.position.set(at.x + slots[i][0], h - 0.22, at.z + slots[i][1]);
      R.add(m);
      ks3dBake(m);
      m.traverse(x => { if (x.isMesh) { x.userData.pref = p; K3.picks.push(x); } });
    });
    const kinds = {};
    for (const f of list) { const n = f.hq ? '本社' : f.kind === 'land' ? '土地' : KS_FAC_KINDS[f.kind].n.split('・')[0]; kinds[n] = (kinds[n] || 0) + (f.k || 1); }
    const txt = Object.entries(kinds).sort((a, b) => (b[0] === '本社') - (a[0] === '本社') || b[1] - a[1]).slice(0, 3).map(([n, c]) => c > 1 ? `${n}${fmtNum(c, 0)}` : n).join('・');
    const warn = list.some(f => f.mine !== false && (f.since > f.life && f.kind !== 'land'));
    const busy = list.some(f => f.stage === 'cip' || f.work);
    ks3dAddLabel(`<b>${esc(Pf.s)}</b><span>${esc(txt)}</span>${busy ? '<i class="k3d-dot work" title="工事中"></i>' : warn ? '<i class="k3d-dot warn" title="耐用年数を過ぎた建物"></i>' : ''}`, new T.Vector3(at.x, h - 0.22 + 0.75, at.z - 0.1), { pri: (isSel ? 100 : 0) + list.length + (list.some(f => f.hq) ? 50 : 0), pref: p, cls: isSel ? 'sel' : '' });
  }
  K3.bounds = { cx: 0, cz: 0.2, r: 9 };
  ks3dLightFit(13);
}
/* 拠点（1つの都道府県の施設を区画に並べる） */
function ks3dBuildSite(p, facs) {
  const T = K3.T, P = K3.P;
  ks3dClear();
  const R = K3.root;
  const list = facs.filter(f => f.cc === 'jp' && f.pref === p).sort((a, b) => (b.hq ? 1 : 0) - (a.hq ? 1 : 0) || (b.mine ? 1 : 0) - (a.mine ? 1 : 0) || b.value - a.value);
  // 店がとても多いときは、24店まで模型にして、残りは数だけ
  const stores = list.filter(f => f.store);
  const shown = list.filter(f => !f.store).concat(stores.slice(0, 24));
  const hidden = stores.length - Math.min(24, stores.length);
  const wet = new Set(['port', 'fishery']);
  const items = shown.map(f => { const m = ks3dFacModel(f, false); const bb = new T.Box3().setFromObject(m); const sz = bb.getSize(new T.Vector3()); const c = bb.getCenter(new T.Vector3()); return { f, m, w: sz.x + 1.1, d: sz.z + 1.1, h: sz.y, cx: c.x, cz: c.z }; });
  const dry = items.filter(x => !wet.has(x.f.kind)), sea = items.filter(x => wet.has(x.f.kind));
  // 区画に並べる（棚に詰めるように、行の幅の上限まで）
  const area = sum(items, x => x.w * x.d);
  const maxW = Math.max(9, Math.sqrt(area) * 1.5);
  const roadW = 0.9;
  let x = 0, z = 0, rowD = 0, W = 0;
  const rows = [];
  let row = [];
  const place = (arr) => {
    for (const it of arr) {
      if (x > 0 && x + it.w > maxW) { rows.push({ items: row, z, d: rowD }); z += rowD + roadW; x = 0; rowD = 0; row = []; }
      it.x = x + it.w / 2; it.z = z; x += it.w + 0.2; rowD = Math.max(rowD, it.d); W = Math.max(W, x); row.push(it);
    }
  };
  place(dry);
  if (sea.length) { if (row.length) { rows.push({ items: row, z, d: rowD }); z += rowD + roadW; x = 0; rowD = 0; row = []; } place(sea); }
  if (row.length) rows.push({ items: row, z, d: rowD });
  const D = z + rowD;
  const ox = -W / 2, oz = -D / 2;
  // 地面・道路・海
  K3G.box(R, W + 5, 0.2, D + 5 + (sea.length ? 2.2 : 0), ks3dGroundHex(), 0, -0.2, sea.length ? 1.1 : 0, { cast: false });
  for (const r of rows) {
    for (const it of r.items) {
      const cx = ox + it.x, cz = oz + r.z + r.d / 2;
      K3G.pave(R, it.w - 0.2, r.d, P.lot, cx, cz, -0.005);
      it.m.position.set(cx - it.cx, 0, cz - it.cz + (r.d - it.d) / 2 * 0);
      R.add(it.m);
    }
    if (r !== rows[rows.length - 1]) { K3G.pave(R, W + 3, roadW, P.road, 0, oz + r.z + r.d + roadW / 2, -0.004); for (let i = 0; i < (W + 3) / 0.6; i++) K3G.box(R, 0.28, 0.005, 0.04, P.line, -W / 2 - 1.5 + i * 0.6 + 0.15, 0.02, oz + r.z + r.d + roadW / 2, { cast: false }); }
  }
  K3G.pave(R, roadW, D + 3, P.road, ox - 1.2, 0, -0.004);
  if (sea.length) K3G.box(R, W + 5, 0.06, 3.2, P.water, 0, -0.08, -oz + 0.4 + 1.6, { cast: false });
  // 木
  for (let i = 0; i < Math.round((W + D) * 1.2); i++) { const t = i * 0.618 % 1, side = i % 4; const tx = side < 2 ? ox - 2.0 + (side ? W + 4 : 0) : ox - 1.6 + t * (W + 3.2); const tz = side < 2 ? oz - 1.6 + t * (D + 3.2) : (side === 2 ? oz - 2.0 : -oz + (sea.length ? 0 : 2.0)); if (side === 3 && sea.length) continue; K3G.tree(R, tx, tz, 0.9 + (i % 3) * 0.15); }
  // 模型をまとめて、選べるように
  for (const it of items) {
    ks3dBake(it.m);
    it.m.traverse(o => { if (o.isMesh) { o.userData.fid = it.f.id; K3.picks.push(o); } if (o.userData.anim) K3.anims.push(o); });
    const st = ksFacCondLabel(it.f);
    const top = new T.Vector3(it.m.position.x + it.cx, Math.min(it.h, 7) + 0.35, it.m.position.z + it.cz);
    const nm = it.f.hq ? (it.f.mine === false ? `${it.f.co}の本社` : '本社') : it.f.store ? it.f.n : it.f.kind === 'land' ? '自社の土地' : (it.f.mine === false ? it.f.co : '') + KS_FAC_KINDS[it.f.kind].n.split('・')[0];
    ks3dAddLabel(`<b>${esc(nm)}</b>${it.f.k > 1 ? `<span>${fmtNum(it.f.k, 0)}店</span>` : ''}${st[1] === 'bad' || st[1] === 'warn' ? `<em class="${st[1]}">${esc(st[0])}</em>` : ''}`, top, { pri: (it.f.id === (UI.k3d && UI.k3d.sel) ? 100 : 0) + (it.f.hq ? 30 : 0) + it.f.scale * 5, fid: it.f.id, cls: it.f.id === (UI.k3d && UI.k3d.sel) ? 'sel' : '' });
    it.top = top;
  }
  if (hidden > 0) ks3dAddLabel(`<span>ほか ${fmtNum(hidden, 0)}か所の店</span>`, new T.Vector3(ox + W - 1, 0.5, -oz + 0.6), { pri: 1 });
  // 数字と連動する動き：煙突の煙（稼働率）・左の道を走るトラックと車（忙しさ）・災害のあとの雨や雪
  for (const it of items) for (const [tx, ty, tz] of it.m.userData.tops || []) { const sm = ks3dSmoke(it.m, tx, ty, tz, it.m.userData.act); if (sm) K3.anims.push(sm); }
  const flow = sum(items, it => (KS_3D_TRAFFIC[it.f.kind] || 0) * (it.f.act ?? 0.7) * Math.min(3, it.f.k || 1) ** 0.5);
  const nV = clamp(Math.round(flow), items.length ? 1 : 0, 6);
  for (let i = 0; i < nV; i++) {
    const down = i % 2 === 0, car = i % 3 === 2;
    const v = car ? ks3dCarG(R) : K3G.truck(R, 0, 0, 0);
    v.rotation.y = down ? -Math.PI / 2 : Math.PI / 2;
    Object.assign(v.userData, { anim: 'drive', x: ox - 1.2 + (down ? -0.2 : 0.2), z0: down ? -D / 2 - 1.4 : D / 2 + 1.4, z1: down ? D / 2 + 1.4 : -D / 2 - 1.4, ph: i / nV, spd: 0.05 + (i % 3) * 0.012 });
    ks3dDriveStep(v, 0.4);
    K3.anims.push(v);
  }
  const env = K3.env || {};
  if (['rain', 'storm', 'snow', 'flurry'].includes(env.wx)) K3.anims.push(ks3dWeather(R, env.wx, W, D));
  K3.items = items;
  K3.bounds = { cx: 0, cz: sea.length ? 0.6 : 0, r: Math.max(5, Math.hypot(W, D) / 2 + 1.5) };
  ks3dLightFit(K3.bounds.r + 3);
  ks3dSelRing();
}
/* 選んだ施設の足もとの輪 */
function ks3dSelRing() {
  const T = K3.T;
  if (K3.ring) { K3.root.remove(K3.ring); K3.ring.geometry.dispose(); K3.ring = null; }
  const id = UI.k3d && UI.k3d.sel;
  const it = (K3.items || []).find(x => x.f.id === id);
  if (!it || K3.mode !== 'site') return;
  const r = Math.max(it.w, it.d) * 0.62;
  const m = new T.Mesh(new T.TorusGeometry(r * 0.92, 0.03, 6, 56), ks3dMat(K3.P.accent));
  m.rotation.x = Math.PI / 2;
  m.scale.set(it.w / Math.max(it.w, it.d), it.d / Math.max(it.w, it.d), 1);
  m.position.set(it.m.position.x + it.cx, 0.05, it.m.position.z + it.cz);
  m.userData.anim = 'pulse';
  K3.root.add(m);
  K3.ring = m;
  K3.anims.push(m);
  for (const L of K3.labels) L.el.classList.toggle('sel', L.fid === id);
}
/* 光と影の範囲 */
function ks3dLightFit(r) {
  const s = K3.sun;
  s.position.set(r * 0.55, r * 1.25, r * 0.75);
  s.target.position.set(0, 0, 0);
  const c = s.shadow.camera;
  c.left = -r; c.right = r; c.top = r; c.bottom = -r; c.near = 0.5; c.far = r * 4;
  c.updateProjectionMatrix();
}

/* ---------- 視点 ---------- */
/* 点の集まりが画面に収まる視点（向き az・見下ろす角 el を決めて、距離と注視点を合わせる） */
function ks3dFit(pts, az, el, margin = 0.86, aspect = 0) {
  const T = K3.T;
  const cam = aspect ? new T.PerspectiveCamera(aspect < 0.9 ? 48 : 38, aspect, 0.1, 400) : new T.PerspectiveCamera(K3.cam.fov, K3.cam.aspect, 0.1, 400);
  const dir = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const tgt = new T.Vector3();
  for (const p of pts) tgt.add(p);
  tgt.multiplyScalar(1 / pts.length); tgt.y = 0;
  let d = 20;
  const v = new T.Vector3();
  for (let it = 0; it < 10; it++) {
    cam.position.copy(tgt).addScaledVector(dir, d); cam.lookAt(tgt); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ext = Math.max((x1 - x0) / 2, (y1 - y0) / 2);
    const hh = d * Math.tan(cam.fov * Math.PI / 360), hw = hh * cam.aspect;
    const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    // 注視点を画面の中心へ（地面の上で動かす）
    right.y = 0; up.y = 0; up.normalize();
    tgt.add(right.multiplyScalar(cx * hw)).add(up.multiplyScalar(cy * hh / Math.max(0.35, Math.sin(el))));
    d = clamp(d * ext / margin, 2, 300);
  }
  return { pos: tgt.clone().addScaledVector(dir, d), tgt, d };
}
function ks3dView(mode, instant) {
  const T = K3.T, b = K3.bounds || { cx: 0, cz: 0, r: 8 };
  let fit;
  if (mode === 'jp') {
    const pts = [];
    for (const P of Object.values(KS_PREFS)) { const at = ks3dTilePos(P); for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) pts.push(new T.Vector3(at.x + dx, 0.2, at.z + dz)); }
    // 向きはいくつか試して、盤がいちばん大きく見えるもの
    const azs = (K3.aspect || 1.6) >= 1.15 ? [0, 0.1, -0.1, 0.2] : (K3.aspect || 1.6) >= 0.95 ? [-0.3, -0.4, -0.2, 0] : [-0.6, -0.7, -0.5, -0.8];
    for (const az of azs) { const f = ks3dFit(pts, az, 1.08, 0.92); if (!fit || f.d < fit.d) fit = f; }
  } else fit = ks3dFit(ks3dSitePts(), 0.62, 0.72, 0.84);
  const ctl = K3.ctl;
  ctl.minDistance = mode === 'jp' ? 4 : 2.5;
  ctl.maxDistance = Math.max(mode === 'jp' ? 40 : 20, fit.d * 2.2);
  K3.home = fit;
  if (instant) { K3.cam.position.copy(fit.pos); ctl.target.copy(fit.tgt); ctl.update(); K3.dirty = true; return; }
  K3.tween = { t0: performance.now(), dur: 750, p0: K3.cam.position.clone(), p1: fit.pos.clone(), q0: ctl.target.clone(), q1: fit.tgt.clone() };
}
/* 明るい表示と暗い表示が変わったら、色と模様を作り直す */
function ks3dTheme() {
  const theme = ks3dPalette();
  const themeKey = theme.dark ? 'd' : 'l';
  if (themeKey !== K3.theme) { K3.theme = themeKey; K3.P = theme; for (const m of K3.mats.values()) m.dispose(); K3.mats.clear(); for (const t of K3.tex.values()) t.dispose(); K3.tex.clear(); K3.key = ''; K3.scene.background = new K3.T.Color(theme.bg); K3.scene.fog = new K3.T.Fog(theme.bg, 40, 120); }
}
/* 拠点の建物の角（視点を合わせる点） */
function ks3dSitePts() {
  const T = K3.T, b = K3.bounds || { r: 8 };
  const pts = (K3.items || []).flatMap(it => { const x = it.m.position.x + it.cx, z = it.m.position.z + it.cz; return [new T.Vector3(x - it.w / 2, 0, z - it.d / 2), new T.Vector3(x + it.w / 2, 0, z + it.d / 2), new T.Vector3(x - it.w / 2, Math.min(it.h, 7), z + it.d / 2), new T.Vector3(x + it.w / 2, Math.min(it.h, 7), z - it.d / 2)]; });
  if (!pts.length) pts.push(new T.Vector3(-b.r, 0, -b.r), new T.Vector3(b.r, 0, b.r));
  return pts;
}
/* 社史の「当時の姿」の小さな画像（いまの3Dマップは次に開いたときに組み立て直す）。描けないときは null */
function ks3dSnapshot(facs, pref, m, wx, w = 480, h = 300) {
  if (!ks3dInit()) return null;
  const T = K3.T, r = K3.renderer;
  const save = { env: K3.env, night: K3.night, sel: UI.k3d ? UI.k3d.sel : null };
  try {
    ks3dTheme();
    K3.env = ks3dEnv(pref, m, wx);
    K3.night = false;
    if (UI.k3d) UI.k3d.sel = null;
    ks3dBuildSite(pref, facs);
    const fit = ks3dFit(ks3dSitePts(), 0.62, 0.72, 0.86, w / h);
    const cam = new T.PerspectiveCamera(38, w / h, 0.1, 400);
    cam.position.copy(fit.pos); cam.lookAt(fit.tgt);
    const bg = ['rain', 'storm', 'snow'].includes(K3.env.wx) ? ks3dMix(K3.P.bg, K3.P.dark ? '#2a3238' : '#9aa6ad', 0.45) : K3.P.bg;
    K3.scene.background = new T.Color(bg); K3.scene.fog = new T.Fog(bg, 60, 160);
    ks3dApplyLight();
    for (const o of K3.anims) { const an = o.userData.anim; if (an === 'smoke') ks3dSmokeStep(o, 0.37); else if (an === 'wx') ks3dWxStep(o, 0.5); }
    const pr = r.getPixelRatio();
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.render(K3.scene, cam);
    const url = r.domElement.toDataURL('image/jpeg', 0.82);
    r.setPixelRatio(pr);
    return url;
  } catch (e) {
    console.error(e);
    return null;
  } finally {
    K3.env = save.env; K3.night = save.night;
    if (UI.k3d) UI.k3d.sel = save.sel;
    K3.key = ''; K3.size0 = 0; K3.viewed = false; // いまの3Dマップは、次に開いたときに組み立て直す
  }
}
/* 施設のところまで寄る */
function ks3dFocus(fid) {
  const it = (K3.items || []).find(x => x.f.id === fid);
  if (!it || K3.mode !== 'site') return;
  const T = K3.T, c = new T.Vector3(it.m.position.x + it.cx, Math.min(it.h, 6) * 0.4, it.m.position.z + it.cz);
  const dir = K3.cam.position.clone().sub(K3.ctl.target).normalize();
  const dist = clamp(Math.max(it.w, it.d, it.h) * 1.9, 4, 16);
  K3.tween = { t0: performance.now(), dur: 650, p0: K3.cam.position.clone(), p1: c.clone().add(dir.multiplyScalar(dist)), q0: K3.ctl.target.clone(), q1: c };
}
function ks3dTweenStep(now) {
  const tw = K3.tween;
  if (!tw) return;
  const t = clamp((now - tw.t0) / tw.dur, 0, 1), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  K3.cam.position.lerpVectors(tw.p0, tw.p1, e);
  K3.ctl.target.lerpVectors(tw.q0, tw.q1, e);
  if (t >= 1) K3.tween = null;
  K3.dirty = true;
}
/* ボタンで回す・寄る */
function ks3dNudge(kind) {
  if (!K3.ctl) return;
  const T = K3.T, ctl = K3.ctl, cam = K3.cam;
  const off = cam.position.clone().sub(ctl.target);
  let p1 = cam.position.clone();
  if (kind === 'in' || kind === 'out') { const k = kind === 'in' ? 0.72 : 1.38; const len = clamp(off.length() * k, ctl.minDistance, ctl.maxDistance); p1 = ctl.target.clone().add(off.setLength(len)); }
  else { const a = kind === 'left' ? 0.6 : -0.6; const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), a); p1 = ctl.target.clone().add(off.applyQuaternion(q)); }
  K3.tween = { t0: performance.now(), dur: 420, p0: cam.position.clone(), p1, q0: ctl.target.clone(), q1: ctl.target.clone() };
  ks3dWake();
}

/* ---------- 竣工・開店の演出 ----------
 * カメラが建物へ寄り、建物が地面から立ち上がる（改修はシートが落ちる）。紙吹雪と「祝 竣工」の札。動きを減らす設定では札だけ */
function ks3dCeremony(fid, kind, name) {
  const it = (K3.items || []).find(x => x.f.id === fid);
  if (!it || K3.mode !== 'site') return false;
  const T = K3.T;
  ks3dFocus(fid);
  const host = K3.wrap && K3.wrap.parentNode;
  if (host) {
    host.querySelectorAll('.k3d-cer').forEach(x => x.remove());
    const b = document.createElement('div');
    b.className = 'k3d-cer';
    b.setAttribute('role', 'status');
    b.innerHTML = `<span class="k3d-cer-s" aria-hidden="true">祝</span><span class="k3d-cer-t"><b>${kind === 'open' ? '開店' : kind === 'renov' ? '改修 完了' : '竣工'}</b><span class="k3d-cer-n">${esc(name || '')}・${ymLabel(G.m - (kind === 'open' || kind === 'built' ? 0 : 1))}</span></span>`;
    host.appendChild(b);
    setTimeout(() => b.classList.add('off'), 3200);
    setTimeout(() => b.remove(), 4000);
  }
  if (K3.reduce) return true;
  const m = it.m, h = Math.max(0.6, Math.min(it.h, 6));
  const cx = m.position.x + it.cx, cz = m.position.z + it.cz;
  const C = { m, t0: performance.now() + 450, dur: 1500, kind, conf: null, sheet: null };
  if (kind === 'renov') {
    const sh = new T.Mesh(new T.BoxGeometry(it.w * 0.78, h, it.d * 0.7), new T.MeshLambertMaterial({ color: K3.P.sheetMesh, transparent: true, opacity: 0.6, depthWrite: false }));
    sh.position.set(cx, h / 2, cz);
    K3.root.add(sh);
    C.sheet = sh; C.h = h;
  } else m.scale.y = 0.02;
  // 紙吹雪（建物の上から舞い上がって落ちる）
  const n = 140, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const pal = ['#1d5240', '#b48a2c', '#c0392b', '#ffffff', '#3366b8'].map(c => new T.Color(c));
  for (let i = 0; i < n; i++) {
    pos[i * 3] = cx; pos[i * 3 + 1] = h + 0.4; pos[i * 3 + 2] = cz;
    const a = ks3dHash(i, 9) * Math.PI * 2, r = 0.6 + ks3dHash(i, 8) * 1.6;
    vel[i * 3] = Math.cos(a) * r; vel[i * 3 + 1] = 2.6 + ks3dHash(i, 7) * 2.2; vel[i * 3 + 2] = Math.sin(a) * r;
    const c = pal[i % pal.length]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  const conf = new T.Points(geo, new T.PointsMaterial({ size: 0.13, vertexColors: true, transparent: true, opacity: 1, depthWrite: false }));
  conf.frustumCulled = false;
  conf.visible = false;
  K3.root.add(conf);
  C.conf = conf; C.vel = vel; C.p0 = new Float32Array(pos); C.h0 = h;
  K3.cer = C;
  ks3dWake();
  return true;
}
function ks3dCerStep(now) {
  const C = K3.cer;
  const t = (now - C.t0) / C.dur;
  K3.dirty = true;
  if (t < 0) return;
  const e = Math.min(1, t);
  const ease = 1 - Math.pow(1 - e, 3);
  if (C.kind === 'renov' && C.sheet) { C.sheet.scale.y = Math.max(0.001, 1 - ease); C.sheet.position.y = C.h * (1 - ease) / 2; C.sheet.material.opacity = 0.6 * (1 - ease); }
  else if (C.m.parent) C.m.scale.y = Math.max(0.02, e < 1 ? ease + Math.sin(e * Math.PI) * 0.06 : 1);
  // 紙吹雪は建物が立ち上がった後半から
  const tc = (now - C.t0 - C.dur * 0.55) / 1000;
  if (C.conf) {
    C.conf.visible = tc > 0;
    if (tc > 0) {
      const a = C.conf.geometry.attributes.position, arr = a.array;
      for (let i = 0; i < arr.length / 3; i++) {
        arr[i * 3] = C.p0[i * 3] + C.vel[i * 3] * tc;
        arr[i * 3 + 1] = Math.max(0.05, C.p0[i * 3 + 1] + C.vel[i * 3 + 1] * tc - 2.6 * tc * tc);
        arr[i * 3 + 2] = C.p0[i * 3 + 2] + C.vel[i * 3 + 2] * tc;
      }
      a.needsUpdate = true;
      C.conf.material.opacity = Math.max(0, 1 - Math.max(0, tc - 1.6) / 1.2);
    }
  }
  if (tc > 2.9) {
    if (C.m.parent) C.m.scale.y = 1;
    for (const o of [C.conf, C.sheet]) if (o) { if (o.parent) o.parent.remove(o); o.geometry.dispose(); o.material.dispose(); }
    K3.cer = null;
  }
}

/* ---------- 文字の札（画面の上に重ねる） ---------- */
function ks3dLabels() {
  const w = K3.canvas.clientWidth, h = K3.canvas.clientHeight;
  const v = new K3.T.Vector3();
  const vis = [];
  for (const L of K3.labels) {
    v.copy(L.pos).project(K3.cam);
    const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h;
    const ok = v.z < 1 && x > -40 && x < w + 40 && y > -20 && y < h + 20;
    L.sx = x; L.sy = y; L.ok = ok;
    if (ok) vis.push(L);
    else L.el.style.display = 'none';
  }
  // 重なる札は、大事なほうを残す
  vis.sort((a, b) => b.pri - a.pri);
  const kept = [];
  for (const L of vis) {
    if (!L.w) { L.el.style.display = 'block'; L.w = L.el.offsetWidth; L.h = L.el.offsetHeight; }
    const r = { l: L.sx - L.w / 2, r: L.sx + L.w / 2, t: L.sy - L.h, b: L.sy };
    const hit = kept.some(k => r.l < k.r && r.r > k.l && r.t < k.b && r.b > k.t);
    if (hit && L.pri < 100) { L.el.style.display = 'none'; continue; }
    kept.push(r);
    L.el.style.display = 'block';
    L.el.style.transform = `translate(${Math.round(L.sx - L.w / 2)}px, ${Math.round(L.sy - L.h)}px)`;
  }
}

/* ---------- 選ぶ ---------- */
function ks3dPointer(e, kind) {
  if (kind === 'down') { K3.down = { x: e.clientX, y: e.clientY, t: performance.now() }; return; }
  const d = K3.down;
  K3.down = null;
  if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 7 || performance.now() - d.t > 600) return;
  const r = K3.canvas.getBoundingClientRect();
  const T = K3.T, ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), K3.cam);
  const hit = ray.intersectObjects(K3.picks, false)[0];
  if (typeof ks3dOnPick === 'function') ks3dOnPick(hit ? hit.object.userData : null);
}

/* ---------- 準備と動き ---------- */
function ks3dInit() {
  if (K3.ok !== null) return K3.ok;
  const T = ks3dLib();
  if (!T) { K3.ok = false; return false; }
  try {
    K3.P = ks3dPalette();
    K3.wrap = document.createElement('div');
    K3.wrap.className = 'k3d-wrap';
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.outputColorSpace = T.SRGBColorSpace;
    K3.renderer = renderer;
    K3.canvas = renderer.domElement;
    K3.canvas.className = 'k3d-canvas';
    K3.canvas.setAttribute('role', 'img');
    K3.lab = document.createElement('div');
    K3.lab.className = 'k3d-labels';
    K3.lab.setAttribute('aria-hidden', 'true');
    K3.wrap.append(K3.canvas, K3.lab);
    const scene = new T.Scene();
    K3.scene = scene;
    K3.cam = new T.PerspectiveCamera(38, 1.6, 0.1, 400);
    const hemi = new T.HemisphereLight(0xffffff, 0x8a9a92, 1.7);
    scene.add(hemi);
    const sun = new T.DirectionalLight(0xfff6e8, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    K3.sun = sun;
    K3.hemi = hemi;
    const ctl = new T.OrbitControls(K3.cam, K3.canvas);
    ctl.enableDamping = true; ctl.dampingFactor = 0.09;
    ctl.maxPolarAngle = 1.36; ctl.minPolarAngle = 0.12;
    ctl.screenSpacePanning = false;
    ctl.addEventListener('change', () => { K3.dirty = true; ks3dWake(); });
    ctl.addEventListener('start', () => { K3.tween = null; ks3dWake(); });
    K3.ctl = ctl;
    // スマホ・タブレット：1本の指はページのスクロールと「押して選ぶ」に使い、2本の指で回す・広げて拡大
    // （地図の上でページが止まってしまわないように。ボタンでも回せる）
    K3.coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (K3.coarse) {
      ctl.touches = { ONE: -1, TWO: 3 }; // 3 = THREE.TOUCH.DOLLY_ROTATE
      K3.canvas.style.touchAction = 'pan-y';
      const two = e => { if (e.touches && e.touches.length >= 2 && e.cancelable) e.preventDefault(); };
      K3.canvas.addEventListener('touchstart', two, { passive: false });
      K3.canvas.addEventListener('touchmove', two, { passive: false });
      K3.tp = new Set();
      K3.canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') K3.tp.add(e.pointerId); });
      for (const ev of ['pointerup', 'pointercancel']) K3.canvas.addEventListener(ev, e => K3.tp.delete(e.pointerId));
      K3.canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch' && K3.tp.size === 1 && K3.down && Math.abs(e.clientX - K3.down.x) > 28) ks3dTouchHint(); });
      K3.toast = document.createElement('div');
      K3.toast.className = 'k3d-toast';
      K3.toast.setAttribute('aria-hidden', 'true');
      K3.toast.textContent = '2本の指で回す・広げて拡大';
      K3.wrap.append(K3.toast);
    }
    K3.canvas.addEventListener('pointerdown', e => { ks3dWake(); ks3dPointer(e, 'down'); if (!K3.touched) { K3.touched = true; const h = K3.wrap && K3.wrap.parentNode && K3.wrap.parentNode.querySelector('.k3d-hint'); if (h) h.classList.add('off'); } });
    K3.canvas.addEventListener('wheel', () => ks3dWake(), { passive: true });
    K3.canvas.addEventListener('pointerup', e => ks3dPointer(e, 'up'));
    K3.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); K3.lost = true; });
    K3.ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { ks3dResize(); ks3dWake(); }) : null;
    if (K3.ro) K3.ro.observe(K3.wrap);
    // 画面の外に出たら動きを止める（煙や雨で描き続けないように）
    K3.vis = true;
    if (typeof IntersectionObserver === 'function') { K3.io = new IntersectionObserver(es => { K3.vis = es.some(e => e.isIntersecting); if (K3.vis) ks3dWake(); }); K3.io.observe(K3.wrap); }
    K3.ok = true;
  } catch (e) {
    console.error(e);
    K3.ok = false;
  }
  return K3.ok;
}
/* 1本の指で地図を動かそうとしたとき、2本の指で動かすことを知らせる */
function ks3dTouchHint() {
  if (!K3.toast || K3.toastT) return;
  K3.toast.classList.add('on');
  K3.toastT = setTimeout(() => { K3.toast.classList.remove('on'); setTimeout(() => { K3.toastT = 0; }, 600); }, 1600);
}
function ks3dResize() {
  if (!K3.renderer || !K3.wrap.isConnected) return;
  const w = Math.max(10, K3.wrap.clientWidth), h = Math.max(10, K3.wrap.clientHeight);
  if (w === K3.size0 && h === K3.size1) return;
  K3.size0 = w; K3.size1 = h;
  K3.aspect = w / h;
  K3.renderer.setSize(w, h, false);
  K3.canvas.style.width = w + 'px'; K3.canvas.style.height = h + 'px';
  K3.cam.aspect = w / h;
  K3.cam.fov = w / h < 0.9 ? 48 : 38;
  K3.cam.updateProjectionMatrix();
  K3.dirty = true;
}
function ks3dWake() {
  K3.idle = 0;
  if (K3.raf || !K3.renderer) return;
  K3.raf = requestAnimationFrame(ks3dLoop);
}
function ks3dSleep() { if (K3.raf) cancelAnimationFrame(K3.raf); K3.raf = 0; }
function ks3dLoop(now) {
  K3.raf = 0;
  if (!K3.wrap || !K3.wrap.isConnected || document.hidden) return;
  K3.raf = requestAnimationFrame(ks3dLoop);
  if (K3.tween) ks3dTweenStep(now);
  if (K3.cer) ks3dCerStep(now);
  if (K3.ctl.update()) K3.dirty = true;
  const animate = K3.anims.length > 0 && !K3.reduce && K3.vis !== false;
  if (!K3.dirty && !(animate && now - K3.last > 40)) {
    // 何も動いていなければ、しばらくして止める（操作されたら ks3dWake で動き出す）
    if (!animate && !K3.tween && !K3.cer && ++K3.idle > 90) { cancelAnimationFrame(K3.raf); K3.raf = 0; }
    return;
  }
  K3.idle = 0;
  if (animate) {
    const t = now / 1000;
    for (const o of K3.anims) {
      const an = o.userData.anim;
      if (an === 'smoke') { ks3dSmokeStep(o, t); continue; }
      if (an === 'drive') { ks3dDriveStep(o, t); continue; }
      if (an === 'wx') { ks3dWxStep(o, t); continue; }
      if (an === 'spin') o.rotation.x = t * (o.userData.spd || 1);
      else if (o.userData.anim === 'wheel') o.rotation.z = t * 0.12;
      else if (o.userData.anim === 'pulse') { const k = 1 + Math.sin(t * 3) * 0.04; o.scale.x = o.scale.x / (o.userData.k || 1) * k; o.scale.y = o.scale.y / (o.userData.k || 1) * k; o.userData.k = k; }
    }
  }
  K3.renderer.render(K3.scene, K3.cam);
  ks3dLabels();
  K3.dirty = false;
  K3.last = now;
}
/* 画面に置く（描き直しのたびに呼ばれる）。施設や選んだものが変わったら、作り直す */
function ks3dMount(facs) {
  const host = document.getElementById('k3d-stage');
  if (!host) { ks3dSleep(); return false; }
  if (!ks3dInit()) return false;
  if (K3.wrap.parentNode !== host) { host.querySelectorAll('.k3d-ph').forEach(x => x.remove()); host.prepend(K3.wrap); K3.size0 = 0; }
  K3.reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  ks3dResize();
  const st = UI.k3d;
  ks3dTheme();
  const he = st.hist && typeof ksHistById === 'function' ? ksHistById(st.hist) : null;
  K3.env = he ? ks3dEnv(st.pref, he.m, he.wx || null) : ks3dEnv(st.mode === 'site' ? st.pref : (G.loc ? G.loc.hq : st.pref), G.m);
  K3.night = !!UI.k3dNight;
  const key = JSON.stringify([st.mode, st.mode === 'site' ? st.pref : 0, he ? he.id : 0, K3.env.tint, K3.env.wx, K3.night, facs.map(f => [f.id, f.kind, f.pref, f.stage, f.work ? f.work.kind : 0, Math.round(f.cond * 20), f.k, Math.round((f.scale || 1) * 10), f.since > f.life ? 1 : 0, f.mine === false ? 1 : 0, Math.round((f.act ?? 0.7) * 5)])]);
  const selKey = st.mode === 'site' ? String(st.sel || '') : String(st.pref || '');
  const modeChanged = K3.mode !== st.mode || (st.mode === 'site' && K3.pref !== st.pref) || K3.histId !== (he ? he.id : 0);
  K3.histId = he ? he.id : 0;
  if (key !== K3.key || (st.mode === 'jp' && selKey !== K3.selKey)) {
    K3.key = key;
    if (st.mode === 'site') ks3dBuildSite(st.pref, facs); else ks3dBuildJapan(facs);
    let bg = st.mode === 'site' ? K3.P.bg : K3.P.sea;
    if (K3.night) bg = st.mode === 'site' ? '#0c1522' : '#0a1626';
    else if (st.mode === 'site' && ['rain', 'storm', 'snow'].includes(K3.env.wx)) bg = ks3dMix(bg, K3.P.dark ? '#2a3238' : '#9aa6ad', 0.45);
    K3.scene.background = new K3.T.Color(bg); K3.scene.fog = new K3.T.Fog(bg, st.mode === 'site' ? 60 : 30, st.mode === 'site' ? 160 : 70);
    ks3dApplyLight();
    if (modeChanged || !K3.viewed) { ks3dView(st.mode, !K3.viewed); K3.viewed = true; }
  } else if (selKey !== K3.selKey) ks3dSelRing();
  K3.selKey = selKey;
  K3.mode = st.mode; K3.pref = st.pref;
  K3.canvas.setAttribute('aria-label', st.mode === 'site' ? `${KS_PREFS[st.pref] ? KS_PREFS[st.pref].n : ''}の拠点の建物の3D表示` : '日本の拠点の3D表示');
  K3.dirty = true;
  ks3dWake();
  return true;
}
