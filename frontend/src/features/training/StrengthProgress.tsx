import { useEffect, useState } from "react";
import { getJson, shortDate } from "../../api/client";
import { Panel, StateMessage } from "../../components/ui";
import type { Exercise } from "./training";

type ExerciseChoice = Pick<Exercise, "key" | "name" | "measurement">;
type Point = { date: string; value: number; reps?: number; weight?: number | null; weight_unit?: "lb" | "kg" | null };
type Progress = {
  weeks: { starts_on: string; strength: number; mobility: number }[];
  exercises: ExerciseChoice[];
  selected: ExerciseChoice | null;
  points: Point[];
};

function pointLabel(point: Point, measurement: ExerciseChoice["measurement"]) {
  if (measurement === "load") return `${point.weight} ${point.weight_unit} × ${point.reps} reps`;
  return measurement === "duration" ? `${point.value} sec` : `${point.value} reps`;
}

function ExerciseChart({ points, exercise }: { points: Point[]; exercise: ExerciseChoice }) {
  if (!points.length) return null;
  const weighted = exercise.measurement === "load";
  const unit = weighted ? "lb" : exercise.measurement === "duration" ? "sec" : "reps";
  const values = points.map((point) => weighted ? point.value / 0.45359237 : point.value);
  const ceiling = Math.ceil(Math.max(...values) / 4) * 4;
  const dates = points.map((point) => new Date(`${point.date}T12:00:00Z`).getTime());
  const span = dates[dates.length - 1] - dates[0];
  const x = (index: number) => span ? 53 + (dates[index] - dates[0]) * 585 / span : 345;
  const y = (value: number) => 158 - (value / ceiling) * 126;
  return (
    <svg viewBox="0 0 662 189" className="my-3 w-full overflow-visible" role="img"
      aria-label={`${exercise.name} history in ${unit}. Recorded values are listed below.`}>
      <text x="5" y="16" fill="#5e7168" fontSize="11">{unit}</text>
      {[0, 1, 2, 3, 4].map((tick) => {
        const value = (ceiling / 4) * tick;
        return <g key={tick}>
          <line x1="40" y1={y(value)} x2="643" y2={y(value)} stroke="#e2eae2" />
          <text x="5" y={y(value) + 4} fill="#5e7168" fontSize="11">{value}</text>
        </g>;
      })}
      {points.length > 1 && <polyline points={values.map((value, index) => `${x(index)},${y(value)}`).join(" ")}
        fill="none" stroke="#24573e" strokeWidth="2.5" />}
      {points.map((point, index) => (
        <circle key={point.date} cx={x(index)} cy={y(values[index])} r="4" fill="#24573e">
          <title>{shortDate(point.date)} · {pointLabel(point, exercise.measurement)}</title>
        </circle>
      ))}
      <text x={x(0)} y="180" textAnchor={points.length === 1 ? "middle" : "start"} fill="#5e7168" fontSize="11">{shortDate(points[0].date)}</text>
      {points.length > 1 && <text x="638" y="180" textAnchor="end" fill="#5e7168" fontSize="11">{shortDate(points[points.length - 1].date)}</text>}
    </svg>
  );
}

export default function StrengthProgress() {
  const [exercise, setExercise] = useState("");
  const [weeks, setWeeks] = useState("12");
  const [data, setData] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getJson<Progress>(`/api/training/progress?weeks=${weeks}${exercise ? `&exercise=${encodeURIComponent(exercise)}` : ""}`, controller.signal)
      .then((result) => { if (!controller.signal.aborted) { setData(result); setLoading(false); } })
      .catch(() => {
        if (!controller.signal.aborted) { setError("Strength and mobility data is unavailable."); setLoading(false); }
      });
    return () => controller.abort();
  }, [exercise, weeks]);
  const weeklyMax = Math.max(1, ...(data?.weeks.map((week) => Math.max(week.strength, week.mobility)) ?? []));
  return (
    <div className="space-y-4">
      <Panel className="p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-forest">Weekly workout counts</h2>
            <p className="mt-1 text-sm text-muted">A mixed workout counts in both groups.</p>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">Range
            <select value={weeks} onChange={(event) => { setWeeks(event.target.value); setExercise(""); }}
              className="rounded-lg border border-line px-2 py-1.5">
              <option value="4">4 weeks</option><option value="12">12 weeks</option><option value="26">26 weeks</option>
            </select>
          </label>
        </div>
        {error && <StateMessage error>{error}</StateMessage>}
        {loading && <p className="mt-3 text-sm text-muted">Loading workout progress…</p>}
        {!loading && !error && data && (
          <>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted" aria-hidden="true">
              <span><i className="mr-1 inline-block size-2 rounded-sm bg-leaf" />Strength</span>
              <span><i className="mr-1 inline-block size-2 rounded-sm bg-teal-500" />Mobility</span>
            </div>
            <div className="flex items-end gap-1 overflow-x-auto pt-2 pb-1 sm:gap-2" role="list" aria-label="Workouts by week">
              {data.weeks.map((week, index) => (
                <div key={week.starts_on} role="listitem" tabIndex={0}
                  title={`Week of ${shortDate(week.starts_on)}: ${week.strength} strength, ${week.mobility} mobility`}
                  aria-label={`Week of ${shortDate(week.starts_on)}: ${week.strength} strength, ${week.mobility} mobility`}
                  className="min-w-6 flex-1 rounded text-center focus-visible:outline-2 focus-visible:outline-leaf">
                  <span className="flex h-20 items-end justify-center gap-0.5 border-b border-line" aria-hidden="true">
                    <i className="w-2 rounded-t bg-leaf sm:w-3" style={{ height: `${week.strength / weeklyMax * 100}%` }} />
                    <i className="w-2 rounded-t bg-teal-500 sm:w-3" style={{ height: `${week.mobility / weeklyMax * 100}%` }} />
                  </span>
                  <span className="block h-4 text-[9px] whitespace-nowrap text-muted">
                    {(data.weeks.length <= 4 || index % Math.ceil(data.weeks.length / 5) === 0) && shortDate(week.starts_on)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>
      {!error && data && (
        <Panel className="p-4 sm:p-6">
          <h2 className="text-lg font-bold text-forest">Exercise history</h2>
          {!data.exercises.length ? (
            <p className="mt-2 text-sm text-muted">No workout sets recorded in this range. <a className="text-leaf underline" href="/training">Log a workout</a>.</p>
          ) : (
            <>
              <label className="mt-3 flex flex-wrap items-center gap-2 text-sm font-semibold">Exercise
                <select value={exercise || data.selected?.key || ""} onChange={(event) => setExercise(event.target.value)}
                  className="max-w-full rounded-lg border border-line px-2 py-1.5">
                  {data.exercises.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
                </select>
              </label>
              {!loading && data.selected && (
                <>
                  <p className="mt-3 text-sm text-muted">{data.selected.measurement === "load"
                    ? "Heaviest set per day. The chart uses pounds and the log keeps the entered unit."
                    : data.selected.measurement === "duration" ? "Total logged time per day." : "Most reps in one set per day."}</p>
                  <ExerciseChart points={data.points} exercise={data.selected} />
                  <table className="w-full text-left text-sm">
                    <thead className="text-muted"><tr><th className="border-b border-line p-2">Date</th><th className="border-b border-line p-2">Recorded result</th></tr></thead>
                    <tbody>{[...data.points].reverse().map((point) => (
                      <tr key={point.date}><td className="border-b border-line p-2"><time dateTime={point.date}>{shortDate(point.date)}</time></td>
                        <td className="border-b border-line p-2 font-semibold">{pointLabel(point, data.selected!.measurement)}</td></tr>
                    ))}</tbody>
                  </table>
                </>
              )}
            </>
          )}
        </Panel>
      )}
    </div>
  );
}
