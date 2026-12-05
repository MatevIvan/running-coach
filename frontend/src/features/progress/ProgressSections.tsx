import { shortDate } from "../../api/client";
import { eyebrow, Panel, RangePicker, SelectField } from "../../components/ui";

export type Bucket = { start: string; end: string; value: number; count: number };
export type Progress = {
  as_of: string;
  range: string;
  sport: string;
  metric: string;
  buckets: Bucket[];
  streak_weeks: number;
  sports: string[];
  coverage_start: string | null;
  latest_activity_at: string | null;
  summary_only_excluded?: number;
};

const ranges = ["1w", "1m", "3m", "6m", "ytd", "1y"] as const;
const metrics = ["distance", "time", "elevation", "count"] as const;

function valueText(value: number, metric: string): string {
  if (metric === "distance") return `${(value / 1609.344).toFixed(1)} mi`;
  if (metric === "time") return `${(value / 3600).toFixed(1)} hr`;
  if (metric === "elevation") return `${Math.round(value * 3.28084)} ft`;
  return `${value} activities`;
}

export function ProgressChart({
  data,
  range,
  sport,
  metric,
  onRange,
  onSport,
  onMetric,
}: {
  data: Progress | null;
  range: string;
  sport: string;
  metric: string;
  onRange: (value: string) => void;
  onSport: (value: string) => void;
  onMetric: (value: string) => void;
}) {
  const maximum = Math.max(1, ...(data?.buckets.map((bucket) => bucket.value) ?? []));
  const total = data?.buckets.reduce((sum, bucket) => sum + bucket.value, 0) ?? 0;
  return (
    <Panel className="min-w-0 p-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row">
        <div>
          <div className={eyebrow}>ACTIVITY PROGRESS</div>
          <h2 className="mt-2 text-[31px] tracking-[-0.04em]">
            {data ? valueText(total, metric) : "Loading…"}
          </h2>
          <span className="text-xs text-subtle">
            {range.toUpperCase()} total · {sport === "all" ? "all sports" : sport}
          </span>
        </div>
        <div className="flex gap-2">
          <SelectField
            label="Sport"
            value={sport}
            onChange={onSport}
            options={[
              { value: "all", label: "All sports" },
              ...(data?.sports ?? ["running"]).map((value) => ({ value, label: value })),
            ]}
          />
          <SelectField
            label="Metric"
            value={metric}
            onChange={onMetric}
            options={metrics.map((value) => ({
              value,
              label: value === "count" ? "Activities" : value,
            }))}
          />
        </div>
      </div>
      <RangePicker label="Chart range" options={ranges} value={range} onChange={onRange} />
      <div
        className="flex h-[230px] items-end gap-1.5 border-b border-line pt-3 max-sm:gap-0.5"
        role="group"
        aria-label="Activity progress chart"
      >
        {data?.buckets.map((bucket) => (
          <a
            key={bucket.start}
            href={`/activities?start=${bucket.start}&end=${bucket.end}&verified=1&sport=${encodeURIComponent(sport)}`}
            className="group flex h-full min-w-0 flex-1 flex-col justify-end text-center no-underline"
            aria-label={`${shortDate(bucket.start)} to ${shortDate(bucket.end)}: ${valueText(bucket.value, metric)}, ${bucket.count} activities`}
            title={`${shortDate(bucket.start)}–${shortDate(bucket.end)} · ${valueText(bucket.value, metric)}`}
          >
            <span
              className="block min-h-0 rounded-t bg-green-300 group-hover:bg-leaf group-focus:bg-leaf"
              style={{
                height: `${bucket.value ? Math.max(5, (bucket.value / maximum) * 100) : 2}%`,
              }}
            />
            <span className="mt-1.5 h-5 overflow-hidden text-[9px] whitespace-nowrap text-subtle max-sm:text-[8px]">
              {shortDate(bucket.start)}
            </span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-subtle">
        Select a bar to see its activities. Empty bars mean no verified activity for that period.
        {data?.summary_only_excluded
          ? ` ${data.summary_only_excluded} summary-only activity excluded.`
          : ""}
      </p>
    </Panel>
  );
}

export function StreakCard({ weeks }: { weeks: number | null }) {
  return (
    <Panel tone="streak" className="p-6 lg:block md:flex md:items-center md:gap-5">
      <div className={eyebrow}>CONSISTENCY STREAK</div>
      <strong className="my-3 block text-[64px] leading-none tracking-[-0.08em] text-leaf md:my-0 md:text-[42px] lg:my-7 lg:text-[70px]">
        {weeks ?? "—"}
      </strong>
      <h2 className="text-lg">{weeks === 1 ? "week" : "weeks"} active</h2>
      <p className="mt-4 text-xs leading-relaxed text-muted md:mt-0 lg:mt-5">
        At least one recorded activity each Monday–Sunday week. Your current week stays open until
        it ends.
      </p>
    </Panel>
  );
}

export type EffortRow = {
  distance: string;
  value?: string;
  detail?: string;
  href?: string;
  missing: string;
};

export function EffortPanel({
  label,
  title,
  description,
  rows,
  loading,
  note,
}: {
  label: string;
  title: string;
  description: string;
  rows: EffortRow[] | null;
  loading: string;
  note?: string;
}) {
  return (
    <Panel className="p-6">
      <div className={eyebrow}>{label}</div>
      <h2 className="my-2 text-xl">{title}</h2>
      <p className="text-[13px] leading-relaxed text-muted">{description}</p>
      <div className="mt-5">
        {rows?.map((row) => (
          <div
            key={row.distance}
            className="flex items-center justify-between gap-3 border-t border-line py-3 text-[13px]"
          >
            <span className="font-bold text-forest">{row.distance}</span>
            {row.href ? (
              <a className="flex flex-col text-right text-leaf hover:underline" href={row.href}>
                <strong>{row.value}</strong>
                <small className="mt-1 text-[10px] text-subtle">{row.detail}</small>
              </a>
            ) : (
              <span className="text-subtle">{row.missing}</span>
            )}
          </div>
        )) ?? <div className="text-subtle">{loading}</div>}
      </div>
      {note && <p className="mt-4 text-[10px] text-subtle">{note}</p>}
    </Panel>
  );
}
