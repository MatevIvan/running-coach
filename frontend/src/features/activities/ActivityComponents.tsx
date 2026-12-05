import { useEffect, useState } from "react";
import { duration, getJson, miles } from "../../api/client";
import {
  eyebrow,
  MetricCell,
  Page,
  PageHeader,
  Panel,
  StateMessage,
  surface,
} from "../../components/ui";

export type Activity = {
  id: string;
  name: string;
  sport: string;
  sub_sport: string | null;
  started_at: string;
  distance_m: number | null;
  elapsed_s: number | null;
  moving_s: number | null;
  avg_hr_bpm: number | null;
  ascent_m: number | null;
  has_route: boolean;
  has_records?: boolean;
};
type Detail = Activity & {
  description: string | null;
  max_hr_bpm: number | null;
  avg_cadence: number | null;
  descent_m: number | null;
  calories: number | null;
  training_effect: number | null;
  anaerobic_training_effect: number | null;
  splits: { mile: number; elapsed_s: number }[];
  review: { outcome: string | null; rpe: number | null; reviewed_at: string } | null;
};

export function activityDate(value: string): string {
  return new Date(value.replace(" ", "T")).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

const routeUrl = (id: string) => `/api/activities/${encodeURIComponent(id)}/route.svg`;

export function ActivityCard({ activity, href }: { activity: Activity; href: string }) {
  return (
    <a
      className={`${surface} flex w-full items-center gap-3 bg-white p-3 text-left text-ink no-underline hover:border-green-300 hover:shadow-md sm:gap-5`}
      href={href}
    >
      <div className="grid h-[85px] w-[90px] shrink-0 place-items-center overflow-hidden rounded-xl bg-soft text-[11px] text-subtle sm:h-[100px] sm:w-[150px]">
        {activity.has_route ? (
          <img
            loading="lazy"
            src={routeUrl(activity.id)}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          <span>Route unavailable</span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className={eyebrow}>
          {activity.sport.toUpperCase()} · {activityDate(activity.started_at).toUpperCase()}
        </div>
        <h2 className="my-2 text-[15px] tracking-tight sm:text-lg">{activity.name}</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-muted sm:text-xs">
          <span>{miles(activity.distance_m)}</span>
          <span>{duration(activity.elapsed_s)}</span>
          {activity.avg_hr_bpm != null && <span>{activity.avg_hr_bpm} bpm avg</span>}
          {activity.has_records === false && <span>Summary only</span>}
        </div>
      </div>
      <span className="hidden self-start p-2 text-xl text-leaf sm:block" aria-hidden="true">
        ↗
      </span>
    </a>
  );
}

export function ActivityDetail({ id, backHref }: { id: string; backHref: string }) {
  const [data, setData] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    getJson<Detail>(`/api/activities/${encodeURIComponent(id)}`, controller.signal)
      .then(setData)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load activity.");
      });
    return () => controller.abort();
  }, [id]);

  return (
    <Page>
      <a className="mb-6 inline-block text-xs font-extrabold text-leaf hover:underline" href={backHref}>
        ← All activities
      </a>
      {error && <StateMessage error>{error}</StateMessage>}
      {!data && !error && <StateMessage>Loading activity…</StateMessage>}
      {data && (
        <>
          <PageHeader
            label={`${data.sport.toUpperCase()} · ${activityDate(data.started_at).toUpperCase()}`}
            title={data.name}
            description={
              data.sub_sport && data.sub_sport !== "generic" ? data.sub_sport : "Recorded activity"
            }
          />
          {data.has_records === false && (
            <div className="mb-5 rounded-lg border border-amber-200 bg-warning px-4 py-3 text-xs leading-relaxed text-warning-ink">
              Summary only: detailed records were not imported. This activity is excluded from
              progress charts and running totals.
            </div>
          )}
          <div className="mb-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Panel className="h-[220px] overflow-hidden sm:h-[260px] lg:h-[315px]">
              {data.has_route ? (
                <img
                  src={routeUrl(data.id)}
                  alt={`Location-free route trace for ${data.name}`}
                  className="size-full object-cover"
                />
              ) : (
                <div className="grid size-full place-items-center text-[13px] text-subtle">
                  Route trace unavailable
                </div>
              )}
            </Panel>
            <Panel className="grid grid-cols-2 gap-x-4 p-5">
              <MetricCell label="Distance" value={miles(data.distance_m)} />
              <MetricCell label="Elapsed" value={duration(data.elapsed_s)} />
              <MetricCell label="Moving" value={duration(data.moving_s)} />
              <MetricCell
                label="Average HR"
                value={data.avg_hr_bpm == null ? "—" : `${data.avg_hr_bpm} bpm`}
              />
              <MetricCell
                label="Max HR"
                value={data.max_hr_bpm == null ? "—" : `${data.max_hr_bpm} bpm`}
              />
              <MetricCell
                label="Climb"
                value={data.ascent_m == null ? "—" : `${Math.round(data.ascent_m * 3.28084)} ft`}
              />
              <MetricCell label="Cadence (device)" value={data.avg_cadence ?? "—"} />
              <MetricCell label="Training effect" value={data.training_effect ?? "—"} />
            </Panel>
          </div>
          {data.description && (
            <Panel className="mb-4 p-6">
              <div className={eyebrow}>DEVICE DESCRIPTION</div>
              <p className="mt-3 text-[13px] leading-relaxed text-muted">{data.description}</p>
            </Panel>
          )}
          {data.review && (
            <Panel className="mb-4 p-6">
              <div className={eyebrow}>COACHING REVIEW</div>
              <h2 className="my-2 text-xl">What this run showed</h2>
              <p className="text-[13px] leading-relaxed text-muted">
                {data.review.outcome || "No summary was recorded."}
              </p>
              {data.review.rpe != null && (
                <div className="text-[11px] font-bold text-muted">
                  Reported RPE {data.review.rpe}/10
                </div>
              )}
            </Panel>
          )}
          {data.splits.length > 0 && (
            <Panel className="p-6">
              <div className={eyebrow}>RECORD-DERIVED SPLITS</div>
              <h2 className="my-2 text-xl">Mile splits</h2>
              <div className="max-w-lg">
                {data.splits.map((split) => (
                  <div
                    key={split.mile}
                    className="flex justify-between border-t border-line py-2.5 text-[13px]"
                  >
                    <span className="text-muted">Mile {split.mile}</span>
                    <strong>{duration(split.elapsed_s)}</strong>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </>
      )}
    </Page>
  );
}
