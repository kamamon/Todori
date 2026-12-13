'use strict';
/* =========================================================
 *  34h_gyomu_fam_a.js : 業務の種類（営業・企画）と、業務をつくる道具
 *   書き方は 34g_gyomu_core.js の gyFam を参照。E（gyKit）：乱数 r・ri・pk・ch・shuf、名前 nm・full・coN、言葉 w、金額の目安 amt・deal
 *   会社経営モードの効き目 fx：dem 需要・price 値段（同じ数量で売上が増減）・cogs 原価（仕入れ・外注・燃料の値引き）・rep 評判・
 *     shrink 棚卸減耗・energy 光熱費・fuel 燃料・acc 事故・food 食中毒・leak 情報漏えい・quit 離職（ここまで[種類, 大きさ, 月数]）・
 *     es 従業員満足度・inc 臨時の収入（案件の大きさに対する割合）・loss あとで出る損（同）・spend 選んだ提案の費用を広告費に・trust 取締役会の信任・bank 銀行との関係・mot 幹部のやる気
 * ========================================================= */

/* ---------- 業務をつくる道具 ---------- */
/* 比べて選ぶ：cols の g(z, i, E) で値をつくる。z は案ごとの「質の高さ」（0〜1） */
function gyPickOf(E, names, cols, need, inv, invN = 1) {
  const n = names.length;
  const zs = E.shuf(names.map((x, i) => clamp((i + 0.15 + E.r(0, 0.7)) / n, 0, 1)));
  const rows = names.map((nm, i) => ({ n: nm, v: cols.map(c => c.g(zs[i], i, E)), d: '' }));
  const p = { cols: cols.map(c => ({ n: c.n, f: c.f, b: c.b, hid: !!c.hid, lab: c.lab })), rows, w: need.w, why: need.s, inv: inv || [], invN };
  if (need.must) p.must = need.must(rows);
  return p;
}
/* 段階の呼び名 */
const GY_LAB3 = ['低い', 'ふつう', '高い'];
const GY_LAB3R = ['小さい', 'ふつう', '大きい'];
const GY_LABQ = ['△', '○', '◎'];
/* 提案を組み立てる：needsPool から nN 個（うち nH 個は聞き出さないと分からない）、itemsPool から関係のある品と関係のない品を混ぜる */
function gyMixOf(E, needsPool, itemsPool, o = {}) {
  const nN = o.nN || 3, nH = o.nH === undefined ? 1 : o.nH;
  const ns = E.shuf(needsPool).slice(0, nN);
  const ws = E.shuf([3, 2, 2, 1, 1]).slice(0, nN);
  const needs = ns.map((x, i) => ({ tag: x.tag, n: x.n, say: x.say, w: ws[i], hid: i >= nN - nH }));
  const tags = new Set(needs.map(x => x.tag));
  const rel = E.shuf(itemsPool.filter(it => Object.keys(it.tag).some(t => tags.has(t)))).slice(0, o.nRel || 5);
  const irr = E.shuf(itemsPool.filter(it => !Object.keys(it.tag).some(t => tags.has(t)))).slice(0, o.nIrr || 2);
  const unit = o.unit || 1;
  const items = E.shuf(rel.concat(irr)).map(it => ({ n: it.n, c: Math.round(it.c * unit), tag: it.tag, d: it.d || '' }));
  // 予算：求めに応える安い組み合わせが、ちょうど入るくらい
  const cover = [];
  for (const nd of needs.slice().sort((a, b) => b.w - a.w)) { const cand = items.filter(it => it.tag[nd.tag] >= 0.6).sort((a, b) => a.c - b.c)[0]; if (cand && !cover.includes(cand)) cover.push(cand); }
  const bud = Math.max(Math.round(sum(cover, it => it.c) * (o.slack || 1.0)), Math.round(unit * 2));
  const k = o.k || Math.max(2, Math.min(4, cover.length + (o.kPlus || 0)));
  const hidI = needs.map((x, i) => (x.hid ? i : -1)).filter(i => i >= 0);
  const inv = (o.inv || ['もう一度、担当者に話を聞く', '決める立場の人に会って聞く']).slice(0, Math.max(1, hidI.length)).map((l, j) => ({ l, need: hidI[j] }));
  return { items, needs, bud, k, cf: o.cf || 'yen', inv: hidI.length ? inv : [], invN: o.invN || 1 };
}
/* 見抜く：pool の中から bad を nB 個、ふつうのものを nG 個。行は { c: [見出し, 中身…], bad, why, ok } */
function gyFindOf(E, head, goods, bads, nB, nG, what) {
  const b = E.shuf(bads).slice(0, nB), g = E.shuf(goods).slice(0, nG);
  return { head, rows: E.shuf(b.map(x => Object.assign({ bad: true }, x)).concat(g.map(x => Object.assign({ bad: false }, x)))), what };
}
/* 場面の型：pats（事実の型）から1つ選び、選択肢ごとの出来を型ごとに決める。opts: [{ l, s: [型ごとの出来], r: [型ごとの結果の文] , why }] */
function gyRespOf(E, pats, q, opts, step2) {
  const pi = E.ri(0, pats.length - 1), P = pats[pi];
  // その型でいちばん良い対応を1にそろえる
  const mx1 = Math.max(...opts.map(o => o.s[pi])) || 1;
  const steps = [{ q, opts: opts.map(o => ({ l: o.l, s: +(o.s[pi] / mx1).toFixed(3), r: Array.isArray(o.r) ? o.r[pi] : o.r, why: o.why, nx: step2 && o.go ? 1 : null })) }];
  if (step2) { const mx2 = Math.max(...step2.opts.map(o => o.s[pi])) || 1; steps.push({ q: step2.q, opts: step2.opts.map(o => ({ l: o.l, s: +(o.s[pi] / mx2).toFixed(3), r: Array.isArray(o.r) ? o.r[pi] : o.r, why: o.why })) }); }
  return { pat: pi, fact: P, steps };
}
/* 案件の大きさ（円）。会社経営：事業の月の売上の一部。出世：職位に応じた案件の大きさ */
function gyDeal(E, lo = 0.6, hi = 1.6) { return E.nice((E.deal || 1e7) * E.r(lo, hi)); }
/* 1つあたりの値段の目安（円）。業種の型ごとに、だいたいの桁 */
const GY_UNIT_PRICE = { shop: [800, 6000], rest: [900, 4500], mfg: [300, 30000], build: [2e6, 4e7], trade: [2000, 40000], pro: [60e4, 150e4], subs: [500, 6000], cap: [3000, 30000], trans: [1500, 20000] };
function gyUnitPrice(E) { const [a, b] = GY_UNIT_PRICE[E.eng] || [1000, 10000]; return E.nice(Math.exp(E.r(Math.log(a), Math.log(b)))); }

/* =========================================================
 *  営業
 * ========================================================= */
gyFam('teian', {
  t: '{cust}への提案を組み立てる', dept: 'sales', eng: 'corp', m: 'mix', imp: 2, who: '営業の責任者', ab: { nego: 0.35, plan: 0.35, pres: 0.3 }, fx: [['dem', 0.05, 6]],
  g: E => {
    const w = E.w, deal = gyDeal(E), co = E.coN('cust');
    const needsPool = [
      { tag: 'price', n: '費用を抑えたい', say: '今期は予算が厳しくて' },
      { tag: 'speed', n: '急いでいる', say: '来月には始めたい' },
      { tag: 'quality', n: '品質を落とせない', say: '前の取引先で不良が続いた' },
      { tag: 'support', n: '始めたあとの支えがほしい', say: '社内に詳しい人がいない' },
      { tag: 'custom', n: '自社に合わせてほしい', say: 'うちのやり方は少し特殊で' },
      { tag: 'record', n: '実績のある所に頼みたい', say: '上に説明できる材料がほしい' },
      { tag: 'pay', n: '支払いを先にしたい', say: '支払いは期をまたぎたい' },
      { tag: 'small', n: 'まず小さく試したい', say: 'いきなり全部は決められない' },
    ];
    const itemsPool = [
      { n: 'ボリューム割引（5%）', c: 3, tag: { price: 1 } },
      { n: `${w.item}の短納期・前倒しの対応`, c: 3, tag: { speed: 1 } },
      { n: '検査の記録と品質の保証書をつける', c: 2, tag: { quality: 1 } },
      { n: '始めてから3か月の無償の支援', c: 3, tag: { support: 1 } },
      { n: '仕様を打ち合わせて個別に作り込む', c: 4, tag: { custom: 1 } },
      { n: '同業の事例と、見学の案内', c: 1, tag: { record: 1 } },
      { n: '支払いを60日後に延ばす', c: 2, tag: { pay: 1 } },
      { n: 'まず少量で試せる契約', c: 1, tag: { small: 1, price: 0.3 } },
      { n: '専任の担当者をつける', c: 2, tag: { support: 0.6, speed: 0.4 } },
      { n: '保守の年間契約をセットで割引', c: 2, tag: { support: 0.5, price: 0.4 } },
      { n: '自社の環境への取り組みの資料', c: 1, tag: { eco: 1 } },
      { n: '豪華な会食の席を設ける', c: 2, tag: { treat: 1 } },
    ];
    const p = gyMixOf(E, needsPool, itemsPool, { unit: deal * 0.012, k: 3, inv: [`${co}の現場の担当者にもう一度聞く`, `${co}の決裁をする部長に会って聞く`] });
    const vis = p.needs.filter(x => !x.hid);
    return Object.assign(p, {
      brief: [`${w.cust}の${co}から、${w.prod}の引き合いが来ました。案件の大きさは${fmtYen(deal)}ほど。`,
        `担当の${E.nm()}さんの話では「${vis.map(x => x.say).join('。')}」とのこと。ほかに2社が提案に来ています。`,
        `値引きや無償の対応に使える枠は${fmtYen(p.bud)}。提案に盛り込めるのは${p.k}つまで。相手の求めに合うものを選んで、提案を組み立ててください。`],
    });
  },
});

gyFam('bid', {
  t: '相見積りの利幅を決める（{prod}）', dept: 'sales', eng: ['mfg', 'build', 'trade', 'pro', 'trans', 'cap'], m: 'num', imp: 2, who: '営業の責任者', ab: { anal: 0.4, nego: 0.4, plan: 0.2 }, fx: [['dem', 0.04, 4], ['price', 0.01, 4]],
  g: E => {
    const w = E.w, deal = gyDeal(E), C = E.nice(deal * 0.88), m0 = E.r(0.08, 0.2), k = E.r(0.02, 0.035);
    const past = [];
    for (let i = 0; i < 6; i++) { const m = clamp(m0 + E.r(-0.09, 0.1), 0.02, 0.34); const p = 1 / (1 + Math.exp((m - m0) / k)); past.push([m, E.R() < p]); }
    past.sort((a, b) => a[0] - b[0]);
    return {
      brief: [`${w.cust}の${E.coN('cust')}から、${w.prod}の相見積りの依頼です。原価の見込みは${fmtYen(C)}。`,
        `同じ客や似た案件で、これまでに出した利幅と結果は右のとおり。利幅を厚くすれば儲かりますが、取れなければ0です。`,
        '見積に乗せる利幅（原価に対する割合）を決めてください。'],
      model: 'bid', par: { C, m0, k },
      x: { n: '利幅', f: 'pct', min: 0, max: 0.34, step: 0.01, init: 0.15 },
      data: [['原価の見込み', fmtYen(C)]].concat(past.map(([m, won]) => [`過去：利幅${fmtNum(m * 100, 0)}%`, won ? '受注' : '失注'])),
      note: '1件の儲け＝原価×利幅。取れる見込みとの掛け算で考える',
    };
  },
});
/* 入札：予定価格・最低制限価格（隠れ）・ほかの会社のいちばん安い札（ばらつく） */
GY_NUM.nyusatsu = {
  v: (P, x) => { if (x < P.minR) return -P.C * 0.02; let pw = 0, ws = 0; for (let k = -3; k <= 3; k += 0.25) { const c = P.mc + k * P.sd; const w = Math.exp(-k * k / 2); ws += w; if (c > x) pw += w; } return pw / ws * (x * P.P - P.C); },
  fb: (P) => [`最低制限価格は予定価格の${fmtNum(P.minR * 100, 1)}%でした（これを下回ると失格）。ほかの会社の札は${fmtNum(P.mc * 100, 1)}%前後に集まっていました。`],
};
gyFam('nyusatsu', {
  t: '公共の入札にいくらで札を入れるか', dept: 'sales', eng: ['build', 'pro', 'trans', 'cap'], m: 'num', imp: 2, lv: [2, 11], who: '営業の責任者', ab: { anal: 0.5, guts: 0.2, nego: 0.3 }, fx: [['dem', 0.05, 6]],
  g: E => {
    const P = E.nice(gyDeal(E, 1, 2.5)), C = E.nice(P * E.r(0.76, 0.84)), minR = E.r(0.85, 0.9), mc = E.r(minR + 0.01, 0.95), sd = E.r(0.01, 0.02);
    const past = [0, 1, 2, 3, 4].map(() => clamp(mc + E.r(-1.6, 1.6) * sd, minR + 0.002, 0.995));
    return {
      brief: [`${E.pk(['市', '県', '国の出先機関'])}の${E.w.prod}の入札です。予定価格は${fmtYen(P)}（公表）、原価の見込みは${fmtYen(C)}。`,
        '最低制限価格（これを下回ると失格）は公表されませんが、例年は予定価格の85〜90%の間です。',
        '予定価格に対して、何%の札を入れるか決めてください。'],
      model: 'nyusatsu', par: { P, C, minR, mc, sd },
      x: { n: '札の値（予定価格に対する割合）', f: 'pct1', min: 0.84, max: 1, step: 0.002, init: 0.95 },
      data: [['予定価格', fmtYen(P)], ['原価の見込み', `${fmtYen(C)}（予定価格の${fmtNum(C / P * 100, 1)}%）`]].concat(past.map((x, i) => [`似た入札の落札率（${i + 1}）`, `${fmtNum(x * 100, 1)}%`])),
      note: '落札率が並ぶあたりより少し下で、最低制限価格より上',
    };
  },
});

gyFam('neage', {
  t: '{cust}に値上げをお願いする', dept: 'sales', eng: 'corp', m: 'nego', imp: 2, lv: [1, 11], who: '営業の責任者', ab: { nego: 0.6, pres: 0.2, guts: 0.2 }, fx: [['price', 0.02, 12]],
  g: E => {
    const up = E.ri(6, 14), R = E.r(0.035, 0.085), B = 0.02;
    const co = E.coN('cust');
    return {
      brief: [`${E.w.mat}の値上がりで、${E.w.prod}の原価がこの1年で${up}%上がりました。いちばん大きな取引先の${co}に、値上げをお願いします。`,
        `少なくとも${fmtPct(B * 100, 0)}は上げないと、この取引は赤字に近づきます。相手は「据え置きで」と言っています。強く出すぎると、ほかの会社への切り替えを考えられます。`,
        '何%の値上げを申し入れるか、やり取りしながら決めてください。'],
      side: 'sell', f: 'pct1', a0: 0, R, B, step: 0.005, rounds: 3, x0: 0.06, lo: 0, hi: 0.15,
      say: { open: '今の値段のままで、お願いできませんか', acc: '……分かりました。その幅なら社内を通せます', cnt: 'そこまでは無理です。この幅ならなんとか', walk: 'それでは、ほかの会社の見積を取らせてもらいます', last: 'これが精いっぱいです' },
      hint: `${co}の購買の担当が、ほかの仕入先の値上げも${fmtNum((R - 0.01) * 100, 0)}〜${fmtNum((R + 0.01) * 100, 0)}%なら受けていると漏らしました`,
      inv: [{ l: '相手の購買の事情を探る' }], invN: 1, noDeal: 0.15,
      tip: '原価の上がり方を数字で見せ、相手が社内で説明できる幅を探るのが値上げの交渉です。',
    };
  },
});

gyFam('nebiki', {
  t: '大口の客から値下げを求められた', dept: 'sales', eng: 'corp', m: 'nego', imp: 2, lv: [1, 11], who: '営業の責任者', ab: { nego: 0.6, anal: 0.2, guts: 0.2 }, fx: [['price', 0.015, 12]],
  g: E => {
    const co = E.coN('cust'), a0 = E.pk([0.08, 0.1, 0.12]), R = E.r(0.015, 0.045), B = 0.06;
    return {
      brief: [`取引の大きい${co}から、${E.w.prod}の値段を${fmtPct(a0 * 100, 0)}下げてほしいと言われました。理由は「よその見積のほうが安い」。`,
        `この取引の粗利から考えて、下げられるのは${fmtPct(B * 100, 0)}までです。下げ幅が小さいほど、こちらの利益が残ります。`,
        '何%の値下げで手を打つか、やり取りしながら決めてください。'],
      side: 'buy', f: 'pct1', a0, R, B, step: 0.005, rounds: 3, x0: 0.01, lo: 0, hi: 0.12,
      say: { open: `${fmtPct(a0 * 100, 0)}は下げてもらわないと`, acc: 'それなら、今回は御社で続けます', cnt: 'その幅では上に説明できません。このあたりでどうですか', walk: '話になりませんね。よそに切り替えます', last: 'これ以上は譲れません' },
      hint: `${co}の担当は、よその見積は品質の条件が違うと分かっていて、${fmtNum((R - 0.01) * 100, 0)}〜${fmtNum((R + 0.01) * 100, 0)}%くらい下がれば社内を説得できるようです`,
      inv: [{ l: 'よその見積の中身を探る' }], invN: 1, noDeal: 0.1,
      tip: '相手の「よその見積」の中身（条件の違い）を突き、下げ幅を小さく抑えるのが定石です。',
    };
  },
});

/* クレームの中身（事業の型ごと） */
const GY_CLAIM = {
  shop: ['買った{prod}が、使い始めてすぐに壊れた', '店の対応が悪かったとSNSに書かれた'],
  rest: ['料理に髪の毛が入っていた', '予約の席が用意されておらず、長く待たされた'],
  mfg: ['納めた{prod}の一部に、寸法の外れた不良が混じっていた', '納期が2日遅れ、相手のラインが止まった'],
  build: ['引き渡した建物で、雨漏りがした', '工事の音と車の出入りで、近所から苦情が来た'],
  trade: ['届いた{prod}の数量が注文と違った', '品質の悪いロットが混じっていた'],
  pro: ['納めた成果物に不具合があり、相手の業務が半日止まった', '担当者の説明が足りず、話が食い違った'],
  subs: ['サービスが3時間つながらなかった', '請求が二重になっていた'],
  cap: ['予約した設備が故障で使えなかった', 'スタッフの応対が冷たかったと苦情が来た'],
  trans: ['預かった荷物が壊れて届いた', '便が大きく遅れ、乗り継ぎに間に合わなかった'],
};
gyFam('claim', {
  t: '{cust}からのクレームに対応する', dept: 'sales', eng: 'all', m: 'resp', imp: 2, who: '{site}の責任者', ab: { trust: 0.35, nego: 0.25, guts: 0.2, pres: 0.2 }, fx: [['rep', 0.02], ['dem', 0.03, 3]],
  g: E => {
    const what = gyFill(E.pk(GY_CLAIM[E.eng] || GY_CLAIM.mfg), E.w);
    const pats = [
      '記録を見ると、こちらの確認の漏れが原因なのはほぼ確かです。',
      '記録は残っていて、原因はまだはっきりしません。こちらの説明の不足と、相手の使い方の両方があり得ます。',
      '調べると、説明書で避けるようにお願いしている使い方をされていました。ただ、10年来の大事なお客です。',
    ];
    const r = gyRespOf(E, pats, 'まず、どう動きますか',
      [{ l: 'すぐに出向いて謝り、事実を確かめると約束する', s: [1, 0.7, 0.6], go: 1, r: ['すぐ出向いたことで、相手の怒りはかなり収まりました。', '出向いて話を聞いたことで、相手は落ち着きました。', '顔を見せたことで、相手の態度はやわらぎました。'] },
       { l: '電話で事情を聞き、記録を確かめてから折り返す', s: [0.6, 1, 0.9], go: 1, r: ['「まず謝るのが先では」と言われましたが、話は進みました。', '事実を押さえてから話したので、筋道の通った話し合いになりました。', '記録をもとに落ち着いて話せました。'] },
       { l: '保証の範囲の外だと、書面で伝える', s: [0.05, 0.2, 0.35], r: ['相手は激怒し、取引の見直しを言い出しました。', '冷たい対応だと受け取られ、関係が冷えました。', '筋は通っていますが、長年のお客は離れていきそうです。'], why: '' },
       { l: '担当者に任せて、様子を見る', s: [0.15, 0.25, 0.15], r: ['対応が遅れ、相手の上の人から抗議が来ました。', '時間がたつほど、相手の不満はふくらみました。', '担当者だけでは話がまとまりませんでした。'] }],
      { q: '事実がそろいました。どう締めくくりますか',
        opts: [{ l: '無償でやり直し・交換し、再発を防ぐ手立てを書面で出す', s: [1, 0.6, 0.5], r: ['誠意が伝わり、かえって信頼が深まりました。', '手厚い対応に相手は満足しましたが、費用は重くなりました。', '相手は喜びましたが、こちらの持ち出しが大きくなりました。'] },
          { l: '費用を折半し、説明書きと手順を見直すと約束する', s: [0.4, 1, 0.7], r: ['「こちらのミスなのに半分か」と不満が残りました。', '原因が両方にあることを相手も認め、気持ちよくまとまりました。', '筋の通った落としどころで、関係も保てました。'] },
          { l: '今回は有償だと説明し、次の注文での値引きを申し出る', s: [0.1, 0.5, 1], r: ['相手は納得せず、話がこじれました。', 'まとまりましたが、相手には少しわだかまりが残りました。', '正しい使い方を分かってもらい、次の注文にもつながりました。'] }] });
    const from = GY_SET.b2b.includes(E.eng) ? `${E.w.cust}の${E.coN('cust')}` : `お客（${E.w.cust}）`;
    return Object.assign(r, { brief: [`${from}から「${what}」とクレームが来ました。`, r.fact] });
  },
});

gyFam('yoshin', {
  t: '新しい取引先の信用を確かめる', dept: 'sales', eng: ['mfg', 'trade', 'build', 'pro'], m: 'find', imp: 2, lv: [1, 11], who: '営業の責任者', ab: { anal: 0.6, tech: 0.2, exec: 0.2 }, fx: [['dem', 0.02, 6], ['loss', 0.25]],
  g: E => {
    const deal = gyDeal(E);
    const goods = [
      { c: ['売上高', '前期より4%増えている'], ok: '少しずつ伸びていて、問題はありません' },
      { c: ['自己資本比率', '32%'], ok: '中小企業としては十分です' },
      { c: ['代表者', '創業から28年。地元の商工会の役員'], ok: '長く続いている会社です' },
      { c: ['取引の銀行', '地方銀行2行と信用金庫'], ok: 'ふつうの取引の形です' },
      { c: ['在庫', '売上の1.5か月分'], ok: '業界の平均くらいです' },
      { c: ['主な客', '大手3社で売上の6割'], ok: '偏りはありますが、相手は堅い会社です' },
      { c: ['従業員', '85人。この5年で少しずつ増加'], ok: '堅実に伸びています' },
      { c: ['税金・社会保険', '滞納なし'], ok: '問題ありません' },
    ];
    const bads = [
      { c: ['営業利益', '3期続けて赤字'], why: '本業で稼げていません。支払いが細るおそれがあります' },
      { c: ['ほかの仕入先への支払い', 'この半年で2回、遅れたという話'], why: '資金繰りが苦しい印です' },
      { c: ['借入金', '年商の1.4倍。この1年で急に増えた'], why: '借金で回している状態で、危うい形です' },
      { c: ['本社', 'この2年で2回移転'], why: '不自然な移転は、取り込み詐欺などで見られる印です' },
      { c: ['手形', '支払期日の延期（ジャンプ）を頼んだことがある'], why: '資金が回っていない、はっきりした印です' },
      { c: ['在庫', '売上の8か月分。増え続けている'], why: '売れない在庫が積み上がり、資金が寝ています' },
      { c: ['最初の注文', `いきなり${fmtYen(deal * 3)}の大口。支払いは90日後を希望`], why: '取引の初めから大口で長い支払いを求めるのは、取り込み詐欺の典型です' },
      { c: ['代表者', '半年前に交代。前の代表は行方が分からない'], why: '経営の実態がつかめません' },
    ];
    const p = gyFindOf(E, ['項目', '調べた結果'], goods, bads, E.ri(2, 3), 5, '取引を始める前に気にすべき点');
    return Object.assign(p, { brief: [`${E.w.cust}の${E.coN('cust')}から、${E.w.prod}の取引を始めたいと申し込みがありました。初めの注文は${fmtYen(deal)}ほど。`, '信用調査の報告と、もらった決算書の要点が下にあります。取引を始める前に気にすべき点（危ない印）を、すべて選んでください。'] });
  },
});

gyFam('kaishu', {
  t: '売掛金の支払いが遅れている', dept: 'sales', eng: 'b2b', m: 'resp', imp: 1, who: '経理の担当', ab: { nego: 0.4, guts: 0.3, anal: 0.3 }, fx: [['loss', 0.2], ['dem', 0.01, 3]],
  g: E => {
    const co = E.coN('cust'), amt = gyDeal(E, 0.4, 1);
    const pats = [
      `${co}の社長から先に連絡があり「大口の入金が遅れて、来月にはまとめて払える」とのこと。これまでの20年、遅れは一度もありません。`,
      `${co}とは、この1週間電話がつながりません。同業の話では、ほかでも支払いが止まっているようです。`,
      `${co}の経理から「請求書の数量が納品書と合わないので、止めている」と言われました。こちらの記録を見ると、たしかに一部が二重になっています。`,
    ];
    const r = gyRespOf(E, pats, `${co}への売掛金${fmtYen(amt)}の支払いが、期日を2週間過ぎています。どうしますか`,
      [{ l: '支払いの計画を出してもらい、合意書を交わす', s: [1, 0.35, 0.3], r: ['計画どおり、翌月に全額が入りました。関係も保てました。', '合意書は交わしましたが、そのあと連絡が途絶えました。', '原因はこちらの請求の誤りなのに、相手を疑う形になりました。'] },
       { l: '取引を止め、内容証明で督促し、保全の手を打つ', s: [0.2, 1, 0.05], r: ['長年の客を怒らせ、取引がなくなりました。', '早く動いたので、残っていた在庫を押さえ、半分以上を回収できました。', 'こちらの誤りだったと分かり、大きな信用を失いました。'] },
       { l: '請求の中身を、納品の記録と突き合わせて確かめ直す', s: [0.5, 0.3, 1], r: ['念のための確認で、時間が少し延びました。', '確認しているあいだに、相手の資金が尽きました。', '誤りを見つけて正しい請求書を出し直し、すぐ入金されました。'] },
       { l: '次の注文の代金と相殺しようと持ちかける', s: [0.6, 0.2, 0.3], r: ['相手は受け入れ、取引は続きました。', '次の注文は来ませんでした。', '話がかみ合わず、相手を困らせました。'] }]);
    return Object.assign(r, { brief: [r.fact] });
  },
});

gyFam('houmon', {
  t: '今月、どのお客を回るか決める', dept: 'sales', eng: 'corp', m: 'rank', imp: 1, who: '営業の責任者', ab: { anal: 0.4, plan: 0.3, nego: 0.3 }, fx: [['dem', 0.03, 3]],
  g: E => {
    const items = [];
    const gl = ['小さい', 'ふつう', '大きい'], gv = [0.02, 0.06, 0.12], rl = ['なし', '少しある', '強い'], rv = [0, 0.05, 0.15];
    for (let i = 0; i < 5; i++) {
      const a = gyDeal(E, 1.5, 12), gi = E.ri(0, 2), ri = E.ri(0, 2), last = E.ri(1, 10);
      items.push({ n: `${E.coN('cust')}（${E.pk(E.w.custs)}）`, kv: [['年間の取引', fmtYen(a)], ['伸びしろ', gl[gi]], ['ほかへ乗り換えそうな気配', rl[ri]], ['最後に会ったのは', `${last}か月前`]], val: a * (gv[gi] + rv[ri] * 1.5) + (last >= 6 ? a * 0.02 : 0) });
    }
    return { brief: ['今月、じっくり時間をかけて回れるお客は2社です。取引の大きさ・伸びしろ・離れていきそうな気配・ご無沙汰の長さを見て、回る2社を選んでください。'], items, k: 2, why: '「取引の大きさ×（伸びしろ＋離れる危うさ）」が大きい客ほど、会う値打ちがあります。大きくて離れそうな客は、最優先です。' };
  },
});

gyFam('eigyo_alloc', {
  t: '営業の人手を、どの客層に振り向けるか', dept: 'sales', eng: 'corp', m: 'alloc', imp: 2, lv: [3, 11], who: '営業の責任者', ab: { anal: 0.4, lead: 0.3, plan: 0.3 }, fx: [['dem', 0.04, 6]],
  g: E => {
    const segs = E.shuf(E.w.custs).slice(0, Math.min(4, Math.max(3, E.w.custs.length)));
    while (segs.length < 3) segs.push(['新しい地域の客', '紹介の客', '休眠の客'][segs.length]);
    const deal = gyDeal(E);
    const ch = segs.map(n => { const a = deal * E.r(1.5, 6), s = E.r(6, 22); const x1 = E.ri(4, 8), x2 = x1 + E.ri(6, 12); const f = x => Math.round(a * (1 - Math.exp(-x / s)) * E.r(0.95, 1.05)); return { n, a, s, pts: [[x1, f(x1)], [x2, f(x2)]] }; });
    return { brief: ['来月の営業の人手は、合わせて40人日です。客層ごとに、これまで人手をかけたときの受注を下に並べました。', '入れた人手を増やすと受注は増えますが、どこも途中で頭打ちになります。どの客層に何人日を振り向けるか決めてください。'], ch, tot: 40, step: 2, f: 'nd', yn: '受注の見込み', yf: 'yen' };
  },
});

gyFam('kyogo', {
  t: '競合が値下げしてきた', dept: 'sales', eng: 'all', m: 'resp', imp: 2, who: '{site}の責任者', ab: { anal: 0.4, plan: 0.3, guts: 0.3 }, fx: [['dem', 0.03, 4], ['price', 0.01, 6]],
  g: E => {
    const rival = E.coN('cust');
    const pats = [
      `${rival}の値下げは、在庫を処分するための一時的なものだと業界で言われています。`,
      `${rival}は新しいやり方で原価を大きく下げたようで、この先も安い値段が続きそうです。`,
      `${rival}は売上を取りにいくために採算割れの値段を出していて、長くは続かないと見られています。`,
    ];
    const r = gyRespOf(E, pats, `競合の${rival}が、${E.w.prod}を15%下げてきました。どう応じますか`,
      [{ l: 'すぐに同じだけ値下げする', s: [0.15, 0.35, 0.1], r: ['相手の値下げはすぐ終わり、こちらだけ利益を削りました。', '値段は並びましたが、原価の差で利益がほとんど残りません。', '体力の勝負に巻き込まれ、利益が大きく減りました。'] },
       { l: '値段は据え置き、品質やサービスの違いを客に伝える', s: [1, 0.35, 0.75], r: ['少しのあいだ客は流れましたが、すぐに戻ってきました。', '長く続く安値に、客は少しずつ流れていきました。', 'よく持ちこたえ、相手の値下げは半年で終わりました。'] },
       { l: '大事な客と一部の品だけ対抗し、残りは据え置く', s: [0.6, 0.6, 1], r: ['悪くない手でしたが、待つだけでもよかったようです。', '急場はしのぎましたが、根本の手当てにはなりません。', '大事な客を守りながら、利益の目減りを最小にできました。'] },
       { l: '原価を見直し、半年かけて値段を下げられる体制にする', s: [0.4, 1, 0.4], r: ['一時の値下げに、大きな手間をかけすぎました。', '相手の新しいやり方に追いつく、正しい手でした。', '相手が続かないのに、身を削りました。'] }]);
    return Object.assign(r, { brief: [r.fact] });
  },
});

gyFam('kaiyaku', {
  t: '法人の客から解約を告げられた', dept: 'sales', eng: ['subs', 'cap', 'pro', 'trans'], m: 'resp', imp: 2, who: '営業の責任者', ab: { nego: 0.4, trust: 0.3, plan: 0.3 }, fx: [['dem', 0.03, 6]],
  g: E => {
    const co = E.coN('cust');
    const pats = [
      `${co}は全社で経費を削っていて、理由は「予算がない」。使い方には満足しているそうです。`,
      `${co}の利用の記録を見ると、契約した中身の2割しか使われていません。「値段のわりに役に立っていない」との声。`,
      `${co}では担当者が替わり、新しい担当者は前の会社で他社のサービスに慣れているそうです。`,
    ];
    const r = gyRespOf(E, pats, `${co}から、来月で契約をやめたいと連絡がありました。どう動きますか`,
      [{ l: '1年続けてもらう条件で、割引を出す', s: [1, 0.4, 0.4], r: ['予算の枠に収まり、契約は続きました。', '安くしても使わないものは使わず、半年後に結局やめられました。', '値段の話ではありませんでした。'] },
       { l: '使い方の支援（研修・設定の手伝い）を申し出る', s: [0.45, 1, 0.6], r: ['ありがたいが予算がない、と言われました。', '使いこなせるようになり、むしろ利用が増えました。', '新しい担当者には響きませんでした。'] },
       { l: '新しい担当者や決める人に会い、これまでの成果を説明する', s: [0.5, 0.6, 1], r: ['話は聞いてもらえましたが、予算の壁は越えられませんでした。', '成果の説明に、相手は少し考え直しました。', '導入の経緯と成果が伝わり、契約は続くことになりました。'] },
       { l: '契約どおり、解約を受け付ける', s: [0.15, 0.1, 0.1], r: ['大事な客を1社失いました。', '手を打てば残せた客でした。', '話を聞けば残せたかもしれません。'] }]);
    return Object.assign(r, { brief: [r.fact] });
  },
});

gyFam('vip', {
  t: '常連のお客から特別な頼みごと', dept: 'sales', eng: ['shop', 'rest', 'cap', 'trans'], m: 'resp', imp: 1, who: '{site}の責任者', ab: { trust: 0.4, nego: 0.3, exec: 0.3 }, fx: [['rep', 0.015], ['dem', 0.02, 3]],
  g: E => {
    const pats = [
      '毎月たくさん使ってくれる常連のお客が、閉めたあとの時間に、会社の集まりで使わせてほしいと言っています。スタッフには少し残ってもらう必要があります。',
      '常連のお客が、いちばん人気の時間帯の席（枠）を毎週まるごと押さえておいてほしいと言っています。ほかのお客が使えなくなります。',
      '常連のお客が、奥さんの誕生日にちょっとした演出をしてほしいと頼んできました。手間は小さいものです。',
    ];
    const r = gyRespOf(E, pats, 'どう応じますか',
      [{ l: 'できる範囲で、特別に応じる', s: [1, 0.35, 1], r: ['手当てを払って残ってもらい、お客は大喜びでした。', 'ほかのお客から「あの人だけ」と不満が出ました。', 'お客はとても喜び、口コミも広がりました。'] },
       { l: '丁寧に断り、代わりの案を出す', s: [0.75, 1, 0.45], r: ['別の日の貸切を提案し、納得してもらえました。', '月に一度だけ押さえる形を提案し、どちらのお客も大事にできました。', '小さな頼みなのに、と少しがっかりされました。'] },
       { l: '決まりなので、きっぱり断る', s: [0.2, 0.55, 0.15], r: ['常連のお客の足が遠のきました。', '筋は通りましたが、常連のお客は不満そうです。', 'せっかくの機会を逃しました。'] },
       { l: '全部、言われたとおりに応じる', s: [0.6, 0.1, 0.9], r: ['お客は喜びましたが、スタッフの負担は大きく、不満が出ました。', 'ほかのお客が離れていきました。', 'お客は喜んでくれました。'] }]);
    return Object.assign(r, { brief: [r.fact] });
  },
});

/* 見積の値段（1人・1件あたり）：受けてもらえる見込み×（値段−原価）×数 */
GY_NUM.quote = {
  v: (P, x) => P.n * (x - P.c) / (1 + Math.exp((x - P.m) / P.k)),
  fb: (P) => [`相手の予算の真ん中は${fmtNum(P.m, 0)}円ほどでした。それより高いと断られやすく、低いと利益が薄くなります。`],
};
gyFam('dantai', {
  t: '団体・大口の予約をいくらで受けるか', dept: 'sales', eng: ['rest', 'cap', 'trans'], m: 'num', imp: 1, who: '{site}の責任者', ab: { nego: 0.5, anal: 0.3, plan: 0.2 }, fx: [['dem', 0.02, 2], ['price', 0.01, 2]],
  g: E => {
    const up = gyUnitPrice(E), c = E.nice(up * E.r(0.4, 0.6)), m = E.nice(up * E.r(0.95, 1.25)), k = up * E.r(0.06, 0.1), n = E.ri(30, 120);
    const step = gyStep(up / 20);
    return {
      brief: [`${E.coN('cust')}の幹事から、${n}人の${E.pk(['懇親会', '研修の旅行', '記念の催し', '社員の慰労会'])}の申し込みです。ふだんの値段は1人${fmtNum(up, 0)}円。`,
        `1人あたりの原価は${fmtNum(c, 0)}円。幹事は「予算は限られている」と言っていますが、去年はほかの所で1人${fmtNum(m * E.r(0.95, 1.05), 0)}円ほどで開いたそうです。`,
        '1人あたりいくらで見積を出すか決めてください。'],
      model: 'quote', par: { n, c, m, k },
      x: { n: '1人あたりの値段', f: 'en', min: E.nice(c * 1.05), max: E.nice(up * 1.5), step, init: up },
      data: [['人数', `${n}人`], ['ふだんの値段', `${fmtNum(up, 0)}円`], ['1人あたりの原価', `${fmtNum(c, 0)}円`]],
      note: '断られれば0。受けてもらえる見込みと、1人あたりの儲けの掛け算',
    };
  },
});

gyFam('shokai', {
  t: '紹介と口コミで客を増やす仕組み', dept: 'sales', eng: ['shop', 'rest', 'cap', 'subs'], m: 'mix', imp: 1, who: '{site}の責任者', ab: { plan: 0.5, pres: 0.3, anal: 0.2 }, fx: [['dem', 0.03, 6], ['spend']],
  g: E => {
    const needsPool = [
      { tag: 'new', n: '新しいお客を増やしたい', say: '新しいお客が年々減っている' },
      { tag: 'repeat', n: 'また来てもらいたい', say: '2回目に来る人が少ない' },
      { tag: 'spend', n: '1回あたりの金額を上げたい', say: '客単価が伸びない' },
      { tag: 'young', n: '若い人に知ってもらいたい', say: '客の年齢が上がっている' },
      { tag: 'review', n: '口コミの評価を上げたい', say: '口コミの点が競合より低い' },
    ];
    const itemsPool = [
      { n: '紹介した人とされた人の両方に特典', c: 2, tag: { new: 1 } },
      { n: 'スタンプカード・ポイント', c: 2, tag: { repeat: 1 } },
      { n: 'SNSに投稿してくれた人に割引', c: 1, tag: { young: 0.8, new: 0.4 } },
      { n: '口コミに一件ずつ丁寧に返信する', c: 1, tag: { review: 1 } },
      { n: '上位の品・セットを勧める', c: 1, tag: { spend: 1 } },
      { n: '誕生月の特典', c: 1, tag: { repeat: 0.7 } },
      { n: '地域の情報誌に広告', c: 3, tag: { new: 0.6 } },
      { n: '店の前の大きな看板を新しくする', c: 3, tag: { sign: 1 } },
      { n: '高級な紙のパンフレット', c: 2, tag: { brochure: 1 } },
    ];
    const p = gyMixOf(E, needsPool, itemsPool, { unit: Math.max(5e4, E.nice((E.amt || 1e7) * 0.004)), k: 3, inv: ['お客のアンケートを読み直す', '現場のスタッフに聞く'] });
    return Object.assign(p, { brief: [`${E.w.site}の客を増やす仕組みを考えます。使える予算は${fmtYen(p.bud)}、打ち手は${p.k}つまで。`, `${E.w.site}の悩み：「${p.needs.filter(x => !x.hid).map(x => x.say).join('」「')}」`] });
  },
});

gyFam('joken', {
  t: '大口の客と支払いの条件を詰める', dept: 'sales', eng: 'b2b', m: 'nego', imp: 1, lv: [2, 11], who: '経理の担当', ab: { nego: 0.5, anal: 0.3, guts: 0.2 }, fx: [['inc', 0.02]],
  g: E => {
    const co = E.coN('cust'), R = E.ri(5, 9) * 10, B = 120;
    return {
      brief: [`大きな新規の取引で、${co}が代金の支払いを「納めてから150日後」にしたいと言ってきました。`, `こちらの資金繰りでは、120日を超えると借入れが要ります。短いほど資金が楽になり、利息が浮きます。`, '支払いまでの日数をやり取りしながら決めてください。'],
      side: 'buy', f: 'day', a0: 150, R, B, step: 5, rounds: 3, x0: 60, lo: 30, hi: 150,
      say: { open: 'うちはどこにも150日でお願いしています', acc: 'その日数で結構です', cnt: 'そこまで短くは無理です。この日数なら', walk: '条件が合わないので、今回はやめておきます', last: 'これが精いっぱいです' },
      hint: `${co}の経理は、実は${R - 10}〜${R + 10}日の取引先も多いと漏らしました`,
      inv: [{ l: '相手のほかの取引の条件を探る' }], invN: 1, noDeal: 0.2,
      tip: '日数の短さは、そのまま資金繰りの楽さです。相手のほかの取引の実例を引き合いに出すのが効きます。',
    };
  },
});

/* =========================================================
 *  企画
 * ========================================================= */
gyFam('neduke', {
  t: '新しい{item}の値段を決める', dept: 'plan', eng: ['shop', 'rest', 'subs', 'cap', 'trans', 'mfg'], m: 'num', imp: 2, who: '企画の担当', ab: { anal: 0.5, plan: 0.3, guts: 0.2 }, fx: [['price', 0.015, 8], ['dem', 0.02, 8]],
  g: E => {
    const p0 = gyUnitPrice(E), cr = E.r(0.35, 0.6), c = E.nice(p0 * cr), t = E.r(0.92, 1.35);
    const kk = t / cr, e = kk / (kk - 1), D0 = E.ri(20, 80) * 10;
    const p1 = E.nice(p0 * E.pk([0.9, 1.1, 1.2])), D1 = Math.round(D0 * Math.pow(p1 / p0, -e) * E.r(0.97, 1.03));
    const step = gyStep(p0 / 25);
    return {
      brief: [`新しく出す${E.w.prod}の値段を決めます。試しに売ってみた結果が下にあります。1つあたりの原価は${fmtNum(c, 0)}円。`, '値段を上げれば1つの儲けは増えますが、数は減ります。月の利益がいちばん大きくなる値段を考えてください。'],
      model: 'price', par: { p0, c, D0, e },
      x: { n: '値段', f: 'en', min: E.nice(p0 * 0.8), max: E.nice(p0 * 1.5), step, init: p0 },
      data: [['1つあたりの原価', `${fmtNum(c, 0)}円`], [`${fmtNum(p0, 0)}円で売ったとき`, `月${fmtNum(D0, 0)}${E.w.unit}`], [`${fmtNum(p1, 0)}円で売ったとき`, `月${fmtNum(D1, 0)}${E.w.unit}`]],
      note: '利益＝（値段−原価）×数。値段を変えたとき数がどれだけ動くかは、2つの結果から読む',
    };
  },
});

gyFam('hansoku', {
  t: '{season}の販促を企画する', dept: 'plan', eng: ['shop', 'rest', 'cap', 'subs', 'trans'], m: 'mix', imp: 1, who: '企画の担当', ab: { plan: 0.5, pres: 0.3, anal: 0.2 }, fx: [['dem', 0.05, 2], ['spend']],
  g: E => {
    E.w.season = E.pk(['夏', '年末', '春の新生活', '秋の行楽', '連休']);
    const needsPool = [
      { tag: 'new', n: '新しいお客を呼ぶ', say: '新しいお客を呼び込みたい' },
      { tag: 'offpeak', n: '空いている時間を埋める', say: '平日の昼がガラガラ' },
      { tag: 'spend', n: '客単価を上げる', say: 'まとめ買い・追加の注文を増やしたい' },
      { tag: 'repeat', n: '常連を増やす', say: '一度きりのお客が多い' },
      { tag: 'family', n: '家族連れを呼ぶ', say: '家族連れが近くの競合に流れている' },
      { tag: 'young', n: '若い人を呼ぶ', say: '若いお客が少ない' },
    ];
    const itemsPool = [
      { n: 'チラシを近所に配る', c: 2, tag: { new: 0.7, family: 0.4 } },
      { n: 'SNSの広告', c: 2, tag: { young: 1, new: 0.4 } },
      { n: '平日の昼だけの割引', c: 1, tag: { offpeak: 1 } },
      { n: 'セット・まとめ買いの提案', c: 1, tag: { spend: 1 } },
      { n: 'ポイント2倍の日', c: 2, tag: { repeat: 1 } },
      { n: '子ども向けの催し', c: 2, tag: { family: 1 } },
      { n: '試食・体験の会', c: 2, tag: { new: 0.5, spend: 0.3 } },
      { n: 'テレビCM', c: 5, tag: { tv: 1 } },
      { n: '有名人を招いた催し', c: 4, tag: { celeb: 1 } },
    ];
    const p = gyMixOf(E, needsPool, itemsPool, { unit: Math.max(5e4, E.nice((E.amt || 1e7) * 0.005)), k: 3, inv: ['去年の販促の結果を読み直す', '現場のスタッフに聞く'] });
    return Object.assign(p, { brief: [`${E.w.season}に向けた販促を企画します。予算は${fmtYen(p.bud)}、打ち手は${p.k}つまで。`, `${E.w.site}からの声：「${p.needs.filter(x => !x.hid).map(x => x.say).join('」「')}」`] });
  },
});

gyFam('ad_alloc', {
  t: '広告の予算を振り分ける', dept: 'plan', eng: ['shop', 'rest', 'subs', 'cap', 'trans'], m: 'alloc', imp: 2, lv: [2, 11], who: '企画の担当', ab: { anal: 0.6, plan: 0.4 }, fx: [['dem', 0.04, 4]],
  g: E => {
    const pool = { shop: ['チラシ', 'Web広告', 'SNS', '地域の情報誌'], rest: ['グルメサイト', 'SNS', 'チラシ', '地図アプリの広告'], subs: ['検索広告', 'SNS広告', '動画広告', '提携先の紹介'], cap: ['旅行サイト', '検索広告', 'SNS', '交通広告'], trans: ['駅・車内の広告', 'Web広告', '旅行会社', 'SNS'] }[E.eng] || ['チラシ', 'Web広告', 'SNS'];
    const tot = Math.max(50e4, E.nice((E.amt || 1e7) * 0.03)), step = tot / 10;
    const ch = E.shuf(pool).slice(0, 3).map(n => { const a = tot * E.r(1.5, 6), s = tot * E.r(0.12, 0.6); const x1 = step * E.ri(1, 3), x2 = x1 + step * E.ri(2, 4); const f = x => Math.round(a * (1 - Math.exp(-x / s)) * E.r(0.96, 1.04)); return { n, a, s, pts: [[x1, f(x1)], [x2, f(x2)]] }; });
    return { brief: [`来期の広告の予算${fmtYen(tot)}を、どの媒体にいくら入れるか決めます。下は、これまでの広告の効き目（入れた額と、増えた売上）です。`, '入れるほど効きは鈍ります。増やしたときの伸び方を比べて、振り分けを決めてください。'], ch, tot, step, f: 'yen', yn: '売上の上乗せ', yf: 'yen' };
  },
});

gyFam('shinshohin', {
  t: '新しい{item}の企画を3案から選ぶ', dept: 'plan', eng: 'all', m: 'pick', imp: 2, who: '企画の担当', ab: { plan: 0.4, anal: 0.4, guts: 0.2 }, fx: [['dem', 0.04, 8], ['rep', 0.01]],
  g: E => {
    const deal = gyDeal(E, 0.3, 1);
    const needs = [
      { say: '来期は、とにかく売上を伸ばしたい。', s: '売上を伸ばしたいなら、買いたいという声の多さがいちばん大事でした。', w: [3, 1, 1, 1] },
      { say: '売上より、利益率を上げることが今の課題です。', s: '利益率が課題なら、1つあたりの粗利を重く見るべきでした。', w: [1, 3, 1, 0.5] },
      { say: `手元の資金が少ないので、準備の費用は${fmtYen(deal)}までに抑えたい。`, s: '資金に限りがあるので、準備の費用の上限を守るのが先でした。', w: [1.5, 1, 2, 1], mustC: true },
    ];
    const nd = E.pk(needs);
    const cols = [
      { n: 'アンケートで「買いたい」', f: 'pct', b: 'hi', g: z => clamp(0.15 + z * 0.4 + E.r(-0.08, 0.08), 0.05, 0.7) },
      { n: '1つあたりの粗利', f: 'pct', b: 'hi', g: z => clamp(0.55 - z * 0.25 + E.r(-0.08, 0.08), 0.1, 0.7) },
      { n: '準備の費用', f: 'yen', b: 'lo', g: z => E.nice(deal * (0.5 + z * 1.1 + E.r(-0.2, 0.2))) },
      { n: '今の品との食い合い', f: '', b: 'lo', g: () => E.ri(0, 2), lab: GY_LAB3R, hid: true },
    ];
    const p = gyPickOf(E, ['A案', 'B案', 'C案'], cols, { w: nd.w, s: nd.s, must: nd.mustC ? () => [2, 'le', deal, `準備の費用${fmtYen(deal)}以内`] : null }, [{ l: '今の品の売れ方と突き合わせる（食い合いを調べる）', col: 3 }], 1);
    const concepts = E.shuf([`${E.w.prod}の上位版`, `${E.w.prod2}との組み合わせ`, `${E.w.cust}向けの特別版`, '手軽な小さい版', '季節限定の版', '定期で届ける版']);
    p.rows.forEach((r, i) => { r.n = `${r.n}：${concepts[i]}`; });
    return Object.assign(p, { brief: [`新しい${E.w.item}の企画が3つ上がってきました。${nd.say}`, '数字を比べて、進める案を1つ選んでください。'] });
  },
});

gyFam('shibori', {
  t: '品ぞろえを見直す（やめる品を選ぶ）', dept: 'plan', eng: ['shop', 'rest', 'trade', 'mfg'], m: 'find', imp: 1, who: '{site}の責任者', ab: { anal: 0.6, plan: 0.2, guts: 0.2 }, fx: [['cogs', 0.01, 12], ['shrink', 0.2, 12]],
  g: E => {
    const mods = E.shuf(['定番', '大', '小', '季節', '徳用', '高級', 'セット', '限定', '小分け', '業務用']);
    const names = []; for (let i = 0; i < 9; i++) names.push(`${E.w.prods[i % E.w.prods.length]}（${mods[i % mods.length]}）`);
    const base = Math.max(10e4, (E.amt || 1e7) / 12);
    const mk = (n, s, g, y, l) => ({ c: [n, fmtYen(E.nice(base * s)), fmtPct(g * 100, 0), fmtPct(y * 100, 0, { sign: true }), l] });
    const bads = [0, 1, 2].map(() => Object.assign(mk('', E.r(0.1, 0.3), E.r(0.08, 0.15), E.r(-0.3, -0.12), E.pk(['廃棄が多い', '在庫が3か月分', '―'])), { why: '売上が小さく、粗利も薄く、落ち続けています。やめて棚（ライン）を空けるべき品です' }));
    const goods = [
      Object.assign(mk('', E.r(0.1, 0.3), E.r(0.38, 0.5), E.r(0.05, 0.2), '―'), { ok: '売上は小さいものの、粗利が厚く伸びています。残すべき品です' }),
      Object.assign(mk('', E.r(1, 2), E.r(0.06, 0.12), E.r(-0.03, 0.05), '客を呼ぶ目玉'), { ok: '粗利は薄くても、客を呼ぶ目玉です。やめると客が減ります' }),
      Object.assign(mk('', E.r(1.2, 2.5), E.r(0.25, 0.35), E.r(-0.02, 0.08), '―'), { ok: '主力の品です' }),
      Object.assign(mk('', E.r(0.6, 1.2), E.r(0.25, 0.35), E.r(-0.05, 0.05), '―'), { ok: 'ふつうに売れている品です' }),
      Object.assign(mk('', E.r(0.4, 0.8), E.r(0.3, 0.4), E.r(0.1, 0.3), '新しい品'), { ok: '出したばかりで伸びている品です' }),
      Object.assign(mk('', E.r(0.3, 0.6), E.r(0.2, 0.3), E.r(-0.1, -0.02), '―'), { ok: '少し落ちていますが、まだ利益に貢献しています' }),
    ];
    const p = gyFindOf(E, ['品', '月の売上', '粗利率', '前の年から', 'メモ'], goods, bads, E.ri(2, 3), 6, 'やめる品');
    p.rows.forEach((r, i) => { r.c[0] = names[i]; });
    return Object.assign(p, { brief: ['品ぞろえを絞って、売れない品にかかる手間と在庫を減らします。下の品ごとの数字を見て、やめるべき品をすべて選んでください。', '売上・粗利・伸び方の3つで見ます。粗利が薄くても客を呼ぶ「目玉」は残します。'] });
  },
});

gyFam('koe', {
  t: 'お客の声から、直すところを選ぶ', dept: 'plan', eng: ['shop', 'rest', 'subs', 'cap', 'trans'], m: 'rank', imp: 1, who: '企画の担当', ab: { anal: 0.6, plan: 0.4 }, fx: [['rep', 0.02], ['dem', 0.015, 6]],
  g: E => {
    const pool = { shop: ['レジの待ち時間', '品切れが多い', '店員が見つからない', '駐車場が狭い', '値段が分かりにくい', '返品の手続きが面倒'], rest: ['料理が出るのが遅い', '席が狭い', '味にむらがある', '予約が取りにくい', '店員の説明が足りない', '値段のわりに量が少ない'], subs: ['ログインしにくい', '解約の方法が分かりにくい', '動きが遅い', '問い合わせの返事が遅い', '料金が分かりにくい', '使い方が難しい'], cap: ['受付の待ち時間', '清掃が行き届いていない', '設備が古い', '予約が取りにくい', '案内が分かりにくい', '温度が合わない'], trans: ['遅れの知らせが遅い', '車内が混む', '乗り換えが不便', '運転が荒い', '運賃が分かりにくい', '忘れ物の問い合わせが不便'] }[E.eng];
    const items = E.shuf(pool).map(n => { const cnt = E.ri(5, 60), imp = E.ri(1, 5), tr = E.r(-0.3, 0.6); return { n, kv: [['先月の件数', `${cnt}件`], ['満足度への影響', '★'.repeat(imp) + '☆'.repeat(5 - imp)], ['前の月から', fmtPct(tr * 100, 0, { sign: true })]], val: cnt * imp * (1 + Math.max(0, tr)) }; });
    return { brief: ['お客の声（アンケートと苦情）をまとめました。今月手をつけられるのは2つです。件数と、満足度への影響の大きさと、増え方を見て選んでください。'], items, k: 2, why: '件数×影響の大きさ（増えているものは、さらに重く）で見るのが筋です。件数が少なくても影響が大きいものは侮れません。' };
  },
});

gyFam('yosan', {
  t: '来期の計画（予算案）を点検する', dept: 'plan', eng: 'all', m: 'find', imp: 2, lv: [3, 11], who: '経営企画の担当', ab: { anal: 0.5, plan: 0.3, pol: 0.2 }, fx: [['trust', 3], ['bank', 2]],
  g: E => {
    const goods = [
      { c: ['売上', `市場の伸び（+2%）に、新しい客の分を足して+4%`], ok: '根拠のある見込みです' },
      { c: ['原価率', '前の年と同じ。仕入値の上がり分は値上げで吸収する計画'], ok: '値上げの計画とセットなので筋が通っています' },
      { c: ['広告費', '売上の2%（前の年と同じ）'], ok: '妥当です' },
      { c: ['採用', '辞める人の数を見込んで、同じだけ採る'], ok: '妥当です' },
      { c: ['借入金の返済', '約定どおりの額'], ok: '妥当です' },
      { c: ['減価償却費', '今ある設備と、決まっている投資から計算'], ok: '妥当です' },
    ];
    const bads = [
      { c: ['売上', '前の年より+15%（市場は+2%）。理由は「頑張る」'], why: '市場を大きく上回る伸びに、裏づけがありません' },
      { c: ['人件費', '前の年と同じ額'], why: '賃上げ（3%）が決まっているのに、入っていません' },
      { c: [`新しい${E.w.site}の売上`, '開けた月から、ほかと同じだけ売れる計算'], why: '立ち上がりには時間がかかります。初めの数か月は低く見るべきです' },
      { c: ['修繕費', `前の年と同じ（建物は築28年、${E.w.site}の設備は更新の時期）`], why: '古い設備の修繕・更新の費用が膨らむはずです' },
      { c: ['為替', '1ドル130円で計算（いまは150円前後）'], why: '輸入の原価が大きく見誤られます' },
      { c: ['利息', '今の金利のまま（金利は上がる見込み）'], why: '金利の上昇を見込んでいません' },
      { c: ['売掛金の回収', '全額を翌月に回収'], why: '実際の回収は2〜3か月後で、資金繰りが甘く見えます' },
    ];
    const p = gyFindOf(E, ['項目', '予算案の前提'], goods, bads, E.ri(2, 3), 4, '前提の甘い所');
    return Object.assign(p, { brief: ['来期の予算案が上がってきました。取締役会（上の人）に出す前に、前提の甘い所・抜けている所をすべて選んでください。'] });
  },
});

gyFam('senryaku', {
  t: '競合を調べて、打ち手を選ぶ', dept: 'plan', eng: 'all', m: 'pick', imp: 2, lv: [2, 11], who: '経営企画の担当', ab: { plan: 0.4, anal: 0.4, guts: 0.2 }, fx: [['dem', 0.04, 6]],
  g: E => {
    const deal = gyDeal(E);
    const opts = E.shuf([`${E.w.cust}に絞って専門性を打ち出す`, `${E.w.prod2}を新しく加えて品ぞろえで勝つ`, '値段を下げて量で勝つ', '近くの地域に広げる', 'サービス（アフター）で差をつける']).slice(0, 3);
    const nd = E.pk([
      { say: '競合は大手で、体力勝負では勝てません。', s: '体力勝負で勝てないなら、真似されにくい・強みに合う手が正解でした。', w: [1, 1, 0.5, 2.5, 2] },
      { say: '早く結果を出したい事情があります（銀行に計画を出しています）。', s: '早さが大事なので、効き始めるまでの短さを重く見るべきでした。', w: [1.5, 1, 2.5, 0.5, 1] },
      { say: '手元の資金に余裕がありません。', s: '資金に余裕がないなら、費用の小ささを重く見るべきでした。', w: [1, 2.5, 1, 1, 1] },
    ]);
    const cols = [
      { n: '見込める売上の増え方', f: 'pct', b: 'hi', g: z => clamp(0.03 + z * 0.12 + E.r(-0.02, 0.02), 0.01, 0.2) },
      { n: '費用', f: 'yen', b: 'lo', g: z => E.nice(deal * (0.5 + z * 2 + E.r(-0.3, 0.3))) },
      { n: '効き始めるまで', f: 'mo', b: 'lo', g: () => E.ri(2, 18) },
      { n: '競合が真似しやすいか', f: '', b: 'lo', g: () => E.ri(0, 2), lab: ['しにくい', 'ふつう', 'しやすい'] },
      { n: '自社の強みとの合い方', f: '', b: 'hi', g: () => E.ri(0, 2), lab: GY_LABQ, hid: true },
    ];
    const p = gyPickOf(E, opts, cols, { w: nd.w, s: nd.s }, [{ l: '社内の強み（技術・人・客）を棚卸しする', col: 4 }], 1);
    return Object.assign(p, { brief: [`競合の${E.coN('cust')}を調べ、打ち手の候補を3つにしぼりました。${nd.say}`, '進める打ち手を1つ選んでください。'] });
  },
});

gyFam('kaiin', {
  t: '会員の解約を減らす手を考える', dept: 'plan', eng: ['subs', 'cap', 'shop'], m: 'mix', imp: 2, who: '企画の担当', ab: { anal: 0.4, plan: 0.4, trust: 0.2 }, fx: [['dem', 0.04, 6], ['spend']],
  g: E => {
    const needsPool = [
      { tag: 'onboard', n: '始めの1か月で使わなくなる', say: 'やめた人の半分は、入って1か月以内' },
      { tag: 'value', n: '値段が高いと感じる', say: '「値段のわりに」という声が多い' },
      { tag: 'avail', n: '使いたい時に使えない', say: '混む時間に使えないという不満' },
      { tag: 'fresh', n: '飽きてしまう', say: '2年目でやめる人が多い' },
      { tag: 'move', n: '引っ越し・転勤', say: '引っ越しでやめる人がいる' },
    ];
    const itemsPool = [
      { n: '入って1か月の使い方の案内とフォロー', c: 2, tag: { onboard: 1 } },
      { n: '長く続けた人の割引', c: 2, tag: { value: 0.7, fresh: 0.3 } },
      { n: '年払いの安いプラン', c: 1, tag: { value: 0.8 } },
      { n: '混む時間の予約の仕組み', c: 3, tag: { avail: 1 } },
      { n: '毎月、新しい中身を足す', c: 3, tag: { fresh: 1 } },
      { n: '休会の制度', c: 1, tag: { move: 0.6, value: 0.3 } },
      { n: 'ほかの地域でも使える提携', c: 2, tag: { move: 1 } },
      { n: '有名人を使ったCM', c: 4, tag: { cm: 1 } },
    ];
    const p = gyMixOf(E, needsPool, itemsPool, { unit: Math.max(10e4, E.nice((E.amt || 1e7) * 0.006)), k: 3, inv: ['やめた人に電話で理由を聞く', '利用の記録を分析する'] });
    return Object.assign(p, { brief: [`会員（利用者）の解約が増えています。打ち手の予算は${fmtYen(p.bud)}、${p.k}つまで。`, `分かっていること：「${p.needs.filter(x => !x.hid).map(x => x.say).join('」「')}」`] });
  },
});

gyFam('web', {
  t: 'Web・SNSで直すところの順番', dept: 'plan', eng: ['shop', 'rest', 'subs', 'cap', 'trans'], m: 'rank', imp: 1, who: '企画の担当', ab: { anal: 0.5, tech: 0.3, plan: 0.2 }, fx: [['dem', 0.025, 6]],
  g: E => {
    const pool = ['スマホの予約・注文の画面が分かりにくい', '検索で出てこない（地図の情報が古い）', 'SNSの投稿が止まっている', '口コミへの返信がない', 'ページの表示が遅い', '外国語の案内がない', '問い合わせのフォームが長すぎる'];
    const items = E.shuf(pool).slice(0, 5).map(n => { const v = E.ri(1, 30) * 100, d = E.r(0.05, 0.6), h = E.ri(1, 8); return { n, kv: [['見ている人（月）', `${fmtNum(v, 0)}人`], ['そこで離れる割合', fmtPct(d * 100, 0)], ['直す手間', `${h}日`]], val: v * d / Math.sqrt(h) }; });
    return { brief: ['Webとアプリ・SNSで、直したいところが5つあります。今月できるのは2つ。見ている人の数・そこで離れていく割合・直す手間を見て選んでください。'], items, k: 2, why: '「見ている人×離れる割合」が、失っているお客の数です。手間が小さければなお良し。' };
  },
});

gyFam('kisetsu', {
  t: '繁忙期に向けた準備の案を選ぶ', dept: 'plan', eng: 'all', m: 'pick', imp: 2, who: '{site}の責任者', ab: { plan: 0.4, anal: 0.3, exec: 0.3 }, fx: [['dem', 0.04, 3]],
  g: E => {
    const deal = gyDeal(E, 0.3, 0.8);
    const nd = E.pk([
      { say: '去年の繁忙期は、品切れや断りが多く、お客を逃しました。', s: '去年は取りこぼしが多かったので、売上の上乗せの大きさを重く見るべきでした。', w: [3, 1, 0.5, 0.5] },
      { say: '去年の繁忙期は、用意しすぎて売れ残り（空振り）が多く出ました。', s: '去年は空振りが多かったので、売れ残りの危うさを重く見るべきでした。', w: [1, 1, 3, 0.5] },
      { say: '今年は人手が足りず、現場がぎりぎりです。', s: '人手が足りないので、現場の負担の小ささが大事でした。', w: [1, 0.8, 0.8, 3] },
    ]);
    const cols = [
      { n: '売上の上乗せの見込み', f: 'yen', b: 'hi', g: z => E.nice(deal * (0.8 + z * 2.2 + E.r(-0.2, 0.2))) },
      { n: '準備の費用', f: 'yen', b: 'lo', g: z => E.nice(deal * (0.2 + z * 0.8 + E.r(-0.1, 0.1))) },
      { n: '売れ残り・空振りの危うさ', f: '', b: 'lo', g: z => clamp(Math.round(z * 2 + E.r(-0.6, 0.6)), 0, 2), lab: GY_LAB3R },
      { n: '現場の負担', f: '', b: 'lo', g: z => clamp(Math.round(z * 2 + E.r(-0.8, 0.8)), 0, 2), lab: GY_LAB3R },
    ];
    const p = gyPickOf(E, ['手堅い案', 'ふつうの案', '攻めの案'], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`繁忙期に向けて、${E.w.site}の準備の案が3つあります。${nd.say}`, '進める案を選んでください。'] });
  },
});

gyFam('ryokin', {
  t: '料金の仕組みを見直す', dept: 'plan', eng: ['subs', 'cap', 'trans', 'pro'], m: 'pick', imp: 2, lv: [3, 11], who: '経営企画の担当', ab: { plan: 0.4, anal: 0.4, guts: 0.2 }, fx: [['price', 0.02, 12]],
  g: E => {
    const deal = gyDeal(E, 0.3, 1);
    const nd = E.pk([
      { say: '客の数を減らしたくありません（広告の契約が客の数で決まります）。', s: '客の数を守るのが先なので、離れる客の少なさを重く見るべきでした。', w: [1, 3, 1, 0.5] },
      { say: '値上げの理由を客に説明しやすいことが大事です（前回の値上げで苦情が多かった）。', s: '説明のしやすさが大事な場面でした。', w: [1, 1, 3, 0.5] },
      { say: '売上の目標が厳しく、とにかく売上を積みたい。', s: '売上を積みたいなら、売上の見込みをいちばん重く見るべきでした。', w: [3, 1, 0.5, 1] },
    ]);
    const cols = [
      { n: '売上の見込み（年）', f: 'pct', b: 'hi', g: z => clamp(0.01 + z * 0.06 + E.r(-0.01, 0.01), 0, 0.1) },
      { n: '離れる客の見込み', f: 'pct', b: 'lo', g: z => clamp(0.005 + z * 0.04 + E.r(-0.01, 0.01), 0, 0.08) },
      { n: '客への説明のしやすさ', f: '', b: 'hi', g: () => E.ri(0, 2), lab: ['むずかしい', 'ふつう', 'しやすい'] },
      { n: '仕組みの改修の費用', f: 'yen', b: 'lo', g: () => E.nice(deal * E.r(0.1, 1)) },
    ];
    const p = gyPickOf(E, ['一律に値上げする', '上位のプランを新しく作る', '使った分だけの料金を足す'], cols, { w: nd.w, s: nd.s });
    return Object.assign(p, { brief: [`原価の上がりで、料金の見直しが要ります。${nd.say}`, '案を1つ選んでください。'] });
  },
});

gyFam('hojo', {
  t: '補助金の申請書を点検する', dept: 'plan', eng: 'all', m: 'find', imp: 1, who: '総務の担当', ab: { anal: 0.4, exec: 0.4, tech: 0.2 }, fx: [['inc', 0.15]],
  g: E => {
    const goods = [
      { c: ['事業の目的', '人手の足りない作業を機械にして、生産性を年3%上げる'], ok: '数字のある目的で、要件に合っています' },
      { c: ['賃上げの計画', '給与の総額を年1.5%以上上げる'], ok: '要件どおりです' },
      { c: ['事業の期間', '交付が決まってから12か月'], ok: '要件の範囲です' },
      { c: ['会社の概要', '決算書3期分を添付'], ok: '必要な書類です' },
      { c: ['効果の測り方', '1人1時間あたりの付加価値で測る'], ok: '要件の指標です' },
    ];
    const bads = [
      { c: ['見積書', '1社分だけ添付'], why: '2社以上の相見積りが条件です' },
      { c: ['経費', '事務用の汎用のパソコン10台を計上'], why: '汎用の品は対象外です' },
      { c: ['日程', '交付が決まる前に、機械を発注済み'], why: '交付決定の前の発注は対象外になります' },
      { c: ['事業の目的', '「業務を効率化する」とだけ書いてある'], why: '何をどれだけ良くするか、数字がありません' },
      { c: ['資金の手当て', '自己負担分の資金の当てが書かれていない'], why: '補助金は後払いなので、つなぎの資金の計画が要ります' },
    ];
    const p = gyFindOf(E, ['項目', '申請書の中身'], goods, bads, E.ri(2, 3), 4, '直すべき所');
    return Object.assign(p, { brief: [`${E.w.site}の設備を新しくするため、補助金を申請します（通れば費用の半分が戻ります）。出す前に、直すべき所をすべて選んでください。`] });
  },
});
