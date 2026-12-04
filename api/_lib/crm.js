/* Sends each lead to Keystone's CRM. The connection details are still to come
   (Igor), so this posts JSON to a webhook URL when one is configured and does
   nothing otherwise. Until then every lead is emailed (see checks.js).

   Settings (Vercel environment variables):
     CRM_WEBHOOK_URL   https endpoint that accepts a JSON POST
     CRM_API_KEY       optional; sent as "Authorization: Bearer <key>" */
'use strict';

function configured() {
  return !!process.env.CRM_WEBHOOK_URL;
}

async function pushLead(lead) {
  if (!configured()) return { skipped: true };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.CRM_API_KEY) headers.Authorization = 'Bearer ' + process.env.CRM_API_KEY;
    const r = await fetch(process.env.CRM_WEBHOOK_URL, { method: 'POST', headers, body: JSON.stringify(lead), signal: ctrl.signal });
    if (!r.ok) throw new Error('CRM responded ' + r.status);
    return { ok: true };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { configured, pushLead };
