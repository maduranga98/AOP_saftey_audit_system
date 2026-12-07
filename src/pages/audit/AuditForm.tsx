import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useConfig } from '@/contexts/ConfigContext';
import { addPhotos, discardDraft, getDraft, removePhoto, saveDraft } from '@/lib/drafts';
import { buildSubmission, computeTotals, enqueueAudit, itemProblem, presentationOf, remarkRequired } from '@/lib/audit';
import { requestSync } from '@/lib/sync';
import { BAND_CLASS, bandOf, formatPct } from '@/lib/score';
import { MAX_PHOTOS_PER_ITEM, PART_LABEL, type AuditDraft, type AuditItem, type AuditPart, type ScoreValue } from '@/types';
import { ScoreButtons } from '@/components/ScoreButtons';
import { PhotoStrip } from '@/components/Photos';
import { SubAreaHeader } from '@/components/SubAreaHeader';
import { AuditPeople } from '@/components/AuditPeople';
import { Alert, Button, EmptyState, FullScreenSpinner, Modal, cx } from '@/components/ui';
import { AlertIcon, ArrowLeftIcon, CheckIcon, TrashIcon } from '@/components/icons';

const SAVE_DELAY_MS = 300;
/** Plant presentation first: it can be done before or after the safety audit, but both are needed to submit. */
const PARTS: AuditPart[] = ['presentation', 'audit'];

const listOf = (d: AuditDraft, part: AuditPart): AuditItem[] => (part === 'audit' ? d.items : presentationOf(d));
const isAnswered = (i: AuditItem) => i.na || i.score !== null;

interface CardProps {
  item: AuditItem;
  showErrors: boolean;
  photoBusy: boolean;
  onScore: (obsId: string, score: ScoreValue | null, na: boolean) => void;
  onRemark: (obsId: string, remark: string) => void;
  onAddPhotos: (obsId: string, files: File[]) => void;
  onRemovePhoto: (obsId: string, path: string) => void;
}

const ObservationCard = memo(function ObservationCard({ item, showErrors, photoBusy, onScore, onRemark, onAddPhotos, onRemovePhoto }: CardProps) {
  const problem = itemProblem(item);
  const flagged = showErrors && problem !== null;
  const needsRemark = remarkRequired(item);

  return (
    <section
      id={`obs-${item.obsId}`}
      className={cx('scroll-mt-[calc(var(--header-h)+1rem)] space-y-3 rounded-xl bg-white p-4 shadow-sm ring-1', flagged ? 'ring-2 ring-red-400' : 'ring-slate-200')}
    >
      <div className="flex gap-3">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">{item.no}</span>
        <p className="text-[15px] leading-snug text-slate-900">{item.text}</p>
      </div>

      <ScoreButtons score={item.score} na={item.na} onChange={(s, na) => onScore(item.obsId, s, na)} />

      <div>
        <textarea
          value={item.remark}
          onChange={(e) => onRemark(item.obsId, e.target.value)}
          rows={needsRemark || item.remark ? 2 : 1}
          placeholder={needsRemark ? (item.na ? 'Why is this not applicable? (required)' : 'What did you find? (required)') : 'Remark (optional)'}
          className={cx(
            'block w-full resize-none rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-inset placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-600',
            flagged && problem === 'remark' ? 'bg-red-50 ring-red-300' : 'bg-slate-50 ring-slate-200',
          )}
        />
        {flagged && (
          <p className="mt-1 text-xs font-medium text-red-600">{problem === 'score' ? 'Pick a score or NA.' : 'Write a remark for this score.'}</p>
        )}
      </div>

      <PhotoStrip
        paths={item.photos}
        max={MAX_PHOTOS_PER_ITEM}
        busy={photoBusy}
        onAdd={(files) => onAddPhotos(item.obsId, files)}
        onRemove={(p) => onRemovePhoto(item.obsId, p)}
      />
    </section>
  );
});

export default function AuditForm() {
  const { draftId = '' } = useParams();
  const navigate = useNavigate();
  const { uid, name, empNo } = useAuth();
  const { config, subAreaById } = useConfig();

  const [draft, setDraft] = useState<AuditDraft | null | undefined>(undefined);
  const [tab, setTab] = useState<AuditPart>('presentation');
  const [showErrors, setShowErrors] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [busyObs, setBusyObs] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveTimer = useRef<number>();
  const latest = useRef<AuditDraft | null>(null);

  useEffect(() => {
    getDraft(draftId).then((d) => {
      latest.current = d ?? null;
      setDraft(d ?? null);
      // Open on the part that still needs work, so a finished presentation check goes straight to the audit.
      if (d && presentationOf(d).every((i) => itemProblem(i) === null)) setTab('audit');
    });
  }, [draftId]);

  // Save on every change (debounced), and immediately when the page is hidden or closed.
  const flush = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    if (latest.current) void saveDraft(latest.current);
  }, []);
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', flush);
    };
  }, [flush]);

  const update = useCallback((part: AuditPart, obsId: string, patch: (i: AuditItem) => Partial<AuditItem>) => {
    setDraft((d) => {
      if (!d) return d;
      const apply = (list: AuditItem[]) => list.map((i) => (i.obsId === obsId ? { ...i, ...patch(i) } : i));
      const next = part === 'audit' ? { ...d, items: apply(d.items) } : { ...d, presentation: apply(presentationOf(d)) };
      latest.current = next;
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => void saveDraft(next), SAVE_DELAY_MS);
      return next;
    });
  }, []);

  const onPeople = useCallback((patch: Pick<AuditDraft, 'ownerNames' | 'managerName'>) => {
    setDraft((d) => {
      if (!d) return d;
      const next = { ...d, ...patch };
      latest.current = next;
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => void saveDraft(next), SAVE_DELAY_MS);
      return next;
    });
  }, []);

  // Stable per-part handlers so memoised cards only re-render when their own item changes.
  const makeHandlers = useCallback(
    (part: AuditPart) => ({
      onScore: (obsId: string, score: ScoreValue | null, na: boolean) => update(part, obsId, () => ({ score, na })),
      onRemark: (obsId: string, remark: string) => update(part, obsId, () => ({ remark })),
      onRemovePhoto: (obsId: string, path: string) => {
        update(part, obsId, (i) => ({ photos: i.photos.filter((p) => p !== path) }));
        void removePhoto(path);
      },
      onAddPhotos: async (obsId: string, files: File[]) => {
        const item = latest.current && listOf(latest.current, part).find((i) => i.obsId === obsId);
        if (!item || !latest.current) return;
        setBusyObs(obsId);
        setError(null);
        try {
          const paths = await addPhotos(latest.current.id, obsId, files, item.photos.length);
          update(part, obsId, (i) => ({ photos: [...i.photos, ...paths] }));
        } catch {
          setError('Could not save the photo. Try again.');
        } finally {
          setBusyObs(null);
        }
      },
    }),
    [update],
  );
  const handlers = useMemo(() => ({ audit: makeHandlers('audit'), presentation: makeHandlers('presentation') }), [makeHandlers]);

  // Each part is scored on its own; both must be complete to submit.
  const parts = useMemo(() => {
    if (!draft) return null;
    const build = (part: AuditPart) => {
      const items = listOf(draft, part);
      return { items, totals: computeTotals(items), problems: items.filter((i) => itemProblem(i) !== null), done: items.filter(isAnswered).length };
    };
    return { audit: build('audit'), presentation: build('presentation') };
  }, [draft]);
  const problems = parts ? PARTS.flatMap((part) => parts[part].problems.map((item) => ({ part, item }))) : [];

  if (draft === undefined) return <FullScreenSpinner label="Opening audit…" />;
  if (draft === null || draft.uid !== uid) {
    return <EmptyState title="Audit not found on this device" body="It may have been submitted or discarded." action={<Link to="/audit" className="text-sm font-medium underline">Back to sub-areas</Link>} />;
  }
  const subArea = subAreaById.get(draft.subAreaId);
  if (!subArea || !config) return <EmptyState title="Sub-area not found" body="It was removed from the plant setup." />;

  const jumpTo = (part: AuditPart, obsId: string) => {
    setReviewOpen(false);
    setShowErrors(true);
    setTab(part);
    // Wait for the other tab to render before scrolling to the card.
    window.setTimeout(() => document.getElementById(`obs-${obsId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  };

  const submit = async () => {
    if (!uid || problems.length) return;
    setSubmitting(true);
    setError(null);
    try {
      flush();
      const current = latest.current!;
      const submission = buildSubmission(current, config, { uid, name, empNo });
      await enqueueAudit(current, submission);
      requestSync();
      navigate('/audit', { replace: true, state: { submitted: subArea.name } });
    } catch (e) {
      setError((e as Error).message || 'Could not submit. Try again.');
      setSubmitting(false);
    }
  };

  const current = parts![tab];
  const band = bandOf(current.totals.pct, config.bands);
  const photoCount = parts!.audit.totals.photoCount + parts!.presentation.totals.photoCount;

  return (
    <div className="pb-28">
      <div className="mb-4 flex items-center justify-between">
        <Link to="/audit" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
          <ArrowLeftIcon width={16} height={16} /> Save and exit
        </Link>
        <button onClick={() => setDiscardOpen(true)} className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-slate-500 hover:bg-red-50 hover:text-red-600">
          <TrashIcon width={16} height={16} /> Discard
        </button>
      </div>

      <div className="mb-5">
        <SubAreaHeader subArea={subArea} hidePeople />
      </div>

      <div className="mb-5">
        <AuditPeople draft={draft} subArea={subArea} onChange={onPeople} />
      </div>

      {error && (
        <div className="mb-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Audit parts">
        {PARTS.map((part) => {
          const p = parts![part];
          const complete = p.problems.length === 0;
          return (
            <button
              key={part}
              type="button"
              role="tab"
              aria-selected={tab === part}
              onClick={() => setTab(part)}
              className={cx(
                'flex flex-col items-center rounded-lg px-2 py-2 text-sm font-medium transition-colors',
                tab === part ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <span className="flex items-center gap-1.5">
                {PART_LABEL[part]}
                {complete && <CheckIcon width={14} height={14} className="text-green-600" />}
              </span>
              <span className="text-xs font-normal text-slate-500">
                {p.done} / {p.items.length} scored
              </span>
            </button>
          );
        })}
      </div>

      {tab === 'presentation' && (
        <p className="mb-3 text-sm text-slate-500">
          Scored separately from the safety audit. You can do it before or after the safety audit, but both are needed to submit.
        </p>
      )}

      <div className="space-y-3">
        {current.items.map((item) => (
          <ObservationCard
            key={item.obsId}
            item={item}
            showErrors={showErrors}
            photoBusy={busyObs === item.obsId}
            {...handlers[tab]}
          />
        ))}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="flex-1">
            <div className="text-sm font-medium">
              {current.done} / {current.items.length} scored
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(current.done / current.items.length) * 100}%` }} />
            </div>
          </div>
          <span className={cx('rounded-md px-2 py-1 text-sm font-semibold ring-1 ring-inset', BAND_CLASS[band])}>{formatPct(current.totals.pct)}</span>
          <Button size="lg" onClick={() => setReviewOpen(true)}>
            Review
          </Button>
        </div>
      </div>

      <Modal
        open={reviewOpen}
        title={problems.length ? `${problems.length} to finish` : 'Ready to submit'}
        onClose={() => setReviewOpen(false)}
        footer={
          problems.length ? (
            <Button onClick={() => jumpTo(problems[0].part, problems[0].item.obsId)}>Go to first</Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => setReviewOpen(false)}>Keep editing</Button>
              <Button onClick={submit} loading={submitting}>Submit audit</Button>
            </>
          )
        }
      >
        {problems.length ? (
          <ul className="divide-y divide-slate-100">
            {problems.map(({ part, item: i }) => (
              <li key={`${part}-${i.obsId}`}>
                <button onClick={() => jumpTo(part, i.obsId)} className="flex w-full gap-3 py-2.5 text-left text-sm hover:bg-slate-50">
                  <AlertIcon className="mt-0.5 shrink-0 text-red-500" width={16} height={16} />
                  <span className="flex-1">
                    <span className="block text-xs font-medium uppercase tracking-wide text-slate-400">{PART_LABEL[part]}</span>
                    <span className="font-medium">{i.no}.</span> {i.text}
                    <span className="block text-xs text-red-600">{itemProblem(i) === 'score' ? 'Needs a score or NA' : 'Needs a remark'}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-center">
              {PARTS.map((part) => {
                const pct = parts![part].totals.pct;
                return (
                  <div key={part} className={cx('rounded-lg py-3 ring-1 ring-inset', BAND_CLASS[bandOf(pct, config.bands)])}>
                    <div className="text-xl font-semibold">{formatPct(pct)}</div>
                    <div className="text-xs">{PART_LABEL[part]}</div>
                  </div>
                );
              })}
              <div className="rounded-lg bg-slate-50 py-3">
                <div className="text-xl font-semibold">{parts!.audit.totals.belowOneCount}</div>
                <div className="text-xs text-slate-500">Findings</div>
              </div>
              <div className="rounded-lg bg-slate-50 py-3">
                <div className="text-xl font-semibold">{photoCount}</div>
                <div className="text-xs text-slate-500">Photos</div>
              </div>
            </div>
            <p className="text-sm text-slate-600">
              {parts!.audit.totals.belowOneCount
                ? `${parts!.audit.totals.belowOneCount} corrective action${parts!.audit.totals.belowOneCount === 1 ? '' : 's'} will be raised for the safety officer to follow up.`
                : 'No findings. No corrective actions will be raised.'}{' '}
              You can't edit the audit after submitting.
            </p>
            {!navigator.onLine && <Alert tone="info">You're offline. The audit is kept on this device and uploads when there is signal.</Alert>}
          </div>
        )}
      </Modal>

      <Modal
        open={discardOpen}
        title="Discard this audit?"
        onClose={() => setDiscardOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDiscardOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                window.clearTimeout(saveTimer.current);
                latest.current = null;
                await discardDraft(draft.id);
                navigate('/audit', { replace: true });
              }}
            >
              Discard
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">All scores, remarks and photos in this draft are deleted from the device.</p>
      </Modal>
    </div>
  );
}
