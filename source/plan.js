// Yearly returns in pounds before inflation, 25-year view. Unlucky and lucky are the lower and upper quartiles.
// Source: BlackRock Capital Market Assumptions, November 2026. Shares: MSCI World ex UK. Bonds: Global Aggregate. Cash: UK 3-month.
// Inflation: average UK CPIH 1989 to 2025, ONS series L55O.
const RETURNS = {
  set: 'BlackRock, November 2026',
  stocks: { unlucky: 0.0485, middle: 0.0787, lucky: 0.1088 },
  bonds: { unlucky: 0.0362, middle: 0.0467, lucky: 0.0560 },
  cash: 0.0362, inflation: 0.029
};
const blankPots = () => ({ pension: { value: 0, risk: 'medium', add: 0, growth: 0 }, isa: { value: 0, risk: 'medium', add: 0, growth: 0 }, other: { value: 0, risk: 'medium', add: 0, growth: 0 }, cash: { value: 0, add: 0, growth: 0 } });
const blankPerson = () => ({ name: '', age: 60, retire: 66, livesTo: 95, pots: blankPots(), income: [{ name: 'State Pension', kind: 'state', from: 67, to: null, amount: 0, survivor: 0 }] });
const blankPlan = () => ({
  format: 'retirement-planner', version: 1, single: true, startYear: new Date().getFullYear(), split: 0.5,
  what: { youTo: 0, partnerTo: 0, spend: 0, returns: 0 }, you: blankPerson(), partner: blankPerson(),
  spending: [{ name: 'Everyday living', from: 66, to: null, amount: 0, after: 1 }, { name: 'Holidays', from: 66, to: 80, amount: 0, after: 1 }, { name: 'Care in later life', from: 92, to: null, amount: 0, after: 1 }],
  oneoffs: [],
  assume: { ...structuredClone(RETURNS), otherTax: -0.05, fee: { pension: 0.005, isa: 0.005, other: 0.005 }, taxFree: 0.25, pensionAge: 57, tax: { allowance: 12570, higher: 50270, additional: 125140 } }
});
// An invented couple with round numbers, for showing how the planner works.
function examplePlan() {
  const p = blankPlan(); p.single = false;
  Object.assign(p.you, { name: 'Alex', age: 64, retire: 66, livesTo: 90 }); Object.assign(p.partner, { name: 'Sam', age: 61, retire: 65, livesTo: 93 });
  p.you.pots.pension.value = 300000; p.you.pots.isa.value = 60000; p.you.pots.other.value = 20000; p.you.pots.cash.value = 30000;
  p.partner.pots.pension.value = 120000; p.partner.pots.isa.value = 40000; p.partner.pots.cash.value = 20000;
  p.you.income[0].amount = p.partner.income[0].amount = 13000;
  p.you.income.push({ name: 'Final salary pension', kind: 'db', from: 65, to: null, amount: 6000, survivor: 0.5 });
  const y = p.startYear, paid = (who, until, amount) => ({ who, pot: 'pension', year: y, until, amount, out: false, dest: '' });
  p.oneoffs = [paid('you', y + 1, 6000), paid('partner', y + 3, 4000), { who: 'you', pot: 'isa', year: y + 4, until: y + 4, amount: 15000, out: true, dest: '' }];
  p.spending = [{ name: 'Everyday living', from: 66, to: null, amount: 30000, after: 0.75 }, { name: 'Holidays', from: 66, to: 80, amount: 6000, after: 0.5 }, { name: 'Care in later life', from: 95, to: null, amount: 50000, after: 1 }];
  return p;
}
// Rebuilds a plan from a saved copy or an opened file, keeping only values of the right kind. Returns null if it is not a plan.
function cleanPlan(x) {
  if (!x || x.format !== 'retirement-planner' || !x.you || !x.partner || !x.assume) return null;
  const b = blankPlan(), num = (v, d, lo = -1e9, hi = 1e9) => typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
  const whole = (v, d, lo, hi) => Math.round(num(v, d, lo, hi)), text = v => cleanText(typeof v === 'string' ? v : ''), one = (v, ok, d) => ok.includes(v) ? v : d;
  const list = v => Array.isArray(v) ? v.filter(r => r && typeof r === 'object').slice(0, 40) : [], end = v => v === null || v === undefined ? null : whole(v, null, 0, 120);
  const p = b; p.single = !!x.single; p.startYear = whole(x.startYear, b.startYear, 2000, 2100); p.split = num(x.split, 0.5, 0, 1);
  const w = x.what || {}; p.what = { youTo: whole(w.youTo, 0, 0, 110), partnerTo: whole(w.partnerTo, 0, 0, 110), spend: num(w.spend, 0, -0.3, 0.3), returns: num(w.returns, 0, -0.03, 0.03) };
  for (const k of ['you', 'partner']) {
    const s = x[k], o = p[k]; o.name = text(s.name); o.age = whole(s.age, 60, 18, 99); o.retire = whole(s.retire, 66, 0, 120); o.livesTo = Math.max(whole(s.livesTo, 95, 18, 110), o.age);
    for (const n in o.pots) { const q = (s.pots || {})[n] || {}, t = o.pots[n]; t.value = num(q.value, 0, 0); t.add = num(q.add, 0); t.growth = num(q.growth, 0, -1, 1); if (n !== 'cash') t.risk = one(q.risk, ['low', 'medlow', 'medium', 'medhigh', 'high'], 'medium'); }
    o.income = list(s.income).map(r => ({ name: text(r.name), kind: one(r.kind, ['state', 'db', 'extra'], 'extra'), from: whole(r.from, 0, 0, 120), to: end(r.to), amount: num(r.amount, 0), survivor: num(r.survivor, 0, 0, 1) }));
  }
  p.spending = list(x.spending).map(r => ({ name: text(r.name), from: whole(r.from, 0, 0, 120), to: end(r.to), amount: num(r.amount, 0), after: num(r.after, 1, 0, 1) }));
  p.oneoffs = list(x.oneoffs).map(r => ({ who: one(r.who, ['you', 'partner'], 'you'), pot: one(r.pot, ['pension', 'isa', 'other', 'cash'], 'cash'), ...years(r, p.startYear), amount: Math.abs(num(r.amount, 0)), out: r.out === true || num(r.amount, 0) < 0, dest: one(r.dest, ['cash', 'isa', 'other'], '') }));
  const a = x.assume, q = p.assume, cp = (o, s) => { for (const k in o) if (typeof o[k] === 'number') o[k] = num((s || {})[k], o[k]); };
  cp(q, a); cp(q.stocks, a.stocks); cp(q.bonds, a.bonds); cp(q.fee, a.fee); cp(q.tax, a.tax); q.set = text(a.set) || q.set;
  return p;
}
const years = (r, y) => { const n = (v, d) => typeof v === 'number' && Number.isFinite(v) ? Math.min(2200, Math.max(2000, Math.round(v))) : d, year = n(r.year, y); return { year, until: Math.max(year, n(r.until, year)) }; };
const cleanText = s => s.replace(/[<>&"]/g, '').slice(0, 60);
if (typeof module !== 'undefined') module.exports = { blankPlan, examplePlan, cleanPlan, RETURNS };
