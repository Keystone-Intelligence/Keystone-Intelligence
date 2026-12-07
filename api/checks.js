/* Lead handler for the business checks (POST /api/checks).

   type "result"     the visitor asked for the full breakdown: email them
                     their result and send the lead to the team.
   type "next_step"  the visitor filled in the next-step form: send the
                     updated lead (name, business, role, timing).

   The result is recalculated here from the answers rather than trusted from
   the browser. The lead rating (Hot / Warm / Nurture) and sales notes are
   worked out here too, with Sam's scoring, and never reach the page.

   Until the CRM connection is set up, every lead is emailed to info@ and
   Sam with its rating in the subject line. Hot and Warm leads are marked
   high priority and go to Sam; Hot leads also copy Jamie (Igor, 7 Dec).

   Settings (Vercel environment variables): see mailer.js and crm.js. The
   recipients below have defaults, so only the mail settings are required.
     LEAD_NOTIFY_TO   comma-separated, every lead (default info@ and Sam)
     LEAD_ALERT_TO    comma-separated, Hot and Warm leads (default Sam)
     LEAD_HOT_TO      comma-separated, Hot leads only (default Jamie)
     REPLY_TO         reply address on result emails (default info@…)
     ALLOWED_ORIGINS  extra origins allowed to post, comma-separated (testing) */
'use strict';

const Logic = require('./_lib/logic.js');
const mailer = require('./_lib/mailer.js');
const crm = require('./_lib/crm.js');
const { resultEmail, leadEmail } = require('./_lib/emails.js');

const SITE = 'https://keystoneintelligencegroup.com';
const ORIGINS = ['https://keystoneintelligencegroup.com', 'https://www.keystoneintelligencegroup.com'];
const SLUGS = { codn: 'cost-of-doing-nothing', pl: 'hidden-profit-leak', gwh: 'grow-without-hiring', ai: 'ai-readiness' };
const TIMING = [
  { v: 'now', label: 'In the next three months' },
  { v: 'six', label: 'Within six months' },
  { v: 'later', label: 'Later than that' },
  { v: 'looking', label: 'I’m just looking' },
];
const DOMAIN = '@keystoneintelligencegroup.com';
const RECIPIENTS = {
  notify: () => list(process.env.LEAD_NOTIFY_TO || `info${DOMAIN}, sam${DOMAIN}`),
  alert: () => list(process.env.LEAD_ALERT_TO || `sam${DOMAIN}`),
  hot: () => list(process.env.LEAD_HOT_TO || `jamie${DOMAIN}`),
};
const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const list = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);

/* keep only answers the check actually asks, within each question's limits */
function cleanAnswers(def, raw) {
  const a = Logic.defaultsFor(def);
  const r = raw && typeof raw === 'object' ? raw : {};
  for (const q of def.questions) {
    if (q.type === 'profile') {
      if (Logic.INDUSTRIES.includes(r.industry)) a.industry = r.industry;
      const e = Math.round(Number(r.employees));
      if (Number.isFinite(e)) a.employees = Math.min(300, Math.max(2, e));
    } else if (q.type === 'slider') {
      const v = Number(r[q.id]);
      if (Number.isFinite(v)) a[q.id] = Math.min(q.max, Math.max(q.min, Math.round((v - q.min) / q.step) * q.step + q.min));
    } else if (q.type === 'single') {
      if (q.options.some(o => o.v === r[q.id])) a[q.id] = r[q.id];
    } else if (q.type === 'multi') {
      if (Array.isArray(r[q.id])) a[q.id] = [...new Set(r[q.id].filter(v => q.options.some(o => o.v === v)))];
    } else if (q.type === 'text') {
      a[q.id] = str(r[q.id], 1000);
    }
  }
  return a;
}

function routeOf(def, a, res, seniority, timing) {
  const decider = ['owner', 'md', 'fin', 'ops'].includes(seniority);
  const soon = timing === 'now' || timing === 'six';
  const fit = def.id === 'pl' ? a.turnoverIdx >= 3 : a.employees >= 10;
  const aiNotYet = def.id === 'ai' && res.score && res.score.v < 40;
  if (decider && soon && fit && !aiNotYet) return 'A';
  if (timing === 'looking' || aiNotYet || !fit) return 'C';
  return 'B';
}

function originAllowed(req) {
  const o = req.headers.origin || '';
  return ORIGINS.includes(o) || list(process.env.ALLOWED_ORIGINS).includes(o);
}

async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch (e) { return null; } }
  return null;
}

module.exports = async function handler(req, res) {
  const reply = (code, body) => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return reply(405, { ok: false, error: 'method' }); }
  if (!originAllowed(req)) return reply(403, { ok: false, error: 'origin' });

  const body = await readBody(req);
  if (!body) return reply(400, { ok: false, error: 'body' });

  /* bots fill the hidden field; say yes and do nothing */
  if (str(body.website, 200)) return reply(200, { ok: true, emailed: true });

  const type = body.type === 'next_step' ? 'next_step' : body.type === 'result' ? 'result' : null;
  const def = Logic.ASSESSMENTS.find(d => d.id === body.check);
  const email = str(body.email, 254).toLowerCase();
  if (!type || !def) return reply(400, { ok: false, error: 'check' });
  if (!EMAIL_RE.test(email)) return reply(400, { ok: false, error: 'email' });

  if (!mailer.configured() && !crm.configured()) return reply(503, { ok: false, error: 'not_configured' });

  const currency = body.currency === 'usd' ? 'usd' : 'eur';
  const ref = /^KIG-[A-Z0-9]{4}$/.test(body.ref) ? body.ref : 'KIG-' + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0');
  const utm = {};
  for (const k of UTM_KEYS) { const v = str(body.utm && body.utm[k], 100); if (v) utm[k] = v; }
  const seniority = Logic.SENIORITY.some(s => s.v === body.seniority) ? body.seniority : '';
  const timing = TIMING.some(t => t.v === body.timing) ? body.timing : '';
  const contact = {
    email,
    name: str(body.name, 100),
    company: str(body.company, 150),
    role: seniority, roleLabel: (Logic.SENIORITY.find(s => s.v === seniority) || {}).label || '',
    timing, timingLabel: (TIMING.find(t => t.v === timing) || {}).label || '',
  };

  /* everything synchronous, so the currency setting can't leak between requests */
  Logic.setCurrency(currency);
  const a = cleanAnswers(def, body.answers);
  const result = def.compute(a, { name: contact.name || 'there' });
  const pr = Logic.priorityOf(def, a, result, { seniority, consent: true });
  const route = type === 'next_step' ? routeOf(def, a, result, seniority, timing) : '';
  const answers = Logic.visibleQs(def, a).flatMap(q => Logic.answerText(q, a));
  const checkUrl = `${SITE}/checks/${SLUGS[def.id]}`;
  const when = new Date().toISOString();
  const visitorMail = type === 'result' ? resultEmail({ def, res: result, ref, checkUrl }) : null;
  const teamMail = leadEmail({ type, def, res: result, pr, route, contact, answers, utm, ref, currency, when });
  const lead = {
    source: 'business_check', type, ref, submitted_at: when,
    check: { id: def.id, name: def.name, url: checkUrl },
    contact: { email, name: contact.name, business: contact.company, role: contact.roleLabel, timing: contact.timingLabel },
    result: { currency, yearly: Logic.eur(result.yearly.n), yearly_label: result.yearly.label, three_year: Logic.eur(result.yearly.n * 3),
      headline: result.headline.fmt(result.headline.n), headline_label: result.headline.label,
      score: result.score ? result.score.v : null, band: result.score ? result.score.band : null,
      stats: result.stats.map(s => ({ label: s.l, value: s.v })) },
    rating: { tier: pr.tier, score: pr.total, next_action: pr.next, parts: pr.parts,
      angle: (result.signals || {}).angle || '', opener: (result.signals || {}).opener || '' },
    route: route || null,
    answers,
    utm,
  };
  Logic.setCurrency('eur');

  /* 1. the visitor's result */
  let emailed = false;
  if (visitorMail && mailer.configured()) {
    try {
      await mailer.sendMail({ to: email, replyTo: process.env.REPLY_TO || 'info@keystoneintelligencegroup.com', subject: visitorMail.subject, text: visitorMail.text, html: visitorMail.html });
      emailed = true;
    } catch (e) { console.error('checks: result email failed', ref, e && e.message); }
  }

  /* 2. the lead: email to the team (Hot and Warm marked urgent, Hot copies Jamie), and the CRM when connected */
  const hot = pr.tier === 'Hot' || pr.tier === 'Warm';
  const to = [...new Set([...RECIPIENTS.notify(), ...(hot ? RECIPIENTS.alert() : []), ...(pr.tier === 'Hot' ? RECIPIENTS.hot() : [])].map(x => x.toLowerCase()))];
  const jobs = [];
  if (mailer.configured() && to.length) jobs.push(mailer.sendMail({ to, replyTo: email, subject: teamMail.subject, text: teamMail.text, priority: hot ? 'high' : 'normal' }));
  if (crm.configured()) jobs.push(crm.pushLead(lead));
  const done = await Promise.allSettled(jobs);
  done.filter(d => d.status === 'rejected').forEach(d => console.error('checks: lead delivery failed', ref, d.reason && d.reason.message));
  const delivered = done.some(d => d.status === 'fulfilled');
  console.log('checks:', type, def.id, pr.tier, ref, delivered ? 'lead delivered' : 'LEAD NOT DELIVERED');

  return reply(delivered || emailed ? 200 : 502, { ok: delivered || emailed, ref, emailed });
};
