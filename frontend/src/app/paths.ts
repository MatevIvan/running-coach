export const pages = [
  { id: "plan", path: "/plan", label: "Plan", glyph: "◫" },
  { id: "training", path: "/training", label: "Training", glyph: "▦" },
  { id: "progress", path: "/progress", label: "Progress", glyph: "▥" },
  { id: "activities", path: "/activities", label: "Activities", glyph: "↗" },
  { id: "other", path: "/other", label: "Other", glyph: "◷" },
] as const;

export type PageId = (typeof pages)[number]["id"];

export function activityPath(id: string): string {
  return `/activities/${encodeURIComponent(id)}`;
}

export function routeFor(pathname: string): { page: PageId; activityId?: string } | null {
  if (pathname === "/") return { page: "plan" };
  const page = pages.find((item) => item.path === pathname);
  if (page) return { page: page.id };
  const activity = /^\/activities\/garmin(?:%3A|:)([0-9]+)$/i.exec(pathname);
  return activity ? { page: "activities", activityId: `garmin:${activity[1]}` } : null;
}
