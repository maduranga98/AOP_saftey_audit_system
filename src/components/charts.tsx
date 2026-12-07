import { monthShort } from '@/lib/dates';
import { formatPct, type Band } from '@/lib/score';
import { cx } from './ui';

export const BAND_COLOR: Record<Band, string> = { green: '#16a34a', amber: '#d97706', red: '#dc2626', grey: '#d4d4d8' };

export interface Series {
  name: string;
  color: string;
  values: (number | null)[];
}

/** Line chart on a fixed 0 to 100 scale, one point per month. Missing months leave a gap. Optional target line. */
export function TrendChart({ months, series, target }: { months: string[]; series: Series[]; target?: number }) {
  const W = 480;
  const H = 190;
  const pad = { l: 34, r: 12, t: 12, b: 26 };
  const x = (i: number) => pad.l + (months.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (months.length - 1));
  const y = (v: number) => pad.t + ((100 - v) * (H - pad.t - pad.b)) / 100;

  const path = (values: (number | null)[]) =>
    values.reduce<string>((d, v, i) => (v === null ? d : `${d}${d && values[i - 1] !== null && i > 0 ? 'L' : 'M'}${x(i)},${y(v)}`), '');

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Monthly score trend: ${series.map((s) => s.name).join(' and ')}`}>
        {[0, 25, 50, 75, 100].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e4e4e7" strokeWidth={1} />
            <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" className="fill-slate-400 text-[10px]">{t}</text>
          </g>
        ))}
        {target !== undefined && (
          <g>
            <line x1={pad.l} x2={W - pad.r} y1={y(target)} y2={y(target)} stroke={BAND_COLOR.green} strokeWidth={1} strokeDasharray="4 4" />
            <text x={W - pad.r} y={y(target) - 4} textAnchor="end" className="fill-green-700 text-[10px]">Target {target}%</text>
          </g>
        )}
        {months.map((m, i) => (
          <text key={m} x={x(i)} y={H - 8} textAnchor="middle" className="fill-slate-500 text-[10px]">{monthShort(m)}</text>
        ))}
        {series.map((s) => (
          <g key={s.name}>
            <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) =>
              v === null ? null : (
                <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill="#fff" stroke={s.color} strokeWidth={2}>
                  <title>{`${s.name} · ${monthShort(months[i])}: ${formatPct(v)}`}</title>
                </circle>
              ),
            )}
          </g>
        ))}
      </svg>
      <Legend items={series.map((s) => ({ label: s.name, color: s.color }))} />
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string | number }[] }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
          {i.value !== undefined && <span className="font-semibold text-slate-900">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/** One stacked bar splitting a total into coloured parts. */
export function StackedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <div>
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100" role="img" aria-label={parts.map((p) => `${p.value} ${p.label}`).join(', ')}>
        {total > 0 &&
          parts.map((p) =>
            p.value ? (
              <div key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${p.value}`} />
            ) : null,
          )}
      </div>
      <Legend items={parts.map((p) => ({ label: p.label, color: p.color, value: p.value }))} />
    </div>
  );
}

/** Thin progress-style bar with the value printed beside it. */
export function ScoreBar({ pct, color, className }: { pct: number | null; color: string; className?: string }) {
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        {pct !== null && <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: color }} />}
      </div>
      <span className="w-12 text-right text-sm font-semibold tabular-nums">{formatPct(pct)}</span>
    </div>
  );
}
