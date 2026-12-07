import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, getCountFromServer, getDocs, query, where } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useConfig } from '@/contexts/ConfigContext';
import { lastMonths, monthLabel } from '@/lib/dates';
import { bandOf, formatPct, type Band } from '@/lib/score';
import { kpis, rankRows, sortRows, subAreaMarks, trend, UNASSIGNED, type GroupBy, type RankRow, type SortKey } from '@/lib/analytics';
import type { AuditDoc, Bands } from '@/types';
import { BAND_COLOR, ScoreBar, StackedBar, TrendChart } from '@/components/charts';
import { FilterSelect } from '@/components/FilterSelect';
import { Alert, Card, PageHeader, Spinner, cx } from '@/components/ui';

const MONTHS = 6;
const TONE: Record<Band, string> = { green: 'text-green-700', amber: 'text-amber-700', red: 'text-red-700', grey: 'text-slate-900' };
const PRESENTATION_COLOR = '#52525b';

const SORTS: { key: SortKey; label: string; asc: string; desc: string }[] = [
  { key: 'safety', label: 'Safety audit marks', asc: 'Lowest first', desc: 'Highest first' },
  { key: 'presentation', label: 'Plant presentation marks', asc: 'Lowest first', desc: 'Highest first' },
  { key: 'manager', label: 'Area manager', asc: 'A to Z', desc: 'Z to A' },
  { key: 'name', label: 'Name', asc: 'A to Z', desc: 'Z to A' },
  { key: 'findings', label: 'Findings', asc: 'Fewest first', desc: 'Most first' },
];
const GROUPS: { key: GroupBy; label: string }[] = [
  { key: 'subArea', label: 'Sub-area' },
  { key: 'area', label: 'Area' },
  { key: 'manager', label: 'Area manager' },
];

function Kpi({ label, value, hint, tone, delta }: { label: string; value: string; hint?: string; tone?: string; delta?: number | null }) {
  return (
    <Card className="p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={cx('mt-1 text-2xl font-semibold tracking-tight', tone)}>{value}</p>
      <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
        {delta !== undefined && delta !== null && delta !== 0 && (
          <span className={cx('font-semibold', delta > 0 ? 'text-green-600' : 'text-red-600')}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}
          </span>
        )}
        {hint}
      </p>
    </Card>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-900">{title}</h2>
      {children}
    </Card>
  );
}

export default function AdminOverview() {
  const { config, sortedAreas } = useConfig();
  const [params, setParams] = useSearchParams();
  const months = useMemo(() => lastMonths(MONTHS), []);
  const month = months.includes(params.get('month') ?? '') ? (params.get('month') as string) : months[months.length - 1];
  const areaId = params.get('area') || '';
  const by = (GROUPS.find((g) => g.key === params.get('by'))?.key ?? 'subArea') as GroupBy;
  const sortKey = (SORTS.find((s) => s.key === params.get('sort'))?.key ?? 'safety') as SortKey;
  const dir = params.get('dir') === 'desc' ? 'desc' : 'asc';

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    if (v) next.set(k, v);
    else next.delete(k);
    setParams(next, { replace: true });
  };

  // One read per audit for the last six months, fetched once. Month and area changes are filtered in the browser.
  const [audits, setAudits] = useState<AuditDoc[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openActions, setOpenActions] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    getDocs(query(collection(db, 'audits'), where('month', '>=', months[0])))
      .then((s) => alive && setAudits(s.docs.map((d) => d.data() as AuditDoc)))
      .catch((e) => alive && (setError((e as Error).message), setAudits([])));
    getCountFromServer(query(collection(db, 'actions'), where('status', '==', 'open')))
      .then((s) => alive && setOpenActions(s.data().count))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [months]);

  const bands = config?.bands;
  const scoped = useMemo(() => (audits ?? []).filter((a) => !areaId || a.areaId === areaId), [audits, areaId]);
  const marks = useMemo(() => subAreaMarks(scoped, month, config).filter((m) => !areaId || m.areaId === areaId), [scoped, month, config, areaId]);
  const prevMarks = useMemo(() => {
    const prev = months[months.indexOf(month) - 1];
    return prev ? subAreaMarks(scoped, prev, config).filter((m) => !areaId || m.areaId === areaId) : null;
  }, [scoped, month, months, config, areaId]);
  const k = useMemo(() => kpis(marks, bands), [marks, bands]);
  const prev = useMemo(() => (prevMarks ? kpis(prevMarks, bands) : null), [prevMarks, bands]);
  const points = useMemo(() => trend(scoped, months, config), [scoped, months, config]);
  const rows = useMemo(() => sortRows(rankRows(marks, by, month), sortKey, dir), [marks, by, month, sortKey, dir]);

  const delta = (now: number | null, before: number | null | undefined) => (now !== null && before !== null && before !== undefined ? Math.round((now - before) * 10) / 10 : null);
  const sort = SORTS.find((s) => s.key === sortKey)!;
  const subtitle = `${monthLabel(month)}${areaId ? ` · ${sortedAreas.find((a) => a.id === areaId)?.name ?? ''}` : ' · whole plant'}`;
  const hasData = k.audited > 0;

  return (
    <div className="space-y-6">
      <PageHeader title="Dashboard" subtitle={subtitle} />

      <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
        <FilterSelect label="Month" value={month} onChange={(v) => set('month', v)}>
          {[...months].reverse().map((m) => (
            <option key={m} value={m}>{monthLabel(m)}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Area" value={areaId} onChange={(v) => set('area', v)}>
          <option value="">All areas</option>
          {sortedAreas.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </FilterSelect>
      </div>

      {error && <Alert>{error}</Alert>}
      {audits === null ? (
        <div className="flex justify-center py-16"><Spinner className="h-6 w-6 text-slate-400" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi
              label="Safety audit score"
              value={formatPct(k.safety)}
              tone={k.safety === null ? undefined : TONE[bandOf(k.safety, bands)]}
              delta={delta(k.safety, prev?.safety)}
              hint="vs last month"
            />
            <Kpi label="Plant presentation score" value={formatPct(k.presentation)} delta={delta(k.presentation, prev?.presentation)} hint="vs last month" />
            <Kpi label="Audit coverage" value={k.total ? `${k.audited} / ${k.total}` : '-'} hint={k.total ? `${Math.round((k.audited / k.total) * 100)}% of sub-areas` : undefined} />
            <Kpi label="Findings" value={String(k.findings)} hint="scores below 1" />
            <Kpi label="Open corrective actions" value={openActions === null ? '-' : String(openActions)} hint="all months" />
          </div>

          {!hasData && <Alert tone="info">No audits submitted for {monthLabel(month)}{areaId ? ' in this area' : ''} yet.</Alert>}

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Panel title={`Score trend · last ${MONTHS} months`}>
                <TrendChart
                  months={months}
                  target={bands?.green ?? 90}
                  series={[
                    { name: 'Safety audit', color: '#dc2626', values: points.map((p) => p.safety) },
                    { name: 'Plant presentation', color: PRESENTATION_COLOR, values: points.map((p) => p.presentation) },
                  ]}
                />
              </Panel>
            </div>
            <Panel title="Sub-areas by safety score">
              <StackedBar
                parts={[
                  { label: `Green ${bands?.green ?? 90}%+`, value: k.bandCounts.green, color: BAND_COLOR.green },
                  { label: `Amber ${bands?.amber ?? 75}%+`, value: k.bandCounts.amber, color: BAND_COLOR.amber },
                  { label: 'Red', value: k.bandCounts.red, color: BAND_COLOR.red },
                  { label: 'Not audited', value: k.bandCounts.grey, color: BAND_COLOR.grey },
                ]}
              />
              <p className="mt-4 text-xs text-slate-500">Each sub-area counts once, using its average if it was audited more than once in the month.</p>
            </Panel>
          </div>

          <Card className="overflow-hidden">
            <div className="space-y-3 border-b border-slate-100 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-slate-900">Marks by {GROUPS.find((g) => g.key === by)!.label.toLowerCase()}</h2>
                <div className="inline-grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Group by">
                  {GROUPS.map((g) => (
                    <button
                      key={g.key}
                      type="button"
                      role="tab"
                      aria-selected={by === g.key}
                      onClick={() => set('by', g.key === 'subArea' ? '' : g.key)}
                      className={cx('rounded-lg px-3 py-1.5 text-sm font-medium transition-colors', by === g.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <FilterSelect label="Sort by" value={sortKey} onChange={(v) => set('sort', v === 'safety' ? '' : v)}>
                  {SORTS.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </FilterSelect>
                <button
                  type="button"
                  onClick={() => set('dir', dir === 'asc' ? 'desc' : '')}
                  className="h-10 rounded-lg bg-white px-3 text-sm font-medium ring-1 ring-inset ring-slate-300 hover:bg-slate-50"
                >
                  {dir === 'asc' ? '↑' : '↓'} {dir === 'asc' ? sort.asc : sort.desc}
                </button>
              </div>
            </div>

            {rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500">Nothing to show.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{GROUPS.find((g) => g.key === by)!.label}</th>
                    {by !== 'manager' && <th className="hidden px-4 py-3 md:table-cell">Area manager</th>}
                    <th className="px-4 py-3">Safety audit</th>
                    <th className="hidden px-4 py-3 sm:table-cell">Presentation</th>
                    <th className="hidden px-4 py-3 text-right lg:table-cell">Findings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => (
                    <Row key={r.key} row={r} by={by} bands={bands} />
                  ))}
                </tbody>
              </table>
            )}
            <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-400">
              {by === 'subArea' ? 'Sub-areas not audited this month show - and are listed last when sorting by marks.' : 'Group marks are the average of their audited sub-areas.'}
            </p>
          </Card>
        </>
      )}

      <SetupChecklist />
    </div>
  );
}

function Row({ row: r, by, bands }: { row: RankRow; by: GroupBy; bands?: Bands }) {
  const cell = (children: React.ReactNode) => (r.link ? <Link to={r.link} className="block">{children}</Link> : children);
  const unaudited = r.audited === 0;
  return (
    <tr className={cx(r.link && 'hover:bg-slate-50', unaudited && 'text-slate-400')}>
      <td className="px-4 py-3">
        {cell(
          <>
            <div className="font-medium">{r.label}</div>
            <div className="text-xs text-slate-500">
              {by === 'manager' ? r.detail : <span className={cx(by === 'subArea' && 'md:hidden')}>{r.detail}{by === 'subArea' && r.manager !== UNASSIGNED ? ` · ${r.manager}` : ''}</span>}
              {by === 'area' && ` · ${r.audited}/${r.total} audited`}
              {by === 'manager' && ` · ${r.audited}/${r.total} audited`}
            </div>
          </>,
        )}
      </td>
      {by !== 'manager' && (
        <td className="hidden px-4 py-3 md:table-cell">
          {by === 'subArea' && <div className="text-xs text-slate-500">{r.detail}</div>}
          <span className={cx(r.manager === UNASSIGNED && 'text-slate-400')}>{r.manager || 'Several'}</span>
        </td>
      )}
      <td className="min-w-[8rem] px-4 py-3">
        <ScoreBar pct={r.safety} color={BAND_COLOR[bandOf(r.safety, bands)]} />
      </td>
      <td className="hidden min-w-[8rem] px-4 py-3 sm:table-cell">
        <ScoreBar pct={r.presentation} color={PRESENTATION_COLOR} />
      </td>
      <td className="hidden px-4 py-3 text-right lg:table-cell">{unaudited ? '-' : r.findings}</td>
    </tr>
  );
}

function SetupChecklist() {
  const { config } = useConfig();
  const subAreas = (config?.subAreas ?? []).filter((s) => s.active);
  const people = (config?.people ?? []).filter((p) => p.active);
  const unassigned = subAreas.filter((s) => !s.ownerName && !s.managerName);
  const noManager = subAreas.filter((s) => !s.managerName).length;
  const testAccounts = people.filter((p) => p.test).length;
  const items = [
    { done: people.some((p) => p.roles.includes('auditor')), label: 'Add at least one auditor', to: '/admin/users' },
    { done: unassigned.length === 0, label: `${unassigned.length} sub-areas have no owner or manager name`, to: '/admin/areas' },
    { done: noManager === 0, label: `${noManager} sub-areas have no area manager, so they group under "${UNASSIGNED}"`, to: '/admin/areas' },
    { done: testAccounts === 0, label: `${testAccounts} test account${testAccounts === 1 ? '' : 's'} still active, switch off before go-live`, to: '/admin/users' },
  ].filter((i) => !i.done);
  if (!items.length) return null;
  return (
    <section>
      <h2 className="mb-3 text-sm font-semibold text-slate-900">Setup to finish</h2>
      <Card className="divide-y divide-slate-100">
        {items.map((i) => (
          <Link key={i.label} to={i.to} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-slate-50">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
            <span className="flex-1">{i.label}</span>
            <span className="text-slate-400">→</span>
          </Link>
        ))}
      </Card>
    </section>
  );
}
