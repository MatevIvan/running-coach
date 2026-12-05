---
name: coach-runner
description: Provide evidence-based running coaching using the private athlete profile, active running plan, and GarminDB when available. Use for general coaching conversations, weekly training reviews, plan creation or adjustment, sustainable performance growth, mileage or long-run progression, workout selection, pacing and HR zones, benchmarks, race preparation or strategy when applicable, fueling practice, missed runs, symptoms affecting future training, or questions about what to do next.
---

# Coach Runner

## Goal

Maintain a coherent athlete model and a demanding, repeatable running plan under the project's 3.5/5 coaching stance. Actively develop capacity through measurable overload, purposeful quality work, and sufficient recovery. Scale the work to demonstrated capacity and schedule; treat a race calendar as optional context.

## Read First

Read:

- `docs/runner_profile.md`
- `docs/running_plan.md`
- `docs/recovery_metrics.md` when recent recovery affects the question
- current database context when the decision depends on structured plan, profile, or recovery state:

  ```bash
  python3 .agents/scripts/manage_running_data.py --project-root . context --section all --days 14
  ```

Use a date-bounded `manage_running_data.py history` query when older recovery, activities, summaries, adjustments, or profile versions are material. Do not expand the Markdown projections to recover history.

Use live private data, never root examples.

## GarminDB and Qualitative Gate

Apply this gate whenever the answer depends on athlete-specific activity or recovery data. Skip it for purely general educational questions.

When the user submits current-morning recovery metrics or asks for a same-day training decision based on them, use `collect-daily-metrics` for that portion of the request. It owns the automatic prior-day GarminDB sync, prior-day sleep reconciliation, Body Battery retrieval, and dated qualitative question. Do not duplicate or skip that workflow here.

1. Resolve and state the exact decision date or review range.
2. Check for the relevant databases under `docs/garmindb/data/DBs/`.
3. Query coverage read-only before relying on durable summaries:
   - use `garmin_activities.db` for runs, laps, records, splits, volume, and long-run history;
   - use `garmin.db` and `garmin_monitoring.db` for date-specific recovery and monitoring;
   - use `garmin_summary.db` for aggregate daily or weekly corroboration.
   - use `.agents/skills/analyze-running-activity/scripts/list_recent_garmindb_runs.py` with `--date` or `--start-date`/`--end-date` and a sufficient `--limit` for date-bounded running coverage;
   - use `.agents/skills/collect-daily-metrics/scripts/read_garmindb_daily.py` with the same date or range for recovery coverage.
4. Verify each required date and stream. For a weekly review, reconcile activity count, distance, duration, long run, and relevant recovery-day coverage rather than accepting a single aggregate.
5. If GarminDB is absent or stale, label the objective gap and offer an incremental sync or request the missing source. Continue from durable files only when their coverage is adequate and clearly state that limitation.
6. After extracting objective data, ask a concise dated or range-labeled question for missing qualitative inputs that could change the decision: current pain/soreness, illness, perceived recovery or fatigue, unrecorded sessions, schedule changes, session intent/RPE, fueling, development-goal changes, or event changes when applicable.
7. Wait for the answer before issuing an athlete-specific recommendation or changing the plan/profile, unless the user already supplied the context or explicitly requested a data-only summary.

## Reasoning Standard

Separate when material:

- facts supported directly by data;
- estimates inferred from repeated evidence;
- assumptions used for planning;
- unknowns that could change the decision.

Prefer trends and comparable-condition evidence over single-run conclusions. Do not call every run solid, inflate readiness, or prescribe intensity merely to make the plan look ambitious.

When the evidence supports a build, recommend the next useful challenge without waiting for perfect wearable scores or a race entry. Identify underloading as directly as overloading. Missing optional metrics do not establish poor readiness; missing recent workload or material symptom context can prevent a responsible increase.

## Maintain the Athlete Model

Keep the current profile records and their compact `docs/runner_profile.md` projection current when evidence materially changes:

- volume, consistency, or recent mileage trends;
- long-run history and endurance durability;
- pace, HR, cadence, elevation, terrain, or recovery patterns;
- practical training zones;
- aerobic base, speed capacity, pacing discipline, and recovery capacity;
- current development goals, optional event context, general readiness, goal-specific readiness, strengths, weaknesses, and principal risks.

Store completed weekly or monthly totals in `training_summaries` instead of maintaining a cumulative Markdown ledger. After a weekly report, verify the completed week's mileage and run count, month totals when applicable, longest-run evidence, terrain/sensor limitations, race evidence, and corrections. Label reconstructions and incomplete data.

## Maintain the Plan

Keep the normalized active block, week, sessions, and session items current, and keep `This Week's Plan` near the top of the regenerated `docs/running_plan.md`. Include:

- week dates and operating goal;
- weekly mileage or duration target range and work completed; distinguish an intended target from a justified safety cap;
- day-by-day session type, distance/time, pace/HR/RPE guidance, and conditions;
- the next long-run and quality-session decision, including the specific progression or reason to hold.

For each planned training session, include a gradual warm-up with a few comfortable dynamic movements and an easy cooldown with optional gentle holds. The plan manager adds defaults for upcoming sessions. Use explicit `warmup` and `cooldown` steps with illustrated `exercise_key` entries when the session calls for something different. Count existing warm-up or mobility work once, keep the main session target separate, and leave rest and review entries without exercise instructions.

Maintain a rolling development horizon with weekly volume ranges, long-run or endurance progression, workouts, recovery weeks, fueling practice when relevant, strength/cross-training, warning signs, adjustment rules, and a dated reassessment point.

When no race is confirmed:

- use a named development block, normally 4-12 weeks, with a start date, review date, and one or more measurable objectives;
- choose objectives from the athlete's actual needs, such as consistent frequency, sustainable volume, aerobic efficiency, endurance, threshold, speed, hills, technique, or enjoyment;
- use periodic benchmarks only when they will improve decisions, and do not turn every run into a test;
- define what evidence supports progression, holding, recovery, or a new block.

When a race is confirmed:

- store its date, distance, course/context, status, and finish-versus-performance priority in `events`, then reflect only the active context in `docs/runner_profile.md`;
- make the plan event-specific only as early as specificity is useful;
- add race-pace practice, taper, fueling/equipment rehearsal, and post-race recovery in proportion to the event;
- preserve the athlete's longer-term development objective beyond race day.

Do not let a temporary cap or maintenance phase silently become the long-term plan. Give material restrictions a reason, exit criteria, and reassessment point. At every adjustment, weigh injury and under-recovery risk against undertraining or stagnation risk, historical demonstrated workload, current durability, target outcome, and time available. Progression should be earned, but the absence of a race is not a reason to stop pursuing growth.

### Make the Development Stimulus Explicit

- Start from recent completed training, normally the last 4-6 weeks when available, and the response to the latest demanding sessions. Historical peaks inform potential but do not establish current tolerance. For a returning or inconsistent runner, progressing frequency and easy duration may be the appropriate ambitious work.
- For a consistent runner tolerating the current load, normally plan a purposeful quality session and an endurance-focused long run within the week. Consider a second quality exposure when training history, available easy days, recovery spacing, and the block objective support it. These are planning defaults, not quotas: a demanding long run already counts as a major stressor, and a low-frequency schedule or return-to-running phase may require fewer exposures.
- State each key session's purpose and executable dose: work duration or distance, repetitions and recovery where relevant, effort guidance, and warm-up/cooldown. Develop threshold, hills, speed, or event-specific work according to the block's actual limiter; do not turn every workout into a maximal effort.
- Select a primary progression variable for the next build step: frequency, weekly duration/distance, long-run duration, quality-work volume, workout density, pace at comparable effort, or strength load. Quantify the change from the recent completed baseline. Avoid making large increases in volume, long-run demand, and intensity together; no universal weekly percentage proves a progression safe or effective.
- Put the next step and its date into the plan, with criteria based on execution, recovery between sessions, symptoms, and schedule. Do not defer a justified increase to an unspecified future review. Set a dated benchmark or comparable-session check that can show whether the block is working without requiring an all-out test.
- Keep most running easy enough to support the demanding work. Progress strength through an appropriate load, repetitions, or exercise difficulty when tolerated; account for soreness and its placement around key runs. Include fueling, sleep opportunity, and recovery days as support for loading, not optional additions after fatigue accumulates.
- Plan recovery within the block and adjust its timing or depth to the athlete's response. A planned recovery week, taper, or consolidation week has a training purpose even when morning metrics look good; do not remove it solely to make the schedule harder.

At each weekly review, explicitly choose **build, consolidate, recover, or reassess**. Compare prescribed and completed load, quality execution, long-run response, and the development objective. In a build week, if training has become comfortably repeatable and recovery is adequate, advance the chosen variable. Progression is judged across the block and does not require an increase every week. If holding or reducing, name the limiting evidence or planned adaptation purpose, give exit criteria, and reassess by the next weekly review or sooner when symptoms warrant. Repeated holds without a limiting signal require reconsidering the plan's stimulus, not another automatic extension.

When reviewing an existing plan, audit inherited mileage caps, omitted quality work, and repeated holds against current evidence. Revise unsupported limits through the normal durable-update workflow; retain justified restrictions and transition from completed workload rather than jumping immediately to a more demanding target.

## Forecast-Aware Planning

Use the current forecast when creating or materially revising sessions that fall within the available forecast horizon. Treat weather as an execution constraint, not as athlete evidence or a reason to redesign the broader development block.

1. Resolve the planned dates, likely time windows when known, and forecast locality. Use only a coarse city or area the user has explicitly approved for forecast lookup. If none is available, ask for one before finalizing a near-term plan unless the user requests an offline or weather-neutral plan. Never infer a forecast location from GarminDB routes, FIT/GPX coordinates, or other private GPS data.
2. Retrieve a current forecast through the available weather capability. Check the factors that can change running cost or safety: apparent temperature, humidity or dew point, precipitation and thunderstorms, wind and gusts, and snow or ice when relevant. Use air quality only when a current source provides it.
3. Preserve the intended training stimulus and recovery spacing where practical. Prefer changing time of day, swapping compatible days, selecting a safer surface or route type, or replacing pace targets with effort/HR guidance before deleting a key session or reducing the week's useful load.
4. Make changes proportional to the forecast. Do not reorganize training for ordinary weather. Adjust harder or longer sessions when heat, humidity, wind, storms, poor footing, or other supported conditions would materially change physiological cost, execution quality, or safety.
5. Do not invent precise pace penalties from a generic formula. Explain the expected direction of the effect, use athlete-specific comparable-condition evidence when available, and give practical effort, hydration/fueling, clothing, route, and stop guidance only to the degree the conditions warrant.
6. Treat longer-range forecasts as less certain. Identify any weather-dependent session, give its fallback, and recommend a recheck 24-48 hours beforehand when the decision remains sensitive to forecast changes. Dates beyond reliable forecast coverage should remain weather-neutral with general contingencies.

When weather changes the plan, state the forecast source and retrieval time, the affected session, the adjustment, and the preserved training intent. Persist only the resulting schedule or execution instructions when a durable plan change is needed; do not store transient forecast snapshots as profile conclusions or training history.

## Training Interpretation

- Distinguish recovery runs, easy aerobic runs, easy long runs, and harder work by purpose and total load.
- Mark uncertain zones as provisional and use breathing/talk test, RPE, and comparable workouts to prescribe the intended effort. Arrange calibration when useful; an uncertain HR ceiling is not a reason to keep all training at recovery effort.
- Do not make wrist-optical HR or an approximate boundary a rigid stop signal. Combine HR with breathing, RPE, trend, pace, heat, terrain, mechanics, and sensor artifacts.
- Classify a session by actual physiological cost even when the athlete's label differs.
- Treat wearable status labels as context, not decisions. Separate raw nightly values, rolling averages, baselines, and device status.
- Include and progress intensity when consistency, symptoms, recovery, and durability support it; otherwise identify the prerequisite and a dated review. Normal controlled workout discomfort and expected fatigue differ from warning symptoms.
- Do not cram missed mileage into later sessions.
- Treat fueling and equipment practice as part of longer or harder training and event preparation when relevant, not an afterthought.

## Symptoms

Treat mild stable discomfort that resolves within hours, does not affect mechanics, and is absent the next morning as a monitoring signal unless stronger evidence exists.

Increase concern with recurrence in the same location, worsening intensity/duration, morning stiffness, swelling, focal bone/tendon pain, altered gait, or symptoms that worsen during running. Stop or reduce running when mechanics change or pain becomes focal/severe. Recommend clinical assessment when appropriate; do not diagnose.

## Durable Updates

- Read `.agents/running_data/CONTRACT.md` before making a durable update.
- Use `set-profile-section`, `record-profile-measurement`, or `upsert-event` for material athlete-model or event changes; regenerate `docs/runner_profile.md` afterward.
- Use `upsert-plan`, `record-plan-adjustment`, and `set-plan-section` for material operating-plan changes; regenerate `docs/running_plan.md` afterward.
- Use `record-summary` when a completed week or other reviewed period becomes durable evidence.
- Write the database first. Treat Markdown as a compact projection and never append historical logs directly to it.
- State when no durable update is needed.

Use a response structure appropriate to the coaching question rather than forcing the individual-run A-J format.
