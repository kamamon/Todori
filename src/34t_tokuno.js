'use strict';
/* =========================================================
 *  34t_tokuno.js : 特殊能力（特能）。会社員（出世モード）・社長・会長（会社経営モード）のどれにも効く。画面に依存しない
 *   ・ランクは C・B・A・S。S はとんでもない効き目がある
 *   ・12の能力ごとに「系統」があり、C → B → A と上がっていく（同じ系統は、いちばん高いランクだけを持つ）。
 *     その能力を使う場面でうまくいった回数（経験）と、能力の値で身につく。S は、A を持って能力84・経験40を超えたときに起きる
 *     特別な出来事で、勝負に勝つと身につく
 *   ・系統のない特能（強運・勉強家・大器晩成・ムードメーカー・宴会部長・打たれ強い・国際派・天運・経営の神様）は、それぞれの条件で身につく
 *   ・カスタム（就任・入社のときと、遊んでいる途中の編集）で、つけ外しできる。外した特能は、ひとりでには戻らない
 *  持ち主の状態 T：{ have: [id], cnt: {能力: 経験}, low: 見込みの低い勝負に勝った回数, fail: 失敗の回数, act: {study, team, net, intl}, ban: [外した id], log: [[月, id]], age }
 *  効き目のキー：
 *   ck {能力: 点}：その能力を使う判定に、能力の点で上乗せ（判定の重みに応じて） ckAll：すべての判定に上乗せ
 *   tr {効き目: 段}：社長の能力の経営への効き目（34x_kaisha_ceo_trait.js）に、能力40点を1段として上乗せ  trAll：すべての効き目に上乗せ
 *   xp：能力の伸び（倍）  fat：疲れのたまり方（倍）  relUp：人との関係の伸び（倍）  relK {相手: 倍}：会社員の、相手ごとの関係の伸び
 *   pen：悪い結果の痛手（倍）  res：会社員の四半期の成果に足す  sup：会社員の推薦に足す  costF：社長の出来事でかかる費用（倍）  old：50歳から効く
 * ========================================================= */

const TK_AB = { plan: '企画', anal: '分析', exec: '実行', tech: '専門', nego: '交渉', pres: '発信', trust: '人望', coach: '育成', lead: '統率', pol: '政治', guts: '胆力', stam: '体力' };
const TK_RANK = ['C', 'B', 'A', 'S'];
/* 系統の特能が身につく条件（経験・能力）。S は特別な出来事 */
const TK_NEED = [{ cnt: 9, ab: 56 }, { cnt: 20, ab: 67 }, { cnt: 36, ab: 79 }, { cnt: 40, ab: 84 }];
const TK_CK = [1, 3, 6, 12];
const TK_TR = [0.25, 0.5, 0.9, 2.2];
/* 系統。n：C〜S の名前、tr：経営への効き目、x：ランクごとの上乗せ、s：S の特別な出来事 */
const TK_LINES = [
  { ab: 'nego', n: ['口が立つ', '交渉上手', '交渉の達人', '神の交渉術'], tr: ['b2b', 'rate'], x: [{}, { relK: { cli: 1.15 } }, { relK: { cli: 1.3 } }, { relK: { cli: 2 }, costF: 0.5 }],
    s: { t: '伝説の商談', d: 'だれもが無理だと言った大口の取引。相手の会長と一対一で話す機会が、ついに回ってきました。', l: '一世一代の交渉に臨む', ok: '相手の会長は、最後に笑って手を差し出しました。「君には負けた」。この日から、あなたは「神の交渉術」と呼ばれるようになりました。', ng: '話はまとまりませんでした。それでも、相手の会長はあなたの名前を覚えました。' } },
  { ab: 'pres', n: ['話し上手', 'プレゼン上手', '名スピーチ', 'カリスマ'], tr: ['b2c', 'hire', 'ipo', 'rep'], x: [{}, {}, { sup: 1 }, { sup: 5, relUp: 1.4, tr: { es: 1.2 } }],
    s: { t: '千人の前で語る', d: '業界の大会で、千人を前に話すことになりました。会場には、業界の重鎮もずらりと並んでいます。', l: '原稿を置いて、自分の言葉で語る', ok: '話が終わると、会場は総立ちになりました。その日から、あなたの言葉を聞きたいという人が後を絶ちません。', ng: '話は空回りし、拍手もまばらでした。それでも、何人かは深くうなずいていました。' } },
  { ab: 'trust', n: ['聞き上手', '面倒見がいい', '人格者', '人たらし'], tr: ['es', 'quit', 'kmot', 'viol'], x: [{}, { relUp: 1.05 }, { relUp: 1.15 }, { relUp: 1.8 }],
    s: { t: '敵だった人が味方に', d: 'かつてあなたを陥れようとした人が、苦境に立って相談に来ました。周りは「放っておけ」と言います。', l: '過去は水に流し、力を貸す', ok: 'その人は涙を流して頭を下げました。話は広まり、敵だった人たちまで、あなたの味方になっていきました。', ng: '力を貸しましたが、相手はまた離れていきました。それでも、周りはあなたの度量を見ていました。' } },
  { ab: 'anal', n: ['数字に強い', '計数の鬼', '慧眼', '千里眼'], tr: ['shrink', 'rate', 'viol', 'nbd'], x: [{}, {}, { res: 0.5 }, { res: 2, tr: { nbd: 1.5, shock: 1.5 } }],
    s: { t: 'だれも気づかない兆し', d: '数字のわずかな動きから、業界を揺るがす変化の兆しに気づきました。周りは、だれも信じません。', l: '数字を積み上げて、正面から訴える', ok: '半年後、あなたの読みどおりに業界が動きました。「あの人には先が見えている」と、だれもが言うようになりました。', ng: '訴えは届きませんでした。それでも、あなたの分析は記録に残りました。' } },
  { ab: 'exec', n: ['段取り上手', '仕事が速い', '実行の鬼', '鉄の実行力'], tr: ['acc', 'shrink', 'qual', 'ot'], x: [{}, {}, { res: 1 }, { res: 3 }],
    s: { t: '不可能と言われた納期', d: '取引先から、だれもが不可能だと言う納期の注文が来ました。受ければ、会社の名が上がります。', l: '自ら先頭に立ち、やり遂げる', ok: '最後の一日、すべてがそろいました。取引先は「本当にやってのけた」と驚き、あなたの名は業界に知れ渡りました。', ng: '一日だけ間に合いませんでした。それでも取引先は、その執念に感謝しました。' } },
  { ab: 'tech', n: ['物知り', '専門家', '第一人者', '業界の至宝'], tr: ['b2b', 'b2c', 'qual'], x: [{}, {}, { res: 0.5 }, { res: 1.5, tr: { qual: 1 } }],
    s: { t: '業界の難問', d: '業界全体が何年も解けずにいる技術の難問。あなたなら答えを出せるかもしれないと、声がかかりました。', l: '寝食を忘れて取り組む', ok: 'あなたの出した答えは、業界の常識を変えました。学会からも表彰の知らせが届きました。', ng: '答えにはたどり着けませんでした。それでも、その過程は多くの人の道しるべになりました。' } },
  { ab: 'plan', n: ['アイデアマン', '企画の鬼', '構想力', '時代を読む'], tr: ['b2c', 'bcp', 'nbd'], x: [{}, {}, { res: 1 }, { res: 2.5, tr: { nbd: 1.5 } }],
    s: { t: '十年先の絵', d: '十年先の業界の姿を描いた構想を、会社の幹部の前で発表することになりました。', l: '大胆な構想を、そのままぶつける', ok: '会議室は静まり返り、やがて拍手が起きました。あなたの構想は、会社の進む道になりました。', ng: '「夢物語だ」と言われました。それでも、何人かの若手は目を輝かせていました。' } },
  { ab: 'coach', n: ['教え上手', '育て上手', '名伯楽', '人材の宝庫'], tr: ['quit', 'kgrow'], x: [{}, { relK: { team: 1.15 } }, { relK: { team: 1.3 } }, { relK: { team: 2 }, tr: { kgrow: 1.5 } }],
    s: { t: '教え子たちの恩返し', d: 'あなたが育てた部下たちが、それぞれの場所で頭角を現しています。その一人から、大事な相談が来ました。', l: '自分の手は出さず、背中を押す', ok: '教え子は見事にやり遂げ、「あの人に育てられた」と語りました。あなたのもとには、育ててほしいという若手が集まってきます。', ng: '教え子はつまずきました。それでも、立ち上がり方は、あなたが教えたとおりでした。' } },
  { ab: 'lead', n: ['まとめ役', '統率力', '将の器', '王の器'], tr: ['es', 'quit', 'acc', 'kmot', 'grp'], x: [{}, {}, { res: 0.5 }, { res: 1.5 }],
    s: { t: '崩れかけた組織', d: '大きな失敗で、組織が崩れかけています。みんなの目が、あなたに注がれています。', l: '全員を集め、自分が責任を負うと宣言する', ok: '組織は前よりも強く一つになりました。「この人についていく」と、だれもが言いました。', ng: '組織はすぐには立ち直りませんでした。それでも、あなたの覚悟は伝わりました。' } },
  { ab: 'pol', n: ['根回し', '社内政治の達人', '策士', '影の実力者'], tr: ['trust', 'grp'], x: [{}, {}, { sup: 2, relK: { top: 1.15 } }, { sup: 8, relK: { top: 1.6 } }],
    s: { t: '黒幕と呼ばれて', d: '会社の大きな人事が動く夜、あなたのもとに各派閥の重鎮が集まってきました。', l: 'すべての派閥の顔を立てる案を出す', ok: 'あなたの案で、すべてが丸く収まりました。それ以来、大事なことは、まずあなたに相談が来るようになりました。', ng: '一つの派閥が席を立ちました。それでも、あなたの手腕に一目置く人は増えました。' } },
  { ab: 'guts', n: ['度胸', '修羅場に強い', '危機管理の鬼', '不沈艦'], tr: ['shock', 'bcp', 'viol'], x: [{}, { pen: 0.92 }, { pen: 0.8 }, { pen: 0.4 }],
    s: { t: '絶体絶命', d: '会社の存続に関わる事態が起きました。逃げ出す人も出ています。', l: '一歩も引かず、矢面に立つ', ok: 'あなたが矢面に立ち続けたことで、会社は危機を乗り越えました。「あの人がいれば沈まない」と言われるようになりました。', ng: '傷は残りました。それでも、あなたが最後まで逃げなかったことを、みんなが覚えています。' } },
  { ab: 'stam', n: ['タフ', '鉄人', '疲れ知らず', '不死身'], tr: [], x: [{ fat: 0.85 }, { fat: 0.7 }, { fat: 0.5 }, { fat: 0.15 }],
    s: { t: '百日の大仕事', d: '会社の命運をかけた、百日間の大仕事が始まります。だれかが先頭に立ち続けなければなりません。', l: '一日も休まず、先頭に立つ', ok: '百日目、あなたは誰よりも元気でした。「あの人は疲れを知らない」と、伝説になりました。', ng: '最後の数日で倒れかけました。それでも、仕事はやり遂げました。' } },
];
/* 系統のない特能。get：身につく条件（T と、いまの能力 ab）。ev：特別な出来事で身につく */
const TK_MISC = [
  { id: 'kyoun', n: '強運', r: 2, d: '見込みの低い勝負に、なぜか勝つ', ckAll: 3, get: T => T.low >= 7 },
  { id: 'tenun', n: '天運', r: 3, d: '天が味方する。どんな勝負も、たいていうまくいく', ckAll: 10, pen: 0.8, ev: T => tkHas(T, 'kyoun') && T.low >= 14,
    s: { t: '九死に一生', d: '乗っていた飛行機が嵐に巻き込まれ、緊急着陸しました。命拾いしたその足で、大事な商談に向かいます。', l: 'そのまま商談の席に着く', ok: '「嵐を越えて来た人を断れるか」と、相手は即決しました。「あの人には天がついている」と、うわさになりました。', ng: 'さすがに疲れがたたり、商談はまとまりませんでした。それでも、生きていることに感謝しました。' } },
  { id: 'benkyo', n: '勉強家', r: 1, d: '学ぶことを苦にしない。能力がよく伸びる', xp: 1.2, get: T => (T.act.study || 0) >= 66 },
  { id: 'banko', n: '大器晩成', r: 1, d: '50歳を過ぎてから、能力がぐんぐん伸び、勝負にも強くなる', old: true, xp: 1.4, ckAll: 1, get: T => (T.age || 0) >= 50 && T.fail >= 40 && T.low >= 4 },
  { id: 'mood', n: 'ムードメーカー', r: 0, d: '周りを明るくする。チームと同僚との関係が伸び、社員の満足度も少し上がる', relK: { team: 1.15, peers: 1.15 }, tr: { es: 0.4 }, get: T => (T.act.team || 0) >= 10 },
  { id: 'enkai', n: '宴会部長', r: 0, d: '酒の席を仕切らせたら右に出る者なし。同僚・上司との関係と、幹部のやる気に効く', relK: { peers: 1.3, boss: 1.1 }, tr: { kmot: 0.4 }, get: T => (T.act.net || 0) >= 30 },
  { id: 'utare', n: '打たれ強い', r: 1, d: '失敗してもへこたれない。悪い結果の痛手が小さい', pen: 0.85, get: T => T.fail >= 44 },
  { id: 'kokusai', n: '国際派', r: 1, d: '海外の経験が長い。交渉と発信の判定と、取引先相手の需要に効く', ck: { nego: 3, pres: 3 }, tr: { b2b: 0.3 }, get: (T, ab) => (T.act.intl || 0) >= 1 && Math.max(ab.nego || 0, ab.pres || 0) >= 62 },
  { id: 'kami', n: '経営の神様', r: 3, d: '経営のすべてに通じた、伝説の経営者。経営への効き目がすべて大きく上がり、どの判定にも強い', trAll: 1, ckAll: 8, sup: 10,
    ev: T => !!T.ceo && T.ceo.years >= 6 && T.ceo.rep >= 72 && tkHave(T).filter(t => t.r >= 2).length >= 3,
    s: { t: '経営の神様と呼ばれて', d: '経済誌の特集で、あなたの経営が「戦後の名経営者に並ぶ」と書かれました。若い経営者たちが、話を聞きたいと列をなしています。', l: '自分の経営の考えを、すべて語る', ok: 'あなたの言葉は本になり、多くの経営者の座右の書になりました。いつしか、あなたは「経営の神様」と呼ばれるようになりました。', ng: '言葉にすると、どこか物足りないものになりました。それでも、あなたの経営は数字が語っています。' } },
];
/* 一覧（系統の特能は id = 能力のキー + 1〜4） */
const TK_LIST = [];
for (const L of TK_LINES) L.n.forEach((n, i) => {
  const x = L.x[i] || {};
  const tr = {};
  for (const k of L.tr) tr[k] = TK_TR[i];
  for (const [k, v] of Object.entries(x.tr || {})) tr[k] = (tr[k] || 0) + v;
  TK_LIST.push(Object.assign({}, x, { id: `${L.ab}${i + 1}`, n, r: i, line: L.ab, ck: { [L.ab]: TK_CK[i] }, tr }));
});
for (const M of TK_MISC) TK_LIST.push(Object.assign({}, M));
const TK_BY = Object.fromEntries(TK_LIST.map(t => [t.id, t]));
const TK_LINE_BY = Object.fromEntries(TK_LINES.map(L => [L.ab, L]));

/* ---------- 持ち主の状態 ---------- */
function tkNew() { return { have: [], cnt: {}, low: 0, fail: 0, act: {}, ban: [], log: [] }; }
function tkFix(T) {
  if (!T) return tkNew();
  T.have = (T.have || []).filter(id => TK_BY[id]); T.cnt = T.cnt || {}; T.low = T.low || 0; T.fail = T.fail || 0; T.act = T.act || {}; T.ban = T.ban || []; T.log = T.log || [];
  return T;
}
function tkHas(T, id) { return !!T && T.have.includes(id); }
/* 持っている特能（ランクの高い順） */
function tkHave(T) { return T ? T.have.map(id => TK_BY[id]).filter(Boolean).sort((a, b) => b.r - a.r || TK_LIST.indexOf(a) - TK_LIST.indexOf(b)) : []; }
/* 系統のいまのランク（−1：持っていない） */
function tkLineRank(T, ab) { let r = -1; for (const id of T ? T.have : []) { const t = TK_BY[id]; if (t && t.line === ab) r = Math.max(r, t.r); } return r; }
/* 身につける（同じ系統の低いランクは外れる）。m：月、why：いきさつ */
function tkGive(T, id, m, why) {
  const t = TK_BY[id];
  if (!t || tkHas(T, id)) return false;
  if (t.line) T.have = T.have.filter(x => !TK_BY[x] || TK_BY[x].line !== t.line);
  T.have.push(id);
  T.ban = T.ban.filter(x => x !== id);
  T.log.push([m, id, why || '']);
  if (T.log.length > 60) T.log.shift();
  return true;
}
/* カスタム：持つ特能をまとめて決める（同じ系統は高いランクだけ）。外したものは、ひとりでには戻らない */
function tkSet(T, ids, m) {
  const want = [];
  for (const id of ids) {
    const t = TK_BY[id];
    if (!t) continue;
    if (t.line) { const j = want.findIndex(x => TK_BY[x].line === t.line); if (j >= 0) { if (TK_BY[want[j]].r >= t.r) continue; want.splice(j, 1); } }
    if (!want.includes(id)) want.push(id);
  }
  for (const id of T.have) if (!want.includes(id) && !T.ban.includes(id)) T.ban.push(id);
  for (const id of want) if (!T.have.includes(id)) T.log.push([m, id, 'カスタム']);
  T.have = want;
  T.ban = T.ban.filter(id => !want.includes(id));
  T.custom = true;
  return T;
}
function tkActive(T, t) { return !t.old || (T.age || 0) >= 50; }
/* 判定の上乗せ（能力の点）。w：判定の重み。low：S より下のランクの効き目の倍率（会社員は控えめ） */
function tkCkBonus(T, w, low = 1) {
  if (!T || !T.have.length || !w) return 0;
  const tot = sum(Object.keys(w), k => w[k]) || 1;
  let b = 0;
  for (const t of tkHave(T)) {
    if (!tkActive(T, t)) continue;
    const f = t.r >= 3 ? 1 : low;
    if (t.ckAll) b += t.ckAll * f;
    if (t.ck) for (const [k, v] of Object.entries(t.ck)) if (w[k]) b += v * w[k] / tot * f;
  }
  return b;
}
/* 倍率の効き目（xp・fat・relUp・pen・costF）を掛け合わせる */
function tkMul(T, key) { let f = 1; if (T) for (const t of tkHave(T)) if (t[key] && tkActive(T, t)) f *= t[key]; return f; }
/* 足し算の効き目（res・sup）を足し合わせる */
function tkSum(T, key) { let s = 0; if (T) for (const t of tkHave(T)) if (t[key] && tkActive(T, t)) s += t[key]; return s; }
/* 会社員の、相手ごとの関係の伸び（relUp と relK を掛け合わせる） */
function tkRelF(T, who) { let f = tkMul(T, 'relUp'); if (T) for (const t of tkHave(T)) if (t.relK && t.relK[who] && tkActive(T, t)) f *= t.relK[who]; return f; }
/* 社長の経営への効き目の上乗せ（段） */
function tkTr(T, k) { let s = 0; if (T) for (const t of tkHave(T)) { if (!tkActive(T, t)) continue; if (t.tr && t.tr[k]) s += t.tr[k]; if (t.trAll) s += t.trAll; } return s; }

/* ---------- 経験と、身につくこと ---------- */
/* 判定のあと：うまくいけば、いちばん重い能力に1、二番目に0.5の経験。p：うまくいく見込み */
function tkAfterCheck(T, w, ok, p) {
  if (!T || !w) return;
  const ks = Object.keys(w).sort((a, b) => w[b] - w[a]);
  if (ok) { tkCnt(T, ks[0], 1); if (ks[1]) tkCnt(T, ks[1], 0.4); if (p !== undefined && p < 0.35) T.low++; }
  else T.fail++;
}
function tkCnt(T, ab, v) { if (T && ab) T.cnt[ab] = Math.round(((T.cnt[ab] || 0) + v) * 100) / 100; }
/* ひとりでに身につくもの（系統の C〜A と、系統のない特能）を調べて、身につける。ab：いまの能力。返り値：新しく身につけた id */
function tkCheck(T, ab, m) {
  if (!T || !ab) return [];
  const got = [];
  for (const L of TK_LINES) {
    const cur = tkLineRank(T, L.ab);
    for (let r = 2; r > cur; r--) {
      const N = TK_NEED[r], id = `${L.ab}${r + 1}`;
      if ((T.cnt[L.ab] || 0) >= N.cnt && (ab[L.ab] || 0) >= N.ab && !T.ban.includes(id)) { if (tkGive(T, id, m, '経験を積んで')) got.push(id); break; }
    }
  }
  for (const M of TK_MISC) if (M.get && !tkHas(T, M.id) && !T.ban.includes(M.id) && M.get(T, ab)) { if (tkGive(T, M.id, m, '')) got.push(M.id); }
  return got;
}
/* S の特別な出来事が起きる条件。返り値：起こせる特能の id の一覧 */
function tkSReady(T, ab) {
  if (!T || !ab) return [];
  const out = [];
  for (const L of TK_LINES) { const id = `${L.ab}4`; if (tkLineRank(T, L.ab) === 2 && (ab[L.ab] || 0) >= TK_NEED[3].ab && (T.cnt[L.ab] || 0) >= TK_NEED[3].cnt && !T.ban.includes(id)) out.push(id); }
  for (const M of TK_MISC) if (M.ev && !tkHas(T, M.id) && !T.ban.includes(M.id) && M.ev(T, ab)) out.push(M.id);
  return out;
}
/* S の特別な出来事の文（系統か、系統のない特能か） */
function tkSText(id) { const t = TK_BY[id]; return t ? (t.line ? TK_LINE_BY[t.line].s : t.s) : null; }
/* 次に身につきそうなもの（画面で、進み具合を見せる）。[{ id, need: [[名前, いま, 要る]] }] */
function tkNext(T, ab) {
  const out = [];
  for (const L of TK_LINES) {
    const r = tkLineRank(T, L.ab) + 1;
    if (r > 3) continue;
    const id = `${L.ab}${r + 1}`;
    if (T.ban.includes(id)) continue;
    const N = TK_NEED[r];
    const c = T.cnt[L.ab] || 0, a = ab[L.ab] || 0;
    const prog = Math.min(1, c / N.cnt) * 0.6 + Math.min(1, a / N.ab) * 0.4 - (r === 3 ? 0.05 : 0);
    out.push({ id, prog, need: [[`${TK_AB[L.ab]}の経験`, c, N.cnt], [TK_AB[L.ab], a, N.ab]].concat(r === 3 ? [['特別な出来事', null, null]] : []) });
  }
  return out.sort((a, b) => b.prog - a.prog);
}
/* 効き目の説明（画面用）。[文] */
function tkFxText(t) {
  const out = [];
  if (t.old) out.push('50歳から効く');
  if (t.ckAll) out.push(`すべての判定 +${t.ckAll}`);
  if (t.ck) for (const [k, v] of Object.entries(t.ck)) out.push(`${TK_AB[k]}の判定 +${v}`);
  if (t.res) out.push(`仕事の成果 +${t.res}（会社員）`);
  if (t.sup) out.push(`推薦 +${t.sup}（会社員）`);
  if (t.xp) out.push(`能力の伸び ×${t.xp}`);
  if (t.fat) out.push(`疲れのたまり方 ×${t.fat}`);
  if (t.relUp) out.push(`人との関係の伸び ×${t.relUp}`);
  if (t.relK) out.push(...Object.entries(t.relK).map(([k, v]) => `${{ cli: '取引先', team: 'チーム', peers: '同僚', boss: '上司', top: '役員' }[k]}との関係の伸び ×${v}（会社員）`));
  if (t.pen) out.push(`悪い結果の痛手 ×${t.pen}`);
  if (t.costF) out.push(`出来事でかかる費用 ×${t.costF}（社長）`);
  if (t.trAll) out.push(`経営への効き目すべて +${Math.round(t.trAll * 40)}点ぶん（社長）`);
  const trs = Object.entries(t.tr || {});
  if (trs.length) {
    const nm = k => (typeof KS_CEO_TRAIT_BY !== 'undefined' && KS_CEO_TRAIT_BY[k] ? KS_CEO_TRAIT_BY[k].n.replace(/（.*）/, '') : k);
    out.push(`経営への効き目（${trs.map(([k]) => nm(k)).join('・')}）+${Math.round(Math.max(...trs.map(([, v]) => v)) * 40)}点ぶん（社長）`);
  }
  return out;
}
