import { useEffect, useState } from "react";
import { getJson, shortDate } from "../../api/client";
import { Page, PageHeader, Panel, StateMessage } from "../../components/ui";
import WorkoutDetail from "./WorkoutDetail";
import WorkoutEditor from "./WorkoutEditor";
import { formatDay, isGym, monthDays, monthKey, type CalendarData, type TrainingSession, type WorkoutLog } from "./training";

type Selection = { kind: "session"; id: number } | { kind: "log"; id: string };
type Detail = { session: TrainingSession | null; log: WorkoutLog | null };
type Entry = { title: string; selection: Selection; status: string; type: string };

function entriesFor(calendar: CalendarData, date: string): Entry[] {
  const planned = calendar.sessions.filter((session) => session.date === date);
  const entries: Entry[] = planned.map((session) => ({
    title: session.title, type: session.type, selection: { kind: "session", id: session.id },
    status: session.performed_on
      ? session.performed_on === date ? "Logged" : `Logged on ${shortDate(session.performed_on)}`
      : isGym(session.type) && date < calendar.today ? "No log" : session.status,
  }));
  return [...entries, ...calendar.logs
    .filter((log) => log.date === date && !planned.some((session) => session.log_id === log.id))
    .map((log): Entry => ({ title: log.title, status: "Logged", type: log.type, selection: { kind: "log", id: log.id } }))];
}

function MonthCalendar({ calendar, selected, onSelect, onMonth, onToday }: {
  calendar: CalendarData;
  selected: string;
  onSelect: (date: string) => void;
  onMonth: (offset: number) => void;
  onToday: () => void;
}) {
  const monthTitle = new Date(`${calendar.month}-01T12:00:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const navClass = "rounded-lg border border-line px-2.5 py-1.5 text-sm font-semibold text-leaf hover:bg-soft";
  return (
    <Panel className="p-3 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-forest" aria-live="polite">{monthTitle}</h2>
        <div className="flex gap-1.5">
          <button className={navClass} type="button" aria-label="Previous month" onClick={() => onMonth(-1)}>‹</button>
          <button className={navClass} type="button" onClick={onToday}>Today</button>
          <button className={navClass} type="button" aria-label="Next month" onClick={() => onMonth(1)}>›</button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <div key={day} className="py-1 text-center text-[10px] font-bold text-muted sm:text-xs">{day}</div>
        ))}
        {monthDays(calendar.month).map((date, index) => {
          if (!date) return <div key={`empty-${index}`} />;
          const entries = entriesFor(calendar, date);
          const active = selected === date;
          return (
            <button
              type="button" key={date}
              aria-label={`${formatDay(date)} · ${entries.length} ${entries.length === 1 ? "session" : "sessions"}`}
              aria-current={date === calendar.today ? "date" : undefined}
              aria-pressed={active}
              className={`min-h-10 min-w-0 rounded-lg border p-0.5 text-center text-xs sm:min-h-13 sm:p-1 sm:text-sm ${active
                ? "border-leaf bg-soft font-bold text-forest" : date === calendar.today
                  ? "border-leaf font-bold hover:bg-soft" : "border-transparent hover:border-line hover:bg-canvas"}`}
              onClick={() => onSelect(date)}
            >
              <span>{Number(date.slice(-2))}</span>
              <span className="mt-0.5 flex min-h-1.5 flex-wrap justify-center gap-0.5" aria-hidden="true">
                {entries.slice(0, 4).map((entry) => (
                  <span key={`${entry.selection.kind}-${entry.selection.id}`}
                    className={`size-1.5 rounded-full ${entry.type === "strength" ? "bg-leaf" : entry.type === "mobility"
                      ? "bg-teal-500" : ["rest", "review"].includes(entry.type) ? "bg-gray-400" : "bg-blue-500"}`} />
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-hidden="true">
        <span><i className="mr-1 inline-block size-2 rounded-full bg-blue-500" />Run / other training</span>
        <span><i className="mr-1 inline-block size-2 rounded-full bg-leaf" />Strength</span>
        <span><i className="mr-1 inline-block size-2 rounded-full bg-teal-500" />Mobility</span>
        <span><i className="mr-1 inline-block size-2 rounded-full bg-gray-400" />Rest / review</span>
      </div>
    </Panel>
  );
}

export default function TrainingPage() {
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [calendar, setCalendar] = useState<CalendarData | null>(null);
  const [calendarError, setCalendarError] = useState("");
  const [selection, setSelection] = useState<Selection | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCalendarError("");
    getJson<CalendarData>(`/api/training/calendar${month ? `?month=${encodeURIComponent(month)}` : ""}`, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setCalendar(data);
        setDay((previous) => previous || data.today);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCalendarError("Training data is unavailable. Check that the private database is initialized and upgraded.");
      });
    return () => controller.abort();
  }, [month, revision]);

  useEffect(() => {
    if (!selection) return;
    const controller = new AbortController();
    const fetchSession = (id: number) => getJson<TrainingSession>(`/api/training/sessions/${id}`, controller.signal);
    const load = async () => {
      if (selection.kind === "session") {
        const session = await fetchSession(selection.id);
        return { session, log: session.log };
      }
      const log = await getJson<WorkoutLog>(`/api/training/logs/${selection.id}`, controller.signal);
      const session = log.plan_session_id == null ? null : await fetchSession(log.plan_session_id);
      return { session, log };
    };
    load().then((data) => { if (!controller.signal.aborted) setDetail(data); }).catch(() => {
      if (!controller.signal.aborted) setDetailError("Could not load this training entry.");
    });
    return () => controller.abort();
  }, [selection]);

  const clearEntry = () => {
    setSelection(null);
    setDetail(null);
    setDetailError("");
    setEditing(false);
    setSaved(false);
  };
  const openDate = (date: string) => {
    clearEntry();
    setDay(date);
    setMonth(date.slice(0, 7));
  };
  const pickEntry = (next: Selection) => {
    clearEntry();
    setSelection(next);
  };
  const onSave = (log: WorkoutLog) => {
    setDay(log.performed_on);
    setMonth(log.performed_on.slice(0, 7));
    setDetail({ session: detail?.session ?? null, log });
    setSelection({ kind: "log", id: log.id });
    setSaved(true);
    setEditing(false);
    setRevision((current) => current + 1);
  };
  const visible = calendar && (!month || calendar.month === month) ? calendar : null;
  const entries = visible && day ? entriesFor(visible, day) : [];
  const detailKey = selection ? `${selection.kind}-${selection.id}` : `new-${day}`;

  return (
    <Page>
      <PageHeader label="YOUR TRAINING" title="Training" description="See what’s planned and record what you did." />
      {calendarError && <StateMessage error>{calendarError}</StateMessage>}
      {!visible && !calendarError && <StateMessage>Loading calendar…</StateMessage>}
      {visible && (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(315px,0.95fr)_minmax(0,1.2fr)]">
          <MonthCalendar calendar={visible} selected={day} onSelect={(date) => { clearEntry(); setDay(date); }}
            onMonth={(offset) => openDate(`${monthKey(visible.month, offset)}-01`)} onToday={() => openDate(visible.today)} />
          <div className="min-w-0 space-y-4">
            <Panel className="p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-lg font-bold text-forest">{day && formatDay(day)}</h2>
                {day && day <= visible.today && (
                  <button className="rounded-lg border border-leaf px-3 py-2 text-sm font-bold text-leaf hover:bg-soft" type="button"
                    onClick={() => { clearEntry(); setEditing(true); }}>Log workout</button>
                )}
              </div>
              {entries.length === 0 && <p className="text-sm text-muted">No training entries for this date.</p>}
              <div className="space-y-2">
                {entries.map((entry) => {
                  const active = selection?.id === entry.selection.id && selection.kind === entry.selection.kind
                    || Boolean(detail?.log && (entry.selection.kind === "log" && entry.selection.id === detail.log.id
                      || entry.selection.kind === "session" && entry.selection.id === detail.log.plan_session_id));
                  return (
                    <button key={`${entry.selection.kind}-${entry.selection.id}`} type="button" aria-pressed={active}
                      aria-label={`${entry.title} · ${entry.status}`}
                      className={`flex w-full flex-wrap items-center justify-between gap-1 rounded-lg border px-3 py-2 text-left text-sm ${active ? "border-leaf bg-soft" : "border-line hover:bg-canvas"}`}
                      onClick={() => pickEntry(entry.selection)}>
                      <strong>{entry.title}</strong><span className="text-xs capitalize text-muted">{entry.status}</span>
                    </button>
                  );
                })}
              </div>
            </Panel>
            {saved && <p className="text-sm font-semibold text-leaf" role="status">Workout saved.</p>}
            {selection && !detail && !detailError && <StateMessage>Loading training entry…</StateMessage>}
            {detailError && <StateMessage error>{detailError}</StateMessage>}
            {detail && !editing && (
              <WorkoutDetail key={detailKey} {...detail} day={day} today={visible.today} onEdit={() => setEditing(true)}
                onExerciseSave={(log) => {
                  setDetail((current) => {
                    if (!current) return current;
                    const sameWorkout = current.log?.id === log.id
                      || (log.plan_session_id != null && current.session?.id === log.plan_session_id);
                    return sameWorkout ? { ...current, log } : current;
                  });
                  setSaved(false);
                  setRevision((current) => current + 1);
                }}
                onShowRecorded={selection?.kind === "session" && detail.log ? () => {
                  const log = detail.log;
                  if (log) { openDate(log.performed_on); setSelection({ kind: "log", id: log.id }); }
                } : undefined} />
            )}
            {editing && (
              <WorkoutEditor key={detailKey} session={detail?.session ?? null} log={detail?.log ?? null}
                day={day} today={visible.today} onSave={onSave} onClose={() => setEditing(false)} />
            )}
          </div>
        </div>
      )}
    </Page>
  );
}
