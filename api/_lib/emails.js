/* Email templates for the business checks: the visitor's result, and the lead
   notification for the Keystone team. Inline styles and simple tables, which is
   what email clients handle reliably. Brand: navy, sand, peach, brick; no em
   dashes; "Book a call". */
'use strict';

const Logic = require('./logic.js');   // eur() in the currency the handler has set

const SITE = 'https://keystoneintelligencegroup.com';
const BOOKING_URL = 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ2yqdb3J1_LOqD5bve9cEdAUF0GLc9D4q65PTZPRS6LhqPWHWSP9twoDRWz-SM-dzJF-It0tWjp';
const COMPANY = 'Keystone Intelligence Strategy and Advisory Limited, registered in Ireland, no. 815739';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const summaryOf = res => res.summary.replace(/^there, (.)/, (m, c) => c.toUpperCase());

/* ---------------------------------------------------------------- visitor */
function resultEmail({ def, res, ref, checkUrl }) {
  const head = res.headline.fmt(res.headline.n);
  const score = res.score ? `${res.score.label}: ${res.score.v}/100, ${res.score.band}` : '';
  /* the yearly and three-year figures lead (Sam); the headline follows if it's
     something else, such as Grow Without Hiring's roles */
  const y = res.yearly, y1 = Logic.eur(y.n), y3 = Logic.eur(y.n * 3);
  const showHead = res.headline.n !== y.n && !(res.score && res.headline.n === res.score.v);
  const subject = `Your ${def.name} result`;

  const text = [
    `Here is your full ${def.name} result.`, '',
    `${y.label}: ${y1}`,
    `${y.three}: ${y3}`,
    ...(showHead ? [`${res.headline.label}: ${head}`] : []),
    ...(score ? [score] : []), '',
    ...res.stats.map(s => `- ${s.l}: ${s.v}`), '',
    summaryOf(res), '',
    `${res.chart.title}`,
    ...res.chart.items.map(i => `- ${i.label}: ${i.display}`),
    res.chart.note, '',
    'What we’d look at', ...res.challenges.map((x, i) => `${i + 1}. ${x}`), '',
    'Where you could start', ...res.opportunities.map((x, i) => `${i + 1}. ${x}`), '',
    'How these figures are worked out', ...res.assumptions.map(x => `- ${x}`), '',
    `If you’d like to go through it with us, book a 30-minute call: ${BOOKING_URL}`,
    `Or just reply to this email.`, '',
    `Your reference: ${ref}`, '',
    '--',
    'Keystone Intelligence Group',
    `You asked for this result on ${checkUrl}. We’ll follow up once about it, and we won’t add you to a mailing list.`,
    `How we use your details: ${SITE}/privacy#business-checks`,
    COMPANY,
  ].join('\n');

  const li = arr => arr.map(x => `<li style="margin:0 0 8px">${esc(x)}</li>`).join('');
  const h = t => `<h2 style="font-family:Georgia,'Times New Roman',serif;font-weight:normal;font-size:22px;line-height:1.25;color:#0F1E2E;margin:28px 0 10px">${esc(t)}</h2>`;
  const html = `<!doctype html><html lang="en-IE"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#F4EFE7">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4EFE7"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#0F1E2E;font-size:16px;line-height:1.6">
<tr><td style="background:#0F1E2E;padding:22px 28px">
  <div style="font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#F4EFE7">Keystone</div>
  <div style="font-size:10px;letter-spacing:2px;color:#F2A07B;font-weight:bold">INTELLIGENCE GROUP</div>
</td></tr>
<tr><td style="padding:28px">
  <p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;font-weight:bold;color:#A6532F">YOUR ${esc(def.name.toUpperCase())} RESULT</p>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 0"><tr>
    <td valign="bottom" style="padding:0 12px 0 0;width:50%"><div style="font-family:Georgia,'Times New Roman',serif;font-size:38px;line-height:1.1;color:#0F1E2E">${esc(y1)}</div><p style="margin:6px 0 0;color:#3B4A59;font-size:14px">${esc(y.label)}</p></td>
    <td valign="bottom" style="padding:0 0 0 12px;width:50%"><div style="font-family:Georgia,'Times New Roman',serif;font-size:38px;line-height:1.1;color:#A6532F">${esc(y3)}</div><p style="margin:6px 0 0;color:#3B4A59;font-size:14px">${esc(y.three)}</p></td>
  </tr></table>
  ${showHead ? `<p style="margin:18px 0 0;font-size:18px"><b>${esc(head)}</b> <span style="color:#3B4A59">${esc(res.headline.label)}</span></p>` : ''}
  ${score ? `<p style="margin:10px 0 0;font-weight:bold;color:#A6532F">${esc(score)}</p>` : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0;border-top:1px solid #D8CFBF">
    ${res.stats.map(s => `<tr><td style="padding:10px 0;border-bottom:1px solid #D8CFBF;color:#3B4A59;font-size:14px">${esc(s.l)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #D8CFBF;font-weight:bold;white-space:nowrap">${esc(s.v)}</td></tr>`).join('')}
  </table>
  <p style="margin:22px 0 0">${esc(summaryOf(res))}</p>
  ${h(res.chart.title)}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    ${res.chart.items.map(i => `<tr><td style="padding:6px 0;font-size:14px">${esc(i.label)}</td><td align="right" style="padding:6px 0;font-size:14px;font-weight:bold">${esc(i.display)}</td></tr>`).join('')}
  </table>
  <p style="margin:6px 0 0;font-size:13px;color:#3B4A59">${esc(res.chart.note)}</p>
  ${h('What we’d look at')}<ol style="margin:0;padding-left:20px">${li(res.challenges)}</ol>
  ${h('Where you could start')}<ol style="margin:0;padding-left:20px">${li(res.opportunities)}</ol>
  ${h('How these figures are worked out')}<ul style="margin:0;padding-left:20px;color:#3B4A59;font-size:14px">${li(res.assumptions)}</ul>
  <table role="presentation" cellpadding="0" cellspacing="0" style="margin:30px 0 0"><tr><td style="background:#0F1E2E;border-radius:999px">
    <a href="${BOOKING_URL}" style="display:inline-block;padding:14px 28px;color:#F4EFE7;text-decoration:none;font-weight:bold">Book a call</a>
  </td></tr></table>
  <p style="margin:12px 0 0;font-size:14px;color:#3B4A59">Thirty minutes, on Dublin or Atlanta time. Or just reply to this email.</p>
  <p style="margin:22px 0 0;font-size:13px;color:#3B4A59">Your reference: ${esc(ref)}</p>
</td></tr>
<tr><td style="padding:18px 28px;background:#F4EFE7;font-size:12px;line-height:1.5;color:#3B4A59">
  You asked for this result on <a href="${esc(checkUrl)}" style="color:#A6532F">keystoneintelligencegroup.com</a>. We’ll follow up once about it, and we won’t add you to a mailing list. <a href="${SITE}/privacy#business-checks" style="color:#A6532F">How we use your details</a>.<br>${esc(COMPANY)}
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, text, html };
}

/* ---------------------------------------------------------------- team */
function leadEmail({ type, def, res, pr, route, contact, answers, utm, ref, currency, when }) {
  const who = contact.name || contact.email;
  const subject = `[${pr.tier}] ${type === 'next_step' ? 'Next step' : 'New result'}: ${def.name}, ${who}${contact.company ? ` (${contact.company})` : ''} · ${ref}`;
  const sig = res.signals || {};
  const lines = [
    `${pr.tier} lead, score ${pr.total}/100. ${pr.next}`,
    type === 'next_step' ? `They filled in the next-step form (route ${route}).` : 'They asked for the full result. No next-step form yet, so role and timing are not known and the score will rise if they send it.',
    '',
    'CONTACT',
    `Email: ${contact.email}`,
    `Name: ${contact.name || '-'}`,
    `Business: ${contact.company || '-'}`,
    `Role: ${contact.roleLabel || '-'}`,
    `Timing: ${contact.timingLabel || '-'}`,
    '',
    'CHECK',
    `${def.name}, in ${currency === 'usd' ? 'US dollars' : 'euro'}`,
    `${res.yearly.label}: ${Logic.eur(res.yearly.n)} (three years: ${Logic.eur(res.yearly.n * 3)})`,
    `${res.headline.label}: ${res.headline.fmt(res.headline.n)}`,
    ...(res.score ? [`${res.score.label}: ${res.score.v}/100, ${res.score.band}`] : []),
    ...res.stats.map(s => `- ${s.l}: ${s.v}`),
    '',
    'SALES NOTES',
    ...(sig.angle ? [`Angle: ${sig.angle}`] : []),
    ...(sig.opener ? [`Suggested opener: ${sig.opener}`] : []),
    ...(sig.issues && sig.issues.length ? ['Issues:', ...sig.issues.map(x => `- ${x}`)] : []),
    '',
    'SCORE BREAKDOWN',
    ...pr.parts.map(p => `- ${p.label}: ${p.v}/${p.max} (${p.why})`),
    '',
    'ANSWERS',
    ...answers.map(x => `- ${x.q}: ${x.a}`),
    '',
    'SOURCE',
    ...(Object.keys(utm).length ? Object.entries(utm).map(([k, v]) => `${k}: ${v}`) : ['No UTM values (direct or untagged link)']),
    '',
    `Reference: ${ref}`,
    `Received: ${when}`,
  ];
  return { subject, text: lines.join('\n') };
}

module.exports = { resultEmail, leadEmail, BOOKING_URL };
