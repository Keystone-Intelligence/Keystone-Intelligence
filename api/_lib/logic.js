/* Business checks logic for the lead handler (api/checks.js).
   Generated from Sam's file by the checks build. Same calculations as the
   page's checks.js, plus the lead scoring (priorityOf) and sales notes
   (signals), which must never ship in the public page. */
var Logic=(function(){
/* Keystone Intelligence Group: assessment logic (pure functions, no UI) */

const WEEKS = 46;
const FTE_HOURS = 1725;

function trimDec(s) { return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s; }
const CUR = { s: '€' };
function setCurrency(c) { CUR.s = c === 'usd' ? '$' : '€'; }
const eur = n => CUR.s + Math.round(n || 0).toLocaleString('en-IE');
function eurShort(n) {
  n = n || 0; const v = Math.abs(n);
  if (v >= 1e6) return CUR.s + trimDec((n / 1e6).toFixed(v >= 1e7 ? 1 : 2)) + 'm';
  if (v >= 1e4) return CUR.s + Math.round(n / 1e3).toLocaleString('en-IE') + 'k';
  return eur(n);
}
const num = n => Math.round(n || 0).toLocaleString('en-IE');
const one = n => (Math.round((n || 0) * 10) / 10).toLocaleString('en-IE', { maximumFractionDigits: 1 });
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const firstName = s => (s || '').trim().split(/\s+/)[0] || 'there';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

const INDUSTRIES = ['Construction', 'Accountancy and legal', 'Healthcare', 'Charities and social care', 'Retail and wholesale', 'Food production', 'Motor retail', 'Field services and trades', 'Security and staffing', 'Technology services', 'Hospitality', 'Something else'];
const STOCK = new Set(['Construction', 'Retail and wholesale', 'Food production', 'Motor retail', 'Hospitality']);
const sector = s => (!s || s === 'Something else') ? 'business' : s.toLowerCase() + ' business';

const SENIORITY = [
  { v: 'owner', label: 'Owner or founder' },
  { v: 'md', label: 'Managing director or CEO' },
  { v: 'fin', label: 'Finance director or CFO' },
  { v: 'ops', label: 'Operations director or COO' },
  { v: 'head', label: 'Head of department or manager' },
  { v: 'other', label: 'Other' },
];

const profileQ = {
  id: 'profile', type: 'profile', label: 'Business',
  title: 'First, a little about your business.',
  help: 'So every figure that follows is worked out for a business like yours.',
  insight: a => a.industry
    ? `A team of ${num(a.employees)} works roughly ${num(a.employees * FTE_HOURS)} hours a year between them. The next few questions look at where those hours and euros go.`
    : null,
};

const frustrationQ = {
  id: 'frustration', type: 'text', optional: true, label: 'Biggest frustration',
  title: 'What’s the biggest frustration in your business right now?',
  help: 'Optional. A line or two is plenty. We’ll quote it back in your results, so the recommendations stay tied to what you actually said.',
  placeholder: 'e.g. Every job gets typed in twice and month-end takes a week.',
};

function visibleQs(def, a) { return def.questions.filter(q => !q.showIf || q.showIf(a)); }

function fill(list, fillers) {
  const out = [...list];
  for (const f of fillers) { if (out.length >= 3) break; if (!out.includes(f)) out.push(f); }
  return out.slice(0, 3);
}

/* ======================= 1. COST OF DOING NOTHING ======================= */
const TASKS = [
  { v: 'rekey', short: 're-keying data', label: 'Typing the same information into more than one system', ch: 'The same information is typed in more than once', op: 'Connect your systems so each detail is entered once and reaches everywhere it’s needed' },
  { v: 'chasing', short: 'chasing information', label: 'Chasing people for information or sign-off', ch: 'Work stalls while people chase information and approvals', op: 'Automatic chasers and one-click approvals, so work moves without anyone nudging it' },
  { v: 'reports', short: 'building reports by hand', label: 'Building reports and spreadsheets by hand', ch: 'Management figures are assembled by hand', op: 'Reports that build themselves from live data, ready every Monday morning' },
  { v: 'invoicing', short: 'chasing payments', label: 'Chasing invoices and late payments', ch: 'Getting paid depends on someone remembering to chase', op: 'Scheduled, personal payment reminders that stop the moment a customer pays' },
  { v: 'errors', short: 'fixing mistakes', label: 'Fixing mistakes and redoing work', ch: 'Mistakes cost money and time to put right', op: 'Checks that catch errors before a quote, invoice or order goes out' },
  { v: 'searching', short: 'hunting for files', label: 'Hunting for documents, emails or files', ch: 'Time disappears looking for information', op: 'One place where every job’s documents, emails and notes live' },
  { v: 'scheduling', short: 'scheduling', label: 'Scheduling staff, jobs or appointments', ch: 'Schedules are rebuilt by hand whenever something changes', op: 'Scheduling that updates itself when jobs, people or customers change' },
  { v: 'none', label: 'None of these, really', exclusive: true },
];

function codnCalc(a) {
  const staff = a.adminPct > 0 ? Math.max(1, Math.round(a.employees * a.adminPct / 100)) : 0;
  const hours = staff * a.adminHours * WEEKS;
  const labour = hours * a.hourlyCost;
  const tasks = (a.tasks || []).filter(t => t !== 'none');
  const hasErr = tasks.includes('errors') && !!a.errorFreq;
  const perYear = hasErr ? ({ weekly: 48, monthly: 18, quarterly: 4, rarely: 1 })[a.errorFreq] : 0;
  const errCost = perYear * (a.errorCost || 0);
  const total = labour + errCost;
  return { staff, hours, labour, tasks, hasErr, perYear, errCost, total, fte: hours / FTE_HOURS, low: labour * 0.3 + errCost * 0.25, high: labour * 0.5 + errCost * 0.5 };
}

const CODN = {
  id: 'codn', name: 'Cost of Doing Nothing', kind: 'Calculator', pillar: 'Profitability',
  question: 'How much is inefficiency costing your business?',
  promise: 'Puts a figure on the way you work today, in hours, euro and full-time roles, over one year and three.',
  gets: ['The annual and three-year cost of repetitive work', 'What that time equals in full-time roles', 'Three specific places to start'],
  minutes: 3,
  questions: [
    profileQ,
    {
      id: 'adminPct', type: 'slider', label: 'Share of team on admin', min: 0, max: 100, step: 5, def: 40, fmt: v => `${v}%`,
      title: 'How much of your team spends a real part of the week on admin, data entry or chasing?',
      help: 'A rough share is fine.',
      sub: a => `About ${num(codnCalc(a).staff)} of your ${num(a.employees)} people`,
      insight: a => a.adminPct >= 60 ? 'When most of a team touches admin, it usually means the process lives in people’s heads rather than in the systems.' : 'Admin tends to sit with a few people. When one of them is off, it’s usually the first thing that stops.',
    },
    {
      id: 'adminHours', type: 'slider', label: 'Hours a week each', min: 1, max: 25, step: 1, def: 6, fmt: v => `${v} hrs a week`,
      title: 'For those people, how many hours a week go on tasks that repeat themselves?',
      help: 'Think re-typing, copying between spreadsheets, chasing, formatting reports.',
      insight: a => { const c = codnCalc(a); return `That’s ${num(c.hours)} hours a year across the team, or ${one(c.fte)} full-time roles doing nothing but repetitive work.`; },
    },
    {
      id: 'hourlyCost', type: 'slider', label: 'Cost per hour', min: 15, max: 120, step: 1, def: 32, fmt: v => `${CUR.s}${v} an hour`,
      title: 'What does an hour of their time cost you?',
      help: 'Include salary, employer PRSI or National Insurance, pension and overheads. If unsure, annual salary divided by 1,500 is a fair starting point.',
      insight: a => `At ${CUR.s}${a.hourlyCost} an hour, that repetitive time costs ${eur(codnCalc(a).labour)} a year. You’re paying for it whether or not anyone measures it.`,
    },
    {
      id: 'tasks', type: 'multi', label: 'Weekly repetitive tasks', options: TASKS,
      title: 'Which of these happen every week in your business?',
      help: 'Pick all that apply.',
      insight: a => { const n = (a.tasks || []).filter(t => t !== 'none').length; return n ? `${n} recurring ${n === 1 ? 'task' : 'tasks'}. Each one can usually run on its own, or wait for a single click of approval from the right person.` : null; },
    },
    {
      id: 'errorFreq', type: 'single', label: 'Costly mistakes', showIf: a => (a.tasks || []).includes('errors'),
      title: 'How often does a mistake cost you real money?',
      help: 'A wrong quote, a missed charge, a delivery to the wrong site, a job done twice.',
      options: [
        { v: 'weekly', label: 'Most weeks' },
        { v: 'monthly', label: 'Once or twice a month' },
        { v: 'quarterly', label: 'A few times a year' },
        { v: 'rarely', label: 'Rarely' },
      ],
      insight: a => a.errorFreq === 'weekly' ? 'Weekly mistakes are rarely about carelessness. They usually point to a step where information is copied by hand.' : a.errorFreq ? 'Mistakes are easy to forget once they’re fixed, which is why they rarely show up in the accounts as a cost.' : null,
    },
    {
      id: 'errorCost', type: 'slider', label: 'Cost per mistake', min: 50, max: 10000, step: 50, def: 600, fmt: v => eur(v),
      showIf: a => (a.tasks || []).includes('errors') && a.errorFreq && a.errorFreq !== 'rarely',
      title: 'Roughly what does a typical mistake cost to put right?',
      help: 'Time, materials, credit notes, discounts given to keep the customer happy.',
      insight: a => { const c = codnCalc(a); return `${num(c.perYear)} mistakes a year at ${eur(a.errorCost)} each is ${eur(c.errCost)} a year.`; },
    },
    frustrationQ,
  ],
  live(a, has) {
    const c = codnCalc(a); const rows = [];
    if (has('adminPct')) rows.push({ l: 'People affected', v: num(c.staff) });
    if (has('adminHours')) rows.push({ l: 'Hours a year', v: num(c.hours) }, { l: 'Full-time roles', v: one(c.fte) });
    if (has('hourlyCost')) rows.push({ l: 'Cost of that time', v: eur(c.labour) });
    if (has('errorFreq')) rows.push({ l: 'Cost of mistakes', v: eur(c.errCost) });
    if (has('hourlyCost')) rows.push({ l: 'Over three years', v: eur(c.total * 3), strong: true });
    return rows;
  },
  compute(a, ct) {
    const c = codnCalc(a); const fn = firstName(ct.name);
    const sel = TASKS.filter(t => c.tasks.includes(t.v));
    const challenges = fill(sel.map(t => t.ch), ['Repetitive work grows with every person you add', 'Nobody owns the cost of the way things are done today', 'Time on admin is time not spent with customers']);
    const opportunities = fill(sel.map(t => t.op), ['Map your three busiest processes before automating anything', 'Track where the hours go for one fortnight', 'Decide which tasks need a person’s sign-off and which can run on their own']);
    const focus = sel.length ? sel.slice(0, 2).map(t => t.short).join(' and ') : 'repetitive admin';
    return {
      headline: { n: c.total, fmt: eur, label: 'Estimated annual cost of repetitive work and mistakes' },
      yearly: { n: c.total, label: 'Cost of repetitive work and mistakes each year', three: 'Over three years if nothing changes' },
      stats: [
        { v: num(c.hours), l: 'hours a year on repetitive work' },
        { v: one(c.fte), l: 'full-time roles’ worth of time' },
        { v: eurShort(c.total * 3), l: 'over three years if nothing changes' },
        { v: `${eurShort(c.low)} to ${eurShort(c.high)}`, l: 'illustratively addressable each year' },
      ],
      chart: { title: 'What doing nothing adds up to', note: 'Cumulative cost at today’s rates, before pay rises or growth.', items: [1, 2, 3].map(y => ({ label: `Year ${y}`, value: c.total * y, display: eur(c.total * y) })) },
      challenges, opportunities,
      summary: `${fn}, your team spends about ${num(c.hours)} hours a year on work that repeats itself, roughly ${one(c.fte)} people’s time. At your cost of time that’s ${eur(c.labour)} a year${c.errCost ? `, plus around ${eur(c.errCost)} in mistakes` : ''}. Not all of it can or should go. If a third to a half of it could be taken out, that’s ${eurShort(c.low)} to ${eurShort(c.high)} a year of capacity back in the business. It only becomes a cash saving when that time goes into growth, service, or a hire you no longer need.`,
      assumptions: [
        `${WEEKS} working weeks a year and ${num(FTE_HOURS)} hours per full-time role.`,
        'The number of people affected is rounded from the share you gave.',
        'The addressable range assumes 30 to 50% of repetitive time and 25 to 50% of mistake costs could be reduced. This is illustrative, not a guarantee.',
        'Released time is capacity, not cash, until it is redeployed or a hire is avoided.',
      ],
      signals: {
        pain: c.total, urgency: c.tasks.length * 4 + (a.errorFreq === 'weekly' ? 4 : 0), pillar: 'Operations and profitability',
        issues: challenges,
        estimates: [{ l: 'Annual cost of repetitive work', v: eur(c.labour) }, { l: 'Annual cost of mistakes', v: eur(c.errCost) }, { l: 'Hours a year', v: num(c.hours) }, { l: 'Full-time equivalent', v: one(c.fte) }, { l: 'Illustrative addressable range', v: `${eurShort(c.low)} to ${eurShort(c.high)}` }],
        angle: `Lead with time, not technology: ${one(c.fte)} full-time roles of repetitive work in a ${num(a.employees)}-person ${sector(a.industry)}. Start the conversation on ${focus}, then offer to map that single process.`,
        opener: `Hi ${fn}, thanks for running the Cost of Doing Nothing calculator. Your answers put about ${num(c.hours)} hours a year into ${focus}, which is roughly ${one(c.fte)} people’s time. That’s usually the quickest place to start. Would 30 minutes to map that one process be useful? If it isn’t worth fixing, we’ll say so.`,
      },
    };
  },
  demo: { industry: 'Construction', employees: 45, adminPct: 35, adminHours: 7, hourlyCost: 34, tasks: ['rekey', 'chasing', 'reports', 'errors'], errorFreq: 'monthly', errorCost: 900, frustration: 'Quotes and job sheets get typed in twice, and month-end takes the guts of a week.' },
};

/* ======================= 2. HIDDEN PROFIT LEAK ======================= */
const TURNOVER = [250e3, 500e3, 750e3, 1e6, 1.5e6, 2e6, 3e6, 4e6, 5e6, 7.5e6, 10e6, 15e6, 20e6, 30e6, 40e6, 50e6];
const turnoverOf = a => TURNOVER[a.turnoverIdx ?? 6];

const LEAKS = {
  followUp: {
    label: 'Missed sales', ch: 'Quotes and enquiries go cold without a follow-up', op: 'Every quote followed up automatically at day 2, 7 and 14, until someone says yes or no', options: [
      { v: 'all', label: 'We follow up every one, quickly', f: 0, p: 0 },
      { v: 'most', label: 'Most, but some slip through', f: 0.01, p: 1 },
      { v: 'some', label: 'A fair few never get a second contact', f: 0.025, p: 3 },
      { v: 'unknown', label: 'Honestly, we don’t track it', f: 0.02, p: 2 }]
  },
  retention: {
    label: 'Lost repeat business', ch: 'Past customers aren’t being brought back on purpose', op: 'A simple rhythm of check-ins and reorder prompts for your best customers', options: [
      { v: 'system', label: 'We have a regular way of bringing them back', f: 0, p: 0 },
      { v: 'sometimes', label: 'When we think of it', f: 0.01, p: 1 },
      { v: 'wait', label: 'We wait for them to come back to us', f: 0.02, p: 3 }]
  },
  pricing: {
    label: 'Under-pricing', ch: 'Prices haven’t kept pace with costs', op: 'A pricing review by customer and product, starting with the work that earns the least', options: [
      { v: '6m', label: 'In the last six months', f: 0, p: 0 },
      { v: '1y', label: 'In the last year', f: 0.005, p: 1 },
      { v: '2y', label: 'One to two years ago', f: 0.015, p: 2 },
      { v: 'never', label: 'Can’t remember', f: 0.025, p: 3 }]
  },
  stock: {
    label: 'Stock and waste', ch: 'Stock and waste only show up after the fact', op: 'Live stock and waste figures, flagged before they become write-offs', options: [
      { v: 'tight', label: 'To the item, every week', f: 0, p: 0 },
      { v: 'rough', label: 'Roughly, from the last stock-take', f: 0.005, p: 1 },
      { v: 'loose', label: 'We find out at year end', f: 0.015, p: 2 }]
  },
  billing: {
    label: 'Unbilled work', ch: 'Finished work isn’t always billed, or is billed late', op: 'Jobs that can’t be closed until they’re invoiced', options: [
      { v: 'never', label: 'Never, it’s all billed on time', f: 0, p: 0 },
      { v: 'occasional', label: 'Now and again', f: 0.005, p: 1 },
      { v: 'regular', label: 'More often than we’d like', f: 0.015, p: 3 },
      { v: 'unknown', label: 'We wouldn’t know', f: 0.01, p: 2 }]
  },
  margin: {
    label: 'Unprofitable work', ch: 'Profit by customer, product or job isn’t clear', op: 'Margin by customer, product and job, updated as the work is done', options: [
      { v: 'yes', label: 'Yes, accurately and regularly', f: 0, p: 0 },
      { v: 'rough', label: 'Roughly, at year end', f: 0.005, p: 1 },
      { v: 'no', label: 'Not really', f: 0.01, p: 2 }]
  },
};
const LEAK_KEYS = Object.keys(LEAKS);

function plCalc(a) {
  const t = turnoverOf(a);
  const keys = LEAK_KEYS.filter(k => k !== 'stock' || STOCK.has(a.industry));
  const areas = keys.map(k => { const o = LEAKS[k].options.find(x => x.v === a[k]); return { key: k, label: LEAKS[k].label, f: o ? o.f : 0, p: o ? o.p : 0, max: Math.max(...LEAKS[k].options.map(x => x.p)), answered: !!o, value: t * (o ? o.f : 0) }; });
  const total = areas.reduce((s, x) => s + x.value, 0);
  const pts = areas.reduce((s, x) => s + x.p, 0), maxPts = areas.reduce((s, x) => s + x.max, 0);
  const score = Math.round(100 - pts / maxPts * 100);
  const ranked = [...areas].filter(x => x.value > 0).sort((x, y) => y.value - x.value);
  return { t, areas, total, low: total * 0.6, score, ranked };
}

const leakQ = (k, title, help, insight, showIf) => ({ id: k, type: 'single', label: LEAKS[k].label, title, help, options: LEAKS[k].options, insight, showIf });

const PL = {
  id: 'pl', name: 'Hidden Profit Leak', kind: 'Assessment', pillar: 'Revenue',
  question: 'Where could your business be losing money without realising?',
  promise: 'Six quick checks across sales, customers, pricing, stock, billing and margin, each turned into a figure based on your turnover.',
  gets: ['An illustrative annual figure for profit at risk', 'Your biggest leaks, ranked', 'A profit protection score out of 100'],
  minutes: 3,
  questions: [
    profileQ,
    {
      id: 'turnoverIdx', type: 'slider', label: 'Annual turnover', min: 0, max: TURNOVER.length - 1, step: 1, def: 6, fmt: i => eurShort(TURNOVER[i]) + (i === TURNOVER.length - 1 ? '+' : ''),
      title: 'Roughly what is your annual turnover?',
      help: 'A ballpark is fine. Every figure in your results is a share of this number.',
      insight: a => `Every 1% of turnover in your business is worth ${eurShort(turnoverOf(a) * 0.01)} a year. Keep that in mind for the next few questions.`,
    },
    leakQ('followUp', 'When you send a quote or get an enquiry, how often does it get followed up?', 'Think about the ones that didn’t reply to the first email.',
      a => a.followUp ? 'Every unanswered quote is a sale you’ve already paid to win: the time to price it, the site visit, the marketing that brought them in.' : null),
    leakQ('retention', 'How do you bring past customers back?', 'Your existing customers already know and trust you.',
      a => a.retention ? 'Selling again to someone who already trusts you takes a fraction of the effort of winning someone new. It’s often the least-worked revenue in a business.' : null),
    leakQ('pricing', 'When did you last properly review your prices?', 'Not a blanket increase. A look at what each customer or product actually earns.',
      a => { const t = turnoverOf(a); return `On ${eurShort(t)} turnover, a 2% price rise is worth ${eurShort(t * 0.02)} a year, nearly all of it profit, if volumes hold.`; }),
    leakQ('stock', 'How well do you know what stock you’re holding, and losing?', 'Including waste, shrinkage, damage and slow-moving lines.',
      a => a.stock ? 'Stock is cash on a shelf. When it’s only counted at year end, the loss has already happened by the time anyone sees it.' : null,
      a => STOCK.has(a.industry)),
    leakQ('billing', 'Is work ever finished but not billed, or billed late?', 'Extras, variations, call-outs, time that never made it onto an invoice.',
      a => `On ${eurShort(turnoverOf(a))} turnover, every 1% of work that goes unbilled is ${eurShort(turnoverOf(a) * 0.01)} of pure margin walking out the door.`),
    leakQ('margin', 'Do you know your profit by customer, product or job?', 'Not overall profit. Which ones make money and which ones don’t.',
      a => a.margin ? 'Plenty of businesses have customers or products that quietly lose money. Without margin by line, they’re carried by the good ones.' : null),
    frustrationQ,
  ],
  live(a, has) {
    const c = plCalc(a); const rows = [];
    if (has('turnoverIdx')) rows.push({ l: 'Turnover', v: eurShort(c.t) }, { l: 'Worth of 1%', v: eurShort(c.t * 0.01) });
    c.areas.forEach(x => { if (has(x.key) && x.answered) rows.push({ l: x.label, v: x.value ? eur(x.value) : CUR.s + '0' }); });
    if (c.areas.some(x => x.answered)) rows.push({ l: 'Profit at risk a year', v: eur(c.total), strong: true });
    return rows;
  },
  compute(a, ct) {
    const c = plCalc(a); const fn = firstName(ct.name);
    const top = c.ranked.slice(0, 3);
    const challenges = fill(top.map(x => LEAKS[x.key].ch), ['Few leaks reported. The risk is usually in what isn’t measured', 'Good habits depend on people rather than systems', 'Margin information arrives too late to act on']);
    const opportunities = fill(top.map(x => LEAKS[x.key].op), ['Put a monthly margin review on the calendar and keep it there', 'Check the last 20 jobs for anything delivered but not billed', 'Rank your customers by profit, not by turnover']);
    const big = c.ranked[0];
    const band = c.score >= 75 ? 'Well protected' : c.score >= 45 ? 'Some leaks' : 'Leaking';
    return {
      headline: { n: c.total, fmt: eur, label: 'Illustrative profit at risk each year (upper estimate)' },
      yearly: { n: c.total, label: 'Profit at risk each year (upper estimate)', three: 'Over three years (upper estimate)' },
      score: { v: c.score, label: 'Profit protection score', band },
      stats: [
        { v: `${eurShort(c.low)} to ${eurShort(c.total)}`, l: 'illustrative range each year' },
        { v: `${one(c.total / c.t * 100)}%`, l: 'of turnover' },
        { v: big ? big.label : 'None flagged', l: 'biggest single leak' },
        { v: eurShort(c.t * 0.01), l: 'what 1% of turnover is worth to you' },
      ],
      chart: { title: 'Where the money could be going', note: 'Upper estimate for each area, as a share of your turnover.', items: c.areas.map(x => ({ label: x.label, value: x.value, display: eur(x.value) })) },
      challenges, opportunities,
      summary: big
        ? `${fn}, on ${eurShort(c.t)} turnover your answers point to up to ${eur(c.total)} a year that may not be reaching the bottom line, with ${big.label.toLowerCase()} the biggest single area. None of this needs more customers. It’s money from work you’re already doing or customers you already have, which is why it’s usually the fastest profit to recover.`
        : `${fn}, your answers suggest a business with tight commercial habits. The next question is whether those habits depend on a few people remembering, or on systems that would keep working if they were away for a fortnight.`,
      assumptions: [
        'Each answer is mapped to an illustrative share of turnover (for example, up to 2.5% for unanswered quotes, up to 2.5% for prices not reviewed in years).',
        'The range shown is 60 to 100% of the combined estimate. Areas can overlap, so the figures are not additive in every business.',
        'Recovering this is not guaranteed. It depends on your market, customers and how changes are made.',
        STOCK.has(a.industry) ? 'Stock and waste is included because of your sector.' : 'Stock and waste is excluded for your sector.',
      ],
      signals: {
        pain: c.total, urgency: (100 - c.score) / 5, pillar: 'Revenue and profitability',
        issues: challenges,
        estimates: [{ l: 'Turnover', v: eurShort(c.t) }, { l: 'Profit at risk (upper)', v: eur(c.total) }, { l: 'Profit at risk (lower)', v: eur(c.low) }, { l: 'Profit protection score', v: `${c.score}/100` }, ...c.ranked.slice(0, 3).map(x => ({ l: x.label, v: eur(x.value) }))],
        angle: big ? `Open on ${big.label.toLowerCase()}: up to ${eurShort(big.value)} a year on their own figures. Frame it as recovering profit from existing work, not buying software.` : 'Low reported leakage. Probe resilience: what happens to these habits when key people are away?',
        opener: big
          ? `Hi ${fn}, thanks for doing the Hidden Profit Leak assessment. ${big.label} came out as your biggest exposure, at up to ${eurShort(big.value)} a year on your figures. That’s usually fixable without adding staff. Worth 30 minutes to look at what’s behind that number? No slides, just your figures.`
          : `Hi ${fn}, thanks for doing the Hidden Profit Leak assessment. You scored ${c.score}/100, which is strong. The usual next question is how much of that depends on two or three people. Happy to spend 30 minutes on it if useful.`,
      },
    };
  },
  demo: { industry: 'Retail and wholesale', employees: 38, turnoverIdx: 8, followUp: 'some', retention: 'sometimes', pricing: '2y', stock: 'rough', billing: 'occasional', margin: 'rough', frustration: 'We’re busy all year but the bank balance never seems to reflect it.' },
};

/* ======================= 3. GROW WITHOUT HIRING ======================= */
const BOTTLENECKS = [
  { v: 'approvals', label: 'Decisions wait on one or two people', ch: 'Routine decisions queue behind one or two people', op: 'Clear rules and approval steps, so routine decisions don’t wait for a director' },
  { v: 'systems', label: 'Information is spread across different systems', ch: 'Information lives in systems that don’t talk to each other', op: 'Join up the systems so everyone works from one version of the truth' },
  { v: 'scheduling', label: 'Scheduling or rostering eats hours', ch: 'Scheduling and rostering take hours every week', op: 'Scheduling that rebuilds itself when something changes' },
  { v: 'onboarding', label: 'New staff take months to get up to speed', ch: 'New people take too long to become productive', op: 'Processes written down and built into the tools, so new starters follow them from day one' },
  { v: 'queries', label: 'The same customer questions come in again and again', ch: 'Skilled people spend time answering the same questions', op: 'Common customer questions answered straight away, with people stepping in for the rest' },
  { v: 'reporting', label: 'Reporting is done by hand', ch: 'Reporting is a manual job every week or month', op: 'Management reporting that produces itself' },
  { v: 'none', label: 'None of these', exclusive: true },
];
const DEMAND = [
  { v: 'absorb', label: 'We’d absorb it comfortably', p: 0, u: 4 },
  { v: 'stretch', label: 'We’d manage, with overtime and late nights', p: 1, u: 10 },
  { v: 'hire', label: 'We’d need to hire', p: 2, u: 16 },
  { v: 'turnaway', label: 'We’d have to turn work away', p: 3, u: 20 },
];
const needsHires = a => a.demand === 'hire' || a.demand === 'turnaway';

function gwhCalc(a) {
  const total = a.employees * FTE_HOURS;
  const repetitive = total * a.repetitivePct / 100;
  const releasable = repetitive * 0.35;
  const capFTE = releasable / FTE_HOURS;
  const capValue = capFTE * a.costPerEmployee;
  const hires = needsHires(a) ? a.hires : 0;
  const avoidable = Math.min(hires, Math.floor(capFTE * 10) / 10);
  const hiringAvoided = avoidable * a.costPerEmployee;
  const bn = (a.bottlenecks || []).filter(x => x !== 'none');
  const d = DEMAND.find(x => x.v === a.demand);
  const penalty = (d ? d.p : 1) / 3 * 22 + clamp((a.utilisation - 60) / 40, 0, 1) * 26 + a.repetitivePct / 60 * 26 + Math.min(bn.length, 5) / 5 * 26;
  const score = Math.round(clamp(100 - penalty, 0, 100));
  return { total, repetitive, releasable, capFTE, capValue, hires, avoidable, hiringAvoided, bn, score, headroom: capFTE / a.employees * 100 };
}

const GWH = {
  id: 'gwh', name: 'Grow Without Hiring', kind: 'Assessment', pillar: 'Operations',
  question: 'Could your business grow without increasing headcount?',
  promise: 'Looks at how stretched your team is and how much of their week repeats itself, then shows how much capacity you may already have.',
  gets: ['Capacity you could release, in full-time roles', 'What a planned hire might really cost', 'A growth readiness score out of 100'],
  minutes: 3,
  questions: [
    profileQ,
    {
      id: 'demand', type: 'single', label: 'If demand rose 25%', options: DEMAND,
      title: 'If demand rose by 25% tomorrow, what would happen?',
      help: 'Be honest. Nobody’s checking.',
      insight: a => ({ absorb: 'Spare capacity is rare. The question is whether it’s planned or just a quiet patch.', stretch: 'Overtime works for a month. After that it shows up in mistakes, sick days and people leaving.', hire: 'Hiring is the default answer. It’s worth knowing how much capacity you already pay for before adding more.', turnaway: 'Turning work away is the most expensive capacity problem there is. The revenue goes to a competitor.' })[a.demand] || null,
    },
    {
      id: 'utilisation', type: 'slider', label: 'How stretched', min: 50, max: 100, step: 5, def: 85, fmt: v => `${v}% of capacity`,
      title: 'How stretched is your team right now?',
      help: '100% means nobody could take on a single extra task this week.',
      insight: a => a.utilisation >= 90 ? 'Above 90%, small disruptions like one person out sick start to cause delays everywhere.' : 'There’s some slack. The question is whether it sits where the growth would come from.',
    },
    {
      id: 'repetitivePct', type: 'slider', label: 'Repetitive share of week', min: 0, max: 60, step: 5, def: 25, fmt: v => `${v}% of the week`,
      title: 'Across the team, how much of the week goes on repetitive or manual work?',
      help: 'Copying data, chasing, formatting, scheduling, answering the same questions.',
      insight: a => `That’s ${num(gwhCalc(a).repetitive)} hours a year across ${num(a.employees)} people.`,
    },
    {
      id: 'costPerEmployee', type: 'slider', label: 'Cost per employee', min: 30000, max: 120000, step: 1000, def: 48000, fmt: v => eur(v),
      title: 'What does a typical employee cost you a year, all in?',
      help: 'Salary plus employer taxes, pension, equipment and the desk they sit at.',
      insight: a => { const c = gwhCalc(a); return `If a third of that repetitive time could be released, that’s ${one(c.capFTE)} roles’ worth of capacity, worth ${eur(c.capValue)} a year.`; },
    },
    {
      id: 'bottlenecks', type: 'multi', label: 'Bottlenecks', options: BOTTLENECKS,
      title: 'Which of these slow your team down?',
      help: 'Pick all that apply.',
      insight: a => { const n = (a.bottlenecks || []).filter(x => x !== 'none').length; return n >= 3 ? 'Several bottlenecks usually share one cause: information that has to be moved by a person.' : n ? 'Bottlenecks decide how fast you can grow, not how hard people work.' : null; },
    },
    {
      id: 'hires', type: 'slider', label: 'Planned hires', min: 0, max: 30, step: 1, def: 3, fmt: v => plural(v, 'hire'), showIf: needsHires,
      title: 'How many people are you planning to hire in the next 12 months?',
      help: 'Including roles you’re already recruiting for.',
      insight: a => a.hires ? `At ${eur(a.costPerEmployee)} each, that’s ${eur(a.hires * a.costPerEmployee)} a year in new cost, before recruitment fees and months of getting up to speed.` : 'No hires planned. Then growth has to come from the team you have.',
    },
    frustrationQ,
  ],
  live(a, has) {
    const c = gwhCalc(a); const rows = [];
    if (has('profile')) rows.push({ l: 'Team hours a year', v: num(c.total) });
    if (has('repetitivePct')) rows.push({ l: 'Repetitive hours', v: num(c.repetitive) });
    if (has('costPerEmployee')) rows.push({ l: 'Capacity you could release', v: `${one(c.capFTE)} roles` }, { l: 'Value of that time', v: eur(c.capValue), strong: !has('hires') });
    if (has('hires') && needsHires(a)) rows.push({ l: 'Planned hiring cost', v: eur(a.hires * a.costPerEmployee) }, { l: 'Hires you might avoid', v: one(c.avoidable), strong: true });
    return rows;
  },
  compute(a, ct) {
    const c = gwhCalc(a); const fn = firstName(ct.name);
    const sel = BOTTLENECKS.filter(b => c.bn.includes(b.v));
    const challenges = fill(sel.map(b => b.ch), [a.utilisation >= 90 ? 'The team is running too close to full capacity' : 'Capacity isn’t measured, so it’s hard to plan around', 'Growth plans assume more people rather than better processes', 'Knowledge sits with individuals rather than in the systems']);
    const opportunities = fill(sel.map(b => b.op), ['Measure where the team’s week actually goes before the next hire', 'Release the repetitive work first, then decide what roles you need', 'Pick one process to run with no manual steps, and prove it in four weeks']);
    const band = c.score >= 70 ? 'Room to grow' : c.score >= 45 ? 'Stretched' : 'At capacity';
    return {
      headline: { n: c.capFTE, fmt: v => `${one(v)} roles`, label: 'Capacity you could release without hiring (illustrative)' },
      yearly: { n: c.capValue, label: 'Value of the capacity you could release each year', three: 'Over three years' },
      score: { v: c.score, label: 'Growth readiness score', band },
      stats: [
        { v: eur(c.capValue), l: 'value of that capacity each year' },
        { v: num(c.releasable), l: 'hours a year you could release' },
        { v: `${one(c.headroom)}%`, l: 'growth headroom with the same team' },
        c.hires ? { v: eur(c.hiringAvoided), l: `of planned hiring cost you might avoid (${one(c.avoidable)} of ${c.hires})` } : { v: `${a.utilisation}%`, l: 'current capacity in use' },
      ],
      chart: { title: 'Where your team’s year goes', note: 'Releasable time assumes about a third of repetitive work can be removed or automated.', items: [
        { label: 'Total team hours', value: c.total, display: num(c.total) },
        { label: 'Repetitive or manual', value: c.repetitive, display: num(c.repetitive) },
        { label: 'Could be released', value: c.releasable, display: num(c.releasable) },
      ] },
      challenges, opportunities,
      summary: `${fn}, your ${num(a.employees)}-person team spends about ${num(c.repetitive)} hours a year on repetitive work. Releasing a third of it would give you ${one(c.capFTE)} roles’ worth of capacity, enough to grow by roughly ${one(c.headroom)}% with the people you already have${c.hires ? `, and it could cover ${one(c.avoidable)} of the ${plural(c.hires, 'hire')} you’re planning` : ''}. The aim isn’t fewer people. It’s getting your best people off work a system should be doing.`,
      assumptions: [
        `${num(FTE_HOURS)} working hours per full-time employee per year.`,
        'About 35% of repetitive or manual time is assumed to be releasable. This is illustrative and varies by process.',
        'Hiring cost avoided uses your all-in employee cost and excludes recruitment fees and ramp-up time, so the real figure is likely higher.',
        'Released capacity is only valuable if it goes into growth or replaces a planned hire.',
      ],
      signals: {
        pain: Math.max(c.capValue, c.hiringAvoided), urgency: (DEMAND.find(d => d.v === a.demand) || {}).u + (c.hires >= 3 ? 2 : 0), pillar: 'Operations and revenue',
        issues: challenges,
        estimates: [{ l: 'Releasable capacity', v: `${one(c.capFTE)} FTE` }, { l: 'Value of capacity', v: eur(c.capValue) }, { l: 'Planned hires', v: c.hires ? String(c.hires) : 'None stated' }, { l: 'Hiring cost possibly avoided', v: eur(c.hiringAvoided) }, { l: 'Team utilisation', v: `${a.utilisation}%` }],
        angle: c.hires ? `They’re about to hire ${plural(c.hires, 'person').replace('persons', 'people')}. Position Keystone as the check before recruitment: ${one(c.capFTE)} roles of capacity may already be on the payroll.` : `Capacity story: ${one(c.capFTE)} roles of time tied up in repetitive work. Lead with growth, not cost-cutting.`,
        opener: `Hi ${fn}, thanks for doing the Grow Without Hiring assessment. On your answers, around ${one(c.capFTE)} roles’ worth of time goes on repetitive work${c.hires ? `, and you’re planning ${plural(c.hires, 'hire')} this year` : ''}. Before you recruit, it might be worth 30 minutes to check how much of that capacity you already have.`,
      },
    };
  },
  demo: { industry: 'Field services and trades', employees: 60, demand: 'hire', utilisation: 90, repetitivePct: 30, costPerEmployee: 52000, bottlenecks: ['approvals', 'scheduling', 'systems', 'queries'], hires: 4, frustration: 'Every new job means three phone calls and a spreadsheet update before anyone’s on site.' },
};

/* ======================= 4. AI READINESS ======================= */
const SYSTEMS = [
  { v: 'accounts', label: 'Accounting software, like Xero, Sage or QuickBooks', core: true },
  { v: 'crm', label: 'A CRM or sales pipeline', core: true },
  { v: 'jobs', label: 'Job, project or practice management', core: true },
  { v: 'erp', label: 'Stock, ordering or an ERP', core: true },
  { v: 'sheets', label: 'Spreadsheets for core processes' },
  { v: 'paper', label: 'Email, paper and WhatsApp' },
];
const PRIORITIES = [
  { v: 'revenue', label: 'Revenue: winning and keeping more customers', op: 'Every enquiry answered and followed up within minutes, including after hours' },
  { v: 'profit', label: 'Profitability: better margins and fewer leaks', op: 'Margin by job, customer and product, with anomalies flagged as they happen' },
  { v: 'ops', label: 'Operations: less admin, smoother processes', op: 'One process taken off people’s desks entirely, with a person approving where it matters' },
  { v: 'decisions', label: 'Decisions: the right figures at the right time', op: 'A weekly management pack that builds itself from your live systems' },
];
const coreCount = a => (a.systems || []).filter(s => SYSTEMS.find(x => x.v === s && x.core)).length;

function aiCalc(a) {
  const core = coreCount(a);
  const integ = { connected: 15, partly: 8, none: 0 }[a.integration] ?? (core === 1 ? 6 : 0);
  const systems = Math.round(clamp(Math.min(10, core * 3.5) + integ, 0, 25));
  const process = { yes: 25, partly: 14, no: 4 }[a.process] ?? 0;
  const data = { minutes: 25, day: 17, week: 9, never: 2 }[a.dataAccess] ?? 0;
  const adoption = a.tried === 'stuck' ? 25 : a.tried === 'none' ? 16 : a.tried === 'failed' ? ({ adoption: 8, fit: 11, data: 9, cost: 12 }[a.triedIssue] ?? 10) : 0;
  const dims = [{ k: 'systems', label: 'Systems', v: systems }, { k: 'process', label: 'Process', v: process }, { k: 'data', label: 'Data', v: data }, { k: 'adoption', label: 'Adoption', v: adoption }];
  const score = systems + process + data + adoption;
  const band = score >= 70 ? 'ready' : score >= 40 ? 'nearly' : 'notyet';
  const reportCost = (a.reportHours || 0) * WEEKS * (a.seniorRate || 75);
  return { dims, score, band, reportCost, core };
}
const BAND = { ready: { label: 'Ready to build', line: 'You have the foundations to put a first system live.' }, nearly: { label: 'Nearly there', line: 'One process is ready to build now, with the groundwork done alongside it.' }, notyet: { label: 'Start by mapping it', line: 'Your first win is getting your process and figures in one place.' } };
const DIM_TEXT = {
  systems: { ch: 'Systems don’t share information, so people move it by hand', op: 'Connect the two systems you use most, so data is entered once' },
  process: { ch: 'Core processes live in people’s heads, not on paper', op: 'Map your main process on one page before building anything' },
  data: { ch: 'Reliable figures take days to pull together', op: 'Agree the five numbers that run the business and make them available daily' },
  adoption: { ch: 'Previous tools haven’t stuck with the team', op: 'Start with one process your team asked for, and train on real data from day one' },
};

const AI = {
  id: 'ai', name: 'AI Readiness Score', kind: 'Score', pillar: 'Decisions',
  question: 'Is your business ready to take advantage of AI?',
  promise: 'An honest score across systems, process, data and adoption. If the answer is “not yet”, it tells you what to fix first.',
  gets: ['A readiness score out of 100', 'Your strongest and weakest foundations', 'What to do first, whatever your score'],
  minutes: 3,
  questions: [
    profileQ,
    {
      id: 'systems', type: 'multi', label: 'Systems in use', options: SYSTEMS,
      title: 'Which of these run your business today?',
      help: 'Pick all that apply.',
      insight: a => { const n = coreCount(a); return (a.systems || []).length ? (n ? `${plural(n, 'core system')}. AI works best when it can read from and write to the systems you already use.` : 'Spreadsheets and email can carry a business a long way, but AI has little to work with until the information has a proper home.') : null; },
    },
    {
      id: 'integration', type: 'single', label: 'Systems connected', showIf: a => coreCount(a) + ((a.systems || []).includes('sheets') ? 1 : 0) >= 2,
      title: 'Do those systems share information with each other?',
      help: 'For example, does a won deal create the job and the invoice without anyone re-typing it?',
      options: [{ v: 'connected', label: 'Yes, automatically' }, { v: 'partly', label: 'Some do, some don’t' }, { v: 'none', label: 'Not really. We re-type between them' }],
      insight: a => a.integration === 'none' ? 'Re-typing between systems is the most common, and most fixable, drain we see.' : a.integration ? 'Connected systems are the foundation. AI adds most where data already flows.' : null,
    },
    {
      id: 'process', type: 'single', label: 'Process written down',
      title: 'Could you write your main process down as steps, on one page?',
      help: 'From enquiry to invoice, or whatever your core process is.',
      options: [{ v: 'yes', label: 'Yes, it’s already written down' }, { v: 'partly', label: 'Partly. It varies by person' }, { v: 'no', label: 'No, it’s in people’s heads' }],
      insight: a => a.process === 'yes' ? 'Good. A process that can be written down can be built.' : a.process ? 'Map it before you automate it. Automating a process nobody has agreed just makes the confusion faster.' : null,
    },
    {
      id: 'dataAccess', type: 'single', label: 'Getting a reliable figure',
      title: 'How long does it take to get a reliable figure, say last month’s margin by customer?',
      options: [{ v: 'minutes', label: 'Minutes' }, { v: 'day', label: 'About a day' }, { v: 'week', label: 'A week or more' }, { v: 'never', label: 'We couldn’t get it' }],
      insight: a => ({ minutes: 'That’s rare and valuable. Your data is ready to be put to work.', day: 'A day is workable, but it means figures are checked monthly rather than weekly.', week: 'By the time the figure arrives, the decision it should inform has usually been made.', never: 'Then decisions are being made on instinct. Often good instinct, but unchecked.' })[a.dataAccess] || null,
    },
    {
      id: 'priorities', type: 'multi', label: 'Priorities', options: PRIORITIES, max: 2,
      title: 'Where would better systems make the biggest difference?',
      help: 'Pick up to two.',
      insight: a => (a.priorities || []).length ? 'Starting from the commercial outcome, not the technology, is what separates a useful build from an expensive experiment.' : null,
    },
    {
      id: 'tried', type: 'single', label: 'Tried automation or AI',
      title: 'Have you tried automation or AI tools already?',
      options: [{ v: 'stuck', label: 'Yes, and the team uses it every day' }, { v: 'failed', label: 'Yes, but it didn’t stick' }, { v: 'none', label: 'Not yet' }],
      insight: a => ({ stuck: 'Then your team already knows what good looks like. That makes the next build faster.', failed: 'Most failed rollouts fail for the same few reasons, and none of them are the technology.', none: 'A clean slate is no bad thing. You avoid unpicking someone else’s half-finished tool.' })[a.tried] || null,
    },
    {
      id: 'triedIssue', type: 'single', label: 'What got in the way', showIf: a => a.tried === 'failed',
      title: 'What got in the way?',
      options: [{ v: 'adoption', label: 'The team didn’t take to it' }, { v: 'fit', label: 'It didn’t fit how we work' }, { v: 'data', label: 'Our data was too messy' }, { v: 'cost', label: 'It cost more than expected' }],
      insight: a => ({ adoption: 'Adoption is a design problem. Tools built around how your team already works get used.', fit: 'Off-the-shelf tools expect you to change your process. Bespoke builds start from yours.', data: 'Messy data is fixable, and fixing it pays off well beyond any AI project.', cost: 'Fixed scope and fixed price, agreed in writing before work starts, removes that risk.' })[a.triedIssue] || null,
    },
    {
      id: 'reportHours', type: 'slider', label: 'Leadership hours on figures', min: 0, max: 20, step: 1, def: 4, fmt: v => `${v} hrs a week`,
      title: 'How many hours a week do you and your managers spend pulling figures together?',
      help: 'Exporting, copying into spreadsheets, checking, chasing numbers from others.',
      insight: a => `That’s about ${eur(a.reportHours * WEEKS * (a.seniorRate || 75))} a year of senior time, assuming ${CUR.s}${a.seniorRate || 75} an hour, spent assembling information instead of acting on it.`,
    },
    {
      id: 'seniorRate', type: 'slider', label: 'Cost per hour', min: 15, max: 200, step: 1, def: 75, fmt: v => `${CUR.s}${v} an hour`, showIf: a => a.reportHours > 0,
      title: 'What does an hour of that senior time cost you?',
      help: 'Include salary, employer PRSI or National Insurance, pension and overheads. If unsure, annual salary divided by 1,500 is a fair starting point.',
      insight: a => `At ${CUR.s}${a.seniorRate} an hour, that’s ${eur(a.reportHours * WEEKS * a.seniorRate)} a year of senior time spent pulling figures together.`,
    },
    frustrationQ,
  ],
  live(a, has) {
    const c = aiCalc(a); const rows = [];
    const map = { systems: ['systems', 'integration'], process: ['process'], data: ['dataAccess'], adoption: ['tried', 'triedIssue'] };
    c.dims.forEach(d => { if (map[d.k].some(has)) rows.push({ l: d.label, v: `${d.v}/25` }); });
    if (has('reportHours')) rows.push({ l: 'Senior time on reporting', v: eur(c.reportCost) });
    if (rows.length) rows.push({ l: 'Readiness so far', v: `${c.score}/100`, strong: true });
    return rows;
  },
  compute(a, ct) {
    const c = aiCalc(a); const fn = firstName(ct.name);
    const weakest = [...c.dims].sort((x, y) => x.v - y.v);
    const strongest = [...c.dims].sort((x, y) => y.v - x.v)[0];
    const pr = PRIORITIES.filter(p => (a.priorities || []).includes(p.v));
    const challenges = weakest.slice(0, 3).map(d => DIM_TEXT[d.k].ch);
    const opportunities = fill([DIM_TEXT[weakest[0].k].op, ...pr.map(p => p.op)], [DIM_TEXT[weakest[1].k].op, DIM_TEXT[weakest[2].k].op]);
    const prNames = pr.map(p => p.label.split(':')[0].toLowerCase());
    const b = BAND[c.band];
    return {
      headline: { n: c.score, fmt: v => `${Math.round(v)}/100`, label: `AI readiness score: ${b.label.toLowerCase()}` },
      yearly: { n: c.reportCost, label: 'Senior time spent pulling figures together each year', three: 'Over three years' },
      score: { v: c.score, label: 'AI readiness', band: b.label },
      stats: [
        { v: b.label, l: b.line },
        { v: strongest.label, l: `strongest foundation (${strongest.v}/25)` },
        { v: weakest[0].label, l: `fix first (${weakest[0].v}/25)` },
        { v: eur(c.reportCost), l: 'senior time a year spent assembling figures' },
      ],
      chart: { title: 'Your four foundations', note: 'Each scored out of 25.', max: 25, items: c.dims.map(d => ({ label: d.label, value: d.v, display: `${d.v}/25` })) },
      challenges, opportunities,
      summary: c.band === 'notyet'
        ? `${fn}, you scored ${c.score}/100. Your quickest win is getting your main process on one page and your figures in one place. That pays off on its own, and it’s exactly what makes a first build quick and good value. It’s also where a discovery with us starts.`
        : c.band === 'nearly'
          ? `${fn}, you scored ${c.score}/100. The foundations are mostly there. ${strongest.label} is a real strength, and ${weakest[0].label.toLowerCase()} is what to tighten up. One well-chosen system${prNames.length ? `, aimed at ${prNames.join(' and ')}` : ''}, could be live in weeks while the groundwork continues alongside it.`
          : `${fn}, you scored ${c.score}/100. Your systems, processes and data are in good enough shape to build on now. The question isn’t whether AI could help, it’s which system pays back first${prNames.length ? `, and you’ve pointed to ${prNames.join(' and ')}` : ''}.`,
      assumptions: [
        'Systems, process, data and adoption are each scored out of 25 from your answers.',
        'Senior time is costed at ' + ((a.seniorRate || 75) === 75 ? 'an assumed ' + CUR.s + '75 an hour' : CUR.s + a.seniorRate + ' an hour, the figure you gave,') + ' over 46 working weeks.',
        'The score shows readiness, not the value AI would add. A low score is a starting point, not a verdict on the business.',
      ],
      signals: {
        pain: c.reportCost, urgency: { ready: 20, nearly: 15, notyet: 6 }[c.band] + (a.tried === 'failed' ? -2 : 0), pillar: prNames.length ? prNames.map(s => s[0].toUpperCase() + s.slice(1)).join(' and ') : 'Decisions',
        issues: challenges,
        estimates: [{ l: 'Readiness score', v: `${c.score}/100 (${b.label})` }, ...c.dims.map(d => ({ l: d.label, v: `${d.v}/25` })), { l: 'Senior time on reporting', v: eur(c.reportCost) }],
        angle: c.band === 'notyet' ? 'Not ready to build. Offer the honest route: a discovery session to map one process. Builds trust for a later build.' : `Ready for a scoped first build. Lead with their priority${prNames.length ? ` (${prNames.join(' and ')})` : ''} and a fixed-price first build.`,
        opener: c.band === 'notyet'
          ? `Hi ${fn}, thanks for doing the AI Readiness Score. You came out at ${c.score}/100, and honestly, the first step isn’t AI. It’s getting your main process onto one page. Happy to spend 30 minutes showing how we’d approach that, with no pitch attached.`
          : `Hi ${fn}, thanks for doing the AI Readiness Score. You came out at ${c.score}/100, which is a good place to build from${prNames.length ? `, and you picked ${prNames.join(' and ')} as the priority` : ''}. Worth 30 minutes to scope what a first build could look like?`,
      },
    };
  },
  demo: { industry: 'Accountancy and legal', employees: 22, systems: ['accounts', 'jobs', 'sheets'], integration: 'partly', process: 'partly', dataAccess: 'day', priorities: ['profit', 'decisions'], tried: 'failed', triedIssue: 'fit', reportHours: 6, frustration: 'Partners spend Monday mornings pulling figures instead of talking to clients.' },
};

const ASSESSMENTS = [CODN, PL, GWH, AI];

function defaultsFor(def) {
  const a = { employees: 25 };
  def.questions.forEach(q => { if (q.type === 'slider') a[q.id] = q.def; });
  return a;
}

function canProceed(q, a) {
  if (q.type === 'profile') return !!a.industry;
  if (q.type === 'single') return !!a[q.id];
  if (q.type === 'multi') return (a[q.id] || []).length > 0;
  return true;
}

function answerText(q, a) {
  if (q.type === 'profile') return [{ q: 'Industry', a: a.industry || 'Not given' }, { q: 'Employees', a: num(a.employees) + (a.employees >= 300 ? '+' : '') }];
  const v = a[q.id];
  let t = 'Not given';
  if (q.type === 'slider') t = q.fmt(v);
  else if (q.type === 'single') t = (q.options.find(o => o.v === v) || {}).label || 'Not given';
  else if (q.type === 'multi') t = (v || []).map(x => (q.options.find(o => o.v === x) || {}).label).filter(Boolean).join('; ') || 'Not given';
  else if (q.type === 'text') t = (v || '').trim() || 'Not answered';
  return [{ q: q.label, a: t }];
}

function priorityOf(def, a, res, ct) {
  const sen = ['owner', 'md', 'fin', 'ops'].includes(ct.seniority) ? 25 : ct.seniority === 'head' ? 15 : 8;
  let size;
  if (def.id === 'pl') { const t = turnoverOf(a); size = t >= 1e6 && t <= 50e6 ? 20 : t >= 5e5 ? 12 : 6; }
  else { const e = a.employees; size = e >= 10 && e <= 250 ? 20 : (e >= 5 && e <= 500) ? 12 : 6; }
  const p = res.signals.pain;
  const pain = p >= 250000 ? 25 : p >= 100000 ? 20 : p >= 40000 ? 14 : p >= 10000 ? 8 : 4;
  const urg = clamp(Math.round(res.signals.urgency || 0), 0, 20);
  const eng = (a.frustration || '').trim().length > 8 ? 10 : 0;
  const total = sen + size + pain + urg + eng;
  const tier = total >= 70 ? 'Hot' : total >= 45 ? 'Warm' : 'Nurture';
  const next = !ct.consent ? 'No consent to contact. Send the results only.' : tier === 'Hot' ? 'Personal call within one working day, then a discovery session.' : tier === 'Warm' ? 'Personal email with their results, then a call within a week.' : 'Send results and add to the monthly insights list.';
  return {
    total, tier, next, parts: [
      { label: 'Seniority', v: sen, max: 25, why: (SENIORITY.find(s => s.v === ct.seniority) || {}).label || 'Not given' },
      { label: 'Company fit', v: size, max: 20, why: def.id === 'pl' ? `${eurShort(turnoverOf(a))} turnover` : `${num(a.employees)} employees` },
      { label: 'Size of the problem', v: pain, max: 25, why: `${eurShort(p)} a year identified` },
      { label: 'Urgency', v: urg, max: 20, why: 'From their answers' },
      { label: 'Engagement', v: eng, max: 10, why: eng ? 'Shared a frustration' : 'Skipped the open question' },
    ]
  };
}

const Logic = { setCurrency, WEEKS, FTE_HOURS, eur, eurShort, num, one, clamp, firstName, INDUSTRIES, SENIORITY, ASSESSMENTS, visibleQs, defaultsFor, canProceed, answerText, priorityOf, codnCalc, plCalc, gwhCalc, aiCalc };
if (typeof module !== 'undefined') module.exports = Logic;


return Logic;})();
module.exports = Logic;
