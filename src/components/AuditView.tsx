import { useState } from 'react';
import { useConfig } from '@/contexts/ConfigContext';
import { formatDate } from '@/lib/dates';
import { BAND_CLASS, bandOf, formatPct } from '@/lib/score';
import { PART_LABEL, type AuditDoc, type AuditPart } from '@/types';
import { scoreLabel } from './ScoreButtons';
import { PhotoStrip } from './Photos';
import { Badge, Card, cx } from './ui';

const SCORE_CHIP: Record<string, string> = {
  '0': 'bg-red-100 text-red-700',
  '0.25': 'bg-orange-100 text-orange-700',
  '0.5': 'bg-amber-100 text-amber-800',
  '0.75': 'bg-lime-100 text-lime-800',
  '1': 'bg-green-100 text-green-700',
  na: 'bg-slate-100 text-slate-600',
};

/** Audits submitted before owner/manager became plain names stored them as name lists. */
type Legacy = { ownerNames?: string[]; managerNames?: string[] };
export const ownerOf = (a: AuditDoc) => a.ownerName ?? (a as unknown as Legacy).ownerNames?.join(', ') ?? '';
export const managerOf = (a: AuditDoc) => a.managerName ?? (a as unknown as Legacy).managerNames?.join(', ') ?? '';

/** Read-only audit for auditors and the safety officer. The plant presentation check is shown as its own tab with its own score. */
export function AuditView({ audit, initialPart = 'audit' }: { audit: AuditDoc; initialPart?: AuditPart }) {
  const { config } = useConfig();
  const [selected, setPart] = useState<AuditPart>(initialPart);
  // Audits submitted before the presentation check existed only have the safety audit.
  const part: AuditPart = selected === 'presentation' && audit.presentation ? 'presentation' : 'audit';
  const shown = part === 'presentation' && audit.presentation ? audit.presentation : audit;
  const band = bandOf(shown.pct, config?.bands);

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{audit.areaName}</p>
            <h1 className="text-xl font-semibold tracking-tight">{audit.subAreaName}</h1>
            <p className="text-sm text-slate-500">
              {formatDate(audit.clientSubmittedAt)} · {audit.auditorName}
            </p>
          </div>
          <span className={cx('rounded-lg px-3 py-1.5 text-lg font-semibold ring-1 ring-inset', BAND_CLASS[band])}>{formatPct(shown.pct)}</span>
        </div>
        {audit.presentation && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Audit parts">
            {(['audit', 'presentation'] as AuditPart[]).map((p) => {
              const pct = p === 'audit' ? audit.pct : audit.presentation!.pct;
              return (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={part === p}
                  onClick={() => setPart(p)}
                  className={cx(
                    'flex flex-col items-center rounded-lg px-2 py-2 text-sm font-medium transition-colors',
                    part === p ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700',
                  )}
                >
                  {PART_LABEL[p]}
                  <span className="text-xs font-semibold">{formatPct(pct)}</span>
                </button>
              );
            })}
          </div>
        )}
        {audit.voided && <Badge className="bg-red-50 text-red-700 ring-red-600/20">Voided: {audit.voidReason}</Badge>}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-slate-500">Score</dt>
            <dd className="font-medium">
              {shown.scoredSum} / {shown.applicable}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Findings</dt>
            <dd className="font-medium">{shown.belowOneCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Area owner</dt>
            <dd className="font-medium">{ownerOf(audit) || '-'}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Area manager</dt>
            <dd className="font-medium">{managerOf(audit) || '-'}</dd>
          </div>
        </dl>
        {audit.contractors.length > 0 && (
          <p className="text-sm text-slate-500">Contractors: {audit.contractors.map((c) => c.name).join(', ')}</p>
        )}
      </div>

      <Card className="divide-y divide-slate-100">
        {shown.items.map((i) => (
          <div key={i.obsId} className="space-y-1.5 px-4 py-3">
            <div className="flex gap-3">
              <span className="w-6 shrink-0 text-sm font-medium text-slate-400">{i.no}</span>
              <p className="flex-1 text-sm">{i.text}</p>
              <span className={cx('h-fit shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold', SCORE_CHIP[i.na ? 'na' : String(i.score)])}>
                {i.na ? 'NA' : i.score}
              </span>
            </div>
            {(i.remark || i.photos.length > 0) && (
              <div className="pl-9">
                {i.remark && <p className="text-sm text-slate-600">{i.remark}</p>}
                <PhotoStrip paths={i.photos} />
              </div>
            )}
            <span className="sr-only">{scoreLabel(i.score, i.na)}</span>
          </div>
        ))}
      </Card>
    </div>
  );
}
