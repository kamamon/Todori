'use strict';
/* =========================================================
 *  29r_kaisha_bldg.js : 施設と建物（3Dマップと建物の更新）
 *   ・会社の施設（本社・工場・倉庫・事務所・店舗・ホテル・発電所…）を、事業・設備・自社の土地と建物から組み立てる
 *     （記録は持たず、ゲームの状態から毎回つくる。id は月をまたいでも変わらない）
 *   ・建物の状態：建てた（建て替えた）年・最後に改修した年・耐用年数から
 *   ・建物の更新：改修（大規模修繕。資本的支出と修繕費）と、建て替え（完成したら古い建物を除却し、解体の費用とともに固定資産除却損）
 *   ・耐用年数を過ぎた建物は、修繕費がかさみ、災害の被害も大きくなる
 *  画面（3Dマップ）は 29s_kaisha_3d.js と 29t_kaisha_3d_ui.js
 * ========================================================= */

/* 施設の型（3Dマップの建物の形）。n は種類の名前 */
const KS_FAC_KINDS = {
  hq: { n: '本社' }, office: { n: '事務所' }, tower: { n: 'オフィスビル' }, factory: { n: '工場' }, plant: { n: 'プラント' },
  warehouse: { n: '倉庫・物流センター' }, store: { n: '店舗' }, restaurant: { n: '飲食店' }, hotel: { n: 'ホテル' }, ryokan: { n: '旅館' },
  hospital: { n: '病院' }, care: { n: '介護施設' }, school: { n: '学校・教室' }, datacenter: { n: 'データセンター' }, farm: { n: '農場' },
  greenhouse: { n: '温室・ハウス' }, barn: { n: '畜舎' }, fishery: { n: '漁港・養殖場' }, forest: { n: '山林・作業場' }, quarry: { n: '採石場・鉱山' },
  solar: { n: '太陽光発電所' }, wind: { n: '風力発電所' }, thermal: { n: '発電所・ガス設備' }, hydro: { n: '水力発電所' }, nuclear: { n: '原子力発電所' },
  battery: { n: '蓄電所' }, depot: { n: '営業所・車庫' }, hangar: { n: '格納庫・空港の施設' }, port: { n: '港・岸壁' }, rail: { n: '駅・車両基地' },
  yard: { n: '事務所と資材置場' }, stadium: { n: 'スタジアム・アリーナ' }, golf: { n: 'ゴルフ場' }, leisure: { n: '娯楽・生活の施設' },
  themepark: { n: 'テーマパーク' }, ski: { n: 'スキー場' }, apartment: { n: '賃貸住宅' }, mall: { n: '商業施設' }, parking: { n: '駐車場' },
  telecom: { n: '通信の設備' }, studio: { n: '放送局・スタジオ' }, launchpad: { n: '射場' }, tankfarm: { n: 'タンク基地' }, storage: { n: '貯蔵施設' },
  dorm: { n: '社員寮' }, land: { n: '自社の土地' },
};
/* 設備の種類 → 施設の型（設備の多い順に見て、最初に当たったもの） */
const KS_FAC_EQK = {
  room: 'hotel', room_lux: 'hotel', capsule: 'hotel', banquet: 'hotel', ryokan_room: 'ryokan',
  rack: 'datacenter', rack_gpu: 'datacenter', server: 'datacenter', gpu: 'datacenter', cdn: 'datacenter', core_net: 'datacenter',
  wh_floor: 'warehouse', wh_reefer: 'warehouse', wh_hazmat: 'warehouse', wh_auto: 'warehouse', pallet_rack: 'warehouse', storage_unit: 'warehouse', warehouse_ec: 'warehouse', locker: 'warehouse',
  parking: 'parking', park_tower: 'parking', ev_charger: 'parking',
  rental_car: 'depot', rental_truck: 'depot', rental_mach: 'yard', rental_equip: 'warehouse',
  care_room: 'care', hosp_bed: 'hospital', mri: 'hospital', ct: 'hospital', nursery_room: 'school', school_bldg: 'school',
  office_floor: 'tower', cowork_seat: 'office', apt: 'apartment', shop_space: 'mall',
  solar: 'solar', wind: 'wind', wind_off: 'wind', biomass: 'thermal', geo: 'thermal', thermal: 'thermal', gas_holder: 'thermal', hydro: 'hydro', battery_grid: 'battery',
  nuke_pwr: 'nuclear', nuke_bwr: 'nuclear', nuke_safety: 'nuclear', cask_store: 'storage', rad_store: 'storage',
  golf: 'golf', screen: 'leisure', karaoke_room: 'leisure', bowling_lane: 'leisure', spa: 'leisure', funeral_hall: 'leisure', gym_set: 'leisure',
  stadium_seat: 'stadium', theme_park: 'themepark', ski_lift: 'ski', marina_berth: 'port',
  launch_pad: 'launchpad', test_fac: 'launchpad', tank_term: 'tankfarm',
  bs_macro: 'telecom', bs_small: 'telecom', ftth: 'telecom', cable_head: 'telecom', transmitter: 'telecom', satellite: 'telecom', sea_cable: 'telecom',
  sat_eo: 'telecom', sat_leo: 'telecom', gnss_ref: 'telecom', ground_st: 'telecom', studio: 'studio', ob_van: 'studio', newsroom: 'studio',
  rotary_press: 'factory', ctp: 'factory', print_hub: 'factory', water_server: 'warehouse', vending: 'warehouse', locker_net: 'warehouse', pos_term: 'office', delivery_bike: 'depot',
  field: 'farm', tractor: 'farm', combine: 'farm', planter: 'farm', drone_agri: 'farm', rice_dryer: 'farm', orchard: 'farm', cold_store: 'farm',
  greenhouse: 'greenhouse', glasshouse: 'greenhouse', plant_factory: 'greenhouse',
  cowshed: 'barn', milking: 'barn', pigsty: 'barn', henhouse: 'barn',
  boat: 'fishery', boat_large: 'fishery', fish_pen: 'fishery', hatchery: 'fishery',
  harvester: 'forest', forwarder: 'forest', quarry: 'quarry', mine_dump: 'quarry',
  line_cracker: 'plant', line_ammonia: 'plant', line_refinery: 'plant', line_gas: 'plant', line_lube: 'plant', line_recycle: 'plant', line_semi_mat: 'plant',
};
/* 1㎡あたりの建築費の目安（延床の見当をつける。円） */
const KS_FAC_M2 = { hq: 42e4, office: 38e4, tower: 45e4, factory: 28e4, plant: 35e4, warehouse: 24e4, store: 32e4, restaurant: 34e4, hotel: 45e4, ryokan: 40e4, hospital: 50e4, care: 36e4, school: 38e4, datacenter: 90e4, dorm: 30e4, apartment: 32e4, mall: 30e4, studio: 45e4, depot: 20e4, hangar: 30e4 };
/* 建て替えられる（自社で持つ建物の）型 */
const KS_FAC_OWNABLE = ['hq', 'office', 'tower', 'factory', 'plant', 'warehouse', 'hotel', 'ryokan', 'hospital', 'care', 'school', 'datacenter', 'dorm', 'apartment', 'mall', 'studio', 'depot', 'hangar', 'barn', 'greenhouse', 'leisure', 'stadium', 'parking', 'store', 'restaurant', 'storage', 'rail', 'port'];

function ksBw() { return G.bw || (G.bw = { seq: 0, works: [], fac: {}, log: [] }); }
/* 資産の古さの起点：取得した月か、改修を終えた月の新しいほう */
function ksAssetAge0(a) { return Math.max(a.acqM, a.renovM ?? -1e9); }
/* 事業の施設の型（事業の型と、持っている設備から） */
function ksFacKindOfUnit(u) {
  const S = ksS(u), eng = S.eng;
  if (eng === 'shop') return 'store';
  if (eng === 'rest') return 'restaurant';
  if (eng === 'pro') return 'office';
  if (eng === 'build') return 'yard';
  if (eng === 'trade') return 'warehouse';
  const eqs = ksUA(u).filter(a => a.eq).sort((a, b) => b.cost - a.cost);
  for (const a of eqs) { const k = KS_FAC_EQK[a.eq]; if (k) return k === 'hotel' && /旅館|民宿|温泉宿|一軒宿|宿坊|湯治/.test(u.type) ? 'ryokan' : k; }
  if (eng === 'trans') {
    const P = ksP(u);
    return P.mode === 'air' ? 'hangar' : P.mode === 'sea' ? 'port' : P.mode === 'rail' ? 'rail' : 'depot';
  }
  if (eng === 'mfg') return S.sec === 'A' ? 'farm' : S.sec === 'B' ? 'fishery' : S.sec === 'C' ? 'quarry' : 'factory';
  if (eng === 'cap') return S.sec === 'F' ? 'thermal' : S.sec === 'M' ? 'hotel' : S.sec === 'P' ? 'care' : 'leisure';
  if (eng === 'subs') return S.sec === 'G' ? 'datacenter' : S.sec === 'O' ? 'school' : 'office';
  return 'office';
}
/* 輸送の事業：車両・機体・船の見た目（3Dマップで置く乗り物） */
function ksFacVehicle(u) {
  if (!u) return null;
  const S = ksS(u);
  if (S.eng !== 'trans' && S.eng !== 'trade') return null;
  const fl = ksUA(u).filter(a => a.acct === 'veh').sort((a, b) => b.cost - a.cost);
  const k = fl.length ? fl[0].eq || '' : '';
  return /^ac_|^heli|^bizjet/.test(k) ? 'plane' : /^ship_/.test(k) ? 'ship' : /^(train_|loco|wagon)/.test(k) ? 'train' : /bus/.test(k) ? 'bus' : 'truck';
}
/* 忙しさ（3Dマップの煙・トラック・駐車場の車・夜の窓の明かり。0〜1.3）：先月の稼働率・客室の稼働・積載率・客足から */
function ksFacActOf(u) {
  if (!u) return 0.75;
  const k = u.kpi || {}, S = ksS(u);
  let a = k.util ?? k.occ ?? k.lf ?? k.loadR;
  if (a === undefined && (S.eng === 'shop' || S.eng === 'rest')) { const P = ksP(u); if (k.cust && P.cust) a = k.cust / Math.max(1, k.n || 1) / P.cust; }
  if (a === undefined && S.eng === 'trade') a = isFinite(k.cap) && k.cap > 0 && k.sales ? k.sales / k.cap : 0.8;
  if (S.eng === 'cap' && /solar|wind|hydro/.test(ksFacKindOfUnit(u))) a = 0.75; // 発電所の利用率は忙しさにしない
  return clamp(isFinite(a) ? a : 0.75, 0, 1.3);
}
/* 規模（3Dマップの建物の大きさ。0.7〜3.2）：施設の資産の額（取得価額、億円）から */
function ksFacScale(v) { return clamp(0.7 + 0.55 * Math.log10(1 + Math.max(0, v) / 1e8), 0.7, 3.2); }
/* 状態：築・改修からの年数と耐用年数から（1 が新しい、0 は耐用年数に達した） */
function ksFacCondOf(since, life) { return life > 0 ? clamp(1 - since / life, 0, 1) : 1; }
function ksFacCondLabel(f) {
  if (f.kind === 'land') return ['更地', ''];
  if (f.stage === 'cip') return ['建設中', 'warn'];
  if (f.work) return [f.work.kind === 'rebuild' ? '建て替え中' : '改修中', 'warn'];
  if (f.since > f.life) return ['耐用年数を過ぎた', 'bad'];
  if (f.cond <= 0.2) return ['更新の時期', 'warn'];
  if (f.cond <= 0.5) return ['古くなってきた', ''];
  if (f.since < 3) return ['新しい', 'ok'];
  return ['良い', 'ok'];
}

/* ---------- 施設の一覧 ---------- */
/* 1つの会社（いまの G）の施設。[{ id, kind, n, sub, pref, cc, u, k, scale, floor, owned, assets, builtM, renovM, since, age, life, cond, stage, work, veh, hq, co }] */
function ksFacilities() {
  if (!G || G.mode !== 'kaisha') return [];
  const out = [];
  const Lc = G.loc;
  const hqPref = Lc ? Lc.hq : (typeof KS_HOME_PREF !== 'undefined' ? KS_HOME_PREF : 22);
  const cc = G.country && G.country !== 'jp' ? G.country : 'jp';
  const bw = ksBw();
  const live = ksActiveAssets();
  const byId = new Map(live.map(a => [a.id, a]));
  // 土地の上の自社の建物の資産（事業の施設から除く）
  const landAsset = new Map();
  if (Lc) for (const L of Lc.lands) if (L.bldg) landAsset.set(L.bldg.asset, L);
  const facOf = a => a.fac || (landAsset.has(a.id) ? 'L:' + landAsset.get(a.id).id : null);
  const work = fid => bw.works.find(w => w.fid === fid && !w.done) || null;
  // 施設の数字をそろえる
  const finish = (f, bAssets, allAssets, life0) => {
    const B = bAssets.filter(a => !a.cip);
    const rec = bw.fac[f.id] || {};
    // 建物の資産がない施設（借りている事務所・車庫など）は、いちばん古い資産の年から、ふつうの建物（31年）として見る
    const main = B.slice().sort((a, b) => b.cost - a.cost)[0];
    const oldest = allAssets.filter(a => !a.cip).reduce((m, a) => Math.min(m, a.acqM), G.m);
    f.assets = bAssets.map(a => a.id);
    f.life = f.life || (main ? main.life : life0 || 31);
    f.builtM = f.builtM ?? (main ? main.acqM : oldest);
    if (rec.builtM !== undefined && rec.builtM > f.builtM) f.builtM = rec.builtM;
    const ren = Math.max(rec.renovM ?? -1e9, ...B.map(a => a.renovM ?? -1e9));
    f.renovM = f.renovM ?? (ren > -1e9 ? ren : null);
    const from = Math.max(f.builtM, f.renovM ?? -1e9);
    f.since = Math.max(0, (G.m - from) / 12);
    f.age = Math.max(0, (G.m - f.builtM) / 12);
    f.cond = ksFacCondOf(f.since, f.life);
    f.book = sum(bAssets, a => a.cost - a.booked);
    f.value = sum(allAssets, a => a.cost);
    f.bcost = sum(bAssets.filter(a => !a.cip), a => a.cost);
    f.scale = f.scale || ksFacScale(f.value / Math.max(1, f.k || 1));
    if (!f.floor && f.bcost && KS_FAC_M2[f.kind]) f.floor = Math.round(f.bcost / Math.max(1, f.k || 1) / KS_FAC_M2[f.kind] / 10) * 10;
    f.work = work(f.id);
    if (!f.stage) f.stage = bAssets.length && bAssets.every(a => a.cip) ? 'cip' : 'ok';
    f.cc = f.cc || cc;
    f.co = G.coName;
    if (f.act === undefined) { const uu = f.u && f.u !== 'HQ' ? ksUnit(f.u) : null; f.act = uu ? ksFacActOf(uu) : 0.75; }
    out.push(f);
  };
  // 自社の土地と建物
  let ownHQ = null;
  if (Lc) for (const L of Lc.lands) {
    const id = 'L:' + L.id;
    if (!L.bldg) { out.push({ id, kind: 'land', n: `自社の土地（${KS_LAND_USE[L.use]}）`, sub: `${fmtNum(L.area, 0)}㎡・${ymLabel(L.m)}に購入`, pref: L.pref, cc: 'jp', u: 'HQ', k: 1, scale: clamp(0.8 + Math.log10(L.area / 1000 + 1), 0.8, 2.4), owned: true, assets: [], builtM: L.m, renovM: null, since: 0, age: 0, life: 0, cond: 1, stage: 'land', work: null, land: L.id, area: L.area, co: G.coName, book: 0, value: L.cost }); continue; }
    const K = KS_BLDG_KIND[L.bldg.kind] || {};
    const bA = live.filter(a => a.id === L.bldg.asset || a.fac === id);
    const u = L.bldg.uid ? ksUnit(L.bldg.uid) : null;
    const kind = L.bldg.kind === 'shop' ? 'store' : L.bldg.kind;
    const f = { id, kind, n: `${K.n || '建物'}（${ksPrefName(L.pref)}）`, sub: u ? `${ksUName(u)}の施設` : L.bldg.kind === 'hq' ? '本社の建物' : '自社の建物', pref: L.pref, u: L.bldg.uid || 'HQ', k: 1, owned: true, land: L.id, floor: L.bldg.floor, life: K.life || 31, stage: L.bldg.openM > G.m ? 'cip' : 'ok', veh: ksFacVehicle(u) };
    if (L.bldg.kind === 'hq' && L.bldg.openM <= G.m) { f.hq = true; f.n = `本社ビル（${ksPrefName(L.pref)}）`; ownHQ = f; }
    finish(f, bA, bA, K.life);
  }
  // 本社（自社の本社ビルがなければ、借りている事務所）
  if (!ownHQ) {
    const hA = live.filter(a => a.acct === 'bldg' && ((a.u === 'HQ' && !facOf(a)) || a.fac === 'hq'));
    // 本社の大きさは会社の大きさ（年商）から
    const sales = sum(ksActiveUnits(), u => ksUnitSales12(u));
    const f = { id: 'hq', kind: sales > 3e11 ? 'tower' : 'hq', n: '本社', sub: ksActiveUnits().length ? '借りている事務所' : '持株会社の本社（借りている事務所）', pref: hqPref, u: 'HQ', k: 1, owned: false, hq: true, life: 15, scale: clamp(0.85 + 0.5 * Math.log10(1 + sales / 1e9), 0.85, 3.2) };
    if (!hA.length) { f.builtM = G.founded ? Math.max(KS_HIST_START - 120, (G.founded - 2026) * 12) : KS_HIST_START; f.life = 50; }
    finish(f, hA, live.filter(a => (a.u === 'HQ' && !facOf(a) && a.acct !== 'land') || a.fac === 'hq'), 50);
  }
  // 事業ごと
  for (const u of ksActiveUnits()) {
    const S = ksS(u);
    const pref = typeof ksUnitPref === 'function' ? ksUnitPref(u) : hqPref;
    const ua = live.filter(a => a.u === u.id);
    const storeList = u.op && (u.op.stores || u.op.shops);
    if (storeList && (S.eng === 'shop' || S.eng === 'rest')) {
      const kind = S.eng === 'shop' ? 'store' : 'restaurant';
      for (const s of storeList) {
        const sA = ua.filter(a => (!facOf(a) && (a.store === s.n || a.n.startsWith(s.n + 'の'))) || a.fac === `s:${u.id}:${s.n}`);
        const bA = sA.filter(a => a.acct === 'bldg');
        const k = ksStoreK(s);
        const f = { id: `s:${u.id}:${s.n}`, kind, n: s.n, sub: `${ksUName(u)}${k > 1 ? `・${fmtNum(k, 0)}店` : ''}`, pref: s.pref || pref, u: u.id, k, owned: false, store: s.n, life: 15, builtM: s.openM, renovM: s.renovM > s.openM ? s.renovM : null };
        if (s.openM > G.m) f.stage = 'cip';
        if (s.closed) f.stage = 'closed';
        finish(f, bA, sA, 15);
      }
      // 店のほかの資産（事務所・倉庫など）は本社の扱い
      continue;
    }
    const kind = ksFacKindOfUnit(u);
    const own = ua.filter(a => !facOf(a) || a.fac === 'u:' + u.id);
    const bA = own.filter(a => a.acct === 'bldg');
    const owned = bA.some(a => a.life >= 24) || own.some(a => a.acct === 'land');
    const f = { id: `u:${u.id}`, kind, n: `${ksUName(u)}の${KS_FAC_KINDS[kind].n}`, sub: `${KS_ENG_INFO[S.eng].n}・${fmtNum(ksUnitHead(u), 0)}人`, pref, u: u.id, k: 1, owned, veh: ksFacVehicle(u), vehN: ksEqN(ua.filter(a => a.acct === 'veh')) };
    finish(f, bA, own, 31);
  }
  return out;
}
/* グループの会社も含めた施設（3Dマップ用）。いまの会社の施設には mine=true */
function ksFacilitiesAll() {
  const root = typeof ksRoot === 'function' ? ksRoot() : G;
  const cur = G;
  const list = [];
  const add = (st, co) => { const fs = ksWith(st, ksFacilities); for (const f of fs) { f.mine = st === cur; f.coId = co; list.push(f); } };
  add(root, 'root');
  if (typeof ksSubs === 'function') for (const s of ksSubs(root)) { if (!s.st || s.st.mode !== 'kaisha') continue; add(s.st, s.id); }
  return list;
}
function ksFacById(id) { return ksFacilities().find(f => f.id === id) || null; }

/* ---------- 建物の更新：見積 ---------- */
/* 建て直すときの値段（取得価額に、建てた年からの建築費の上がり（年1.5%・上限1.6倍）と物価を掛ける） */
function ksBldgRepl(a) { return Math.round(a.cost * clamp(1 + 0.015 * Math.max(0, (G.m - a.acqM) / 12), 1, 1.6) / 1e4) * 1e4; }
/* 改修できる建物か（店と飲食店は、現場の画面の「改装」で更新する） */
function ksFacRenewable(f) { return !!f && f.kind !== 'land' && f.stage !== 'cip' && !f.work && f.stage !== 'closed' && !f.store && ksFacBldgAssets(f).length > 0; }
function ksFacRebuildable(f) { return ksFacRenewable(f) && f.owned && KS_FAC_OWNABLE.includes(f.kind) && ksFacBldgAssets(f).some(a => a.life >= 20); }
function ksFacBldgAssets(f) { const set = new Set(f.assets || []); return ksActiveAssets().filter(a => set.has(a.id) && !a.cip); }
/* 改修（大規模修繕）：建て直す値段の3割（2割強は資本的支出で建物に加え、残りは修繕費）。工期は規模で2〜8か月 */
function ksBldgRenovQuote(f) {
  const B = ksFacBldgAssets(f);
  const repl = sum(B, ksBldgRepl) * (G.eco.priceIdx ? Math.pow(G.eco.priceIdx, 0.5) : 1);
  const cap = Math.round(repl * 0.22 / 1e4) * 1e4, exp = Math.round(repl * 0.08 / 1e4) * 1e4;
  const dur = clamp(Math.round(2 + Math.log2(1 + repl / 2e8)), 2, 8);
  const main = B.slice().sort((a, b) => b.cost - a.cost)[0];
  return { kind: 'renov', fid: f.id, n: f.n, cap, exp, total: cap + exp, dur, m1: G.m + dur, life: clamp(Math.round(main ? Math.min(main.life, 20) : 15), 10, 20), part: main ? main.part || 'S' : 'S', u: main ? main.u : f.u, old: B.map(a => a.id) };
}
/* 建て替え：同じ建物を建て直し（建築費の上がりを含む）、解体の費用は6%。工期は規模で8〜18か月。完成したら古い建物を除却する */
function ksBldgRebuildQuote(f) {
  const B = ksFacBldgAssets(f);
  const pf = G.eco.priceIdx ? Math.pow(G.eco.priceIdx, 0.5) : 1;
  const items = B.map(a => {
    const x = { n: `${a.n.replace(/（建て替え）$/, '')}（建て替え）`, acct: 'bldg', cost: Math.round(ksBldgRepl(a) * pf / 1e4) * 1e4, life: a.life, part: a.part || 'S', u: a.u || f.u };
    if (a.eq) x.eq = a.eq;
    if (a.cap) x.cap = a.cap;
    if (a.q) x.q = a.q;
    if (a.store) x.store = a.store;
    return x;
  });
  const cost = sum(items, x => x.cost);
  const demol = Math.round(cost * 0.06 / 1e4) * 1e4;
  const book = sum(B, a => a.cost - a.booked);
  const dur = clamp(Math.round(8 + 2.2 * Math.log2(1 + cost / 3e8)), 8, 18);
  return { kind: 'rebuild', fid: f.id, n: f.n, items, cost, demol, book, total: cost, dur, m1: G.m + dur, old: B.map(a => a.id) };
}
/* 工事を記録する（設備投資を実行したあと。new の資産は work の印で探す） */
function ksBldgRegisterWork(q) {
  const bw = ksBw();
  const id = q.wid || 'W' + (++bw.seq);
  const assets = G.assets.filter(a => a.work === id).map(a => a.id);
  const w = { id, fid: q.fid, kind: q.kind, n: q.n, m0: G.m, m1: q.m1, cost: q.total, demol: q.demol || 0, assets, old: q.old.slice(), done: false };
  bw.works.push(w);
  if (q.kind === 'renov' && q.exp > 0) ksPost('bldgRepair', [['repairs', q.exp, 0], ['cash', 0, q.exp]], { cf: 'exp', u: q.u || 'HQ', desc: `${q.n}の改修（元に戻す部分は修繕費）` });
  return w;
}
/* 設備投資の画面を通さず、手元の資金で工事を始める（ボット・テスト用） */
function ksBldgStartWork(fid, kind) {
  const f = ksFacById(fid);
  if (!f || (kind === 'rebuild' ? !ksFacRebuildable(f) : !ksFacRenewable(f))) return { ok: false, why: 'この建物はいま更新できません' };
  const q = kind === 'rebuild' ? ksBldgRebuildQuote(f) : ksBldgRenovQuote(f);
  const items = ksBldgWorkItems(q);
  const total = sum(items, x => x.cost) + (q.exp || 0);
  if (ksB('cash') < total) return { ok: false, why: '現預金が足りません' };
  for (const x of items) ksBuyAsset(x);
  const w = ksBldgRegisterWork(q);
  ksNews(`${q.n}の${kind === 'rebuild' ? '建て替え' : '改修'}を始めました（${fmtYen(total)}・${ymLabel(q.m1)}に完成の予定）`, 'good');
  return { ok: true, w, q };
}
/* 工事の資産（建設仮勘定）。q.wid を印にする */
function ksBldgWorkItems(q) {
  const bw = ksBw();
  q.wid = q.wid || 'W' + (++bw.seq);
  if (q.kind === 'rebuild') return q.items.map(x => Object.assign({}, x, { openM: q.m1, work: q.wid, fac: q.fid.startsWith('L:') || q.fid === 'hq' ? q.fid : undefined }));
  return [{ n: `${q.n}の改修工事`, acct: 'bldg', cost: q.cap, life: q.life, part: q.part, u: q.u || 'HQ', openM: q.m1, work: q.wid, fac: q.fid }];
}

/* ---------- 毎月 ---------- */
/* 古い建物（取得価額の重み）の割合。災害の被害を大きくする（都道府県 p の、本社と事業の建物） */
function ksBldgOldShare(p) {
  const us = new Set(ksActiveUnits().filter(u => ksUnitPref(u) === +p).map(u => u.id));
  const hq = G.loc && G.loc.hq === +p;
  const B = ksLiveAssets().filter(a => a.acct === 'bldg' && a.life && (us.has(a.u) || (hq && (!a.u || a.u === 'HQ'))));
  const tot = sum(B, a => a.cost);
  return tot ? sum(B.filter(a => (G.m - ksAssetAge0(a)) / 12 > a.life), a => a.cost) / tot : 0;
}
/* 耐用年数を過ぎた建物の修繕費（月）。施設の事業の型がすでに古さを数えているもの（客室などの施設）は除く */
function ksBldgAgingRepairs() {
  const byU = {};
  for (const a of ksLiveAssets()) {
    if (a.acct !== 'bldg' || !a.life) continue;
    const u = a.u && a.u !== 'HQ' ? ksUnit(a.u) : null;
    if (u && ksS(u).eng === 'cap' && ksEqOf(a).e === 'cap') continue;
    const since = (G.m - ksAssetAge0(a)) / 12;
    if (since <= a.life) continue;
    const f = clamp(0.5 + (since - a.life) / a.life, 0.5, 2);
    const k = u ? u.id : 'HQ';
    byU[k] = (byU[k] || 0) + a.cost * 0.0009 * f;
  }
  for (const [k, v] of Object.entries(byU)) {
    const amt = Math.round(v / 100) * 100;
    if (amt > 0) ksPost('bldgAging', [['repairs', amt, 0], ['cash', 0, amt]], { cf: 'exp', u: k, desc: '耐用年数を過ぎた建物の修繕（雨漏り・設備の故障など）' });
  }
}
/* 工事の完成（設備の建設仮勘定は、月の初めに振り替え済み） */
function ksBldgWorksStep() {
  const bw = ksBw();
  for (const w of bw.works) {
    if (w.done || w.m1 > G.m) continue;
    const news = [];
    if (w.kind === 'renov') {
      for (const id of w.old) { const a = G.assets.find(x => x.id === id); if (a && a.soldM === undefined) a.renovM = w.m1; }
      bw.fac[w.fid] = Object.assign(bw.fac[w.fid] || {}, { renovM: w.m1 });
      news.push(`${w.n}の改修が終わりました。建物の古さが改まり、修繕費と災害の被害が減ります`);
    } else {
      let loss = 0;
      for (const id of w.old) { const a = G.assets.find(x => x.id === id); if (a && a.soldM === undefined) loss += ksRetireAsset(a); }
      if (w.demol > 0) ksPost('bldgDemol', [['lossRetire', w.demol, 0], ['cash', 0, w.demol]], { cf: 'other', u: (G.assets.find(x => x.id === w.assets[0]) || {}).u || 'HQ', desc: `${w.n}の古い建物の解体・撤去の費用` });
      // 自社の土地の上の建物なら、土地の記録を新しい建物に付け替える
      if (w.fid.startsWith('L:') && G.loc) { const L = G.loc.lands.find(x => 'L:' + x.id === w.fid); if (L && L.bldg && w.assets.length) { L.bldg.asset = w.assets[0]; L.bldg.openM = w.m1; } }
      bw.fac[w.fid] = Object.assign(bw.fac[w.fid] || {}, { builtM: w.m1, renovM: null });
      news.push(`${w.n}の建て替えが終わり、新しい建物を使い始めました。古い建物の帳簿価額${fmtYen(loss)}と解体の費用${fmtYen(w.demol)}は固定資産除却損（特別損失）です`);
    }
    w.done = true;
    bw.log.unshift({ fid: w.fid, kind: w.kind, m: G.m });
    bw.log = bw.log.slice(0, 20);
    for (const t of news) ksNews(t, 'good');
  }
  bw.works = bw.works.filter(w => !w.done || G.m - w.m1 < 24);
}
/* 固定資産の除却（売らずに取り壊す）。期中の減価償却を計上してから、帳簿価額を固定資産除却損に。損失の額を返す */
function ksRetireAsset(a) {
  const fy = fyOf(G.m);
  if (a.life && a.acct !== 'land' && !a.cip) {
    const months = Math.max(0, G.m - Math.max(fy * 12, a.acqM));
    const dep = Math.max(0, Math.min(Math.round(a.cost / a.life * months / 12), a.cost - 1 - a.booked));
    if (dep > 0) { ksPost('cDep', [[a.part === 'C' ? 'depC' : 'depS', dep, 0], [KS_DIRECT[a.acct] ? a.acct : 'accDep', 0, dep]], { desc: `除却する資産の期中の減価償却（${a.n}）`, u: a.u }); a.booked += dep; }
  }
  const bv = a.cost - a.booked;
  const lines = [];
  if (!KS_DIRECT[a.acct] && a.acct !== 'land' && !a.cip) lines.push(['accDep', a.booked, 0]);
  if (bv > 0) lines.push(['lossRetire', bv, 0]);
  lines.push([a.cip ? 'cip' : a.acct, 0, KS_DIRECT[a.acct] || a.cip ? bv : a.cost]);
  ksPost('bldgRetire', lines, { desc: `固定資産の除却（${a.n}）`, u: a.u });
  a.soldM = G.m;
  a.retired = true;
  return bv;
}
function ksBldgMonth() {
  if (G.hist) return;
  ksBldgWorksStep();
  ksBldgAgingRepairs();
}
Object.assign(KS_JNOTE, {
  bldgRepair: ['建物の改修（修繕費）', '元の状態に戻す修理の部分は修繕費（費用）にします。性能を上げたり長く使えるようにしたりする部分は資本的支出として建物に加えます。'],
  bldgAging: ['古い建物の修繕', '耐用年数を過ぎた建物は、雨漏りや設備の故障の修理がかさみます。修繕費（販管費）です。'],
  bldgRetire: ['固定資産の除却', '建て替えで取り壊した建物の帳簿価額を、固定資産除却損（特別損失）にします。減価償却累計額も一緒に消します。'],
  bldgDemol: ['解体・撤去の費用', '古い建物を取り壊す費用は、固定資産除却損（特別損失）に含めます。'],
});
