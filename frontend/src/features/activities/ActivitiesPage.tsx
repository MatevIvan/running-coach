import { useEffect, useState } from "react";
import { getJson, shortDate } from "../../api/client";
import { activityPath } from "../../app/paths";
import { Page, PageHeader, StateMessage } from "../../components/ui";
import { ActivityCard, activityDate, type Activity } from "./ActivityComponents";

type ListResponse = {
  items: Activity[];
  next_cursor: string | null;
  sports: string[];
  latest_activity_at: string | null;
};

export default function ActivitiesPage() {
  const dates = new URLSearchParams(window.location.search);
  const start = dates.get("start");
  const end = dates.get("end");
  const verified = dates.get("verified") === "1";
  const [sport, setSport] = useState(dates.get("sport") || "all");
  const [items, setItems] = useState<Activity[]>([]);
  const [sports, setSports] = useState<string[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [latest, setLatest] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getJson<ListResponse>(
      `/api/activities?sport=${encodeURIComponent(sport)}${start ? `&start=${encodeURIComponent(start)}` : ""}${end ? `&end=${encodeURIComponent(end)}` : ""}${verified ? "&verified=1" : ""}`,
      controller.signal,
    )
      .then((data) => {
        setItems(data.items);
        setCursor(data.next_cursor);
        setSports(data.sports);
        setLatest(data.latest_activity_at);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted)
          setError(reason instanceof Error ? reason.message : "Could not load activities.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [sport, start, end, verified]);

  function detailHref(id: string): string {
    const params = new URLSearchParams(window.location.search);
    params.set("sport", sport);
    return `${activityPath(id)}?${params}`;
  }

  async function more() {
    if (!cursor) return;
    setLoading(true);
    try {
      const data = await getJson<ListResponse>(
        `/api/activities?sport=${encodeURIComponent(sport)}&cursor=${encodeURIComponent(cursor)}${start ? `&start=${encodeURIComponent(start)}` : ""}${end ? `&end=${encodeURIComponent(end)}` : ""}${verified ? "&verified=1" : ""}`,
      );
      setItems((previous) => [...previous, ...data.items]);
      setCursor(data.next_cursor);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load more activities.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Page>
      <PageHeader
        label="TRAINING HISTORY"
        title="Activities"
        description={
          <>
            {start && end ? `${shortDate(start)} – ${shortDate(end)} · ` : ""}
            {verified
              ? "Activities with detailed records used in Progress."
              : "Every activity recorded in the local GarminDB import."}
          </>
        }
        badge={latest ? `Latest: ${activityDate(latest)}` : undefined}
      />
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Sport filter">
        {["all", ...sports].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={sport === value}
            className={`rounded-full border px-3.5 py-2 text-xs font-bold capitalize ${sport === value ? "border-forest bg-forest text-white" : "border-line bg-white text-muted hover:border-green-300"}`}
            onClick={() => setSport(value)}
          >
            {value === "all" ? "All activities" : value}
          </button>
        ))}
      </div>
      {error && <StateMessage error>{error}</StateMessage>}
      {!error && items.length === 0 && (
        <StateMessage>
          {loading ? "Loading activities…" : "No activities in this category."}
        </StateMessage>
      )}
      <div className="grid gap-3">
        {items.map((item) => (
          <ActivityCard key={item.id} activity={item} href={detailHref(item.id)} />
        ))}
      </div>
      {cursor && (
        <button
          className="mx-auto my-6 block rounded-lg border border-line bg-white px-5 py-3 text-xs font-extrabold text-leaf disabled:opacity-50"
          onClick={more}
          disabled={loading}
        >
          {loading ? "Loading…" : "Load more activities"}
        </button>
      )}
    </Page>
  );
}
