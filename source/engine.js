// The projection, year by year, in today's money, for one person or a couple.
// Either person can die first: their own income stops, any survivor's pension starts and their savings pass across.
const POTS = ['pension', 'isa', 'other', 'cash'], WHO = ['you', 'partner'];
const RISK = { low: 0.1, medlow: 0.3, medium: 0.5, medhigh: 0.7, high: 0.9 };
const other = w => w === 'you' ? 'partner' : 'you';

function realReturn(plan, pot, risk, stocks, bonds) {
  const a = plan.assume, w = RISK[risk];
  return (w * stocks + (1 - w) * bonds) * (1 + (pot === 'other' ? a.otherTax : 0)) - a.fee[pot];
}
function scenarioRates(plan, name) {
  const a = plan.assume, shift = plan.what.returns || 0;
  return (who, pot) => pot === 'cash' ? a.cash - a.inflation
    : realReturn(plan, pot, plan[who].pots[pot].risk, a.stocks[name] - a.inflation, a.bonds[name] - a.inflation) + shift;
}
function historyRates(plan, history, start) {
  const a = plan.assume, first = history[0][0];
  return (who, pot, i) => {
    if (pot === 'cash') return a.cash - a.inflation;
    const y = history[start - first + i];
    return realReturn(plan, pot, plan[who].pots[pot].risk, y[1], y[2]);
  };
}
// Age at which each person is assumed to die; the partner of a single person is never there.
const diesAt = (plan, who) => who === 'partner' && plan.single ? -Infinity : Math.max(plan.what[who + 'To'] || plan[who].livesTo, plan[who].age);
const yearsInPlan = plan => Math.max(...WHO.map(w => diesAt(plan, w) - plan[w].age)) + 1;
const alive = (plan, i) => ({ you: plan.you.age + i <= diesAt(plan, 'you'), partner: plan.partner.age + i <= diesAt(plan, 'partner') });
const shareOf = (plan, here) => !here.partner ? 1 : !here.you ? 0 : plan.split;

function incomeTax(income, t) {
  const band = (from, to) => Math.min(Math.max(income - from, 0), to - from);
  const lost = Math.min(Math.max((income - 100000) / 25000, 0), 1) * t.allowance;
  return band(t.allowance + 1, t.higher) * 0.2 + band(t.higher + 1, t.additional) * 0.4
    + Math.max(income - t.additional - 1, 0) * 0.45 + lost * 0.4;
}
// Regular income in year i, by person and by source.
function incomeIn(plan, i, here) {
  const out = { you: 0, partner: 0, sources: { state: 0, db: 0, extra: 0 } };
  for (const who of WHO) {
    if (who === 'partner' && plan.single) continue;
    const age = plan[who].age + i;
    for (const r of plan[who].income) {
      if (!r.amount || (r.to !== null && age > r.to)) continue;
      if (here[who]) { if (age >= r.from) { out[who] += r.amount; out.sources[r.kind] += r.amount; } }
      else if (r.kind === 'db' && r.survivor && here[other(who)]) { const v = r.amount * r.survivor; out[other(who)] += v; out.sources.db += v; }
    }
  }
  return out;
}
function spendingIn(plan, i, here, scale) {
  const age = plan.you.age + i, reduced = !plan.single && !(here.you && here.partner);
  return plan.spending.map(s => s.amount && age >= s.from && (s.to === null || age <= s.to) ? s.amount * scale * (reduced ? s.after : 1) : 0);
}

// Planned withdrawals: moves money out of a pot, or into another of the same person's. Returns what left the pension.
function takeOut(moving, who, pots, locked) {
  let pension = 0;
  for (const o of moving) {
    if (!o.out || o.who !== who || (o.pot === 'pension' && locked)) continue;
    const t = Math.min(o.amount, pots[o.pot]); pots[o.pot] -= t;
    if (o.dest) pots[o.dest] += t;
    if (o.pot === 'pension') pension += t;
  }
  return pension;
}
function project(plan, rates, opt = {}) {
  const n = yearsInPlan(plan), scale = (opt.scale ?? 1) * (1 + (plan.what.spend || 0)), rows = [];
  let left = 0, leftFrom = null, leftTaxed = 1;       // a pension that has passed to the survivor
  const bal = {}, contrib = {}, drawn = { you: 0, partner: 0 };
  for (const who of WHO) {
    bal[who] = {}; contrib[who] = {};
    const gone = who === 'partner' && plan.single;
    for (const p of POTS) { bal[who][p] = gone ? 0 : plan[who].pots[p].value; contrib[who][p] = gone ? 0 : plan[who].pots[p].add || 0; }
  }
  for (let i = 0; i < n; i++) {
    const year = plan.startYear + i, age = { you: plan.you.age + i, partner: plan.partner.age + i }, here = alive(plan, i);
    for (const who of WHO) if (!plan.single && age[who] === diesAt(plan, who) + 1 && here[other(who)]) {
      const o = other(who);
      left = bal[who].pension; leftFrom = who; leftTaxed = diesAt(plan, who) >= 75 ? 1 : 0; bal[who].pension = 0;
      for (const p of ['isa', 'other', 'cash']) { bal[o][p] += bal[who][p]; bal[who][p] = 0; }
    }
    if (leftFrom) left *= 1 + rates(leftFrom, 'pension', i);
    const lockAge = year < 2028 ? Math.min(55, plan.assume.pensionAge) : plan.assume.pensionAge;
    const moving = plan.oneoffs.filter(o => o.year <= year && year <= o.until);
    const got = incomeIn(plan, i, here), open = {}, tax = {}, planned = {};
    for (const who of WHO) {
      open[who] = {};
      for (const p of POTS) {
        if (i > 0) {
          const cap = p === 'pension' ? 60000 : p === 'isa' ? 20000 : Infinity;
          contrib[who][p] = age[who] >= plan[who].retire || !here[who] ? 0 : Math.min(contrib[who][p] * (1 + (plan[who].pots[p].growth || 0)), cap);
        }
        const one = plan.oneoffs.filter(o => {
          const w = plan.single ? 'you' : here[o.who] ? o.who : other(o.who), pot = here[o.who] || plan.single || o.pot !== 'pension' ? o.pot : 'cash';
          return !o.out && w === who && pot === p && o.year <= year && year <= o.until;
        }).reduce((s, o) => s + o.amount, 0);
        open[who][p] = Math.max(bal[who][p] * (1 + rates(who, p, i)) + contrib[who][p] + one, 0);
      }
      planned[who] = here[who] ? takeOut(moving, who, open[who], age[who] < lockAge) * (1 - plan.assume.taxFree) : 0;
      tax[who] = incomeTax(got[who] + drawn[who], plan.assume.tax);
    }
    const items = spendingIn(plan, i, here, scale), spend = items.reduce((a, b) => a + b, 0);
    const net = got.you + got.partner - spend - tax.you - tax.partner, share = shareOf(plan, here), leftOpen = left;
    const close = { you: { ...open.you }, partner: { ...open.partner } }, took = { you: 0, partner: 0 };
    let unmet = 0, fromLeft = 0;
    const pay = (who, need) => {
      for (const p of ['cash', 'other', 'isa', 'pension']) {
        if (p === 'pension' && age[who] < lockAge) continue;
        const t = Math.min(need, close[who][p]); close[who][p] -= t; need -= t;
        if (p === 'pension') took[who] += t;
      }
      return need;
    };
    if (net >= 0) { close.you.cash += net * share; close.partner.cash += net * (1 - share); }
    else {
      const owed = pay('partner', -net * (1 - share));
      unmet = pay('partner', pay('you', -net * share + owed));
      if (leftFrom) { fromLeft = Math.min(unmet, left); left -= fromLeft; unmet -= fromLeft; }
    }
    for (const who of WHO) drawn[who] = took[who] * (1 - plan.assume.taxFree) + planned[who];
    if (leftFrom) drawn[other(leftFrom)] += fromLeft * leftTaxed;
    const sum = o => POTS.reduce((s, p) => s + o[p], 0), heir = leftFrom ? other(leftFrom) : 'partner';
    const pots = { you: { ...open.you }, partner: { ...open.partner } };
    pots[heir].pension += leftOpen;
    rows.push({
      year, age: age.you, partnerAge: age.partner, here, spend, items, tax: tax.you + tax.partner, sources: got.sources,
      fromSavings: Math.max(-net, 0) - unmet, unmet: unmet > 0.5 ? unmet : 0,
      total: sum(pots.you) + sum(pots.partner), pots, you: sum(pots.you), partner: sum(pots.partner), after: sum(close.you) + sum(close.partner) + left
    });
    bal.you = close.you; bal.partner = close.partner;
  }
  return rows;
}

// Splits the plan into stretches of years over which neither spending nor regular income changes.
function stages(plan) {
  const out = [];
  for (let i = 0; i < yearsInPlan(plan); i++) {
    const here = alive(plan, i), got = incomeIn(plan, i, here), items = spendingIn(plan, i, here, 1 + (plan.what.spend || 0));
    const age = plan.you.age + i, s = { from: age, to: age, items, spend: items.reduce((a, b) => a + b, 0), you: got.you, partner: got.partner, here };
    const p = out[out.length - 1];
    if (p && p.you === s.you && p.partner === s.partner && p.here.you === here.you && p.here.partner === here.partner && p.items.every((v, k) => v === items[k])) p.to = age; else out.push(s);
  }
  return out;
}
// Income before tax that each person needs so the household can spend stage.spend after tax, if the
// gap left by regular income is met from their own pension savings in the chosen split.
function grossUp(plan, stage) {
  const t = plan.assume.tax, free = plan.assume.taxFree, share = shareOf(plan, stage.here);
  const base = { you: incomeTax(stage.you, t), partner: incomeTax(stage.partner, t) };
  const gap = Math.max(stage.spend - (stage.you - base.you) - (stage.partner - base.partner), 0), out = { tax: 0, gap };
  for (const [who, part] of [['you', share], ['partner', 1 - share]]) {
    const net = w => w - (incomeTax(stage[who] + w * (1 - free), t) - base[who]);
    let lo = 0, hi = gap * part * 3 + 1;
    for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (net(m) < gap * part) lo = m; else hi = m; }
    out[who] = stage[who] + (gap * part ? hi : 0);
    out.tax += incomeTax(stage[who] + (gap * part ? hi : 0) * (1 - free), t);
  }
  out.total = out.you + out.partner;
  return out;
}
const runsOut = rows => rows.find(r => r.unmet > 0) || null;
// The largest multiple of the planned spending that never leaves a bill unpaid.
function sustainable(plan, rates) {
  let lo = 0, hi = 1;
  while (hi < 16 && !runsOut(project(plan, rates, { scale: hi }))) { lo = hi; hi *= 2; }
  if (lo === 0 && runsOut(project(plan, rates, { scale: 0 }))) return 0;
  for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (runsOut(project(plan, rates, { scale: m }))) hi = m; else lo = m; }
  return lo;
}
function historyStarts(plan, history) {
  const n = yearsInPlan(plan), last = history[history.length - 1][0];
  return history.map(h => h[0]).filter(y => y + n - 1 <= last);
}
if (typeof module !== 'undefined') module.exports = { project, scenarioRates, historyRates, yearsInPlan, sustainable, runsOut, historyStarts, incomeTax, diesAt, stages, grossUp, POTS, RISK };
