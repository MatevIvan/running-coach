import { useEffect, useRef, useState, type FormEvent } from "react";
import { getJson, shortDate } from "../../api/client";
import { Panel, StateMessage } from "../../components/ui";
import { saveWorkout, type Exercise, type LogItem, type TrainingSession, type WorkoutInput, type WorkoutLog, type WorkoutSet } from "./training";

const field = "rounded-lg border border-line bg-white px-2.5 py-2 text-sm";
const secondary = "rounded-lg border border-line px-3 py-2 text-sm font-semibold text-leaf hover:bg-soft";

type SetDraft = { id: number; reps: string; weight: string; unit: "lb" | "kg"; duration: string };
type ExerciseDraft = { id: number; slot: number | null; options: Exercise[]; exercise: Exercise; sets: SetDraft[] };
export type ExerciseToLog = {
  planItemId: number | null;
  exercise: Exercise;
  options: Exercise[];
  recorded?: LogItem;
};

function setInput(set: SetDraft, exercise: Exercise): WorkoutSet | null {
  if (!set.reps && !set.weight && !set.duration) return null;
  const reps = Number(set.reps);
  const weight = Number(set.weight);
  const seconds = Number(set.duration);
  if (exercise.measurement === "duration") {
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600)
      throw new Error(`${exercise.name}: enter a duration between 1 and 3600 seconds.`);
    return { duration_s: seconds, reps: null, weight: null, weight_unit: null };
  }
  if (!Number.isInteger(reps) || reps < 1 || reps > 1000)
    throw new Error(`${exercise.name}: enter between 1 and 1000 reps.`);
  if (exercise.measurement === "load" && (!Number.isFinite(weight) || weight <= 0 || weight > 5000))
    throw new Error(`${exercise.name}: enter a positive weight.`);
  return {
    reps, duration_s: null,
    weight: exercise.measurement === "load" ? weight : null,
    weight_unit: exercise.measurement === "load" ? set.unit : null,
  };
}

export default function WorkoutEditor({ session, log, day, today, only, onSave, onClose }: {
  session: TrainingSession | null;
  log: WorkoutLog | null;
  day: string;
  today: string;
  only?: ExerciseToLog;
  onSave: (log: WorkoutLog) => void;
  onClose: () => void;
}) {
  const sequence = useRef(0);
  const workoutId = useRef(log?.id ?? "");
  const blank = (unit: "lb" | "kg" = "lb"): SetDraft => ({ id: ++sequence.current, reps: "", weight: "", unit, duration: "" });
  const [rows, setRows] = useState<ExerciseDraft[]>(() => {
    const prior = log?.items ?? [];
    const makeRow = (exercise: Exercise, slot: number | null, options: Exercise[], sets: WorkoutLog["items"][number]["sets"] = []) => ({
      id: ++sequence.current, slot, exercise, options,
      sets: sets.length ? sets.map((set) => ({
        id: ++sequence.current, reps: set.reps?.toString() ?? "", weight: set.weight?.toString() ?? "",
        duration: set.duration_s?.toString() ?? "", unit: set.weight_unit ?? "lb" as const,
      })) : [blank()],
    });
    if (only) return [makeRow(only.exercise, only.planItemId, only.options, only.recorded?.sets)];
    const planned = (session?.items ?? []).filter((item) => item.options.length || prior.some((entry) => entry.plan_item_id === item.id));
    const fromPlan = planned.map((item) => {
      const saved = prior.find((entry) => entry.plan_item_id === item.id);
      const exercise = saved?.exercise ?? item.options[0];
      const options = item.options.some((option) => option.key === exercise.key)
        ? item.options : [...item.options, exercise];
      return makeRow(exercise, item.id, options, saved?.sets);
    });
    return [...fromPlan, ...prior
      .filter((item) => !planned.some((planItem) => planItem.id === item.plan_item_id))
      .map((item) => makeRow(item.exercise, item.plan_item_id, [item.exercise], item.sets))];
  });
  const [date, setDate] = useState(log?.performed_on ?? (day <= today ? day : today));
  const [library, setLibrary] = useState<Exercise[] | null>(null);
  const [selected, setSelected] = useState("");
  const [libraryError, setLibraryError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isPlanned = session !== null || log?.plan_session_id != null;
  useEffect(() => {
    if (isPlanned || only) return;
    const controller = new AbortController();
    getJson<{ exercises: Exercise[] }>("/api/training/library", controller.signal)
      .then((data) => setLibrary(data.exercises))
      .catch(() => { if (!controller.signal.aborted) setLibraryError("Exercise library is unavailable."); });
    return () => controller.abort();
  }, [isPlanned, only]);

  const changeRow = (id: number, change: (row: ExerciseDraft) => ExerciseDraft) => {
    setRows((previous) => previous.map((row) => row.id === id ? change(row) : row));
  };
  const changeSet = (rowId: number, id: number, value: Partial<SetDraft>) => {
    changeRow(rowId, (row) => ({
      ...row, sets: row.sets.map((set) => set.id === id ? { ...set, ...value } : set),
    }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const items: WorkoutInput["items"] = rows.flatMap((row) => {
        const sets = row.sets.map((set) => setInput(set, row.exercise)).filter((set) => set !== null);
        return sets.length ? [{
          exercise_key: row.exercise.key, plan_item_id: row.slot, sets,
          ...(only?.recorded ? { workout_item_id: only.recorded.id } : {}),
        }] : [];
      });
      if (!items.length) throw new Error("Enter at least one set before saving.");
      if (!workoutId.current) workoutId.current = crypto.randomUUID();
      const saved = await saveWorkout(workoutId.current, {
        plan_session_id: session?.id ?? log?.plan_session_id ?? null, performed_on: date, items,
      }, Boolean(only));
      onSave(saved);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not save the workout.");
    } finally {
      setSaving(false);
    }
  };

  const form = (
      <form onSubmit={save} aria-label={only ? `Log sets for ${only.exercise.name}` : log ? "Edit workout log" : "Log workout"}>
        {!only && <h3 className="mb-3 text-lg font-bold">{log ? "Edit workout log" : isPlanned ? "Log scheduled workout" : "Log an unscheduled workout"}</h3>}
        {error && <StateMessage error>{error}</StateMessage>}
        <fieldset disabled={saving} className="space-y-4 disabled:opacity-70">
          {only && log ? <p className="text-sm text-muted">Workout date · {shortDate(log.performed_on)}</p> : (
            <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              Date performed <input required type="date" max={today} className={field} value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
          )}
          {isPlanned && !only && <p className="text-sm text-muted">Leave sets blank for exercises you skipped. Changing the exercise clears that row’s sets.</p>}
          {!isPlanned && !only && (
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 gap-1 text-sm font-semibold">
                Exercise library
                <select className={`${field} max-w-full`} disabled={!library} value={selected} onChange={(event) => setSelected(event.target.value)}>
                  <option value="">{library ? "Select an exercise" : libraryError || "Loading exercises…"}</option>
                  {library?.map((exercise) => <option key={exercise.key} value={exercise.key}>{exercise.name}</option>)}
                </select>
              </label>
              <button
                className={secondary} type="button" disabled={!selected || rows.length >= 50}
                onClick={() => {
                  const exercise = library?.find((item) => item.key === selected);
                  if (!exercise) return;
                  const row = { id: ++sequence.current, slot: null, options: [exercise], exercise, sets: [blank()] };
                  setRows((previous) => [...previous, row]);
                  setSelected("");
                }}
              >
                Add exercise
              </button>
            </div>
          )}
          {rows.map((row) => (
            <div key={row.id} className="rounded-xl border border-line p-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                {row.options.length > 1 ? (
                  <label className="grid gap-1 text-xs font-semibold text-muted">
                    Exercise option
                    <select
                      className={field} value={row.exercise.key}
                      onChange={(event) => {
                        const exercise = row.options.find((item) => item.key === event.target.value);
                        if (exercise) {
                          const sets = [blank(row.sets[0]?.unit)];
                          changeRow(row.id, (previous) => ({ ...previous, exercise, sets }));
                        }
                      }}
                    >
                      {row.options.map((exercise) => <option key={exercise.key} value={exercise.key}>{exercise.name}</option>)}
                    </select>
                  </label>
                ) : <h4 className="font-semibold">{row.exercise.name}</h4>}
                {!isPlanned && !only && (
                  <button aria-label={`Remove ${row.exercise.name}`} className="rounded px-1 text-xs underline" type="button"
                    onClick={() => setRows((previous) => previous.filter((item) => item.id !== row.id))}>Remove exercise</button>
                )}
              </div>
              {row.exercise.form_cues && <p className="mb-2 text-xs text-muted">{row.exercise.form_cues}</p>}
              <div className="space-y-2">
                {row.sets.map((set, number) => {
                  const label = `${row.exercise.name} set ${number + 1}`;
                  return (
                    <div key={set.id} className="flex flex-wrap items-end gap-2 text-xs">
                      <span className="w-9 pb-2 font-semibold text-muted">Set {number + 1}</span>
                      {row.exercise.measurement === "duration" ? (
                        <label className="grid gap-1">Seconds <input aria-label={`${label} seconds`} className={`${field} w-24`} type="number" min="1" max="3600" value={set.duration}
                          onChange={(event) => changeSet(row.id, set.id, { duration: event.target.value })} /></label>
                      ) : (
                        <label className="grid gap-1">Reps <input aria-label={`${label} reps`} className={`${field} w-20`} type="number" min="1" max="1000" value={set.reps}
                          onChange={(event) => changeSet(row.id, set.id, { reps: event.target.value })} /></label>
                      )}
                      {row.exercise.measurement === "load" && (
                        <>
                          <label className="grid gap-1">Weight <input aria-label={`${label} weight`} className={`${field} w-20`} type="number" min="0" max="5000" step="any" value={set.weight}
                            onChange={(event) => changeSet(row.id, set.id, { weight: event.target.value })} /></label>
                          <label className="grid gap-1">Unit <select aria-label={`${label} unit`} className={field} value={set.unit}
                            onChange={(event) => changeSet(row.id, set.id, { unit: event.target.value as SetDraft["unit"] })}>
                            <option value="lb">lb</option><option value="kg">kg</option>
                          </select></label>
                        </>
                      )}
                      <button className="rounded p-2 text-xs underline" type="button" aria-label={`Remove ${label}`}
                        onClick={() => changeRow(row.id, (previous) => ({ ...previous, sets: previous.sets.filter((entry) => entry.id !== set.id) }))}>Remove set</button>
                    </div>
                  );
                })}
              </div>
              <button className="mt-2 rounded px-1 py-1 text-sm font-semibold text-leaf" type="button" disabled={row.sets.length >= 30}
                aria-label={`Add set for ${row.exercise.name}`} onClick={() => {
                  const set = blank(row.sets.at(-1)?.unit);
                  changeRow(row.id, (previous) => ({ ...previous, sets: [...previous.sets, set] }));
                }}>+ Add set</button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button className="rounded-lg bg-forest px-4 py-2 text-sm font-bold text-white" type="submit">
              {saving ? "Saving…" : only ? "Save exercise" : "Save workout"}
            </button>
            <button className={secondary} type="button" onClick={onClose}>Cancel</button>
          </div>
        </fieldset>
      </form>
  );
  return only ? <div className="border-t border-line p-3">{form}</div> : <Panel className="p-4 sm:p-5">{form}</Panel>;
}
