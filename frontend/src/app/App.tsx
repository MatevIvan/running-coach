import { useEffect } from "react";
import PlanPage from "../features/plan/PlanPage";
import TrainingPage from "../features/training/TrainingPage";
import ActivitiesPage from "../features/activities/ActivitiesPage";
import ProgressPage from "../features/progress/ProgressPage";
import OtherPage from "../features/other/OtherPage";
import { ActivityDetail } from "../features/activities/ActivityComponents";
import { eyebrow } from "../components/ui";
import { Page, StateMessage } from "../components/ui";
import { pages, routeFor, type PageId } from "./paths";

function Navigation({
  active,
  mobile = false,
}: {
  active: PageId | null;
  mobile?: boolean;
}) {
  return (
    <nav
      className={
        mobile
          ? "fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-white px-1 pt-2 pb-[max(7px,env(safe-area-inset-bottom))] md:hidden"
          : "grid gap-1"
      }
      aria-label={mobile ? "Mobile navigation" : "Main navigation"}
    >
      {pages.map((item) => (
        <a
          key={item.id}
          href={item.path}
          aria-current={active === item.id ? "page" : undefined}
          className={
            mobile
              ? `flex flex-col items-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-bold no-underline ${active === item.id ? "text-leaf" : "text-subtle"}`
              : `flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left text-sm font-semibold no-underline ${active === item.id ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"}`
          }
        >
          <span
            className={
              mobile ? "text-[22px] leading-none" : "w-5 text-center text-[21px] leading-none"
            }
            aria-hidden="true"
          >
            {item.glyph}
          </span>
          {item.label}
        </a>
      ))}
    </nav>
  );
}

export default function App() {
  const route = routeFor(window.location.pathname);
  const active = route?.page ?? null;

  useEffect(() => {
    const name = route?.activityId
      ? "Activity"
      : pages.find((page) => page.id === active)?.label ?? "Page not found";
    document.title = `${name} · Running Coach`;
  }, [active, route?.activityId]);

  return (
    <div className="flex min-h-screen">
      <aside className="hidden min-h-screen w-[190px] shrink-0 flex-col bg-forest-dark px-4 py-8 text-white md:flex xl:w-[226px]">
        <div className="mx-3 mb-16 flex items-center gap-2.5 text-[11px] leading-tight font-semibold tracking-[0.18em]">
          <span className="grid size-9 place-items-center rounded-xl bg-lime text-2xl font-extrabold tracking-normal text-forest">
            R
          </span>
          <span>
            RUNNING
            <br />
            <strong className="text-[15px] tracking-[0.09em]">COACH</strong>
          </span>
        </div>
        <div className={`${eyebrow} mx-4 mb-4 text-white/50`}>YOUR TRAINING</div>
        <Navigation active={active} />
        <div className="mx-4 mt-auto text-[11px] text-white/50">Private · Local dashboard</div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex h-14 items-center justify-between border-b border-line bg-white px-5 text-[11px] font-extrabold tracking-[0.16em] md:h-[68px] md:px-8 xl:px-10">
          <span>RUNNING COACH</span>
          <span className="rounded-full bg-soft px-3 py-2 tracking-normal text-forest">
            <span className="mr-1.5 inline-block size-1.5 rounded-full bg-green-500" /> Local data
          </span>
        </header>
        <main id="main-content">
          {route?.activityId ? (
            <ActivityDetail id={route.activityId} backHref={`/activities${window.location.search}`} />
          ) : active === "plan" ? (
            <PlanPage />
          ) : active === "training" ? (
            <TrainingPage />
          ) : active === "activities" ? (
            <ActivitiesPage />
          ) : active === "progress" ? (
            <ProgressPage />
          ) : active === "other" ? (
            <OtherPage />
          ) : (
            <Page><StateMessage>Page not found.</StateMessage></Page>
          )}
        </main>
      </div>
      <Navigation active={active} mobile />
    </div>
  );
}
