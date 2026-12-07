import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { collection, doc, getDocs, onSnapshot, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { appLink } from '@/lib/appUrl';
import { callableMessage, sendAuditEmail } from '@/lib/callables';
import { isValidEmail } from '@/lib/identity';
import { useAuth } from '@/contexts/AuthContext';
import { useConfig } from '@/contexts/ConfigContext';
import type { ActionDoc, AuditDoc } from '@/types';
import { AuditView } from '@/components/AuditView';
import { ActionRow } from '@/components/ActionRow';
import { Alert, Button, Card, EmptyState, Field, FullScreenSpinner, Input, Modal } from '@/components/ui';
import { ArrowLeftIcon, CheckIcon, MailIcon, ShareIcon } from '@/components/icons';

function VoidModal({ audit, onClose }: { audit: AuditDoc; onClose: () => void }) {
  const { uid } = useAuth();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (reason.trim().length < 5) return setError('Give a short reason.');
    setBusy(true);
    setError(null);
    try {
      await updateDoc(doc(db, 'audits', audit.id), { voided: true, voidReason: reason.trim(), voidedBy: uid, voidedAt: serverTimestamp() });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title="Void this audit?"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" onClick={submit} loading={busy}>Void audit</Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <Alert>{error}</Alert>}
        <p className="text-sm text-slate-600">Use this for an audit entered by mistake. It stays on record, marked void, and is left out of scores and exports. This can't be undone.</p>
        <Field label="Reason">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600" />
        </Field>
      </div>
    </Modal>
  );
}

/** Sends this audit's results by email. Starts with the sub-area's owner and manager addresses. */
function EmailModal({ audit, defaults, onClose }: { audit: AuditDoc; defaults: string; onClose: () => void }) {
  const [to, setTo] = useState(defaults);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<number | null>(null);
  const list = to.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);

  const submit = async () => {
    if (!list.length || !list.every(isValidEmail)) return setError('Enter one or more valid email addresses, separated by commas.');
    if (list.length > 10) return setError('At most 10 recipients at a time.');
    setBusy(true);
    setError(null);
    try {
      setSent((await sendAuditEmail({ auditId: audit.id, to: list, note: note.trim() || undefined })).sent);
    } catch (e) {
      setError(callableMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title="Email this audit"
      onClose={onClose}
      footer={
        sent !== null ? (
          <Button onClick={onClose}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button onClick={submit} loading={busy}>Send email</Button>
          </>
        )
      }
    >
      {sent !== null ? (
        <Alert tone="success">Sent to {sent} recipient{sent === 1 ? '' : 's'}.</Alert>
      ) : (
        <div className="space-y-3">
          {error && <Alert>{error}</Alert>}
          <Field label="To" hint="Separate several addresses with commas">
            <Input value={to} onChange={(e) => setTo(e.target.value)} type="email" multiple autoFocus placeholder="name@company.com" />
          </Field>
          <Field label="Message (optional)">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={1000} className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-600" />
          </Field>
          <p className="text-xs text-slate-500">The email has both scores, the findings and a link to the audit.</p>
        </div>
      )}
    </Modal>
  );
}

export default function AdminAuditDetail() {
  const { auditId = '' } = useParams();
  const [params] = useSearchParams();
  const [audit, setAudit] = useState<AuditDoc | null | undefined>(undefined);
  const [actions, setActions] = useState<ActionDoc[]>([]);
  const [voiding, setVoiding] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const { subAreaById } = useConfig();
  const [copied, setCopied] = useState(false);

  useEffect(
    () =>
      onSnapshot(
        doc(db, 'audits', auditId),
        (s) => setAudit(s.exists() ? (s.data() as AuditDoc) : null),
        () => setAudit(null),
      ),
    [auditId],
  );

  useEffect(() => {
    getDocs(query(collection(db, 'actions'), where('auditId', '==', auditId)))
      .then((s) => setActions(s.docs.map((d) => d.data() as ActionDoc).sort((a, b) => a.obsNo - b.obsNo)))
      .catch(() => setActions([]));
  }, [auditId]);

  if (audit === undefined) return <FullScreenSpinner />;
  if (audit === null) return <EmptyState title="Audit not found" action={<Link to="/admin/audits" className="text-sm font-medium underline">Back to audits</Link>} />;

  const share = async () => {
    const url = appLink(`/admin/audits/${audit.id}`);
    const title = `${audit.subAreaName} audit`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `${title}: ${audit.pct ?? '-'}%`, url });
        return;
      } catch {
        /* cancelled: fall back to copy */
      }
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const open = actions.filter((a) => a.status === 'open').length;

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/admin/audits" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeftIcon width={16} height={16} /> Audits
        </Link>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={share}>
            {copied ? <CheckIcon width={16} height={16} /> : <ShareIcon width={16} height={16} />}
            {copied ? 'Link copied' : 'Share'}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setEmailing(true)}>
            <MailIcon width={16} height={16} /> Email
          </Button>
          {!audit.voided && (
            <Button variant="ghost" size="sm" onClick={() => setVoiding(true)}>
              Void
            </Button>
          )}
        </div>
      </div>

      <AuditView audit={audit} initialPart={params.get('view') === 'presentation' ? 'presentation' : 'audit'} />

      {actions.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-semibold">
            Corrective actions (safety audit) · {open} open, {actions.length - open} closed
          </h2>
          <Card className="divide-y divide-slate-100">
            {actions.map((a) => (
              <ActionRow key={a.id} action={a} to={`/admin/actions/${a.id}`} closed={a.status === 'closed'} />
            ))}
          </Card>
        </section>
      )}

      <p className="text-xs text-slate-400">The share link opens for safety officers. Area owners and managers see their audits in their own link.</p>

      {emailing && (
        <EmailModal
          audit={audit}
          defaults={[subAreaById.get(audit.subAreaId)?.managerEmail, subAreaById.get(audit.subAreaId)?.ownerEmail].filter(Boolean).join(', ')}
          onClose={() => setEmailing(false)}
        />
      )}
      {voiding && <VoidModal audit={audit} onClose={() => setVoiding(false)} />}
    </div>
  );
}
