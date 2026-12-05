import { useEffect, useState } from "react";
import { getJson, miles, shortDate } from "../../api/client";
import {
  eyebrow,
  Page,
  PageHeader,
  Panel,
  RangePicker,
  SelectField,
  StateMessage,
} from "../../components/ui";
import {
  latest,
  RunningStatCard,
  SleepMetricCard,
  SleepStages,
  TrendChart,
  type Metric,
  type RecoveryDay,
} from "./OtherSections";

type OtherData = {
  as_of: string;
  range: string;
  days: RecoveryDay[];
  totals: {
    run_count: number;
    distance_m: number;
    duration_s: number;
    ascent_m: number;
    longest_m: number;
    summary_only_excluded?: number;
  };
  coverage_start: string | null;
  latest_run_at: string | null;
  source_note: string;
};
const recoveryLabels: Record<Metric, string> = {
  sleep_duration_min: "Sleep duration",
  sleep_score: "Sleep score",
  hrv_ms: "HRV",
  resting_hr_bpm: "Resting HR",
  training_readiness: "Readiness",
  body_battery_am: "Body Battery",
  stress_avg: "Stress",
};
const recoveryOptions: Metric[] = [
  "hrv_ms",
  "resting_hr_bpm",
  "training_readiness",
  "body_battery_am",
  "stress_avg",
];

export default function OtherPage() {
  const [range, setRange] = useState("1m");
  const [data, setData] = useState<OtherData | null>(null);
  const [error, setError] = useState("");
  const [recoveryMetric, setRecoveryMetric] = useState<Metric>("hrv_ms");
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    getJson<OtherData>(`/api/other?range=${range}`, controller.signal)
      .then(setData)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load recovery data.");
      });
    return () => controller.abort();
  }, [range]);

  const days = data?.days ?? [];
  const recovery = latest(days, recoveryMetric);
  const recoveryMaximum: Record<Metric, number> = {
    sleep_duration_min: 600,
    sleep_score: 100,
    hrv_ms: Math.max(100, ...days.map((day) => day.hrv_ms ?? 0)),
    resting_hr_bpm: 100,
    training_readiness: 100,
    body_battery_am: 100,
    stress_avg: 100,
  };

  return (
    <Page>
      <PageHeader
        label="THE REST OF THE PICTURE"
        title="Other"
        description="Sleep, recovery, and recorded running totals."
        badge={data?.coverage_start ? `Runs since ${shortDate(data.coverage_start)}` : undefined}
      />
      {error && <StateMessage error>{error}</StateMessage>}
      {!data && !error && <StateMessage>Loading recovery data…</StateMessage>}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <RunningStatCard
              label="Total running"
              value={miles(data.totals.distance_m)}
              note="Recorded in GarminDB"
            />
            <RunningStatCard
              label="Runs"
              value={data.totals.run_count}
              note={`Since ${data.coverage_start ? shortDate(data.coverage_start) : "first record"}`}
            />
            <RunningStatCard
              label="Time on feet"
              value={`${Math.round(data.totals.duration_s / 3600)} hr`}
              note="Elapsed activity time"
            />
            <RunningStatCard
              label="Longest run"
              value={miles(data.totals.longest_m)}
              note="Recorded distance"
            />
          </div>
          <RangePicker
            label="Recovery range"
            options={["1m", "3m", "6m", "1y"]}
            value={range}
            onChange={setRange}
          />
          <div className="mb-4 grid gap-4 md:grid-cols-2">
            <SleepMetricCard
              days={days}
              field="sleep_duration_min"
              label="Sleep duration"
              maximum={600}
              formatter={(value) => `${(value / 60).toFixed(1)} hours`}
            />
            <SleepMetricCard
              days={days}
              field="sleep_score"
              label="Sleep score"
              maximum={100}
              formatter={(value) => `${value} / 100`}
            />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <SleepStages days={days} />
            <Panel className="min-w-0 p-6">
              <div className={eyebrow}>RECOVERY TRENDS</div>
              <div className="flex items-center justify-between gap-3">
                <h2 className="my-2 text-xl">{recoveryLabels[recoveryMetric]}</h2>
                <SelectField
                  label="Metric"
                  value={recoveryMetric}
                  onChange={(value) => setRecoveryMetric(value as Metric)}
                  options={recoveryOptions.map((value) => ({
                    value,
                    label: recoveryLabels[value],
                  }))}
                />
              </div>
              <p className="text-[13px] leading-relaxed text-muted">
                {recovery
                  ? `Latest: ${Math.round(recovery.value)} · ${shortDate(recovery.date)}`
                  : "No reading in this range."}
              </p>
              <TrendChart
                days={days}
                field={recoveryMetric}
                maximum={recoveryMaximum[recoveryMetric]}
                label={recoveryLabels[recoveryMetric]}
                formatter={(value) => `${Math.round(value)}`}
              />
            </Panel>
          </div>
          <p className="mt-4 text-[11px] leading-relaxed text-subtle">
            {data.source_note}
            {data.totals.summary_only_excluded
              ? ` ${data.totals.summary_only_excluded} summary-only run excluded from totals pending record verification.`
              : ""}
          </p>
        </>
      )}
    </Page>
  );
}
