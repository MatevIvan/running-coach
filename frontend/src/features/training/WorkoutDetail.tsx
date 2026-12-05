import { useState } from "react";
import { duration, miles, shortDate } from "../../api/client";
import { Panel } from "../../components/ui";
import ExerciseGuide from "./ExerciseGuide";
import MuscleMap from "./MuscleMap";
import WorkoutEditor from "./WorkoutEditor";
import { isGym, setLabel, type Exercise, type LogItem, type PreparationStep, type TrainingSession, type WorkoutLog } from "./training";

type Row = { key: string; planItemId: number | null; exercise: Exercise; instructions?: string | null; recorded?: LogItem; alternatives: Exercise[] };
type Interaction = { exercise?: string; muscles: string[] };

function ExerciseForm({ exercise }: { exercise: Exercise }) {
  return (
    <div className="space-y-2">
      <p>{exercise.description}</p>
      <p><strong>Form cues</strong> {exercise.form_cues}</p>
      {exercise.equipment && <p><strong>Equipment</strong> {exercise.equipment}</p>}
      <p><strong>Muscles</strong> {exercise.muscles.map((muscle) => muscle.name).join(", ")}</p>
      <ExerciseGuide exercise={exercise} />
    </div>
  );
}

function PreparationSection({ title, steps }: { title: string; steps?: PreparationStep[] }) {
  if (!steps?.length) return null;
  return (
    <section className="my-4 rounded-xl border border-line bg-canvas p-3">
      <h4 className="text-sm font-bold text-forest">{title}</h4>
      <ul className="mt-2 space-y-2 text-sm text-muted">
        {steps.map(({ instructions, exercise }, index) => (
          <li key={index}>
            {instructions}
            {exercise && (
              <details className="mt-1 rounded-lg border border-line bg-white px-2 py-1.5">
                <summary className="cursor-pointer text-xs font-semibold text-leaf">Show form · {exercise.name}</summary>
                <div className="mt-2"><ExerciseForm exercise={exercise} /></div>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function WorkoutDetail({ session, log, day, today, onEdit, onExerciseSave, onShowRecorded }: {
  session: TrainingSession | null;
  log: WorkoutLog | null;
  day: string;
  today: string;
  onEdit: () => void;
  onExerciseSave: (log: WorkoutLog) => void;
  onShowRecorded?: () => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [selectedMuscle, setSelectedMuscle] = useState<string | null>(null);
  const [pointer, setPointer] = useState<Interaction | null>(null);
  const [focus, setFocus] = useState<Interaction | null>(null);
  const [editingExercise, setEditingExercise] = useState<string | null>(null);
  const [savedExercise, setSavedExercise] = useState<string | null>(null);
  const planned = session?.items ?? [];
  const plannedRows = planned.flatMap((item): Row[] => {
    const recorded = log?.items.find((entry) => entry.plan_item_id === item.id);
    const exercise = recorded?.exercise ?? item.options[0];
    if (!exercise) return [];
    const matches = item.options.some((option) => option.key === exercise.key);
    return [{
      key: `plan-${item.id}`, planItemId: item.id, exercise, recorded,
      instructions: matches ? item.instructions : undefined,
      alternatives: matches ? item.options : [...item.options, exercise],
    }];
  });
  const rows: Row[] = [...plannedRows, ...(log?.items ?? [])
    .filter((item) => !plannedRows.some((row) => row.planItemId === item.plan_item_id))
    .map((item) => ({
      key: `log-${item.id}`, planItemId: item.plan_item_id, exercise: item.exercise,
      recorded: item, alternatives: [item.exercise],
    }))];
  const muscles = Array.from(new Map(rows.flatMap((row) => row.exercise.muscles).map((muscle) => [muscle.key, muscle])).values());
  const interaction = pointer ?? focus ?? (selectedMuscle ? { muscles: [selectedMuscle] } : null);
  const emphasized = interaction?.muscles ?? muscles.map((muscle) => muscle.key);
  const toggleMuscle = (key: string) => setSelectedMuscle((previous) => previous === key ? null : key);
  const muscleInteraction = (key: string | null) => key ? { muscles: [key] } : null;
  const intro = [session?.target_distance_m == null ? null : miles(session.target_distance_m),
    session?.target_duration_s == null ? null : duration(session.target_duration_s),
    session?.intensity].filter(Boolean).join(" · ");
  const editable = Boolean(log || (session && isGym(session.type) && rows.length && !["superseded", "cancelled"].includes(session.status)));
  const activeScheduledWorkout = session && isGym(session.type) && !["superseded", "cancelled"].includes(session.status);
  const moved = onShowRecorded && log && session && session.date !== log.performed_on;

  return (
    <Panel className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xl font-bold text-forest">{session?.title ?? log?.title}</h3>
          <p className="mt-1 text-sm text-muted">
            {log ? `Logged ${shortDate(log.performed_on)}` : session?.status === "planned" ? "Planned" : session?.status}
            {intro && ` · ${intro}`}
          </p>
        </div>
        {editable && (
          <button className="rounded-lg bg-forest px-3 py-2 text-sm font-bold text-white disabled:opacity-60"
            type="button" disabled={editingExercise !== null} onClick={onEdit}>
            {log ? "Edit log" : "Log this workout"}
          </button>
        )}
      </div>
      {log && plannedRows.length > 0 && (
        <p className="mb-3 text-sm font-semibold text-muted">{plannedRows.filter((row) => row.recorded).length} of {plannedRows.length} planned exercises logged</p>
      )}
      {moved && <button type="button" className="mb-3 text-sm font-semibold text-leaf underline" onClick={onShowRecorded}>View on {shortDate(log.performed_on)}</button>}
      <PreparationSection title="Warm-up" steps={session?.preparation?.warmup} />
      {session?.notes && <p className="mb-4 text-sm leading-relaxed text-muted">{session.notes}</p>}
      {rows.length > 0 && (
        <div className="max-w-[520px]">
          <h4 className="mb-2 text-sm font-bold">{log && !plannedRows.length ? "Muscles worked" : "Target muscles"}</h4>
          <MuscleMap
            muscles={muscles} emphasized={emphasized} selected={selectedMuscle}
            onHover={(key) => setPointer(muscleInteraction(key))}
            onFocus={(key) => setFocus(muscleInteraction(key))}
            onSelect={toggleMuscle}
          />
        </div>
      )}
      <div className="mt-3 space-y-2">
        {rows.map((row) => {
          const rowInteraction = { exercise: row.key, muscles: row.exercise.muscles.map((muscle) => muscle.key) };
          const related = interaction?.exercise ? interaction.exercise === row.key
            : Boolean(interaction && rowInteraction.muscles.some((muscle) => interaction.muscles.includes(muscle)));
          const open = expanded === row.key;
          const editing = editingExercise === row.key;
          const canLog = row.recorded ? Boolean(row.recorded.id) : Boolean(activeScheduledWorkout && row.planItemId);
          return (
            <div key={row.key} className={`rounded-xl border ${related ? "border-leaf bg-soft" : "border-line"}`} data-highlighted={related}>
              <div className="flex flex-wrap items-center gap-x-3 px-3 pb-2 sm:pb-0">
              <button
                type="button" className="flex min-w-[170px] flex-1 items-center justify-between gap-2 py-3 text-left"
                aria-expanded={open} onClick={() => setExpanded(open ? null : row.key)}
                onPointerEnter={() => setPointer(rowInteraction)} onPointerLeave={() => setPointer(null)}
                onFocus={() => setFocus(rowInteraction)} onBlur={() => setFocus(null)}
              >
                <span>
                  <span className="block text-sm font-bold">{row.exercise.name}</span>
                  {row.recorded && <span className="mt-1 block text-xs text-muted">{row.recorded.sets.length} {row.recorded.sets.length === 1 ? "set" : "sets"} logged</span>}
                  {!row.recorded && row.instructions && <span className="mt-1 block text-xs text-muted">{row.instructions}</span>}
                </span>
                <span aria-hidden="true">{open ? "−" : "+"}</span>
              </button>
              {canLog && (
                <button type="button" disabled={editingExercise !== null}
                  className="rounded-lg border border-leaf px-2.5 py-1.5 text-xs font-semibold text-leaf hover:bg-soft disabled:opacity-60"
                  aria-label={row.recorded ? `Edit sets for ${row.exercise.name}` : `Log this exercise: ${row.exercise.name}`}
                  aria-expanded={editing}
                  onClick={() => { setSavedExercise(null); setEditingExercise(row.key); }}>
                  {row.recorded ? "Edit sets" : "Log this exercise"}
                </button>
              )}
              </div>
              {savedExercise === row.key && <p role="status" className="px-3 pb-2 text-xs font-semibold text-leaf">Exercise saved.</p>}
              {editing && (
                <WorkoutEditor session={session} log={log} day={day} today={today}
                  only={{ planItemId: row.planItemId, exercise: row.exercise, recorded: row.recorded, options: row.alternatives }}
                  onClose={() => setEditingExercise(null)}
                  onSave={(updated) => {
                    onExerciseSave(updated);
                    setEditingExercise(null);
                    setSavedExercise(row.key);
                  }} />
              )}
              {open && (
                <div className="space-y-2 border-t border-line px-3 py-3 text-sm">
                  <ExerciseForm exercise={row.exercise} />
                  {row.recorded && (
                    <>
                      {row.instructions && <p><strong>Prescription</strong> {row.instructions}</p>}
                      <ul className="space-y-1" aria-label="Recorded sets">
                        {row.recorded.sets.map((set) => <li key={set.set_no}>Set {set.set_no} · {setLabel(set)}</li>)}
                      </ul>
                    </>
                  )}
                  {row.alternatives && row.alternatives.length > 1 && (
                    <div className="border-t border-line pt-2">
                      <p className="text-xs font-bold text-muted">Other planned options</p>
                      {row.alternatives.filter((option) => option.key !== row.exercise.key).map((option) => (
                        <details key={option.key} className="mt-1 rounded-lg border border-line bg-white p-2">
                          <summary className="cursor-pointer font-semibold text-leaf">{option.name}</summary>
                          <div className="mt-2"><ExerciseForm exercise={option} /></div>
                        </details>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
        {planned.filter((item) => !item.options.length && !plannedRows.some((row) => row.planItemId === item.id)).map((item) => (
          <div key={item.id} className="rounded border border-line p-2 text-sm text-muted">
            {[item.instructions, item.target_distance_m == null ? null : miles(item.target_distance_m),
              item.target_duration_s == null ? null : duration(item.target_duration_s), item.intensity].filter(Boolean).join(" · ")}
          </div>
        ))}
        {session && isGym(session.type) && !log && !rows.length && (
          <p className="text-sm text-muted">This session has no exercises linked to the library yet.</p>
        )}
      </div>
      <PreparationSection title="Cooldown" steps={session?.preparation?.cooldown} />
    </Panel>
  );
}
