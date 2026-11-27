import type { IntensitySession } from '../types/inference';

interface SparklineChartProps {
  sessions: IntensitySession[];
}

export function SparklineChart({ sessions }: SparklineChartProps) {
  if (sessions.length === 0) {
    return (
      <div className="py-6 text-sm text-slate-500 dark:text-slate-400">
        No intensity sessions recorded yet. Use the Before and After selectors in the Playground to track cognitive or emotional shifts.
      </div>
    );
  }

  const recent = sessions.slice(-24);
  const width = 480;
  const height = 110;
  const pad = 12;
  const maxVal = 10;
  const stepX = (width - pad * 2) / Math.max(recent.length - 1, 1);
  const getY = (val: number) => height - pad - (val / maxVal) * (height - pad * 2);

  const afterPoints = recent
    .map((s, idx) => `${(pad + idx * stepX).toFixed(1)},${getY(s.after).toFixed(1)}`)
    .join(' ');

  const avgDelta = recent.reduce((acc, s) => acc + s.delta, 0) / recent.length;
  const improvedCount = recent.filter((s) => s.delta > 0).length;

  return (
    <div className="space-y-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="w-full h-28 block rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800"
        role="img"
        aria-label="Before and after intensity shift across recent sessions"
      >
        <line
          x1={pad}
          y1={getY(10)}
          x2={width - pad}
          y2={getY(10)}
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-800"
          strokeWidth="0.75"
          strokeDasharray="3 3"
        />
        <line
          x1={pad}
          y1={getY(5)}
          x2={width - pad}
          y2={getY(5)}
          stroke="currentColor"
          className="text-slate-200 dark:text-slate-800"
          strokeWidth="0.75"
          strokeDasharray="3 3"
        />
        {recent.map((s, idx) => {
          const x = pad + idx * stepX - 4;
          const top = getY(s.before);
          const bot = getY(s.after);
          return (
            <rect
              key={s.id}
              x={x}
              y={Math.min(top, bot)}
              width="8"
              height={Math.max(Math.abs(bot - top), 2)}
              rx="2"
              className={s.delta >= 0 ? 'fill-emerald-500/25' : 'fill-red-500/25'}
            />
          );
        })}
        <polyline
          fill="none"
          stroke="#d97706"
          strokeWidth="2.25"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={afterPoints}
        />
      </svg>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular">
        <span>Last {recent.length} sessions</span>
        <span aria-hidden="true">·</span>
        <span>
          Avg shift:{' '}
          <strong className={avgDelta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
            {avgDelta >= 0 ? `-${avgDelta.toFixed(1)}` : `+${Math.abs(avgDelta).toFixed(1)}`}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {improvedCount}/{recent.length} eased
        </span>
        <span aria-hidden="true">·</span>
        <span>{sessions.length} total</span>
      </div>
    </div>
  );
}
