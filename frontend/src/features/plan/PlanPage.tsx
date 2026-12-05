import { useEffect, useState } from "react";
import { getJson } from "../../api/client";
import { Page, PageHeader, StateMessage } from "../../components/ui";
import { BlockCard, GoalCard, TodayCard, WeekCard, type Block, type Week } from "./PlanSections";

type Plan = {
  as_of: string;
  block: Block | null;
  current_week: Week | null;
  next_week: Week | null;
};

export default function PlanPage() {
  const [data, setData] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    getJson<Plan>("/api/plan", controller.signal)
      .then(setData)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load the plan.");
      });
    return () => controller.abort();
  }, []);

  const today = data?.current_week?.days.find((day) => day.date === data.as_of);
  return (
    <Page>
      <PageHeader
        label="YOUR TRAINING"
        title="Plan"
        description="Stay focused on what matters today and what comes next."
        badge={new Date().toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      />
      {error && <StateMessage error>{error}</StateMessage>}
      {!data && !error && <StateMessage>Loading plan…</StateMessage>}
      {data && !data.block && <StateMessage>No active training block is recorded.</StateMessage>}
      {data?.block && (
        <>
          <div className="mb-6 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
            <TodayCard day={today} asOf={data.as_of} />
            <GoalCard week={data.current_week} blockName={data.block.name} />
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(310px,1fr)]">
            <div>
              {data.current_week ? (
                <WeekCard week={data.current_week} title="CURRENT WEEK" />
              ) : (
                <StateMessage>No current week is recorded.</StateMessage>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <BlockCard block={data.block} />
              {data.next_week ? (
                <WeekCard week={data.next_week} title="NEXT WEEK · DRAFT" />
              ) : (
                <StateMessage>Next week has not been planned yet.</StateMessage>
              )}
            </div>
          </div>
        </>
      )}
    </Page>
  );
}
