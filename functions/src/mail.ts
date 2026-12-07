import nodemailer from 'nodemailer';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError } from 'firebase-functions/v2/https';

/**
 * Plant mailbox used to send notification emails over SMTP.
 *   SMTP_USER / SMTP_HOST / SMTP_PORT / MAIL_FROM / APP_URL: functions/.env
 *   SMTP_PASS: `firebase functions:secrets:set SMTP_PASS`
 * Defaults are for Microsoft 365 work mailboxes (smtp.office365.com). Personal @outlook.com / @hotmail.com mailboxes use SMTP_HOST=smtp-mail.outlook.com. Port 587 with STARTTLS.
 */
export const SMTP_PASS = defineSecret('SMTP_PASS');
const SMTP_HOST = defineString('SMTP_HOST', { default: 'smtp.office365.com' });
const SMTP_PORT = defineString('SMTP_PORT', { default: '587' });
export const SMTP_USER = defineString('SMTP_USER', { default: '' });
const MAIL_FROM = defineString('MAIL_FROM', { default: '' });
export const APP_URL = defineString('APP_URL', { default: 'https://safety-audit-app.web.app' });

/** MAIL_FROM may be an address or just a display name ("AOP System"). The address always defaults to the mailbox itself. */
function fromHeader(user: string): string {
  const v = MAIL_FROM.value().trim().replace(/["<>]/g, '');
  if (v.includes('@')) return `"AOP Safety Audit" <${v}>`;
  return `"${v || 'AOP Safety Audit'}" <${user}>`;
}

export const mailConfigured = (): boolean => Boolean(SMTP_USER.value() && SMTP_PASS.value());

export const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Sends one email from the plant mailbox. Throws a user-readable HttpsError when it can't. */
export async function sendMail(opts: { to: string[]; subject: string; html: string; text: string }): Promise<void> {
  if (!SMTP_USER.value()) {
    throw new HttpsError('failed-precondition', 'Email is not set up: SMTP_USER is empty. Add SMTP_USER=<mailbox address> to functions/.env and redeploy functions.');
  }
  if (!SMTP_PASS.value()) {
    throw new HttpsError('failed-precondition', 'Email is not set up: the SMTP_PASS secret is empty. Run "firebase functions:secrets:set SMTP_PASS" and redeploy functions.');
  }
  const port = Number(SMTP_PORT.value()) || 587;
  const transport = nodemailer.createTransport({
    host: SMTP_HOST.value(),
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: { user: SMTP_USER.value(), pass: SMTP_PASS.value() },
    connectionTimeout: 15_000,
    socketTimeout: 20_000,
  });
  const user = SMTP_USER.value();
  try {
    await transport.sendMail({
      from: fromHeader(user),
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      text: opts.text,
    });
  } catch (err) {
    const e = err as { code?: string; responseCode?: number; response?: string; message?: string };
    console.error('sendMail failed', e.code, e.responseCode, e.response ?? e.message);
    // The mail server's own wording (e.g. "SmtpClientAuthentication is disabled for the Tenant") is what an admin needs.
    const detail = (e.response ?? e.message ?? '').replace(/\s+/g, ' ').slice(0, 220);
    if (e.code === 'EAUTH' || e.responseCode === 535) {
      throw new HttpsError('failed-precondition', `The mailbox refused the login (signed in as ${user} at ${SMTP_HOST.value()}:${port}). Check SMTP_USER and the SMTP_PASS secret, and that SMTP sign-in is allowed for this mailbox. Server said: ${detail}`);
    }
    if (e.responseCode === 550 || e.responseCode === 553 || e.responseCode === 554) {
      throw new HttpsError('failed-precondition', `The mail server rejected the message (the sender must be the mailbox itself or an address it may send as). Server said: ${detail}`);
    }
    throw new HttpsError('unavailable', `The email could not be sent (${e.code ?? 'error'}). ${detail}`);
  } finally {
    transport.close();
  }
}

interface AuditLike {
  id: string;
  subAreaName: string;
  areaName: string;
  auditorName: string;
  date: string;
  ownerName?: string;
  managerName?: string;
  pct: number | null;
  scoredSum: number;
  applicable: number;
  belowOneCount: number;
  presentation?: { pct: number | null; scoredSum: number; applicable: number; belowOneCount: number };
  items: { no: number; text: string; score: number | null; na: boolean; remark: string }[];
}

const fmt = (p: number | null | undefined) => (p === null || p === undefined ? '-' : `${p.toFixed(1)}%`);

/** HTML and plain-text email for one audit: both scores, findings and a link. */
export function auditEmail(a: AuditLike, note?: string): { subject: string; html: string; text: string } {
  const link = `${APP_URL.value().replace(/\/$/, '')}/admin/audits/${a.id}`;
  const findings = a.items.filter((i) => !i.na && i.score !== null && i.score < 1);
  const subject = `${a.subAreaName} audit · Safety ${fmt(a.pct)}${a.presentation ? ` · Presentation ${fmt(a.presentation.pct)}` : ''}`;

  const score = (label: string, pct: number | null, detail: string) =>
    `<td style="padding:12px 16px;background:#fafafa;border-radius:8px;text-align:center"><div style="font-size:22px;font-weight:600;color:#18181b">${fmt(pct)}</div><div style="font-size:12px;color:#71717a">${esc(label)}</div><div style="font-size:11px;color:#a1a1aa">${esc(detail)}</div></td>`;

  const rows = findings
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-top:1px solid #e4e4e7;font-size:14px;color:#27272a"><strong>${i.no}.</strong> ${esc(i.text)}<br><span style="color:#71717a">Score ${i.score}${i.remark ? ` · ${esc(i.remark)}` : ''}</span></td></tr>`,
    )
    .join('');

  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;color:#18181b">
<h2 style="margin:0 0 4px;font-size:18px">${esc(a.subAreaName)} audit</h2>
<p style="margin:0 0 16px;font-size:13px;color:#71717a">${esc(a.areaName)} · ${esc(a.date)} · Auditor ${esc(a.auditorName)}${a.managerName ? ` · Manager ${esc(a.managerName)}` : ''}</p>
${note ? `<p style="margin:0 0 16px;padding:10px 12px;background:#fffbeb;border-radius:8px;font-size:14px">${esc(note)}</p>` : ''}
<table role="presentation" width="100%" cellspacing="8" style="margin:0 -8px 8px"><tr>
${score('Safety audit', a.pct, `${a.scoredSum} / ${a.applicable}`)}
${a.presentation ? score('Plant presentation', a.presentation.pct, `${a.presentation.scoredSum} / ${a.presentation.applicable}`) : ''}
</tr></table>
<h3 style="margin:16px 0 4px;font-size:14px">Findings (${findings.length})</h3>
${findings.length ? `<table role="presentation" width="100%" cellspacing="0">${rows}</table>` : '<p style="font-size:14px;color:#71717a;margin:0">No findings.</p>'}
<p style="margin:20px 0 0"><a href="${esc(link)}" style="display:inline-block;background:#b91c1c;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px">Open audit</a></p>
</div>`;

  const text = [
    `${a.subAreaName} audit (${a.areaName}, ${a.date}) by ${a.auditorName}`,
    note ? `\n${note}\n` : '',
    `Safety audit: ${fmt(a.pct)} (${a.scoredSum}/${a.applicable})`,
    a.presentation ? `Plant presentation: ${fmt(a.presentation.pct)} (${a.presentation.scoredSum}/${a.presentation.applicable})` : '',
    `\nFindings (${findings.length}):`,
    ...findings.map((i) => `${i.no}. ${i.text} - score ${i.score}${i.remark ? ` - ${i.remark}` : ''}`),
    `\n${link}`,
  ]
    .filter((l) => l !== '')
    .join('\n');

  return { subject, html, text };
}
