import { bandOf, type Band } from './score';
import type { AuditDoc, AuditPart, Bands, ConfigMain } from '@/types';

export type GroupBy = 'subArea' | 'area' | 'manager';
export type SortKey = 'safety' | 'presentation' | 'manager' | 'name' | 'findings';

export const UNASSIGNED = 'Unassigned';

/** One sub-area's marks for a month. Averages when it was audited more than once. */
export interface SubAreaMarks {
  subAreaId: string;
  subAreaName: string;
  areaId: string;
  areaName: string;
  manager: string;
  owner: string;
  safety: number | null;
  presentation: number | null;
  findings: number;
  audits: number;
}

/** A row of the ranking table: one sub-area, one area or one area manager. */
export interface RankRow {
  key: string;
  label: string;
  /** Second line: area for a sub-area, manager for an area, sub-area count for a manager. */
  detail: string;
  manager: string;
  safety: number | null;
  presentation: number | null;
  findings: number;
  audited: number;
  total: number;
  /** Where the audits list can be filtered to this row, if it can. */
  link?: string;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function mean(values: (number | null | undefined)[]): number | null {
  const v = values.filter((n): n is number => typeof n === 'number' && !Number.isNaN(n));
  return v.length ? round1(v.reduce((s, n) => s + n, 0) / v.length) : null;
}

export const partScore = (a: AuditDoc, part: AuditPart): number | null => (part === 'audit' ? a.pct : a.presentation?.pct ?? null);

/** Marks for every active sub-area (audited or not) from the audits of one month. Voided audits are ignored. */
export function subAreaMarks(audits: AuditDoc[], month: string, config: ConfigMain | null): SubAreaMarks[] {
  const byId = new Map<string, AuditDoc[]>();
  for (const a of audits) {
    if (a.month !== month || a.voided) continue;
    byId.set(a.subAreaId, [...(byId.get(a.subAreaId) ?? []), a]);
  }
  const areaName = (id: string) => config?.areas.find((x) => x.id === id)?.name ?? '';
  const hidden = new Set((config?.areas ?? []).filter((a) => a.active === false).map((a) => a.id));
  const active = (config?.subAreas ?? []).filter((s) => s.active && !hidden.has(s.areaId));

  const rows: SubAreaMarks[] = active.map((s) => {
    const list = byId.get(s.id) ?? [];
    const latest = [...list].sort((a, b) => b.clientSubmittedAt - a.clientSubmittedAt)[0];
    byId.delete(s.id);
    return {
      subAreaId: s.id,
      subAreaName: s.name,
      areaId: s.areaId,
      areaName: areaName(s.areaId),
      manager: (latest?.managerName ?? s.managerName ?? '').trim() || UNASSIGNED,
      owner: (latest?.ownerName ?? s.ownerName ?? '').trim(),
      safety: mean(list.map((a) => a.pct)),
      presentation: mean(list.map((a) => a.presentation?.pct)),
      findings: list.reduce((n, a) => n + a.belowOneCount, 0),
      audits: list.length,
    };
  });

  // Audits of sub-areas that were removed or hidden since still count in that month.
  for (const list of byId.values()) {
    const a = list[0];
    rows.push({
      subAreaId: a.subAreaId,
      subAreaName: a.subAreaName,
      areaId: a.areaId,
      areaName: a.areaName,
      manager: a.managerName?.trim() || UNASSIGNED,
      owner: a.ownerName ?? '',
      safety: mean(list.map((x) => x.pct)),
      presentation: mean(list.map((x) => x.presentation?.pct)),
      findings: list.reduce((n, x) => n + x.belowOneCount, 0),
      audits: list.length,
    });
  }
  return rows;
}

export interface Kpis {
  safety: number | null;
  presentation: number | null;
  audited: number;
  total: number;
  findings: number;
  bandCounts: Record<Band, number>;
}

/** Plant-level figures: every sub-area counts equally, so one busy area can't swing the average. */
export function kpis(marks: SubAreaMarks[], bands?: Bands): Kpis {
  const audited = marks.filter((m) => m.audits > 0);
  const bandCounts: Record<Band, number> = { green: 0, amber: 0, red: 0, grey: 0 };
  marks.forEach((m) => (bandCounts[bandOf(m.safety, bands)] += 1));
  return {
    safety: mean(marks.map((m) => m.safety)),
    presentation: mean(marks.map((m) => m.presentation)),
    audited: audited.length,
    total: marks.length,
    findings: marks.reduce((n, m) => n + m.findings, 0),
    bandCounts,
  };
}

/** Plant averages for each month, for the trend chart. */
export function trend(audits: AuditDoc[], months: string[], config: ConfigMain | null) {
  return months.map((month) => {
    const k = kpis(subAreaMarks(audits, month, config), config?.bands);
    return { month, safety: k.safety, presentation: k.presentation };
  });
}

/** Rolls sub-area marks up into rows for the chosen grouping. */
export function rankRows(marks: SubAreaMarks[], by: GroupBy, month: string): RankRow[] {
  if (by === 'subArea') {
    return marks.map((m) => ({
      key: m.subAreaId,
      label: m.subAreaName,
      detail: m.areaName,
      manager: m.manager,
      safety: m.safety,
      presentation: m.presentation,
      findings: m.findings,
      audited: m.audits > 0 ? 1 : 0,
      total: 1,
      link: `/admin/audits?month=${month}&area=${encodeURIComponent(m.areaId)}&sub=${encodeURIComponent(m.subAreaId)}`,
    }));
  }
  const groups = new Map<string, SubAreaMarks[]>();
  for (const m of marks) {
    const key = by === 'area' ? m.areaId : m.manager;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  return [...groups.entries()].map(([key, list]) => {
    const managers = [...new Set(list.map((m) => m.manager))];
    return {
      key,
      label: by === 'area' ? list[0].areaName : key,
      detail:
        by === 'area'
          ? managers.length === 1 ? managers[0] : `${managers.length} managers`
          : `${list.length} sub-area${list.length === 1 ? '' : 's'}`,
      manager: managers.length === 1 ? managers[0] : '',
      safety: mean(list.map((m) => m.safety)),
      presentation: mean(list.map((m) => m.presentation)),
      findings: list.reduce((n, m) => n + m.findings, 0),
      audited: list.filter((m) => m.audits > 0).length,
      total: list.length,
      link: by === 'area' ? `/admin/audits?month=${month}&area=${encodeURIComponent(key)}` : undefined,
    };
  });
}

/** Sorts rows by marks, manager, name or findings. Rows with no mark always go last. */
export function sortRows(rows: RankRow[], key: SortKey, dir: 'asc' | 'desc'): RankRow[] {
  const sign = dir === 'asc' ? 1 : -1;
  const text = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const num = (r: RankRow): number | null => (key === 'safety' ? r.safety : key === 'presentation' ? r.presentation : key === 'findings' ? r.findings : null);
  return [...rows].sort((a, b) => {
    if (key === 'name') return sign * text(a.label, b.label);
    if (key === 'manager') {
      // "Unassigned" always sits at the bottom, like a missing mark.
      const au = a.manager === UNASSIGNED || !a.manager;
      const bu = b.manager === UNASSIGNED || !b.manager;
      if (au !== bu) return au ? 1 : -1;
      return sign * text(a.manager, b.manager) || text(a.label, b.label);
    }
    const x = num(a);
    const y = num(b);
    if (x === null || y === null) return x === y ? text(a.label, b.label) : x === null ? 1 : -1;
    return sign * (x - y) || text(a.label, b.label);
  });
}
