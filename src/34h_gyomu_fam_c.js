'use strict';
/* =========================================================
 *  34h_gyomu_fam_c.js : 業務の種類（業種の色の濃いもの・人を育てるもの）
 *   施設の予約の受けすぎ・直前の値付け、運輸の便の割り振り・車両の入れ替え、飲食のメニュー分析、
 *   専門サービスの人の割り当て、工事の実行予算、卸の為替予約と倉庫の配置、店の数字の読み方、窓口の人数、
 *   電気の契約、研修の計画、昇格に推す部下、外注の検収、年間契約か都度の買いか
 * ========================================================= */

/* 予約の受けすぎ（オーバーブッキング）：受ける数 x、来る見込み p、能力 C。来た人のうち C までが売上、あふれた人には補償 */
GY_NUM.ovb = {
  tol: 0.3,
  v: (P, x) => { const mu = x * P.p, sd = Math.sqrt(Math.max(1e-9, x * P.p * (1 - P.p))); let s = 0, ws = 0; for (let k = -3.5; k <= 3.5; k += 0.25) { const d = Math.max(0, mu + k * sd); const w = Math.exp(-k * k / 2); ws += w; s += w * (P.r * Math.min(d, P.C) - P.c * Math.max(0, d - P.C)); } return s / ws; },
  fb: (P, xo) => [`来ない人の割合は${fmtPct((1 - P.p) * 100, 0)}ほど。空き（1つ${fmtYen(P.r)}の売り逃し）と、あふれた人への補償（1人${fmtYen(P.c)}）の比べ合いで、${fmtNum(xo, 0)}件ほど受けるのがいちばん得でした。`],
};
gyFam('ovb', {
  t: '予約をどこまで受けるか（受けすぎの判断）', dept: 'ops', eng: ['cap', 'trans'], m: 'num', imp: 1, who: '{site}の責任者', ab: { anal: 0.6, guts: 0.2, exec: 0.2 }, fx: [['dem', 0.02, 2], ['rep', 0.005]],
  g: E => {
    const C = E.ri(8, 30) * 10, p = E.r(0.86, 0.95), r = gyUnitPrice(E), c = E.nice(r * E.r(1.5, 3.5));
    const hist = [0, 1, 2, 3].map(() => Math.round(C * E.r(1.02, 1.12) * (1 - (1 - p) * E.r(0.8, 1.2))));
    return {
      brief: [`繁忙日の${E.w.site}は、能力が${fmtNum(C, 0)}（部屋・席など）。予約の${fmtPct((1 - p) * 100 * E.r(0.9, 1.1), 0)}前後は、当日来ない（取り消し・連絡なし）のがふつうです。`, `来ない分を見込んで、能力より多く予約を受けるかどうか決めます。あふれた人には、ほかの所への振り替えと補償（1人${fmtYen(c)}）がかかります。`],
      model: 'ovb', par: { C, p, r, c },
      x: { n: '受ける予約の数', f: '', min: C, max: Math.round(C * 1.3), step: Math.max(1, Math.round(C / 60)), init: C },
      data: [['能力', fmtNum(C, 0)], ['1つあたりの売上', fmtYen(r)], ['あふれた人への補償（1人）', fmtYen(c)]].concat(hist.map((x, i) => [`過去の繁忙日（${i + 1}）：実際に来た数`, `受けた${fmtNum(Math.round(x / p), 0)}件のうち${fmtNum(x, 0)}`])),
      note: '来る割合から、受けた数のうち何人来るかを読む。空きの損とあふれの損の重さを比べる',
    };
  },
});

gyFam('chokuzen', {
  t: '直前に残った空きの値段を決める', dept: 'plan', eng: ['cap', 'trans', 'rest'], m: 'num', imp: 1, who: '{site}の責任者', ab: { anal: 0.6, plan: 0.2, guts: 0.2 }, fx: [['price', 0.008, 2], ['dem', 0.015, 2]],
  g: E => {
    const p0 = gyUnitPrice(E), cr = E.r(0.1, 0.3), c = E.nice(p0 * cr), t = E.r(0.65, 0.9);
    const kk = t / cr, e = kk / (kk - 1), D0 = E.ri(4, 20);
    const p1 = E.nice(p0 * 0.8), D1 = Math.round(D0 * Math.pow(0.8, -e) * E.r(0.95, 1.05));
    return {
      brief: [`3日後の空きが、まだ残っています。ふだんの値段は${fmtNum(p0, 0)}円。空いたままだと売上は0ですが、1つ売るごとの追加の費用（清掃・消耗品・燃料など）は${fmtNum(c, 0)}円だけです。`, '直前の値下げで、空きを埋めます。いくらで出すか決めてください。'],
      model: 'price', par: { p0, c, D0, e },
      x: { n: '直前の値段', f: 'en', min: E.nice(p0 * 0.4), max: p0, step: gyStep(p0 / 30), init: p0 },
      data: [['ふだんの値段', `${fmtNum(p0, 0)}円`], ['1つ売るごとの追加の費用', `${fmtNum(c, 0)}円`], [`${fmtNum(p0, 0)}円のままなら、売れそうな数`, `${D0}`], [`前に${fmtNum(p1, 0)}円で出したとき`, `${D1}売れた`]],
      note: '空きは売らなければ0。追加の費用を上回る値段なら、売るほど得。どこまで下げると数が伸びるかを読む',
    };
  },
});

gyFam('menu', {
  t: '{item}の分析：力を入れて売るものを選ぶ', dept: 'plan', eng: ['rest', 'shop'], m: 'rank', imp: 1, who: '{site}の責任者', ab: { anal: 0.6, plan: 0.4 }, fx: [['dem', 0.02, 6], ['cogs', 0.006, 6]],
  g: E => {
    const items = [];
    const mods = E.shuf(['看板の', '季節の', '定番の', 'おすすめの', '新しい', '限定の']);
    for (let i = 0; i < 6; i++) {
      const pop = E.ri(10, 120), gp = E.r(0.25, 0.75), up = gyUnitPrice(E) * E.r(0.4, 1.2), room = E.r(0.05, 0.6);
      items.push({ n: `${mods[i]}${E.w.prods[i % E.w.prods.length]}`, kv: [['売れる数（週）', `${pop}`], ['1つの粗利', `${fmtNum(up * gp, 0)}円（${fmtPct(gp * 100, 0)}）`], ['知られていない割合', fmtPct(room * 100, 0)]], val: up * gp * pop * room });
    }
    return { brief: [`${E.w.site}の${E.w.item}ごとの数字です。店の勧め方（店員のひと声・目立つ場所・SNS）で、2つに力を入れて売ります。`, '1つの儲け・いま売れている数・まだ知られていない伸びしろを見て選んでください。'], items, k: 2, why: '「1つの粗利×売れる数×まだ知られていない割合」が、勧めて増える儲けです。粗利が厚く、知られていないものに力を入れます。' };
  },
});

gyFam('diagram', {
  t: '便・車両の割り振りを見直す', dept: 'ops', eng: ['trans'], m: 'alloc', imp: 2, who: '{site}の責任者', ab: { anal: 0.5, plan: 0.3, exec: 0.2 }, fx: [['dem', 0.03, 6], ['fuel', 0.05, 6]],
  g: E => {
    const lines = E.shuf(['朝の通勤の時間帯', '昼の時間帯', '夕方の帰りの時間帯', '夜・週末', '観光の路線', '郊外の路線']).slice(0, 4);
    const tot = 40, step = 2;
    const yen = Math.max(50e4, (E.amt || 1e8) / 60);
    const ch = lines.map(n => { const a = yen * E.r(1, 5), s = E.r(5, 20); const x1 = E.ri(2, 5) * 2, x2 = x1 + E.ri(2, 4) * 2; const f = x => Math.round(a * (1 - Math.exp(-x / s)) * E.r(0.96, 1.04)); return { n, a, s, pts: [[x1, f(x1)], [x2, f(x2)]] }; });
    return { brief: ['使える車両・乗務員は、1日あたり40便分です。時間帯・路線ごとに、便を増やしたときの売上の伸びを下に並べました。', '便を増やすほど1便あたりの客は減ります。どこに何便を割り振るか決めてください。'], ch, tot, step, f: 'bin', yn: '1日の売上', yf: 'yen' };
  },
});

gyFam('assign', {
  t: '大事な案件に、誰をあてるか', dept: 'ops', eng: ['pro', 'build'], m: 'pick', imp: 2, lv: [2, 11], who: '{site}の責任者', ab: { lead: 0.4, anal: 0.3, coach: 0.3 }, fx: [['rep', 0.02], ['dem', 0.02, 4]],
  g: E => {
    const nd = E.pk([
      { say: `${E.w.cust}の大事な案件で、失敗は許されません。`, s: '失敗の許されない案件なので、腕と経験を最も重く見るべきでした。', w: [3, 1, 1, 0.5] },
      { say: 'ほかの案件も詰まっていて、いま手のあいている人を回したい。', s: '手のあき具合（ほかへの影響）を重く見るべきでした。', w: [1, 1, 3, 0.5] },
      { say: '次の柱を育てたいので、若手に経験を積ませる場にもしたい。', s: '育てたい場面なので、伸びしろを重く見るべきでした（腕の足りない分は、ベテランの後ろ盾で補う）。', w: [1, 1, 1, 3] },
    ]);
    const cols = [
      { n: '腕・経験', f: '', b: 'hi', g: z => clamp(Math.round(z * 2 + E.r(-0.3, 0.3)), 0, 2), lab: ['浅い', 'ひととおり', '豊富'] },
      { n: '人件費（月）', f: 'yen', b: 'lo', g: z => E.nice((45 + z * 40 + E.r(-5, 5)) * 1e4) },
      { n: '今の手のあき具合', f: '', b: 'hi', g: () => E.ri(0, 2), lab: ['ほかで手いっぱい', '少し', 'あいている'] },
      { n: '伸びしろ', f: '', b: 'hi', g: z => clamp(Math.round((1 - z) * 2 + E.r(-0.4, 0.4)), 0, 2), lab: GY_LAB3 },
    ];
    const p = gyPickOf(E, [`${E.full()}（ベテラン）`, `${E.full()}（中堅）`, `${E.full()}（若手）`], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`${E.coN('cust')}の${E.w.prod}の案件に、責任者をあてます。${nd.say}`, '1人を選んでください。'] });
  },
});

gyFam('genka', {
  t: '工事の実行予算を確かめる', dept: 'ops', eng: ['build'], m: 'find', imp: 2, who: '{site}の責任者', ab: { tech: 0.4, anal: 0.4, exec: 0.2 }, fx: [['cogs', 0.012, 8], ['loss', 0.1]],
  g: E => {
    const y = (a, b) => fmtYen(E.nice(gyDeal(E, a, b)));
    const goods = [
      { c: ['躯体の工事', `${y(0.3, 0.5)}（協力会社の見積どおり）`], ok: '見積に裏付けがあります' },
      { c: ['内装の工事', `${y(0.1, 0.2)}（相見積りで決めた）`], ok: '問題ありません' },
      { c: ['設備の工事', `${y(0.1, 0.25)}（図面から拾った数量で）`], ok: '問題ありません' },
      { c: ['現場の管理費', '工期6か月分を計上'], ok: '工期どおりです' },
      { c: ['保険', '工事の保険を計上'], ok: '問題ありません' },
    ];
    const bads = [
      { c: ['仮設の工事（足場・仮囲い・電気）', '計上なし'], why: '仮設は必ずかかる費用です。抜けると赤字のもとになります' },
      { c: ['産業廃棄物の処分', '計上なし'], why: '解体材や端材の処分費が抜けています' },
      { c: ['資材の値上がり', '半年前の単価のまま'], why: '資材は値上がりしています。発注の時期の単価で見直すべきです' },
      { c: ['予備の費用', '0円'], why: '手直しや想定外のための予備（数%）を見ておくべきです' },
      { c: ['工期', '雨の日を見込まず、休みなしの計算'], why: '天候と休日を見込まないと、工期が延びて管理費が膨らみます' },
    ];
    const p = gyFindOf(E, ['項目', '実行予算'], goods, bads, E.ri(2, 3), 4, '見落としや甘い所');
    return Object.assign(p, { brief: [`受注した${E.w.prod}の実行予算（現場で使ってよい原価の枠）が上がってきました。着工の前に、見落としや甘い所をすべて選んでください。`] });
  },
});

/* 為替予約：予約する割合 x。予約しない分は、為替のぶれで予算を外れる痛手（2乗）、予約する分は予約の費用 */
GY_NUM.hedge = {
  tol: 0.35,
  v: (P, x) => -(P.k1 * (1 - x) * (1 - x) + P.k2 * x),
  fb: (P, xo) => [`ぶれを抑える得と、予約の費用の比べ合いで、${fmtPct(xo * 100, 0)}ほどを予約するのが釣り合う所でした。全部を予約すると費用がかさみ、何もしないと為替のぶれをまともに受けます。`],
};
gyFam('kawase', {
  t: '輸入の代金の為替予約をどれだけするか', dept: 'admin', eng: ['trade', 'mfg', 'shop'], m: 'num', imp: 1, lv: [2, 11], who: '経理の担当', ab: { anal: 0.6, guts: 0.2, tech: 0.2 }, fx: [['cogs', 0.008, 6], ['bank', 1]],
  g: E => {
    const X = gyDeal(E, 2, 6), vol = E.r(0.06, 0.12), cost = E.r(0.004, 0.012), xo = E.r(0.45, 0.85);
    const k2 = X * cost, k1 = k2 / (2 * (1 - xo));
    return {
      brief: [`半年後に、${E.w.mat}の輸入の代金${fmtYen(X)}をドルで払います。いまの為替で予算を組んでいますが、為替は半年で±${fmtPct(vol * 100, 0)}ほど動きます。`, `銀行と為替予約をすれば、いまの水準で円の額が決まります（予約の費用は額の${fmtPct(cost * 100, 1)}）。予算を外れると、値上げの交渉や資金繰りで苦労します。どれだけ予約するか決めてください。`],
      model: 'hedge', par: { k1, k2 },
      x: { n: '予約する割合', f: 'pct', min: 0, max: 1, step: 0.05, init: 0 },
      data: [['払う額', fmtYen(X)], ['為替のぶれ（半年）', `±${fmtPct(vol * 100, 0)}`], ['予約の費用', fmtPct(cost * 100, 1)], ['予算を外れたときの痛手', E.pk(['大きい（客に値上げを頼みにくい）', 'かなり大きい（利益が薄い）'])]],
      note: '全部を予約すれば安心だが費用がかかる。ぶれの痛手と、費用の比べ合い',
    };
  },
});

gyFam('souko', {
  t: '倉庫の置き場を見直す', dept: 'ops', eng: ['trade', 'shop', 'mfg'], m: 'rank', imp: 1, who: '{site}の責任者', ab: { anal: 0.5, exec: 0.3, plan: 0.2 }, fx: [['cogs', 0.006, 12], ['es', 1]],
  g: E => {
    const items = [];
    for (let i = 0; i < 6; i++) { const f = E.ri(5, 120), w = E.r(0.5, 20), now = E.ri(10, 60); items.push({ n: `${E.w.prods[i % E.w.prods.length]}（${'ABCDEF'[i]}）`, kv: [['1日の出荷の回数', `${f}回`], ['1箱の重さ', `${fmtNum(w, 1)}kg`], ['いまの置き場から出口まで', `${now}m`]], val: f * now * (1 + w / 20) }); }
    return { brief: ['出荷の口に近い棚が2つ空きました。どの品をそこに移すか決めます。', '出す回数・重さ・いまの置き場の遠さを見て、移す品を2つ選んでください。'], items, k: 2, why: '「1日に出す回数×いまの遠さ」が、毎日歩いている距離です。重い品ほど運ぶ手間も大きくなります。' };
  },
});

gyFam('tenpo', {
  t: '店長会議の前に、店ごとの数字を読む', dept: 'plan', eng: ['shop', 'rest'], m: 'find', imp: 1, lv: [2, 11], who: '{site}の責任者', ab: { anal: 0.6, lead: 0.2, plan: 0.2 }, fx: [['dem', 0.02, 4], ['cogs', 0.005, 6]],
  g: E => {
    const cust = () => E.ri(250, 600), spend = () => E.nice(gyUnitPrice(E) * E.r(0.9, 1.3));
    const row = (n, c, s, lab, cg, note) => ({ c: [n, `${c}人`, `${fmtNum(s, 0)}円`, fmtPct(lab * 100, 0), fmtPct(cg * 100, 0, { sign: true }), note] });
    const names = E.shuf(['駅前店', '本店', '国道店', 'モール店', '住宅地店', '大学前店', '港店', '北口店']);
    const goods = [0, 1, 2, 3].map(i => Object.assign(row(names[i], cust(), spend(), E.r(0.26, 0.31), E.r(-0.03, 0.04), '―'), { ok: '数字に目立った問題はありません' }));
    const bads = [
      Object.assign(row(names[4], cust(), spend(), E.r(0.38, 0.45), E.r(-0.02, 0.02), '―'), { why: '人件費の割合がほかより大きく高い。シフトの組み方を見直すべきです' }),
      Object.assign(row(names[5], cust(), spend(), E.r(0.27, 0.3), E.r(-0.18, -0.1), '近くに競合が開店'), { why: '客数が大きく落ちています。競合への手当てが要ります' }),
      Object.assign(row(names[6], cust(), E.nice(gyUnitPrice(E) * 0.6), E.r(0.27, 0.3), E.r(-0.02, 0.02), '―'), { why: '客単価がほかより大きく低い。勧め方や品ぞろえに問題があります' }),
      Object.assign(row(names[7], cust(), spend(), E.r(0.27, 0.3), E.r(-0.02, 0.02), '廃棄が先月の3倍'), { why: '廃棄が急に増えています。発注か保管に問題があります' }),
    ];
    const p = gyFindOf(E, ['店', '1日の客数', '客単価', '人件費の割合', '客数の前の年から', 'メモ'], goods, bads, E.ri(2, 3), 4, '手を打つべき店');
    return Object.assign(p, { brief: ['店長会議の前に、店ごとの数字を並べました。ほかの店と比べて、手を打つべき店をすべて選んでください。'] });
  },
});

gyFam('madoguchi', {
  t: '問い合わせの窓口の人数を決める', dept: 'ops', eng: ['subs', 'cap', 'trans', 'shop', 'pro'], m: 'num', imp: 1, who: '{site}の責任者', ab: { anal: 0.5, exec: 0.3, lead: 0.2 }, fx: [['rep', 0.01], ['es', 1.5]],
  g: E => {
    const mu = E.ri(6, 20), sd = mu * E.r(0.12, 0.28), W = E.nice(E.r(25, 35) * 1e4), L = E.nice(W * E.r(1.5, 4));
    const hist = [0, 1, 2, 3, 4].map(() => Math.max(1, Math.round(mu + sd * (E.R() + E.R() - 1) * 1.7)));
    return {
      brief: ['来月の問い合わせの窓口（電話・チャット）の人数を決めます。足りない日は、待たされたお客の不満が積もって、解約や悪い口コミにつながります。', `1人あたりの費用は月${fmtYen(W)}。人が1人足りない日が続くと、月に${fmtYen(L)}ほどの損が出る見込みです。`],
      model: 'staff', par: { mu, sd, W, L },
      x: { n: '窓口の人数', f: 'nin', min: Math.max(1, Math.round(mu * 0.6)), max: Math.round(mu * 1.6), step: 1, init: Math.round(mu * 0.8) },
      data: [['1人あたりの費用（月）', fmtYen(W)], ['1人足りないときの損（月）', fmtYen(L)]].concat(hist.map((x, i) => [`過去の月（${i + 1}）に要った人数`, `${x}人`])),
      note: '要る人数のぶれを読む。足りない損と、多すぎる費用のどちらが重いか',
    };
  },
});

gyFam('sharyo', {
  t: '車両（設備）の入れ替え方を選ぶ', dept: 'ops', eng: ['trans', 'build', 'trade'], m: 'pick', imp: 1, lv: [2, 11], who: '{site}の責任者', ab: { anal: 0.5, tech: 0.3, plan: 0.2 }, fx: [['fuel', 0.06, 12], ['acc', 0.1, 12]],
  g: E => {
    const deal = gyDeal(E, 0.3, 1);
    const nd = E.pk([
      { say: '今年は手元の資金が苦しい。', s: '資金が苦しいので、初めの支払いの小ささを重く見るべきでした。', w: [3, 1, 1, 1] },
      { say: '燃料代がかさんで利益を圧迫しています。', s: '燃料代が課題なので、燃費の良さを重く見るべきでした。', w: [1, 3, 1, 1] },
      { say: '去年、故障と事故が続きました。', s: '故障と事故が課題なので、安全と故障の少なさを重く見るべきでした。', w: [1, 1, 3, 1] },
    ]);
    const cols = [
      { n: '初めの支払い', f: 'yen', b: 'lo', g: z => E.nice(deal * (0.2 + z * 1 + E.r(-0.05, 0.05))) },
      { n: '燃料代（年）', f: 'yen', b: 'lo', g: z => E.nice(deal * (0.35 - z * 0.15 + E.r(-0.03, 0.03))) },
      { n: '安全・故障の少なさ', f: '', b: 'hi', g: z => clamp(Math.round(z * 2 + E.r(-0.5, 0.5)), 0, 2), lab: GY_LABQ },
      { n: '使える年数', f: '', b: 'hi', g: z => Math.round(5 + z * 8 + E.r(-1, 1)) },
    ];
    const p = gyPickOf(E, ['中古を買う', '新車（新しい型）を買う', 'リースで借りる'], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`古くなった${E.pk(['車両', 'トラック', '作業車'])}を3台入れ替えます。${nd.say}`, '入れ替え方を1つ選んでください。'] });
  },
});

gyFam('denki', {
  t: '電気の契約を見直す', dept: 'admin', eng: ['mfg', 'cap', 'subs', 'shop', 'rest'], m: 'pick', imp: 1, who: '総務の担当', ab: { anal: 0.6, nego: 0.2, tech: 0.2 }, fx: [['energy', 0.06, 12]],
  g: E => {
    const yen = Math.max(50e4, (E.amt || 1e7) * 0.03);
    const nd = E.pk([
      { say: '電気代は、予算どおりに収まることが何より大事です（値上がりの年に赤字になった）。', s: '予算どおりに収めたいので、値段のぶれの小ささを重く見るべきでした。', w: [1, 3, 1] },
      { say: '少しでも安くしたい。ぶれはある程度は呑めます。', s: '安さを取りたい場面でした。', w: [3, 0.5, 1] },
      { say: '取引先から、環境への取り組み（再エネの電気）を求められています。', s: '再エネの割合を重く見るべきでした。', w: [1, 1, 3] },
    ]);
    const cols = [
      { n: '年の電気代の見込み', f: 'yen', b: 'lo', g: z => E.nice(yen * 12 * (0.9 + z * 0.2 + E.r(-0.03, 0.03))) },
      { n: '値段のぶれ', f: '', b: 'lo', g: () => E.ri(0, 2), lab: GY_LAB3R },
      { n: '再エネの割合', f: 'pct', b: 'hi', g: () => E.pk([0, 0.3, 1]) },
    ];
    const p = gyPickOf(E, ['いまの電力会社の固定の料金', '市場の値段に連動する料金', '再エネ100%の料金'], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`${E.w.site}の電気の契約の更新です。3つのプランの見積があります。${nd.say}`, '1つを選んでください。'] });
  },
});

gyFam('kenshu', {
  t: '{crew}の研修を計画する', dept: 'admin', eng: 'all', m: 'mix', imp: 1, lv: [3, 11], any: true, who: '人事の担当', ab: { coach: 0.5, plan: 0.3, trust: 0.2 }, fx: [['es', 3], ['quit', 0.12, 12], ['spend']],
  g: E => {
    const needsPool = [
      { tag: 'basic', n: '新人の立ち上がりが遅い', say: '新人が一人前になるまで時間がかかる' },
      { tag: 'safety', n: '事故・ミスが多い', say: '小さな事故やミスが減らない' },
      { tag: 'cs', n: 'お客への応対にむら', say: '応対の良し悪しが人によって違う' },
      { tag: 'leader', n: 'リーダーが育たない', say: '班長・主任になりたがる人がいない' },
      { tag: 'digital', n: '新しい道具を使いこなせない', say: '入れたシステムを使いこなせていない' },
    ];
    const itemsPool = [
      { n: '先輩がつく1対1の指導（OJT）の仕組み', c: 2, tag: { basic: 1 } },
      { n: '危ない場面を体験する安全の研修', c: 2, tag: { safety: 1 } },
      { n: '応対の手本づくりと、ロールプレイ', c: 2, tag: { cs: 1 } },
      { n: '班長向けのリーダー研修', c: 3, tag: { leader: 1 } },
      { n: 'システムの使い方の勉強会', c: 1, tag: { digital: 1 } },
      { n: '有名な講師の講演会', c: 3, tag: { lecture: 1 } },
      { n: '豪華な社員旅行', c: 4, tag: { trip: 1 } },
    ];
    const p = gyMixOf(E, needsPool, itemsPool, { unit: Math.max(5e4, E.nice((E.deal || 1e7) * 0.02)), k: 3, inv: [`${E.w.crew}に困りごとを聞く`, '事故とクレームの記録を見直す'] });
    return Object.assign(p, { brief: [`${E.w.crew}の研修を計画します。予算は${fmtYen(p.bud)}、${p.k}つまで。`, `分かっていること：「${p.needs.filter(x => !x.hid).map(x => x.say).join('」「')}」`] });
  },
});

gyFam('suisen', {
  t: '昇格に推す部下を選ぶ', dept: 'admin', eng: 'all', m: 'pick', imp: 2, lv: [3, 11], any: true, k: false, who: '人事の担当', ab: { coach: 0.4, trust: 0.3, pol: 0.3 }, fx: [],
  g: E => {
    const nd = E.pk([
      { say: '会社は、成果で報いる姿勢を打ち出しています。', s: '成果で報いる方針なので、成果を最も重く見るべきでした。', w: [3, 1, 1, 0.5] },
      { say: '新しく作る班をまとめる人を選ぶ昇格です。', s: '人をまとめる役なので、人望と面倒見を重く見るべきでした。', w: [1, 3, 1, 0.5] },
      { say: '若手の流出が続いていて、伸びる人を早く引き上げたい。', s: '伸びる人を早く引き上げたい場面でした。', w: [1, 1, 3, 0.5] },
    ]);
    const cols = [
      { n: 'この1年の成果', f: '', b: 'hi', g: z => clamp(Math.round(z * 2 + E.r(-0.4, 0.4)), 0, 2), lab: ['B', 'A', 'S'] },
      { n: '人望・面倒見', f: '', b: 'hi', g: () => E.ri(0, 2), lab: GY_LABQ },
      { n: '伸びしろ', f: '', b: 'hi', g: z => clamp(Math.round((1 - z) * 2 + E.r(-0.5, 0.5)), 0, 2), lab: GY_LAB3 },
      { n: '年数', f: '', b: 'hi', g: z => Math.round(3 + z * 10 + E.r(-1, 1)) },
    ];
    const p = gyPickOf(E, [`${E.nm()}さん`, `${E.nm()}さん`, `${E.nm()}さん`], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`今年、部下の中から1人を昇格に推せます。${nd.say}`, '推す1人を選んでください。'] });
  },
});

gyFam('ukeire', {
  t: '外注先の納めたものを検収する', dept: 'ops', eng: ['pro', 'build', 'mfg', 'subs'], m: 'find', imp: 1, who: '{site}の責任者', ab: { tech: 0.5, anal: 0.3, guts: 0.2 }, fx: [['rep', 0.015], ['cogs', 0.006, 6]],
  g: E => {
    const sup = E.coN('sup');
    const goods = [
      { c: ['数量', '注文どおり'], ok: '問題ありません' },
      { c: ['試験の記録', '決めた項目をすべて試し、合格'], ok: '問題ありません' },
      { c: ['納期', '約束の日に納品'], ok: '問題ありません' },
      { c: ['書類', '取扱いの説明書が付いている'], ok: '問題ありません' },
      { c: ['見た目', '傷・汚れなし'], ok: '問題ありません' },
    ];
    const bads = [
      { c: ['仕様', '仕様書の3項目のうち1つが、別のやり方に変わっている（相談なし）'], why: '仕様の勝手な変更です。直させるか、合意を取るべきです' },
      { c: ['試験の記録', '一部の試験が「省略」と書いてある'], why: '試していない所に不具合が残るおそれがあります' },
      { c: ['請求', '追加の作業として、頼んでいない費用が上乗せ'], why: '頼んでいない費用は払う理由がありません' },
      { c: ['権利', '中身の一部に、外注先の別の客向けのものが流用されている'], why: '他人の権利を侵すおそれがあります' },
    ];
    const p = gyFindOf(E, ['確かめたこと', '結果'], goods, bads, E.ri(1, 3), 4, '受け取る前に直させる所');
    return Object.assign(p, { brief: [`外注先の${sup}から、頼んでいた${E.w.mat}が納められました。検収（受け取りの確認）をします。受け取る前に直させる所をすべて選んでください。`] });
  },
});

gyFam('nenkan', {
  t: '年間契約にするか、その都度買うか', dept: 'ops', eng: ['shop', 'rest', 'mfg', 'trade', 'build', 'cap'], m: 'pick', imp: 1, lv: [1, 11], who: '{site}の責任者', ab: { anal: 0.5, nego: 0.3, plan: 0.2 }, fx: [['cogs', 0.012, 12]],
  g: E => {
    const vol = gyDeal(E, 1, 4);
    const nd = E.pk([
      { say: `来年の${E.w.mat}の使う量は、ほぼ読めています（毎年同じ）。`, s: '量が読めるなら、量を約束して安く買うのが得でした。', w: [3, 1, 1] },
      { say: '来年は売れ行きが読めません。量を約束して余ると困ります。', s: '量が読めないので、縛られない買い方（余ったときの損の小ささ）を重く見るべきでした。', w: [1, 3, 1] },
      { say: `${E.w.mat}の値段は、この先上がりそうだと言われています。`, s: '値上がりが見込まれるので、値段を今のうちに固める買い方が得でした。', w: [1, 1, 3] },
    ]);
    const cols = [
      { n: 'いまの値段から', f: 'pct', b: 'lo', g: z => +(-0.08 + z * 0.1 + E.r(-0.01, 0.01)).toFixed(3) },
      { n: '余ったときの損', f: 'yen', b: 'lo', g: z => E.nice(vol * (0.15 - z * 0.13 + E.r(-0.02, 0.02))) },
      { n: '値上がりへの備え', f: '', b: 'hi', g: z => clamp(Math.round((1 - z) * 2 + E.r(-0.4, 0.4)), 0, 2), lab: ['なし', '半分', '固定'] },
    ];
    const p = gyPickOf(E, ['1年分の量を約束する年間契約', '半年ごとの契約', 'その都度、相場で買う'], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`${E.w.sup}から、${E.w.mat}の買い方について提案がありました。年に${fmtYen(vol)}ほど買っています。${nd.say}`, '買い方を1つ選んでください。'] });
  },
});
