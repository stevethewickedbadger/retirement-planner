{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const gbp = n => (n < 0 ? '-' : '') + '£' + Math.round(Math.abs(n)).toLocaleString('en-GB');
const short = n => Math.abs(n) >= 1e6 ? '£' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm' : '£' + Math.round(n / 1e3) + 'k';
const near = n => Math.abs(n) >= 1e6 ? '£' + (n / 1e6).toFixed(2) + ' million' : gbp(Math.round(n / 1000) * 1000);
const NAMES = { unlucky: 'Unlucky', middle: 'Middle', lucky: 'Lucky' }, CASES = Object.keys(NAMES);
const POTN = { pension: 'Pensions', isa: 'ISAs', other: 'Other investments', cash: 'Cash' };
const RISKN = { low: 'Low (0–20% shares)', medlow: 'Medium/low (20–40%)', medium: 'Medium (40–60%)', medhigh: 'Medium/high (60–80%)', high: 'High (80–100%)' };
const POTC = { cash: 'var(--s1)', other: 'var(--s2)', isa: 'var(--s3)', pension: 'var(--s4)' };
const slot = i => i < 8 ? `var(--s${i + 1})` : 'var(--grey)';
const PEOPLE = {};
let S, D, pair;                                 // names, and whether this is a couple
function names() { pair = !plan.single; S = PEOPLE.you = plan.you.name || (pair ? 'Person 1' : 'You'); D = PEOPLE.partner = plan.partner.name || 'Person 2'; }
const ageOf = () => pair ? `${S}'s age` : 'Age';
const people = () => pair ? ['you', 'partner'] : ['you'];
const blank = () => !plan.spending.some(r => r.amount) || !people().some(w => POTS.some(p => plan[w].pots[p].value) || plan[w].income.some(r => r.amount));
const HCOL = ['var(--unlucky)', 'var(--middle)', 'var(--lucky)'];

let plan = blankPlan(), past = [], view = 'future', step = 'people', path = 'unlucky', whose = 'both', lower = 'from', picks = [1937, 1950, 1966];
let calc;
const touch = matchMedia('(pointer: coarse)').matches;
const KEEP = 'retirement-planner-plan';

/* ---------- saving: on this device only ---------- */
const say = t => { $('say').textContent = t; };
function save() {
  try { localStorage.setItem(KEEP, JSON.stringify({ plan, picks })); say('Saved on this device'); }
  catch { say('This browser is not keeping changes. Use Save to a file before you close the page.'); }
}
function load() {
  try {
    const kept = JSON.parse(localStorage.getItem(KEEP) || 'null'), p = kept && cleanPlan(kept.plan);
    if (p) { plan = p; if (Array.isArray(kept.picks)) picks = kept.picks.filter(Number.isInteger).slice(0, 3); step = blank() ? 'people' : 'whatif'; say('Showing the plan saved on this device'); }
  } catch { say('Could not read the plan saved on this device.'); }
}
async function toFile() {
  const who = people().map(w => plan[w].name).filter(Boolean).join(' and ').replace(/[^\p{L}\p{N} '-]/gu, ''), a = document.createElement('a');
  const title = `Retirement plan${who ? ' - ' + who : ''}.json`, data = JSON.stringify(plan, null, 1);
  if (touch) try {
    const f = new File([data], title, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); say('Done. To use it later, choose Open a file.'); return; }
  } catch (e) { if (e.name === 'AbortError') return; }
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = title; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  say('Saved to your downloads folder.');
}
async function fromFile(f) {
  let p = null; try { p = cleanPlan(JSON.parse(await f.text())); } catch { }
  if (!p) { say('That file is not a saved retirement plan, so nothing has changed.'); return; }
  swap(p, 'Plan opened. Undo brings back the one you had.');
}
function swap(p, note, to) { past.push(JSON.stringify(plan)); plan = p; if (!pair || plan.single) whose = 'both'; step = to || (blank() ? 'people' : 'whatif'); all(); save(); say(note); }
function change(fn, redraw) {
  past.push(JSON.stringify(plan)); if (past.length > 100) past.shift();
  fn(plan); save(); outputs(); if (redraw) form();
}

/* ---------- results ---------- */
function work() {
  names(); if (!pair) whose = 'both';
  calc = { paths: {}, out: {}, room: {} };
  for (const c of CASES) {
    const r = scenarioRates(plan, c);
    calc.paths[c] = project(plan, r); calc.out[c] = runsOut(calc.paths[c]);
  }
  calc.room = sustainable(plan, scenarioRates(plan, 'unlucky'));
  const starts = historyStarts(plan, HISTORY);
  calc.hist = starts.map(y => { const rows = project(plan, historyRates(plan, HISTORY, y)); return { y, rows, out: runsOut(rows) }; });
  picks = picks.filter(y => starts.includes(y));
}
function answer() {
  const empty = blank(); $('navyears').disabled = empty; for (const e of document.querySelectorAll('.results')) e.hidden = empty; $('intro').hidden = !empty;
  if (empty) {
    const spent = plan.spending.some(r => r.amount);
    $('head').textContent = 'Will your money last?';
    $('sub').textContent = spent ? 'Now add your savings or pensions to see the answer.' : 'Fill in the steps in the plan. The answer appears here once you have added some spending and some savings or income.';
    $('facts').innerHTML = ''; return;
  }
  const u = calc.paths.unlucky, end = u[u.length - 1], outs = CASES.filter(c => calc.out[c]);
  const who = r => !pair ? `at age ${r.age}` : 'when ' + [r.here.you && `${S} is ${r.age}`, r.here.partner && `${D} is ${r.partnerAge}`].filter(Boolean).join(' and ');
  $('head').textContent = !outs.length ? 'Your money lasts, even if you are unlucky'
    : outs.length === 1 ? `Your money lasts, unless you are unlucky` : outs.length === 2 ? 'Your money only lasts if you are lucky' : 'Your money runs out in all three projections';
  $('sub').textContent = calc.out.unlucky
    ? `In the unlucky projection it runs out in ${calc.out.unlucky.year}, ${who(calc.out.unlucky)}.`
    : `In the unlucky projection you still have ${near(end.total)} in ${end.year}, ${who(end)}.`;
  const w = plan.what, on = [];
  if (w.spend) on.push(`spending ${w.spend > 0 ? 'up' : 'down'} ${Math.abs(Math.round(w.spend * 100))}%`);
  if (w.returns) on.push(`returns ${w.returns > 0 ? 'up' : 'down'} ${Math.abs(w.returns * 100).toFixed(1)} points a year`);
  if (w.youTo) on.push(pair ? `${S} living to ${w.youTo}` : `living to ${w.youTo}`);
  if (pair && w.partnerTo) on.push(`${D} living to ${w.partnerTo}`);
  if (on.length) $('sub').textContent += ` This includes your what-ifs: ${on.join(', ')}.`;
  const room = Math.round((calc.room - 1) * 1000) / 10, ok = calc.hist.filter(h => !h.out).length;
  $('facts').innerHTML = [
    [calc.room >= 15 ? 'Plenty' : (room >= 0 ? '+' : '') + room + '%', room >= 0 ? 'more you could spend every year and still last if unlucky' : 'change in spending needed to last if unlucky'],
    [near(calc.paths.middle.at(-1).total), `left at the end in the middle projection, in today's money`],
    [calc.hist.length ? `${ok} of ${calc.hist.length}` : 'None', calc.hist.length ? 'historic periods since 1928 where the money lasted' : 'historic periods long enough to test this plan']
  ].map(([a, b]) => `<div><span class="big">${a}</span><span>${b}</span></div>`).join('');
}

/* ---------- charts ---------- */
const nice = m => { const p = 10 ** Math.floor(Math.log10(m || 1)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= m) * p; };
function frame(el, top, n, right) {
  const W = Math.max(el.clientWidth, 280), H = el.clientWidth < 520 ? 330 : 400, L = 48, B = 44, T = 14, iw = W - L - right, ih = H - B - T;
  const x = i => L + (n > 1 ? i / (n - 1) : 0) * iw, y = v => T + ih - v / top * ih;
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = top * k / 4; g += `<line x1="${L}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v ? short(v) : '£0'}</text>`; }
  return { W, H, L, T, ih, iw, x, y, g, right };
}
const tag = t => t.length > 6 ? t.slice(0, 5) + '…' : t;
const ageAxis = (f, rows, xs) => {
  const every = f.W < 520 ? 10 : 5; let s = '';
  rows.forEach((r, i) => { if (r.age % every === 0) s += `<text x="${xs(i)}" y="${f.H - 24}" text-anchor="middle">${r.age}</text>` + (pair ? `<text x="${xs(i)}" y="${f.H - 7}" text-anchor="middle">${r.partnerAge}</text>` : ''); });
  return s + `<text x="0" y="${f.H - 24}">${pair ? tag(S) : 'Age'}</text>` + (pair ? `<text x="0" y="${f.H - 7}">${tag(D)}</text>` : '');
};
const line = (f, rows) => rows.map((r, i) => `${i ? 'L' : 'M'}${f.x(i).toFixed(1)} ${f.y(r.total).toFixed(1)}`).join('');
function hover(el, f, n, at, html) {
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), rule = el.querySelector('.rule');
  const show = i => {
    tip.hidden = false; tip.innerHTML = html(i); const px = at(i);
    rule.setAttribute('x1', px); rule.setAttribute('x2', px); rule.style.display = '';
    tip.style.left = Math.max(0, px + 244 > f.W ? px - 242 : px + 12) + 'px';
  };
  let cur = -1;
  svg.onpointermove = svg.onpointerdown = e => {
    const px = e.clientX - svg.getBoundingClientRect().left; let b = 0;
    for (let i = 0; i < n; i++) if (Math.abs(at(i) - px) < Math.abs(at(b) - px)) b = i;
    show(cur = b);
  };
  const hide = () => { tip.hidden = true; rule.style.display = 'none'; };
  svg.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); }; svg.onblur = hide;
  svg.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); show(cur = Math.min(n - 1, Math.max(0, cur + d))); } };
}
const shell = (f, body, label) => `<svg viewBox="0 0 ${f.W} ${f.H}" style="height:${f.H}px" tabindex="0" role="img" aria-label="${esc(label)}">${body}<line class="rule" y1="${f.T}" y2="${f.T + f.ih}" stroke="var(--ink)" style="display:none"/></svg><div class="tip" hidden></div>`;
const tipHead = r => `<b>${r.year}: ${pair ? [r.here.you && `${S} ${r.age}`, r.here.partner && `${D} ${r.partnerAge}`].filter(Boolean).join(', ') : `age ${r.age}`}</b>`;
const tipLine = (c, a, b) => `<div><span>${c ? `<i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${c};margin-right:6px"></i>` : ''}${a}</span><span>${b}</span></div>`;

const pathSel = i => `<div><label for="${i}">Projection</label><select id="${i}" data-path>${CASES.map(c => `<option value="${c}" ${path === c ? 'selected' : ''}>${NAMES[c]}</option>`).join('')}</select></div>`;
const swatch = (c, t) => `<span><i class="sq" style="background:${c}"></i>${esc(t)}</span>`;
function drawPots() {
  const el = $('chart'), rows = calc.paths[path], n = rows.length;
  const series = whose === 'versus'
    ? [[S, 'var(--s1)', r => r.you], [D, 'var(--s2)', r => r.partner]]
    : ['cash', 'other', 'isa', 'pension'].map(p => [POTN[p], POTC[p], r => (whose === 'partner' ? 0 : r.pots.you[p]) + (whose === 'you' ? 0 : r.pots.partner[p])]);
  const sum = r => series.reduce((t, s) => t + s[2](r), 0);
  const f = frame(el, nice(Math.max(...rows.map(sum), 1)), n, 14), base = rows.map(() => 0);
  const areas = series.map(([, c, v]) => {
    const low = rows.map((r, i) => `${f.x(i)} ${f.y(base[i])}`).reverse(); rows.forEach((r, i) => { base[i] += v(r); });
    return `<path d="M${rows.map((r, i) => `${f.x(i)} ${f.y(base[i])}`).join('L')}L${low.join('L')}Z" fill="${c}" stroke="var(--bg)" stroke-width="1.5"/>`;
  }).join('');
  el.innerHTML = shell(f, f.g + areas + ageAxis(f, rows, f.x), 'Savings by type at each age. Use the arrow keys to read each year.');
  hover(el, f, n, f.x, i => tipHead(rows[i]) + [...series].reverse().map(([t, c, v]) => tipLine(c, esc(t), gbp(v(rows[i])))).join('') + tipLine('', '<b>Total</b>', gbp(sum(rows[i]))));
  $('key').innerHTML = series.map(([t, c]) => swatch(c, t)).join('');
  $('under').innerHTML = whose === 'both' || whose === 'versus' ? '' : `<p class="soft" style="margin-top:12px">When one person dies, their savings pass to the other.</p>`;
}
function drawChart() {
  const el = $('chart'), hist = view === 'past';
  $('ctl').innerHTML = view === 'pots' ? `<div class="row r2">${pair ? `<div><label for="whose">Show</label><select id="whose">${[['both', 'Household, by type'], ['you', S + ', by type'], ['partner', D + ', by type'], ['versus', `${S} and ${D}, totals`]].map(([k, t]) => `<option value="${k}" ${whose === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>` : ''}${pathSel('path2')}</div>` : '';
  if (view === 'pots') return drawPots();
  const shown = hist ? calc.hist.filter(h => picks.includes(h.y)).sort((a, b) => picks.indexOf(a.y) - picks.indexOf(b.y)) : [];
  const rows = calc.paths.middle, n = rows.length;
  if (!hist) {
    const f = frame(el, nice(Math.max(...CASES.flatMap(c => calc.paths[c].map(r => r.total)))), n, 66);
    const ends = CASES.map(c => ({ c, y: f.y(calc.paths[c][n - 1].total) })).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i && e.y < ends[i - 1].y + 18) e.y = ends[i - 1].y + 18; });
    const over = Math.max(0, ends[2].y - (f.T + f.ih)); ends.forEach(e => e.y -= over);
    el.innerHTML = shell(f, f.g + ageAxis(f, rows, f.x)
      + CASES.map(c => `<path d="${line(f, calc.paths[c])}" fill="none" stroke="var(--${c})" stroke-width="${c === 'unlucky' ? 3.5 : 2}" stroke-linejoin="round"/>`).join('')
      + CASES.filter(c => calc.out[c]).map(c => { const i = calc.paths[c].indexOf(calc.out[c]); return `<circle cx="${f.x(i)}" cy="${f.y(0)}" r="6" fill="var(--${c})" stroke="var(--bg)" stroke-width="2"/>`; }).join('')
      + ends.map(e => `<text class="lab" x="${f.W - f.right + 7}" y="${e.y + 4}">${NAMES[e.c]}</text>`).join(''),
      'Savings by age in the unlucky, middle and lucky projections. Use the arrow keys to read each year.');
    hover(el, f, n, f.x, i => tipHead(rows[i]) + ['lucky', 'middle', 'unlucky'].map(c => tipLine(`var(--${c})`, NAMES[c], calc.paths[c][i].unmet ? 'Run out' : gbp(calc.paths[c][i].total))).join(''));
    $('key').innerHTML = CASES.map(c => `<span><i style="background:var(--${c})"></i>${NAMES[c]}</span>`).join('') + `<span class="soft">${pair ? 'Total savings, both of you' : 'Total savings'}</span>`;
    $('under').innerHTML = '';
    return;
  }
  if (!calc.hist.length) { el.innerHTML = `<p>The records run from 1928 to ${HISTORY.at(-1)[0]}, which is too short for a plan this long.</p>`; $('key').innerHTML = $('under').innerHTML = ''; return; }
  const top = nice(rows[0].total * 3.2), f = frame(el, top, n, 14);
  el.innerHTML = shell(f, `<defs><clipPath id="cp"><rect x="${f.L}" y="${f.T}" width="${f.iw}" height="${f.ih + 2}"/></clipPath></defs>` + f.g + ageAxis(f, rows, f.x) + '<g clip-path="url(#cp)" fill="none" stroke-linejoin="round">'
    + calc.hist.map(h => `<path d="${line(f, h.rows)}" stroke="var(--grey)" stroke-width="1"/>`).join('')
    + shown.map((h, k) => `<path d="${line(f, h.rows)}" stroke="${HCOL[k]}" stroke-width="3"/>`).join('') + '</g>',
    'Savings by age if history repeated, one line for each starting year. Use the arrow keys to read each year.');
  hover(el, f, n, f.x, i => tipHead(rows[i]) + shown.map((h, k) => tipLine(HCOL[k], `From ${h.y}`, h.rows[i].unmet ? 'Run out' : gbp(h.rows[i].total))).join('') + tipLine('', 'Worst of all', gbp(Math.min(...calc.hist.map(h => h.rows[i].total)))));
  $('key').innerHTML = shown.map((h, k) => `<span><i style="background:${HCOL[k]}"></i>Starting in ${h.y}</span>`).join('') + `<span><i style="background:var(--grey)"></i>Every other start year</span><span class="soft">Lines above ${short(top)} are cut off</span>`;
  const worst = [...calc.hist].sort((a, b) => (a.out ? a.out.year - 1e6 : a.rows.at(-1).total) - (b.out ? b.out.year - 1e6 : b.rows.at(-1).total))[0];
  $('under').innerHTML = `<p style="margin-top:16px">Each start year replays the real market returns that followed it. The worst was ${worst.y}, ${worst.out ? `when the money ran out in ${worst.out.year}` : `which still left ${near(worst.rows.at(-1).total)}`}. Pick up to three to compare${calc.hist.some(h => h.out) ? '; the orange ones ran out' : ''}.</p>
   <div class="cells">${calc.hist.map(h => `<button data-y="${h.y}" class="${h.out ? 'fail' : ''}" aria-pressed="${picks.includes(h.y)}">${h.y}</button>`).join('')}</div>`;
}
const SRC = [['db', 'Final salary pensions', 'var(--middle)'], ['state', 'State Pensions', 'var(--lucky)'], ['extra', 'Other income', 'var(--grey)'], ['draw', 'Taken from savings', 'var(--unlucky)']];
function drawSpend(el, rows, n) {
  const names = plan.spending.map(s => s.name || 'Unnamed'), f = frame(el, nice(Math.max(...rows.map(r => r.spend), 1)), n, 10), bw = f.iw / n, xs = i => f.L + bw * (i + .5), w = Math.max(bw - 2, 2);
  el.innerHTML = shell(f, f.g + ageAxis(f, rows, xs) + rows.map((r, i) => { let b = 0; return r.items.map((v, k) => { if (v <= 0) return ''; const y1 = f.y(b), y2 = f.y(b + v); b += v; return `<rect x="${xs(i) - w / 2}" y="${y2}" width="${w}" height="${Math.max(y1 - y2 - 1.5, .5)}" fill="${slot(k)}"/>`; }).join(''); }).join(''), 'Yearly spending by type. Use the arrow keys to read each year.');
  hover(el, f, n, xs, i => tipHead(rows[i]) + rows[i].items.map((v, k) => v ? tipLine(slot(k), esc(names[k]), gbp(v)) : '').join('') + tipLine('', '<b>Total</b>', gbp(rows[i].spend)));
  $('inckey').innerHTML = names.map((t, k) => rows.some(r => r.items[k]) ? swatch(slot(k), t) : '').join('');
}
function drawIncome() {
  const el = $('incchart'), rows = calc.paths[path], n = rows.length;
  $('lowtabs').innerHTML = [['from', 'Where it comes from'], ['on', 'What it is spent on']].map(([k, t]) => `<button role="tab" aria-selected="${lower === k}" data-lower="${k}">${t}</button>`).join('');
  $('path').value = path;
  $('lowhead').textContent = lower === 'on' ? 'What each year\'s money is spent on' : 'Where each year\'s money comes from';
  $('lownote').textContent = lower === 'on' ? 'Your spending by type, before income tax. In today\'s money.' : 'The full bar is what you spend plus income tax. In today\'s money.';
  bigTable(rows);
  if (lower === 'on') return drawSpend(el, rows, n);
  // Income above spending goes back into savings, so bars show only what is used.
  const parts = rows.map(r => {
    const need = r.spend + r.tax, all = r.sources.db + r.sources.state + r.sources.extra, k = all > need ? need / all : 1;
    return { db: r.sources.db * k, state: r.sources.state * k, extra: r.sources.extra * k, draw: r.fromSavings, unmet: r.unmet, need };
  });
  const f = frame(el, nice(Math.max(...parts.map(p => p.need))), n, 10), bw = f.iw / n, xs = i => f.L + bw * (i + .5);
  const used = SRC.filter(([k]) => parts.some(p => p[k] > 0));
  el.innerHTML = shell(f, f.g + ageAxis(f, rows, xs) + parts.map((p, i) => {
    let b = 0; const w = Math.max(bw - 2, 2);
    const bar = (v, fill, extra = '') => { if (v <= 0) return ''; const y1 = f.y(b), y2 = f.y(b + v); b += v; return `<rect x="${xs(i) - w / 2}" y="${y2}" width="${w}" height="${Math.max(y1 - y2 - 1.5, .5)}" fill="${fill}" ${extra}/>`; };
    return used.map(([k, , c]) => bar(p[k], c)).join('') + bar(p.unmet, 'none', 'stroke="var(--unlucky)" stroke-dasharray="3 2"');
  }).join(''), 'Yearly income by source. Use the arrow keys to read each year.');
  hover(el, f, n, xs, i => tipHead(rows[i]) + used.map(([k, t, c]) => tipLine(c, t, gbp(parts[i][k]))).join('') + (parts[i].unmet ? tipLine('', 'Not covered', gbp(parts[i].unmet)) : '') + tipLine('', '<b>Spending</b>', gbp(rows[i].spend)) + tipLine('', '<b>Income tax</b>', gbp(rows[i].tax)));
  $('inckey').innerHTML = used.map(([, t, c]) => `<span><i class="sq" style="background:${c}"></i>${t}</span>`).join('') + (parts.some(p => p.unmet) ? '<span><i class="sq" style="border:1px dashed var(--unlucky)"></i>Not covered</span>' : '');
}

function bigTable(rows) {
  const cols = [['Year', r => r.year], ...(pair ? [[S, r => r.here.you ? r.age : ''], [D, r => r.here.partner ? r.partnerAge : '']] : [['Age', r => r.age]]), ['Spending', r => gbp(r.spend)], ['Income tax', r => gbp(r.tax)], ['Total needed', r => gbp(r.spend + r.tax)],
    ['Pensions and other income', r => gbp(r.sources.db + r.sources.state + r.sources.extra)], ['Taken from savings', r => gbp(r.fromSavings)], ['Not covered', r => gbp(r.unmet)],
    ...['cash', 'other', 'isa', 'pension'].map(p => [POTN[p], r => gbp(r.pots.you[p] + r.pots.partner[p])]), ...(pair ? [[`${S}'s savings`, r => gbp(r.you)], [`${D}'s savings`, r => gbp(r.partner)]] : []), ['Total savings', r => gbp(r.total)]];
  $('table').innerHTML = `<table><thead><tr>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
/* ---------- summary tables beside the inputs ---------- */
const grid = (head, body, foot) => `<table class="sum"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>${foot ? `<tfoot><tr>${foot.map(c => `<td>${esc(c)}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
const ages = s => s.from === s.to ? s.from : `${s.from}–${s.to}`;
function sums() {
  const box = $('sums'); if (!box) return;
  const two = (a, b) => pair ? [a, b] : [];
  if (step === 'savings') {
    const v = (w, p) => plan[w].pots[p].value, tot = w => POTS.reduce((t, p) => t + v(w, p), 0);
    box.innerHTML = '<h3>Totals now</h3>' + (pair ? grid(['', S, D, 'Household'], POTS.map(p => [POTN[p], gbp(v('you', p)), gbp(v('partner', p)), gbp(v('you', p) + v('partner', p))]), ['Total', gbp(tot('you')), gbp(tot('partner')), gbp(tot('you') + tot('partner'))]) : grid(['', 'Value'], POTS.map(p => [POTN[p], gbp(v('you', p))]), ['Total', gbp(tot('you'))]));
  } else if (step === 'income') {
    const seen = []; for (const s of stages(plan)) { const p = seen.at(-1); if (p && p.you === s.you && p.partner === s.partner) p.to = s.to; else seen.push({ ...s }); }
    const t = plan.assume.tax;
    box.innerHTML = '<h3>Total income a year</h3>' + grid([ageOf(), ...two(S, D), 'Before tax', 'After tax'], seen.map(s => [ages(s), ...two(gbp(s.you), gbp(s.partner)), gbp(s.you + s.partner), gbp(s.you + s.partner - incomeTax(s.you, t) - incomeTax(s.partner, t))]))
      + '<p class="soft"><small>Pensions and other regular income only, not money taken from savings.</small></p>';
  } else if (step === 'assume') {
    const r = Object.fromEntries(CASES.map(c => [c, scenarioRates(plan, c)])), pc = v => (v * 100).toFixed(2) + '%';
    const rows = people().flatMap(w => ['pension', 'isa', 'other', 'cash'].map(p => [pair ? `${PEOPLE[w]}: ${POTN[p].toLowerCase().replace('isas', 'ISAs')}` : POTN[p], ...CASES.map(c => pc(r[c](w, p, 0)))]));
    box.innerHTML = '<h3>Growth applied each year</h3>' + grid(['', ...CASES.map(c => NAMES[c])], rows)
      + `<p class="soft"><small>After taking off ${pc(plan.assume.inflation)} inflation and charges. This is what compounds on whatever is left in each pot.</small></p>`;
  } else if (step === 'spending') {
    const rows = stages(plan).map(s => [s, grossUp(plan, s)]), tax = calc.paths[path].reduce((t, r) => t + r.tax, 0), young = people().filter(w => plan[w].age < plan.assume.pensionAge).map(w => PEOPLE[w]);
    if (pair) $('o-split').textContent = `${Math.round(plan.split * 100)}% from ${S}, ${Math.round((1 - plan.split) * 100)}% from ${D}`;
    box.innerHTML = '<h3>Income needed before tax</h3>' + grid([ageOf(), 'Spending', ...two(`From ${S}`, `From ${D}`), 'Before tax'], rows.map(([s, g]) => [ages(s), gbp(s.spend), ...two(gbp(g.you), gbp(g.partner)), gbp(g.total)]))
      + `<p class="note">This is the income needed before tax if regular income is topped up from pension savings, a quarter of it tax free.${young.length ? ` Pension savings can't be drawn before the minimum age (${plan.assume.pensionAge} from 2028), so treat earlier years as a guide.` : ''}</p>
      <p class="note">The plan itself uses cash, other investments and ISAs first, so it pays less tax: ${gbp(Math.round(tax / 1000) * 1000)} over the whole plan in the ${NAMES[path].toLowerCase()} projection${pair ? ' with this split' : ''}.</p>${plan.what.spend ? `<p class="note">Includes your what-if of ${Math.abs(Math.round(plan.what.spend * 100))}% ${plan.what.spend > 0 ? 'more' : 'less'} spending.</p>` : ''}`;
  }
}

/* ---------- inputs ---------- */
const get = p => p.split('.').reduce((o, k) => o[k], plan);
const put = (o, p, v) => { const k = p.split('.'), l = k.pop(); k.reduce((a, b) => a[b], o)[l] = v; };
const show = (v, t) => t === 'pct' ? String(+(v * 100).toFixed(2)) : t === 'money' ? (v ? Math.round(v).toLocaleString('en-GB') : '') : v ?? '';
const id = p => 'f-' + p.replace(/\./g, '-');
const fld = (p, text, t = 'num', hint = '') => `<div><label for="${id(p)}">${text}</label><input id="${id(p)}" data-p="${p}" data-t="${t}" ${t === 'text' ? '' : /growth$|otherTax$|^assume\.(stocks|bonds)/.test(p) ? '' : 'inputmode="decimal"'} autocomplete="off" placeholder="${hint || (t === 'money' ? '0' : '')}" value="${esc(show(get(p), t))}"></div>`;
const sel = (p, text, opts, num) => `<div><label for="${id(p)}">${text}</label><select id="${id(p)}" data-p="${p}" data-t="${num ? 'num' : 'text'}">${opts.map(([v, t]) => `<option value="${v}" ${String(get(p)) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const list = (p, one, addText) => `${get(p).map((_, i) => `<div class="item">${one(`${p}.${i}`, i)}</div>`).join('')}<button class="add" data-add="${p}">${addText}</button>`;
const named = (p, i, base) => `<div class="row">${fld(p + '.name', 'Name', 'text')}<button data-del="${base}.${i}" aria-label="Remove ${esc(get(p).name)}">×</button></div>`;
const both = fn => people().map(w => (pair ? `<h3>${PEOPLE[w]}</h3>` : '') + fn(w)).join('');
const AFTER = [[1, 'Stays the same'], [0.75, 'Falls to three quarters'], [0.67, 'Falls to two thirds'], [0.5, 'Falls to half'], [0, 'Stops']];
const lives = w => [[0, `As entered (${plan[w].livesTo})`], ...[80, 85, 90, 95, 100, 105].filter(a => a > plan[w].age).map(a => [a, a])];
const next = () => { const k = Object.keys(STEPS), n = k[k.indexOf(step) + 1]; return (n ? `<button class="next" data-step="${n}">Next: ${STEPS[n][0]}</button>` : '') + `<button class="next phone results" data-screen="results" ${blank() ? 'hidden' : ''}>See my results</button>`; };
const outs = r => [['', 'Out of the plan'], ...['cash', 'isa', 'other'].filter(k => k !== r.pot).map(k => [k, 'Into ' + POTN[k].replace('Other', 'other').replace('Cash', 'cash')])];
const moves = w => `<h3 class="sub">${pair ? PEOPLE[w] + ': ' : 'Your '}money in and out</h3>` + plan.oneoffs.map((r, i) => {
  if (r.who !== w) return ''; const p = 'oneoffs.' + i, opens = plan.startYear + plan.assume.pensionAge - plan[w].age;
  return `<div class="item"><div class="row"><strong>${r.out ? 'Money out' : 'Money in'}</strong><button data-del="${p}" aria-label="Remove this">×</button></div><div class="row ${r.out ? 'r2' : ''}">${sel(p + '.pot', r.out ? 'Taken from' : 'Paid into', Object.entries(POTN))}${r.out ? sel(p + '.dest', 'Where it goes', outs(r)) : ''}</div><div class="row r3">${fld(p + '.year', 'First year')}${fld(p + '.until', 'Last year')}${fld(p + '.amount', '£ a year', 'money')}</div>${r.out && r.pot === 'pension' && opens > plan.startYear ? `<p class="note">Pension savings can't be drawn before age ${plan.assume.pensionAge}, so nothing is taken before ${opens}.</p>` : ''}</div>`;
}).join('') + `<div class="row r2"><button class="add" data-move="${w}.in">Add money in</button><button class="add" data-move="${w}.out">Add money out</button></div>`;
const MOVENOTE = `<p class="note">The plan already takes what you need for your Spending page, so don't enter that again here. Use “Out of the plan” for extras such as a gift, or move money into cash or an ISA. A quarter of a pension withdrawal is tax free and the rest is taxed. The yearly limits on paying into ISAs and pensions are not checked.</p>`;
const STEPS = {
  people: ['About you', () => `<div class="row r2">${sel('single', 'This plan is for', [[true, 'One person'], [false, 'A couple']])}${fld('startYear', 'First year of the plan')}</div>`
    + people().map((w, i) => `<h3>${pair ? (i ? 'Second person' : 'First person') : 'You'}</h3><div class="row r2">${fld(w + '.name', 'Name', 'text', 'Optional')}${fld(w + '.age', 'Age in the first year')}</div><div class="row r2">${fld(w + '.retire', 'Retirement age')}${fld(w + '.livesTo', 'Plan for living to')}</div>`).join('')
    + `<p class="note">Choose a cautious age to plan to: many people live into their nineties. ${pair ? 'When one of you dies, their income stops, their savings pass to the other, and any survivor\'s pension starts. This assumes you are married or civil partners. While you are both here, if one of you runs out the other\'s savings cover the rest.' : ''}</p>`],
  savings: ['Savings', () => '<div id="sums"></div>' + both(w => POTS.map(p => { const q = plan[w].pots[p]; return `<div class="item"><strong>${POTN[p]}</strong><div class="row r2">${fld(`${w}.pots.${p}.value`, 'Value now, £', 'money')}${p === 'cash' ? '' : sel(`${w}.pots.${p}.risk`, 'Risk', Object.entries(RISKN))}</div>
      ${q.add ? `<div class="row r2">${fld(`${w}.pots.${p}.add`, 'Paid in each year, £', 'money')}${fld(`${w}.pots.${p}.growth`, 'Rises by, % above inflation', 'pct')}</div>` : ''}</div>`; }).join('') + moves(w)) + MOVENOTE
    + '<p class="note">Pensions here means pots you draw from. A final salary pension or annuity goes under Income. For money you pay into a pension, count tax relief and anything your employer adds.</p>'],
  income: ['Income', () => '<div id="sums"></div><p class="note">The full new State Pension is about £13,040 a year from April 2027. For your own forecast and start date, search for “Check your State Pension” on GOV.UK.</p>' + both(w => get(w + '.income').map((r, i) => { const p = `${w}.income.${i}`; return `<div class="item">${named(p, i, w + '.income')}<div class="row r3">${fld(p + '.from', 'From age')}${fld(p + '.to', 'To age', 'num', 'For life')}${fld(p + '.amount', '£ a year before tax', 'money')}</div>${pair && r.kind === 'db' ? `<div class="row r2">${fld(p + '.survivor', `Paid on to ${w === 'you' ? D : S}, %`, 'pct')}</div>` : ''}</div>`; }).join('')
      + `<div class="row r2"><button class="add" data-inc="${w}.db">Add a final salary pension or annuity</button><button class="add" data-inc="${w}.extra">Add other income</button></div>`)
    + `<p class="note">Leave “To age” empty for income that lasts for life. Other income could be rent or part-time work. It is taxed as income, but National Insurance is not taken off.</p>`],
  spending: ['Spending', () => `<p class="soft" style="margin-top:14px">Yearly amounts in today's money${pair ? `, for the two of you together. Ages are ${S}'s, and keep counting if ${D} lives longer` : ''}. Leave “To age” empty for spending that never stops.</p>` + list('spending', (p, i) => named(p, i, 'spending') + `<div class="row r3">${fld(p + '.from', 'From age')}${fld(p + '.to', 'To age', 'num', 'No end')}${fld(p + '.amount', '£ a year', 'money')}</div>${pair ? `<div class="row">${sel(p + '.after', 'When one of you has died', [...AFTER, ...(AFTER.some(a => a[0] === get(p + '.after')) ? [] : [[get(p + '.after'), Math.round(get(p + '.after') * 100) + '%']])], 1)}</div>` : ''}`, 'Add spending')
    + `<p class="note">Before you retire, leave out anything your wages pay for. Leave out income tax too, as the planner works it out.</p>`
    + (pair ? `<div class="row"><div><label for="w-split">Withdrawals: <b id="o-split"></b></label><input type="range" id="w-split" min="0" max="100" step="5" value="${Math.round(plan.split * 100)}"></div></div>` : '') + '<div id="sums"></div>'],
  assume: ['Assumptions', () => `<p class="note">You can leave these as they are. Return figures: <b id="o-set">${esc(plan.assume.set)}</b>.</p>
    <button class="add" data-set>Put back the original returns and inflation</button>
    <div id="sums"></div>
    <h3>Shares, % a year before inflation</h3><div class="row r3">${CASES.map(c => fld('assume.stocks.' + c, NAMES[c], 'pct')).join('')}</div>
    <h3>Bonds, % a year before inflation</h3><div class="row r3">${CASES.map(c => fld('assume.bonds.' + c, NAMES[c], 'pct')).join('')}</div>
    <h3>Cash and inflation</h3><div class="row r2">${fld('assume.cash', 'Cash interest, %', 'pct')}${fld('assume.inflation', 'Inflation, %', 'pct')}</div>
    <h3>Charges, % a year</h3><div class="row r3">${['pension', 'isa', 'other'].map(p => fld('assume.fee.' + p, POTN[p].replace(' investments', ''), 'pct')).join('')}</div>
    <h3>Income tax, £</h3><div class="row r3">${fld('assume.tax.allowance', 'Allowance', 'money')}${fld('assume.tax.higher', '40% from', 'money')}${fld('assume.tax.additional', '45% from', 'money')}</div>
    <div class="row r3">${fld('assume.taxFree', 'Pension tax free, %', 'pct')}${fld('assume.otherTax', 'Tax drag on other, %', 'pct')}${fld('assume.pensionAge', 'Pots open at age')}</div>
    <p class="note">The tax bands are for England, Wales and Northern Ireland. Scotland has different bands, so a Scottish taxpayer's tax will be wrong here.</p>`],
  whatif: ['What if', () => `<p class="soft" style="margin-top:14px">Try a change without altering your figures.</p>
    <div class="row"><div><label for="w-spend">Spend <b id="o-spend"></b> every year</label><input type="range" id="w-spend" data-w="spend" min="-30" max="30" step="1" value="${Math.round(plan.what.spend * 100)}"></div></div>
    <div class="row"><div><label for="w-returns">Investments return <b id="o-returns"></b> a year</label><input type="range" id="w-returns" data-w="returns" min="-3" max="3" step="0.25" value="${plan.what.returns * 100}"></div></div>
    <div class="row ${pair ? 'r2' : ''}">${sel('what.youTo', pair ? `${S} lives to` : 'You live to', lives('you'), 1)}${pair ? sel('what.partnerTo', `${D} lives to`, lives('partner'), 1) : ''}</div>
    <button class="add" data-clear>Clear what-ifs</button>`]
};
const VIEWS = [['future', 'Projection'], ['pots', 'Savings by type'], ['past', 'Historic periods']];
function tabs() {
  $('views').innerHTML = VIEWS.map(([k, t]) => `<button role="tab" aria-selected="${view === k}" data-view="${k}">${t}</button>`).join('');
  $('steps').innerHTML = Object.entries(STEPS).map(([k, [t]]) => `<button role="tab" aria-selected="${step === k}" data-step="${k}">${t}</button>`).join('');
}
function sliderText() {
  if (!$('o-spend')) return;
  const s = Math.round(plan.what.spend * 100), r = +(plan.what.returns * 100).toFixed(2);
  $('o-spend').textContent = s ? `${Math.abs(s)}% ${s > 0 ? 'more' : 'less'}` : 'the same';
  $('o-returns').textContent = r ? `${Math.abs(r)} points ${r > 0 ? 'more' : 'less'}` : 'as assumed';
}
function form() { tabs(); names(); $('form').innerHTML = STEPS[step][1]() + next(); if (calc) sums(); sliderText(); }
function outputs() { work(); answer(); if (!blank()) { drawChart(); drawIncome(); } sums(); sliderText(); $('undo').disabled = !past.length; }
function go(to) {
  document.body.dataset.screen = to;
  for (const b of document.querySelectorAll('nav button')) b.toggleAttribute('aria-current', false), b.dataset.screen === to && b.setAttribute('aria-current', 'page');
  if (!blank()) { drawChart(); drawIncome(); }
  scrollTo(0, 0); document.body.scrollTop = 0;
}
function all() { form(); outputs(); }

const BAD = Symbol('bad');
function read(el) {
  const t = el.dataset.t, raw = el.value.trim();
  const p = el.dataset.p;
  if (p === 'single') return raw === 'true';
  if (t === 'text') return cleanText(raw);
  if (!raw && /\.to$/.test(p)) return null;
  const v = Number(raw.replace(/[£,%\s]/g, '').replace('−', '-') || 0);
  if (!Number.isFinite(v)) return BAD;
  if (/livesTo$/.test(p) && (v < get(p.replace('livesTo', 'age')) || v > 110 || v % 1)) return BAD;
  if (/survivor$/.test(p) && (v < 0 || v > 100)) return BAD;
  if (/(age|retire|from|to)$/i.test(p) && !p.startsWith('what') && (v < 0 || v > 120 || v % 1)) return BAD;
  if (/^(you|partner)\.age$/.test(p) && (v < 18 || v > 99)) return BAD;
  if (/\.(year|until)$/.test(p) && (v < 2000 || v > 2200 || v % 1)) return BAD;
  if (/\.until$/.test(p) && v < get(p.replace('until', 'year'))) return BAD;
  if (/^oneoffs.*amount$/.test(p) && v < 0) return BAD;
  if (p === 'startYear' && (v < 2000 || v > 2100 || v % 1)) return BAD;
  if (p === 'split' && (v < 0 || v > 100)) return BAD;
  if (/value$/.test(p) && v < 0) return BAD;
  return t === 'pct' ? v / 100 : v;
}
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.path !== undefined) { path = el.value; const i = el.id; drawChart(); drawIncome(); sums(); $(i).focus(); return; }
  if (el.id === 'whose') { whose = el.value; drawChart(); $('whose').focus(); return; }
  if (!el.dataset.p) return;
  const v = read(el); el.classList.toggle('bad', v === BAD); el.setAttribute('aria-invalid', v === BAD);
  if (v === BAD) { say('That value does not look right, so it has not been used.'); return; }
  if (v === get(el.dataset.p) || show(get(el.dataset.p), el.dataset.t) === el.value) return;
  const p = el.dataset.p;
  const move = /^oneoffs\.(\d+)\.(year|pot)$/.exec(p);
  change(o => {
    if (move) { const r = o.oneoffs[move[1]]; if (move[2] === 'year' && (r.until < v || r.until === r.year)) r.until = v; if (move[2] === 'pot' && r.dest === v) r.dest = ''; }
    put(o, p, v);
    const w = p.split('.')[0]; if (/\.age$/.test(p) && o[w].livesTo < v) o[w].livesTo = v;
    if (/^assume\.(stocks|bonds|cash)/.test(p)) o.assume.set = 'edited by you'; }, p === 'single' || move?.[2] === 'pot');
  if (move?.[2] === 'pot') $(id(p)).focus();
  if (move?.[2] === 'year') $(id(p.replace('year', 'until'))).value = get(p.replace('year', 'until'));
  if ($('o-set')) $('o-set').textContent = plan.assume.set;
  if (/\.age$/.test(p)) { const l = p.replace('age', 'livesTo'); $(id(l)).value = get(l); }
  if (p === 'single') $(id(p)).focus();
  if (el.tagName === 'INPUT') el.value = show(v, el.dataset.t);
});
let sliding = false;
document.addEventListener('input', e => {
  const k = e.target.dataset.w, split = e.target.id === 'w-split'; if (!k && !split) return;
  const v = e.target.value / 100, set = o => { if (split) o.split = v; else o.what[k] = v; };
  if (sliding) { set(plan); save(); outputs(); } else { sliding = true; change(set); }
});
document.addEventListener('change', e => { if (e.target.dataset.w || e.target.id === 'w-split') sliding = false; });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.screen) go(d.screen);
  else if (d.view) { view = d.view; tabs(); drawChart(); $('views').querySelector('[aria-selected=true]').focus(); }
  else if (d.lower) { lower = d.lower; drawIncome(); $('lowtabs').querySelector('[aria-selected=true]').focus(); }
  else if (d.step) { step = d.step; form(); const on = $('steps').querySelector('[aria-selected=true]'); on.focus({ preventScroll: true }); if ($('steps').getBoundingClientRect().top < 0) $('steps').scrollIntoView(); }
  else if (d.y) { const y = +d.y; picks = picks.includes(y) ? picks.filter(q => q !== y) : [...picks.slice(-2), y]; save(); drawChart(); $('under').querySelector(`[data-y="${y}"]`).focus(); }
  else if (d.del) { const k = d.del.split('.'), i = +k.pop(); change(o => k.reduce((a, c) => a[c], o).splice(i, 1), true); }
  else if (d.add) change(o => {
    const l = d.add.split('.').reduce((a, c) => a[c], o);
    l.push(d.add === 'spending' ? { name: 'New spending', from: Math.max(o.you.age, o.you.retire), to: null, amount: 0, after: 1 }
      : {});
  }, true);
  else if (d.inc) { const [w, kind] = d.inc.split('.'); change(o => o[w].income.push({ name: kind === 'db' ? 'Final salary pension' : 'Other income', kind, from: Math.max(o[w].age, kind === 'db' ? o[w].retire : 0), to: null, amount: 0, survivor: kind === 'db' && !o.single ? 0.5 : 0 }), true); }
  else if ('set' in d) change(o => { Object.assign(o.assume, structuredClone(RETURNS)); }, true);
  else if (d.move) {
    const [w, k] = d.move.split('.');
    change(o => { const end = o[w].retire > o[w].age ? o.startYear + o[w].retire - o[w].age - 1 : o.startYear; o.oneoffs.push(k === 'in' ? { who: w, pot: 'isa', year: o.startYear, until: end, amount: 0, out: false, dest: '' } : { who: w, pot: 'pension', year: o.startYear + 1, until: o.startYear + 1, amount: 0, out: true, dest: 'cash' }); }, true);
    $(`f-oneoffs-${plan.oneoffs.length - 1}-pot`).focus();
  }
  else if ('clear' in d) change(o => { o.what = { youTo: 0, partnerTo: 0, spend: 0, returns: 0 }; }, true);
  else if (b.id === 'undo' && past.length) { plan = JSON.parse(past.pop()); save(); all(); }
  else if (b.id === 'example') swap(examplePlan(), 'This is an invented couple. Undo or Start again clears it.'), go('results');
  else if (b.id === 'reset') swap(blankPlan(), 'Started again. Undo brings your plan back.', 'people'), go('plan');
  else if (b.id === 'tofile') toFile();
  else if (b.id === 'open') $('file').click();
  else if (b.id === 'print') window.print();
});

$('file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) fromFile(f); });
names(); load(); all(); go('results');
let w0 = ''; const seen = new ResizeObserver(() => { const n = $('chart').clientWidth + ' ' + $('incchart').clientWidth; if (n !== w0 && !blank()) { w0 = n; drawChart(); drawIncome(); } }); seen.observe($('chart')); seen.observe($('incchart'));
}
