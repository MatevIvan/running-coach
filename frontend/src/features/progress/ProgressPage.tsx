import { useEffect, useState } from "react";
import { duration, getJson, shortDate } from "../../api/client";
import { activityPath } from "../../app/paths";
import { Page, PageHeader, StateMessage } from "../../components/ui";
import { EffortPanel, ProgressChart, StreakCard, type Progress } from "./ProgressSections";
import StrengthProgress from "../training/StrengthProgress";

type Effort = {
  distance: string;
  distance_m: number;
  elapsed_s: number;
  activity_id: string;
  activity_name: string;
  started_at: string;
};
type Efforts = {
  efforts: { distance: string; best: Effort | null }[];
  predictions: {
    distance: string;
    estimated_s: number | null;
    source: Effort | null;
    confidence: string | null;
  }[];
  method: string;
};

export default function ProgressPage() {
  const [view, setView] = useState<"running" | "strength">("running");
  const buttonClass = (active: boolean) =>
    `rounded-lg border px-3 py-2 text-sm font-semibold ${active ? "border-leaf bg-soft text-forest" : "border-line hover:bg-white"}`;
  return (
    <Page>
      <PageHeader label="THE BIG PICTURE" title="Progress" description="See your training accumulate, week by week." />
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Progress view">
        <button type="button" aria-pressed={view === "running"} className={buttonClass(view === "running")} onClick={() => setView("running")}>Running and cardio</button>
        <button type="button" aria-pressed={view === "strength"} className={buttonClass(view === "strength")} onClick={() => setView("strength")}>Strength &amp; Mobility</button>
      </div>
      {view === "running" ? <RunningProgress /> : <StrengthProgress />}
    </Page>
  );
}

function RunningProgress() {
  const [range, setRange] = useState("3m");
  const [sport, setSport] = useState("running");
  const [metric, setMetric] = useState("distance");
  const [data, setData] = useState<Progress | null>(null);
  const [efforts, setEfforts] = useState<Efforts | null>(null);
  const [effortsError, setEffortsError] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError("");
    getJson<Progress>(
      `/api/progress?range=${range}&sport=${encodeURIComponent(sport)}&metric=${metric}`,
      controller.signal,
    )
      .then(setData)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load progress.");
      });
    return () => controller.abort();
  }, [range, sport, metric]);
  useEffect(() => {
    const controller = new AbortController();
    getJson<Efforts>("/api/progress/efforts", controller.signal)
      .then(setEfforts)
      .catch(() => {
        if (!controller.signal.aborted) setEffortsError(true);
      });
    return () => controller.abort();
  }, []);

  const bestRows =
    efforts?.efforts.map(({ distance, best }) => ({
      distance,
      value: best ? duration(best.elapsed_s) : undefined,
      detail: best ? `${shortDate(best.started_at.slice(0, 10))} ↗` : undefined,
      href: best ? activityPath(best.activity_id) : undefined,
      missing: "No valid effort",
    })) ?? null;
  const predictionRows =
    efforts?.predictions.map(({ distance, source, estimated_s }) => ({
      distance,
      value: estimated_s == null ? undefined : duration(estimated_s),
      detail: source
        ? `From ${source.distance} · ${shortDate(source.started_at.slice(0, 10))} ↗`
        : undefined,
      href: source ? activityPath(source.activity_id) : undefined,
      missing: "Insufficient evidence",
    })) ?? null;

  return (
    <>
      {data?.coverage_start && <p className="mb-2 text-xs text-muted">Recorded since {shortDate(data.coverage_start)}</p>}
      {error && <StateMessage error>{error}</StateMessage>}
      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(215px,1fr)]">
        <ProgressChart
          data={data}
          range={range}
          sport={sport}
          metric={metric}
          onRange={setRange}
          onSport={setSport}
          onMetric={setMetric}
        />
        <StreakCard weeks={data?.streak_weeks ?? null} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <EffortPanel
          label="RUNNING MILESTONES"
          title="Best efforts"
          description="Fastest elapsed-time distance windows from available Garmin run records."
          rows={bestRows}
          loading={effortsError ? "Effort data unavailable." : "Loading efforts…"}
        />
        <EffortPanel
          label="PERFORMANCE EXTRAPOLATION"
          title="Race estimates"
          description="Training-derived estimates have low confidence and do not indicate readiness for an event."
          rows={predictionRows}
          loading={effortsError ? "Estimate data unavailable." : "Loading estimates…"}
          note={efforts?.method}
        />
      </div>
    </>
  );
}
