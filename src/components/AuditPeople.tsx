import { splitManagers } from '@/lib/audit';
import { MAX_MANAGERS, type AuditDraft, type SubArea } from '@/types';
import { Input } from '@/components/ui';
import { PlusIcon, XIcon } from '@/components/icons';

interface Props {
  draft: AuditDraft;
  subArea: SubArea;
  onChange: (patch: Pick<AuditDraft, 'ownerName' | 'managerNames'>) => void;
}

/** Area owner and up to three area managers for this audit, prefilled from the sub-area setup. */
export function AuditPeople({ draft, subArea, onChange }: Props) {
  const owner = draft.ownerName ?? subArea.ownerName ?? '';
  const stored = draft.managerNames ?? splitManagers(subArea.managerName);
  const managers = stored.length ? stored : [''];

  const setManagers = (next: string[]) => onChange({ ownerName: owner, managerNames: next });

  return (
    <div className="space-y-3 rounded-xl bg-white p-3 ring-1 ring-slate-200">
      <div className="space-y-1.5">
        <label htmlFor="area-owner" className="text-xs font-medium text-slate-500">Area owner</label>
        <Input id="area-owner" value={owner} maxLength={80} placeholder="Name" onChange={(e) => onChange({ ownerName: e.target.value, managerNames: managers })} />
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-500">Area managers (up to {MAX_MANAGERS})</span>
        {managers.map((m, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={m}
              maxLength={80}
              placeholder={`Manager ${i + 1}`}
              aria-label={`Area manager ${i + 1}`}
              onChange={(e) => setManagers(managers.map((x, j) => (j === i ? e.target.value : x)))}
            />
            {managers.length > 1 && (
              <button
                type="button"
                aria-label={`Remove manager ${i + 1}`}
                onClick={() => setManagers(managers.filter((_, j) => j !== i))}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <XIcon width={16} height={16} />
              </button>
            )}
          </div>
        ))}
        {managers.length < MAX_MANAGERS && (
          <button type="button" onClick={() => setManagers([...managers, ''])} className="flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900">
            <PlusIcon width={14} height={14} /> Add manager
          </button>
        )}
      </div>
    </div>
  );
}
