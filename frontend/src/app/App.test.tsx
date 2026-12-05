import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

const plan = {
  as_of: "2026-11-05",
  block: {
    name: "Base block",
    objective: "Build consistency",
    reassess_on: "2026-11-15",
    event: null,
  },
  current_week: {
    starts_on: "2026-11-02",
    ends_on: "2026-11-08",
    objective: "Easy miles",
    target_distance_m: 16093.44,
    days: [2, 3, 4, 5, 6, 7, 8].map((day) => ({
      date: `2026-11-${String(day).padStart(2, "0")}`,
      sessions:
        day === 5
          ? [
              {
                id: 1,
                title: "Easy run",
                status: "planned",
                target_distance_m: 4828,
                intensity: "Easy",
                notes: "Keep it conversational",
                items: [],
              },
            ]
          : [],
    })),
  },
  next_week: null,
};

describe("App", () => {
  it("shows the plan and links to the other pages", async () => {
    window.history.replaceState({}, "", "/plan");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify(plan), { status: 200 })),
    );
    render(<App />);
    expect(await screen.findAllByText("Keep it conversational")).toHaveLength(2);
    expect(screen.getAllByText("No session scheduled")).toHaveLength(6);
    expect(
      within(screen.getByRole("navigation", { name: "Main navigation" })).getByRole("link", {
        name: "Progress",
      }),
    ).toHaveAttribute("href", "/progress");
    expect(
      within(screen.getByRole("navigation", { name: "Mobile navigation" })).getByRole("link", {
        name: "Activities",
      }),
    ).toHaveAttribute("href", "/activities");
  });

  it("renders a page from its URL and handles an unknown route", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    window.history.replaceState({}, "", "/progress");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Progress" })).toBeInTheDocument();
    cleanup();
    window.history.replaceState({}, "", "/unrecognized");
    render(<App />);
    expect(screen.getByText("Page not found.")).toBeInTheDocument();
  });

  it("shows a useful error when private data is absent", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Local data is unavailable");
  });

  it("opens a Garmin activity and returns to the list", async () => {
    window.history.replaceState({}, "", "/activities");
    const activity = {
      id: "garmin:101",
      name: "Morning run",
      sport: "running",
      sub_sport: null,
      started_at: "2026-11-04 08:00:00",
      distance_m: 5000,
      elapsed_s: 1800,
      moving_s: 1750,
      avg_hr_bpm: 145,
      ascent_m: 10,
      has_route: false,
    };
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve(
          new Response(
            JSON.stringify(
              url === "/api/activities/garmin%3A101"
                ? {
                    ...activity,
                    description: null,
                    max_hr_bpm: 160,
                    avg_cadence: 80,
                    descent_m: 10,
                    calories: 300,
                    training_effect: 2,
                    anaerobic_training_effect: 0,
                    splits: [{ mile: 1, elapsed_s: 550 }],
                    review: {
                      outcome: "Controlled aerobic run",
                      rpe: 3,
                      reviewed_at: "2026-11-04",
                    },
                  }
                : {
                    items: [activity],
                    sports: ["running"],
                    next_cursor: null,
                    latest_activity_at: activity.started_at,
                  },
            ),
            { status: 200 },
          ),
        ),
      ),
    );
    render(<App />);
    const activityLink = await screen.findByRole("link", { name: /Morning run/i });
    expect(activityLink).toHaveAttribute("href", "/activities/garmin%3A101?sport=all");
    cleanup();
    window.history.replaceState({}, "", activityLink.getAttribute("href")!);
    render(<App />);
    expect(await screen.findByText("Controlled aerobic run")).toBeInTheDocument();
    expect(screen.getByText("Mile 1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /All activities/i })).toHaveAttribute(
      "href",
      "/activities?sport=all",
    );
  });

  it("filters the progress chart and links a week to activities", async () => {
    window.history.replaceState({}, "", "/progress");
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify(
            url.includes("/efforts")
              ? { efforts: [], predictions: [], method: "Estimate" }
              : {
                  as_of: "2026-11-05",
                  range: "3m",
                  sport: "running",
                  metric: "distance",
                  buckets: [{ start: "2026-11-02", end: "2026-11-05", value: 5000, count: 1 }],
                  streak_weeks: 2,
                  sports: ["running", "walking"],
                  coverage_start: "2026-02-28",
                  latest_activity_at: "2026-11-04",
                },
          ),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Nov 2 to Nov 5/i })).toHaveAttribute(
      "href",
      "/activities?start=2026-11-02&end=2026-11-05&verified=1&sport=running",
    );
    fireEvent.click(screen.getByRole("button", { name: "1M" }));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("range=1m"), expect.anything());
  });

  it("shows recorded totals and recovery gaps", async () => {
    window.history.replaceState({}, "", "/other");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            as_of: "2026-11-05",
            range: "1m",
            days: [
              {
                date: "2026-11-04",
                sleep_duration_min: 420,
                sleep_score: 80,
                deep_min: 60,
                light_min: 240,
                rem_min: 120,
                awake_min: 20,
                hrv_ms: 50,
                resting_hr_bpm: 48,
                training_readiness: 70,
                body_battery_am: 85,
                stress_avg: 20,
              },
              {
                date: "2026-11-05",
                sleep_duration_min: null,
                sleep_score: null,
                deep_min: null,
                light_min: null,
                rem_min: null,
                awake_min: null,
                hrv_ms: null,
                resting_hr_bpm: null,
                training_readiness: null,
                body_battery_am: null,
                stress_avg: null,
              },
            ],
            totals: {
              run_count: 10,
              distance_m: 160934.4,
              duration_s: 36000,
              ascent_m: 1000,
              longest_m: 16093.44,
            },
            coverage_start: "2026-02-28",
            latest_run_at: "2026-11-04",
            source_note: "Missing values remain gaps.",
          }),
          { status: 200 },
        ),
      ),
    );
    render(<App />);
    expect(await screen.findByText("100.0 mi")).toBeInTheDocument();
    expect(screen.getAllByTitle(/No reading/).length).toBeGreaterThan(0);
    expect(screen.getByText("Missing values remain gaps.")).toBeInTheDocument();
  });
});
