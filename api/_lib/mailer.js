/* Sends email through Keystone's Google Workspace over SMTP, so results and
   lead alerts come from an address on keystoneintelligencegroup.com (and
   Google Workspace is already listed in the privacy policy, section 4).

   Settings (Vercel environment variables, never in the code):
     SMTP_USER   the Workspace mailbox that sends, e.g. checks@keystoneintelligencegroup.com
     SMTP_PASS   an app password for that mailbox
     MAIL_FROM   optional display From, e.g. "Keystone Intelligence Group <checks@…>"
                 (must be the mailbox above or one of its "send mail as" aliases)
     SMTP_HOST / SMTP_PORT   optional, default smtp.gmail.com:465
     MAIL_DRY_RUN=1          testing only: build the emails but don't send them */
'use strict';

let transporter = null;

function configured() {
  return process.env.MAIL_DRY_RUN === '1' || !!(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function from() {
  return process.env.MAIL_FROM || `Keystone Intelligence Group <${process.env.SMTP_USER}>`;
}

async function sendMail(msg) {
  const full = Object.assign({ from: from() }, msg);
  if (process.env.MAIL_DRY_RUN === '1') {
    (globalThis.__sentMail = globalThis.__sentMail || []).push(full);
    return { dryRun: true };
  }
  if (!transporter) {
    const nodemailer = require('nodemailer');
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter.sendMail(full);
}

module.exports = { configured, sendMail };
