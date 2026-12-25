'use strict';
/* =========================================================
 *  20h_ks_era_build.js : 先進技術（20g）から事業を生み、置き換えの関係をつなぐ
 *   ・技術ごとに、型の業態と共通の業態（研究受託・養成スクール・導入コンサル・運用クラウド・保険・専門商社）の事業をつくる
 *     手づくりの先進事業（20e）がある業態は、それを技術に結びつける（同じ技術の仲間として、育ち方と置き換えを共にする）
 *   ・rep の業種：技術の実用化の2年後から需要が減り、影響の大きさに応じた年数で新しく始められなくなる（例：核融合 → 原子力発電）
 *   ・rep の 'tech:id'：前の技術の事業が、後の技術に置き換えられていく（例：反物質エネルギー → 核融合）
 * ========================================================= */
function ksEraTechBuild() {
  const err = KS_ERA_ERR;
  const link = (S, t, fm) => {
    S.era.tech = t.id; S.era.imp = t.imp; S.era.form = fm;
    if (fm === 'op') { S.era.big = S.era.big || t.imp >= 4; t.opType = S; }
    S.kw = [t.n].concat(S.kw.filter(w => w !== t.n));
    ksEraKey(S);
    t.types.push(S);
  };
  for (const row of KS_ERA_TECH) {
    const [id, f, y, k, imp, n, dev, op, d, prod, x = {}] = row;
    const K = KS_ERA_KIND[k];
    if (!K) { err.push(`型がない ${id} ${k}`); continue; }
    if (!KS_ERA_FIELDS[f]) { err.push(`分野がない ${id} ${f}`); continue; }
    if (KS_ERA_TECHS[id]) { err.push(`技術のidが重なる ${id}`); continue; }
    const t = { id, f, y, k, imp, n, dev, op, d, prod, own: x.own || K.own, fuel: x.fuel || null, x, types: [], grp: `先進：${n}（${y}年〜）`, opType: null, sup: null };
    KS_ERA_TECHS[id] = t;
    const has = x.has || {};
    let forms = K.forms.slice();
    for (const u of KS_ERA_UNI) if (!(u === 'trade' && K.noTrade) && !forms.includes(u)) forms.push(u);
    for (const a of x.add || []) if (!forms.includes(a)) forms.push(a);
    if (x.fuel && !forms.includes('fuel')) forms.push('fuel');
    forms = forms.filter(fm => !(x.del || []).includes(fm));
    for (const fm of Object.keys(has)) if (!forms.includes(fm)) forms.push(fm);
    for (const fm of forms) {
      const F = KS_ERA_FORM[fm];
      if (!F) { err.push(`業態がない ${id} ${fm}`); continue; }
      if (has[fm]) {
        const S = KS_TYPES[has[fm]];
        if (!S || !S.era) err.push(`手づくりの先進事業がない ${id} ${has[fm]}`);
        else link(S, t, fm);
        continue;
      }
      if (fm === 'op' && !op) { err.push(`本業の名前がない ${id}`); continue; }
      if (fm === 'fuel' && !t.fuel) continue;
      const name = (x.names && x.names[fm]) || F.name(t);
      if (KS_TYPES[name]) { err.push(`業種の名前が重なる ${name}（${id}）`); continue; }
      const baseName = (fm === 'op' && x.ob) || (fm === 'make' && x.mb) || (F.base && F.base(t)) || K.base[fm] || KS_ERA_UNI_BASE[fm];
      const B = KS_TYPES[baseName];
      if (!B) { err.push(`受け継ぐ業種がない ${name} ← ${baseName}`); continue; }
      const k0 = B.eq[0] && B.eq[0].k;
      const main = k0 && /^(line_|ship_|heli|bizjet|nuke_|thermal|wind|battery_grid|plant_factory|greenhouse|theme_park|trailer|van_light|ev_charger|locker_net|gpu|rack)/.test(k0);
      const eqName = main && fm === 'op' ? [dev] : main && fm === 'make' ? [`${dev}の組立ライン`] : main && fm === 'parts' ? [`${dev}の部品の製造ライン`] : null;
      const S = ksEraNewType({
        name, base: B, field: f, eqName, y: Math.max(START_YEAR + 1, y + F.dy),
        d: (F.d(t) + d + (F.after ? F.after(t) : '')).trim(), prod: F.prod(t).slice(0, 3), cust: F.cust(t).slice(0, 3), kw: [n, dev], imp,
      });
      link(S, t, fm);
    }
    for (const nm of x.also || []) { const S = KS_TYPES[nm]; if (S && S.era) link(S, t, 'also'); else err.push(`結びつける先進事業がない ${id} ${nm}`); }
    if (!t.opType) err.push(`本業の事業がない ${id}`);
  }
  // 置き換え
  for (const t of Object.values(KS_ERA_TECHS)) {
    const span = KS_ERA_REP_SPAN[t.imp], fl = KS_ERA_REP_FL[t.imp];
    const names = [];
    for (const r of t.x.rep || []) {
      if (r.startsWith('tech:')) {
        const o = KS_ERA_TECHS[r.slice(5)];
        if (!o) { err.push(`置き換える技術がない ${t.id} ${r}`); continue; }
        if (o.y >= t.y) { err.push(`置き換える技術のほうが新しい ${t.id} ${r}`); continue; }
        const sup = { id: `sup_${o.id}`, n: o.n, y0: t.y + 3, y1: t.y + span, fl, why: `${t.n}が広がり、${o.n}の役目を引き継いでいく`, tech: t.id, imp: t.imp, of: o.id };
        if (!o.sup || o.sup.y1 > sup.y1) { o.sup = sup; for (const S of o.types) S.era.sup = sup; }
        continue;
      }
      const hit = r.startsWith('re:') ? KS_TYPE_LIST.filter(S => !S.era && new RegExp(r.slice(3)).test(S.name)) : [KS_TYPES[r]].filter(S => S && !S.era);
      if (!hit.length) err.push(`置き換える業種がない ${t.id} ${r}`);
      for (const S of hit) names.push(S.name);
    }
    if (names.length) {
      const repN = t.x.repN || names[0];
      const D = { id: `rep_${t.id}`, n: repN, y0: t.y + 2, y1: t.y + span, fl, why: `${t.n}が広がり、${repN}の役目を引き継いでいく`, names: [...new Set(names)], tech: t.id, imp: t.imp };
      KS_ERA_FADE.push(D);
      KS_ERA_FADE_BY[D.id] = D;
      for (const nm of D.names) ksEraAddFade(KS_TYPES[nm], D);
    }
  }
}
ksEraTechBuild();
ksEraFinish();
