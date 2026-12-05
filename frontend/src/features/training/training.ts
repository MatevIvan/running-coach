export type Muscle = { key: string; name: string };
export type Exercise = {
  key: string;
  name: string;
  description: string;
  form_cues: string;
  type: "bodyweight" | "free_weight" | "machine" | "stretch" | "mobility";
  equipment: string | null;
  measurement: "reps" | "load" | "duration";
  muscles: Muscle[];
};

export type WorkoutSet = {
  reps: number | null;
  weight: number | null;
  weight_unit: "lb" | "kg" | null;
  duration_s: number | null;
};

export type LogItem = {
  id: number;
  plan_item_id: number | null;
  exercise: Exercise;
  sets: (WorkoutSet & { set_no: number })[];
};

export type WorkoutLog = {
  id: string;
  plan_session_id: number | null;
  performed_on: string;
  title: string;
  items: LogItem[];
};

export type SessionSummary = {
  id: number;
  date: string;
  title: string;
  type: string;
  status: string;
  log_id: string | null;
  performed_on: string | null;
};

export type LogSummary = {
  id: string;
  date: string;
  title: string;
  type: string;
  plan_session_id: number | null;
};

type Prescription = {
  target_distance_m: number | null;
  target_duration_s: number | null;
  intensity: string | null;
};

export type PlanItem = Prescription & { id: number; instructions: string | null; options: Exercise[] };
export type PreparationStep = { instructions: string; exercise_key: string | null; exercise?: Exercise | null };
export type SessionPreparation = { warmup: PreparationStep[]; cooldown: PreparationStep[] };
export type TrainingSession = Prescription & {
  id: number;
  date: string;
  title: string;
  type: string;
  status: string;
  notes: string | null;
  items: PlanItem[];
  preparation?: SessionPreparation;
  log: WorkoutLog | null;
};

export type CalendarData = {
  month: string;
  today: string;
  sessions: SessionSummary[];
  logs: LogSummary[];
};

export const isGym = (type?: string) => type === "strength" || type === "mobility";

export function formatDay(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

export function dateKey(value: Date) {
  return `${String(value.getFullYear()).padStart(4, "0")}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

export function monthKey(month: string, offset: number) {
  const date = new Date(`${month}-01T12:00:00`);
  date.setMonth(date.getMonth() + offset);
  return dateKey(date).slice(0, 7);
}

export function monthDays(month: string): (string | null)[] {
  const date = new Date(`${month}-01T12:00:00`);
  const cells = Array<string | null>((date.getDay() + 6) % 7).fill(null);
  while (dateKey(date).startsWith(month)) {
    cells.push(dateKey(date));
    date.setDate(date.getDate() + 1);
  }
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function setLabel(set: WorkoutSet) {
  if (set.duration_s != null) return `${set.duration_s} sec`;
  const reps = `${set.reps} ${set.reps === 1 ? "rep" : "reps"}`;
  return set.weight == null ? reps : `${reps} × ${set.weight} ${set.weight_unit}`;
}

export type WorkoutInput = {
  plan_session_id: number | null;
  performed_on: string;
  items: { exercise_key: string; plan_item_id: number | null; sets: WorkoutSet[]; workout_item_id?: number }[];
};

export async function saveWorkout(id: string, payload: WorkoutInput, singleExercise = false): Promise<WorkoutLog> {
  const response = await fetch(`/api/training/logs/${id}`, {
    method: singleExercise ? "PATCH" : "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(typeof failure?.detail === "string" ? failure.detail : "Could not save the workout.");
  }
  return response.json() as Promise<WorkoutLog>;
}
