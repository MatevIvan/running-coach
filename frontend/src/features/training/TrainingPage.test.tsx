import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "../../app/App";
import { formatDay, type CalendarData, type Exercise, type TrainingSession, type WorkoutLog } from "./training";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

const squat: Exercise = {
  key: "goblet-box-squat", name: "Goblet box squat", description: "Squat to a bench.",
  form_cues: "Touch down gently.", type: "free_weight", equipment: "Dumbbell and bench", measurement: "load",
  muscles: [{ key: "quads", name: "Quadriceps" }, { key: "glutes", name: "Glutes" }],
};
const stretch: Exercise = {
  key: "calf-stretch", name: "Calf stretch", description: "Lean toward a wall.", form_cues: "Keep the heel down.",
  type: "stretch", equipment: "Wall", measurement: "duration", muscles: [{ key: "calves", name: "Calves" }],
};
const chair: Exercise = {
  ...squat, key: "chair-sit-to-stand", name: "Chair sit-to-stand", type: "bodyweight", measurement: "reps",
  equipment: "Chair", description: "Stand up from a stable chair.", form_cues: "Keep both feet on the floor.",
};
const prescription = { target_distance_m: null, target_duration_s: null, intensity: null };
const today = "2026-11-05";
const session: TrainingSession = {
  ...prescription, id: 21, date: today, title: "Strength A", type: "strength", status: "planned", notes: null, log: null,
  items: [
    { ...prescription, id: 1, instructions: "8–12 controlled reps", options: [squat, chair] },
    { ...prescription, id: 2, instructions: "Hold for 20 sec", options: [stretch] },
  ],
};
const calendar: CalendarData = {
  month: "2026-11", today,
  sessions: [
    { id: 21, date: today, title: "Strength A", type: "strength", status: "planned", log_id: null, performed_on: null },
    { id: 22, date: today, title: "Short run", type: "easy_run", status: "planned", log_id: null, performed_on: null },
  ],
  logs: [],
};

const json = (data: unknown) => Promise.resolve(new Response(JSON.stringify(data), { status: 200 }));

it("browses the monthly plan, lists multiple sessions, and links rows and muscles in both directions", async () => {
  window.history.replaceState({}, "", "/training");
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    if (url.endsWith("2026-12")) return json({ ...calendar, month: "2026-12", sessions: [] });
    if (url.endsWith("/sessions/21")) return json(session);
    if (url.endsWith("/sessions/22")) return json({
      ...session, id: 22, title: "Short run", type: "easy_run", notes: "Run by easy effort", items: [], target_distance_m: 5000,
      preparation: {
        warmup: [{ instructions: "Start with easy walking.", exercise_key: null }],
        cooldown: [{ instructions: "Hold gently for 20 seconds per side.", exercise_key: stretch.key, exercise: stretch }],
      },
    });
    return json(calendar);
  }));
  render(<App />);
  expect(await screen.findByRole("heading", { name: "November 2026" })).toBeVisible();
  expect(within(screen.getByRole("navigation", { name: "Mobile navigation" })).getByRole("link", { name: "Training" })).toHaveAttribute("aria-current", "page");
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  expect(await screen.findByRole("heading", { name: "December 2026" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(await screen.findByRole("button", { name: /Short run/i })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /Short run/i }));
  const run = await screen.findByText("Run by easy effort");
  const warmup = screen.getByRole("heading", { name: "Warm-up" });
  const cooldown = screen.getByRole("heading", { name: "Cooldown" });
  expect(warmup.compareDocumentPosition(run) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(run.compareDocumentPosition(cooldown) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(screen.getByText("Show form · Calf stretch"));
  expect(screen.getByRole("img", { name: "Calf stretch reference: Hold position" })).toBeVisible();

  fireEvent.click(screen.getByRole("button", { name: /Strength A/i }));
  const exercise = await screen.findByRole("button", { name: /^Goblet box squat/i });
  const stretchRow = screen.getByRole("button", { name: /^Calf stretch/i });
  const quads = screen.getByRole("button", { name: "Quadriceps (front)" });
  const calves = screen.getByRole("button", { name: "Calves (back)" });
  fireEvent.pointerOver(quads);
  expect(exercise.closest("[data-highlighted]")).toHaveAttribute("data-highlighted", "true");
  expect(stretchRow.closest("[data-highlighted]")).toHaveAttribute("data-highlighted", "false");
  fireEvent.pointerOut(quads);
  fireEvent.pointerOver(stretchRow);
  expect(calves).toHaveAttribute("data-highlighted", "true");
  expect(quads).toHaveAttribute("data-highlighted", "false");
  fireEvent.pointerOut(stretchRow);

  act(() => quads.focus());
  fireEvent.keyDown(quads, { key: "Enter" });
  expect(quads).toHaveAttribute("aria-pressed", "true");
  expect(exercise.closest("[data-highlighted]")).toHaveAttribute("data-highlighted", "true");
  act(() => quads.blur());
  fireEvent.pointerDown(calves, { pointerType: "touch" });
  fireEvent.click(calves);
  expect(calves).toHaveAttribute("aria-pressed", "true");
  expect(stretchRow.closest("[data-highlighted]")).toHaveAttribute("data-highlighted", "true");

  const achilles = screen.getByRole("button", { name: "Achilles tendon (back)" });
  act(() => achilles.focus());
  fireEvent.keyDown(achilles, { key: "Enter" });
  expect(achilles).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByText(/connects the calf muscles to the heel/)).toBeVisible();
  expect(within(screen.getByRole("group", { name: "Body landmarks" })).getByRole("button", { name: "Shins" })).toBeVisible();
  expect(within(screen.getByRole("group", { name: "Body landmarks" })).getByRole("button", { name: "Outer knee" })).toBeVisible();

  fireEvent.click(exercise);
  expect(screen.getByText(/Touch down gently/)).toBeVisible();
  expect(screen.getByText(/Dumbbell and bench/)).toBeVisible();
  expect(screen.getByRole("img", { name: "Goblet box squat reference: Standing" })).toHaveAttribute(
    "src", "/exercise-guides/goblet-squat/start.webp",
  );
  expect(screen.getByText(/image shows a free squat/i)).toBeVisible();
  const alternate = screen.getByText("Chair sit-to-stand");
  fireEvent.click(alternate);
  expect(screen.getByRole("img", { name: "Chair sit-to-stand reference: At chair height" })).toHaveAttribute(
    "src", "/exercise-guides/box-squat/end.webp",
  );
});

it("saves only entered sets for a planned workout performed on another date", async () => {
  window.history.replaceState({}, "", "/training");
  const performed = "2026-11-04";
  let record: WorkoutLog | null = null;
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === "PUT") {
      const payload = JSON.parse(String(init.body));
      expect(payload.plan_session_id).toBe(21);
      expect(payload.performed_on).toBe(performed);
      expect(payload.items).toEqual([{ plan_item_id: 1, exercise_key: squat.key, sets: [
        { reps: 8, weight: 12.5, weight_unit: "kg", duration_s: null },
      ] }]);
      record = {
        id: url.split("/").at(-1)!, plan_session_id: 21, title: "Strength A", performed_on: performed,
        items: [{ id: 1, plan_item_id: 1, exercise: squat, sets: [{ ...payload.items[0].sets[0], set_no: 1 }] }],
      };
      return json(record);
    }
    if (url.endsWith("/sessions/21")) return json({ ...session, log: record });
    if (url.includes("/logs/")) return json(record);
    return json(record ? {
      ...calendar, sessions: calendar.sessions.map((item) => item.id === 21 ? { ...item, log_id: record!.id, performed_on: performed } : item),
      logs: [{ id: record.id, date: performed, title: "Strength A", type: "strength", plan_session_id: 21 }],
    } : calendar);
  });
  vi.stubGlobal("fetch", fetchMock);
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: /Strength A/i }));
  fireEvent.click(await screen.findByRole("button", { name: "Log this workout" }));
  fireEvent.change(screen.getByLabelText("Date performed"), { target: { value: performed } });
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 reps"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 weight"), { target: { value: "12.5" } });
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 unit"), { target: { value: "kg" } });
  fireEvent.click(screen.getByRole("button", { name: "Save workout" }));
  expect(await screen.findByText("Workout saved.")).toBeVisible();
  expect(screen.getByRole("heading", { name: formatDay(performed) })).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: /^Goblet box squat/i }));
  expect(screen.getByText(/8 reps × 12.5 kg/)).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: new RegExp(formatDay(today)) }));
  fireEvent.click(await screen.findByRole("button", { name: /Strength A.*Logged on/i }));
  fireEvent.click(await screen.findByRole("button", { name: /View on Nov 4/i }));
  expect(await screen.findByRole("heading", { name: formatDay(performed) })).toBeVisible();
});

it("can add a timed library exercise to an unscheduled workout", async () => {
  window.history.replaceState({}, "", "/training");
  let payload: { items: unknown[]; plan_session_id: number | null } | null = null;
  let record: WorkoutLog | null = null;
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith("/library")) return json({ exercises: [stretch] });
    if (init?.method === "PUT") {
      payload = JSON.parse(String(init.body));
      record = { id: url.split("/").at(-1)!, title: "Unscheduled workout", plan_session_id: null, performed_on: today,
        items: [{ id: 1, exercise: stretch, plan_item_id: null, sets: [{ set_no: 1, duration_s: 30, reps: null, weight: null, weight_unit: null }] }],
      };
      return json(record);
    }
    if (url.includes("/logs/")) return json(record);
    return json(calendar);
  }));
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Log workout" }));
  await screen.findByRole("option", { name: "Calf stretch" });
  fireEvent.change(screen.getByLabelText("Exercise library"), { target: { value: stretch.key } });
  fireEvent.click(screen.getByRole("button", { name: "Add exercise" }));
  fireEvent.change(screen.getByLabelText("Calf stretch set 1 seconds"), { target: { value: "30" } });
  fireEvent.click(screen.getByRole("button", { name: "Save workout" }));
  expect(await screen.findByRole("heading", { name: "Unscheduled workout" })).toBeVisible();
  expect(payload).toMatchObject({ plan_session_id: null, items: [
    { exercise_key: "calf-stretch", plan_item_id: null, sets: [{ duration_s: 30 }] },
  ] });
});

it("logs and edits exercises one at a time within the same workout", async () => {
  window.history.replaceState({}, "", "/training");
  let record: WorkoutLog | null = null;
  const writes: string[] = [];
  vi.stubGlobal("fetch", vi.fn((url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      writes.push(url);
      const payload = JSON.parse(String(init.body));
      expect(payload.items).toHaveLength(1);
      const item = payload.items[0];
      const id = item.plan_item_id;
      record = {
        id: url.split("/").at(-1)!, plan_session_id: 21, title: "Strength A", performed_on: today,
        items: [
          ...(record?.items ?? []).filter((row) => row.id !== id),
          { id, plan_item_id: id, exercise: id === 1 ? squat : stretch,
            sets: [{ ...item.sets[0], set_no: 1 }] },
        ],
      };
      return json(record);
    }
    return json(url.includes("/sessions/") ? { ...session, log: record } : calendar);
  }));
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: /Strength A/i }));
  expect(await screen.findByRole("button", { name: "Log this workout" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Log this exercise: Goblet box squat" }));
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 reps"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 weight"), { target: { value: "20" } });
  fireEvent.click(screen.getByRole("button", { name: "Save exercise" }));
  expect(await screen.findByText("1 of 2 planned exercises logged")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Log this exercise: Calf stretch" }));
  fireEvent.change(screen.getByLabelText("Calf stretch set 1 seconds"), { target: { value: "30" } });
  fireEvent.click(screen.getByRole("button", { name: "Save exercise" }));
  expect(await screen.findByText("2 of 2 planned exercises logged")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Edit sets for Goblet box squat" }));
  expect(screen.getByLabelText("Goblet box squat set 1 reps")).toHaveValue(8);
  fireEvent.change(screen.getByLabelText("Goblet box squat set 1 reps"), { target: { value: "9" } });
  fireEvent.click(screen.getByRole("button", { name: "Save exercise" }));
  expect(await screen.findByText("Exercise saved.")).toBeVisible();
  expect(writes).toHaveLength(3);
  expect(new Set(writes).size).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: /^Calf stretch/ }));
  expect(screen.getByText("Set 1 · 30 sec")).toBeVisible();
});

it("shows recorded strength progress and lets the user select a mobility history", async () => {
  window.history.replaceState({}, "", "/progress");
  const choices = [squat, stretch];
  vi.stubGlobal("fetch", vi.fn((url: string) => {
    if (!url.includes("/api/training/progress")) return new Promise<Response>(() => {});
    const timed = url.includes("exercise=calf-stretch");
    return json({
      weeks: [{ starts_on: "2026-11-02", strength: 1, mobility: 1 }],
      exercises: choices, selected: timed ? stretch : squat,
      points: timed ? [{ date: today, value: 50 }] : [{ date: today, value: 12, weight: 12, weight_unit: "kg", reps: 8 }],
    });
  }));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "Strength & Mobility" }));
  expect(await screen.findByRole("listitem", { name: /1 strength, 1 mobility/i })).toBeVisible();
  expect(within(screen.getByRole("table")).getByText("12 kg × 8 reps")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Exercise"), { target: { value: stretch.key } });
  expect(await screen.findByRole("cell", { name: "50 sec" })).toBeVisible();
});
