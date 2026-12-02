import { splitOwners } from '@/lib/audit';
import { MAX_OWNERS, type AuditDraft, type SubArea } from '@/types';
import { Input } from '@/components/ui';
import { PlusIcon, XIcon } from '@/components/icons';

interface Props {
  draft: AuditDraft;
  subArea: SubArea;
  onChange: (patch: Pick<AuditDraft, 'ownerNames' | 'managerName'>) => void;
}

/** Up to three area owners and one area manager for this audit, prefilled from the sub-area setup. */
export function AuditPeople({ draft, subArea, onChange }: Props) {
  const manager = draft.managerName ?? subArea.managerName ?? '';
  const stored = draft.ownerNames ?? splitOwners(subArea.ownerName);
  const owners = stored.length ? stored : [''];

  const setOwners = (next: string[]) => onChange({ ownerNames: next, managerName: manager });

  return (
    <div className="space-y-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-500">Area owners (up to {MAX_OWNERS})</span>
        {owners.map((o, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={o}
              maxLength={80}
              placeholder={`Owner ${i + 1}`}
              aria-label={`Area owner ${i + 1}`}
              onChange={(e) => setOwners(owners.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {owners.length > 1 && (
              <button
                type="button"
                aria-label={`Remove owner ${i + 1}`}
                onClick={() => setOwners(owners.filter((_, j) => j !== i))}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon width={16} height={16} />
              </button>
            )}
          </div>
        ))}
        {owners.length < MAX_OWNERS && (
          <button type="button" onClick={() => setOwners([...owners, ''])} className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
            <PlusIcon width={14} height={14} /> Add owner
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="area-manager" className="text-xs font-medium text-slate-500">Area manager</label>
        <Input id="area-manager" value={manager} maxLength={80} placeholder="Name" onChange={(e) => onChange({ ownerNames: owners, managerName: e.target.value })} />
      </div>
    </div>
  );
}
