import { FieldValue } from 'firebase-admin/firestore';
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { auditEmail, esc, mailConfigured, sendMail, SMTP_PASS } from './mail';
import { activeAdmins, notifyUsers, tokenId } from './notify';
import { DATABASE_ID, db, requireAdmin } from './shared';

const emailList = (v: unknown): string[] => String(v ?? '').split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
const pct = (p: number | null | undefined) => (p === null || p === undefined ? '-' : `${p.toFixed(1)}%`);

/**
 * A submitted audit notifies every safety officer (in-app + phone) and emails the sub-area's
 * owner and manager when their addresses are set. Email problems never block the notification.
 */
export const onAuditSubmitted = onDocumentCreated({ document: 'audits/{auditId}', database: DATABASE_ID, secrets: [SMTP_PASS] }, async (event) => {
  const audit = event.data?.data();
  if (!audit) return;
  const id = event.params.auditId;

  const admins = await activeAdmins();
  await notifyUsers(
    admins.map((p) => p.uid).filter((uid) => uid !== audit.auditorUid),
    {
      kind: 'audit',
      title: `${audit.subAreaName} audit submitted`,
      body: `Safety ${pct(audit.pct)}${audit.presentation ? ` · Presentation ${pct(audit.presentation.pct)}` : ''} · ${audit.belowOneCount} finding${audit.belowOneCount === 1 ? '' : 's'} · ${audit.auditorName}`,
      link: `/admin/audits/${id}`,
    },
  );

  if (!mailConfigured()) return;
  try {
    const sub = ((await db.doc('config/main').get()).get('subAreas') as { id: string; ownerEmail?: string; managerEmail?: string }[] | undefined)?.find((s) => s.id === audit.subAreaId);
    const to = [...new Set([...emailList(sub?.managerEmail), ...emailList(sub?.ownerEmail)])];
    if (!to.length) return;
    await sendMail({ to, ...auditEmail({ ...(audit as Parameters<typeof auditEmail>[0]), id }) });
  } catch (err) {
    console.error('audit email failed', err);
  }
});

/** When the safety officer closes a corrective action, the auditor who raised it is told. */
export const onActionClosed = onDocumentUpdated({ document: 'actions/{actionId}', database: DATABASE_ID }, async (event) => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!after || before?.status !== 'open' || after.status !== 'closed') return;
  await notifyUsers([after.raisedBy], {
    kind: 'action',
    title: 'Corrective action closed',
    body: `${after.subAreaName}: ${String(after.obsText ?? '').slice(0, 120)}`,
    link: `/audit/view/${after.auditId}`,
  });
});

const callOpts = { cors: true, secrets: [SMTP_PASS] };

/** Safety officer: emails an audit to up to 10 addresses. */
export const sendAuditEmail = onCall(callOpts, async (req) => {
  requireAdmin(req);
  const to = emailList((req.data?.to as string[] | undefined)?.join(','));
  if (!to.length || to.length > 10) throw new HttpsError('invalid-argument', 'Enter between 1 and 10 valid email addresses.');
  const snap = await db.doc(`audits/${String(req.data?.auditId ?? '')}`).get();
  if (!snap.exists) throw new HttpsError('not-found', 'Audit not found.');
  const note = String(req.data?.note ?? '').trim().slice(0, 1000) || undefined;
  await sendMail({ to, ...auditEmail({ ...(snap.data() as Parameters<typeof auditEmail>[0]), id: snap.id }, note) });
  return { ok: true, sent: to.length };
});

/** Safety officer: sends a short message to check the mailbox settings. */
export const sendTestEmail = onCall(callOpts, async (req) => {
  requireAdmin(req);
  const to = emailList(req.data?.to);
  if (to.length !== 1) throw new HttpsError('invalid-argument', 'Enter one valid email address.');
  await sendMail({
    to,
    subject: 'AOP Safety Audit: test email',
    html: `<p style="font-family:Segoe UI,Arial,sans-serif;font-size:14px">${esc('Email notifications are working. Audit results will arrive from this address.')}</p>`,
    text: 'Email notifications are working. Audit results will arrive from this address.',
  });
  return { ok: true };
});

function requireSignedIn(req: CallableRequest): string {
  const roles = req.auth?.token.roles;
  if (!req.auth || !Array.isArray(roles) || roles.length === 0) throw new HttpsError('unauthenticated', 'Sign in first.');
  return req.auth.uid;
}

/** Links this phone's push token to the signed-in user. A token belongs to one user at a time. */
export const registerDevice = onCall({ cors: true }, async (req) => {
  const uid = requireSignedIn(req);
  const token = String(req.data?.token ?? '');
  if (token.length < 20 || token.length > 4096) throw new HttpsError('invalid-argument', 'Invalid device token.');
  await db.doc(`devices/${tokenId(token)}`).set({ uid, token, updatedAt: FieldValue.serverTimestamp() });
  return { ok: true };
});

export const unregisterDevice = onCall({ cors: true }, async (req) => {
  const uid = requireSignedIn(req);
  const ref = db.doc(`devices/${tokenId(String(req.data?.token ?? ''))}`);
  if ((await ref.get()).get('uid') === uid) await ref.delete();
  return { ok: true };
});
