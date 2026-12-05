import { miles, shortDate, weekday } from "../../api/client";
import { eyebrow, Panel } from "../../components/ui";
import type { SessionPreparation } from "../training/training";

export type Session = {
  id: number;
  title: string;
  status: string;
  target_distance_m: number | null;
  intensity: string | null;
  notes: string | null;
  items: { instructions: string }[];
  preparation?: SessionPreparation;
};
export type Day = { date: string; sessions: Session[] };
export type Week = {
  starts_on: string;
  ends_on: string;
  objective: string | null;
  target_distance_m: number | null;
  days: Day[];
};
export type Block = {
  name: string;
  objective: string;
  reassess_on: string | null;
  event: { name: string; event_date: string } | null;
};

function SessionItem({ session }: { session: Session }) {
  const details = [miles(session.target_distance_m), session.intensity]
    .filter((value) => value && value !== "—")
    .join(" · ");
  return (
    <div className="border-t border-dashed border-line pt-3 first:border-0 first:pt-0">
      <div className="flex items-center justify-between gap-3">
        <strong className="text-[13px]">{session.title}</strong>
        <span
          className={`text-[10px] capitalize ${session.status === "completed" ? "text-green-700" : "text-subtle"}`}
        >
          {session.status}
        </span>
      </div>
      {details && <div className="mt-1 text-[11px] text-subtle">{details}</div>}
      {session.notes && <p className="mt-1.5 text-muted">{session.notes}</p>}
      {session.items.map((item, index) => (
        <p className="mt-1.5 text-[11px] text-subtle" key={index}>
          {item.instructions}
        </p>
      ))}
      {session.preparation && [
        { title: "Warm-up", steps: session.preparation.warmup },
        { title: "Cooldown", steps: session.preparation.cooldown },
      ].map(({ title, steps }) => steps.length > 0 && (
        <details key={title} className="mt-2 rounded-md border border-line px-2 py-1.5">
          <summary className="cursor-pointer text-xs font-semibold text-leaf">{title}</summary>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-muted">
            {steps.map((step, index) => <li key={index}>{step.instructions}</li>)}
          </ul>
        </details>
      ))}
    </div>
  );
}

export function WeekCard({ week, title }: { week: Week; title: string }) {
  return (
    <Panel className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className={eyebrow}>{title}</div>
          <h2 className="mt-2 text-xl tracking-tight">
            {shortDate(week.starts_on)} – {shortDate(week.ends_on)}
          </h2>
        </div>
        <span className="shrink-0 rounded-lg bg-soft px-2.5 py-2 text-[11px] font-extrabold text-leaf">
          {miles(week.target_distance_m)} target
        </span>
      </div>
      {week.objective && (
        <p className="my-4 text-[13px] leading-relaxed text-muted">{week.objective}</p>
      )}
      <div className="mt-3">
        {week.days.map((day) => (
          <div
            className="grid grid-cols-[65px_1fr] gap-4 border-t border-line py-4 sm:grid-cols-[80px_1fr]"
            key={day.date}
          >
            <div className="flex flex-col gap-1 text-xs">
              <strong className="text-forest">{weekday(day.date)}</strong>
              <span className="text-subtle">{shortDate(day.date)}</span>
            </div>
            <div className="min-w-0 space-y-3 text-[13px] leading-relaxed">
              {day.sessions.length ? (
                day.sessions.map((session) => <SessionItem key={session.id} session={session} />)
              ) : (
                <span className="text-subtle">No session scheduled</span>
              )}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function TodayCard({ day, asOf }: { day?: Day; asOf: string }) {
  return (
    <Panel tone="dark" className="min-h-[200px] px-7 py-7">
      <div className={`${eyebrow} text-lime`}>
        TODAY · {weekday(asOf).toUpperCase()} {shortDate(asOf).toUpperCase()}
      </div>
      <h2 className="mt-6 mb-3 text-[29px] leading-tight tracking-tight">
        {day?.sessions.length
          ? day.sessions.map((session) => session.title).join(" + ")
          : "No session scheduled"}
      </h2>
      <p className="max-w-2xl text-[13px] leading-relaxed text-white/80">
        {day?.sessions
          .map((session) => session.notes)
          .filter(Boolean)
          .join(" ") || "Use the current plan and recovery context to guide your day."}
      </p>
      <div className="my-5 h-px bg-white/25" />
      <span className="text-xs font-bold text-lime">
        {day?.sessions.length
          ? day.sessions
              .map((session) => miles(session.target_distance_m))
              .filter((value) => value !== "—")
              .join(" · ")
          : "Open day"}
      </span>
    </Panel>
  );
}

export function GoalCard({ week, blockName }: { week: Week | null; blockName: string }) {
  return (
    <Panel className="flex flex-col p-7">
      <div className={eyebrow}>THIS WEEK’S GOAL</div>
      <strong className="mt-4 mb-1 text-[43px] tracking-[-0.06em] text-forest">
        {miles(week?.target_distance_m)}
      </strong>
      <p className="text-[13px] leading-relaxed text-muted">
        {week?.objective || "No weekly objective is recorded."}
      </p>
      <div className="mt-auto border-t border-line pt-4 text-[11px] font-bold text-muted">
        {blockName}
      </div>
    </Panel>
  );
}

export function BlockCard({ block }: { block: Block }) {
  return (
    <Panel className="p-6">
      <div className={eyebrow}>DEVELOPMENT BLOCK</div>
      <h2 className="mt-2 text-xl tracking-tight">{block.name}</h2>
      <p className="my-3 text-[13px] leading-relaxed text-muted">{block.objective}</p>
      {block.reassess_on && (
        <div className="mt-3 flex justify-between gap-3 border-t border-line pt-3 text-[11px]">
          <span className="text-subtle">Reassess</span>
          <strong className="text-right text-forest">{shortDate(block.reassess_on)}</strong>
        </div>
      )}
      {block.event && (
        <div className="mt-3 flex justify-between gap-3 border-t border-line pt-3 text-[11px]">
          <span className="text-subtle">Event</span>
          <strong className="text-right text-forest">
            {block.event.name} · {shortDate(block.event.event_date)}
          </strong>
        </div>
      )}
    </Panel>
  );
}
