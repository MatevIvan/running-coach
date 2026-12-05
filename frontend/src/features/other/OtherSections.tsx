import type { ReactNode } from "react";
import { duration, shortDate } from "../../api/client";
import { eyebrow, Panel } from "../../components/ui";

export type RecoveryDay = {
  date: string;
  sleep_duration_min: number | null;
  sleep_score: number | null;
  deep_min: number | null;
  light_min: number | null;
  rem_min: number | null;
  awake_min: number | null;
  hrv_ms: number | null;
  resting_hr_bpm: number | null;
  training_readiness: number | null;
  body_battery_am: number | null;
  stress_avg: number | null;
};
export type Metric = keyof Pick<
  RecoveryDay,
  | "sleep_duration_min"
  | "sleep_score"
  | "hrv_ms"
  | "resting_hr_bpm"
  | "training_readiness"
  | "body_battery_am"
  | "stress_avg"
>;

export function latest(days: RecoveryDay[], field: Metric): { date: string; value: number } | null {
  const found = [...days].reverse().find((day) => day[field] != null);
  return found ? { date: found.date, value: found[field]! } : null;
}

export function RunningStatCard({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note: string;
}) {
  return (
    <Panel className="flex flex-col gap-2 p-5">
      <span className="text-[11px] font-bold text-muted">{label}</span>
      <strong className="text-[24px] tracking-tight text-leaf sm:text-[28px]">{value}</strong>
      <small className="text-[10px] text-subtle">{note}</small>
    </Panel>
  );
}

export function TrendChart({
  days,
  field,
  maximum,
  label,
  formatter,
}: {
  days: RecoveryDay[];
  field: Metric;
  maximum: number;
  label: string;
  formatter: (value: number) => string;
}) {
  return (
    <div className="mt-5 w-full overflow-x-auto">
      <div
        className="flex h-[145px] items-end gap-0.5 border-b border-line"
        role="img"
        aria-label={`${label} trend; missing days are gaps`}
        style={{ minWidth: Math.max(300, days.length * 8) }}
      >
        {days.map((day) => (
          <div
            key={day.date}
            className="flex h-full min-w-[3px] flex-1 items-end"
            title={`${shortDate(day.date)}: ${day[field] == null ? "No reading" : formatter(day[field]!)}`}
          >
            <div
              className={`min-h-[2px] w-full rounded-t-sm ${day[field] == null ? "bg-line" : "bg-green-400"}`}
              style={{
                height: `${day[field] == null ? 2 : Math.max(4, Math.min(100, (day[field]! / maximum) * 100))}%`,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-subtle">
        <span>{days[0] && shortDate(days[0].date)}</span>
        <span>{days.at(-1) && shortDate(days.at(-1)!.date)}</span>
      </div>
    </div>
  );
}

export function SleepMetricCard({
  days,
  field,
  label,
  formatter,
  maximum,
}: {
  days: RecoveryDay[];
  field: "sleep_duration_min" | "sleep_score";
  label: string;
  formatter: (value: number) => string;
  maximum: number;
}) {
  const reading = latest(days, field);
  return (
    <Panel className="min-w-0 p-6">
      <div className={eyebrow}>{label.toUpperCase()}</div>
      <h2 className="my-2 text-xl">{reading ? formatter(reading.value) : "No reading"}</h2>
      <p className="text-[13px] leading-relaxed text-muted">
        {reading
          ? `Latest reading · ${shortDate(reading.date)}`
          : `No ${label.toLowerCase()} in this range.`}
      </p>
      <TrendChart days={days} field={field} maximum={maximum} label={label} formatter={formatter} />
    </Panel>
  );
}

const stageColors = {
  deep_min: "bg-cyan-800",
  light_min: "bg-emerald-300",
  rem_min: "bg-indigo-400",
} as const;

export function SleepStages({ days }: { days: RecoveryDay[] }) {
  const fields = ["deep_min", "light_min", "rem_min"] as const;
  const stages = fields.map((field) => ({
    field,
    average: Math.round(
      days.reduce((sum, day) => sum + (day[field] ?? 0), 0) /
        Math.max(1, days.filter((day) => day[field] != null).length),
    ),
  }));
  const hasStages = days.some(
    (day) => day.deep_min != null || day.light_min != null || day.rem_min != null,
  );
  const stageTotal = stages.reduce((sum, stage) => sum + stage.average, 0);
  return (
    <Panel className="min-w-0 p-6">
      <div className={eyebrow}>SLEEP STAGES</div>
      <h2 className="my-2 text-xl">Average recorded night</h2>
      <p className="text-[13px] leading-relaxed text-muted">
        {hasStages
          ? "Stage averages use only days with a reading."
          : "No stage readings in this range."}
      </p>
      {hasStages && (
        <>
          <div className="my-6 flex h-[22px] overflow-hidden rounded-lg bg-soft">
            {stages.map((stage) => (
              <span
                key={stage.field}
                className={stageColors[stage.field]}
                style={{ width: `${stageTotal ? (stage.average / stageTotal) * 100 : 0}%` }}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] capitalize text-muted">
            {stages.map((stage) => (
              <div key={stage.field} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${stageColors[stage.field]}`} />
                {stage.field.split("_")[0]} · {duration(stage.average * 60)}
              </div>
            ))}
          </div>
        </>
      )}
    </Panel>
  );
}
