import type { ReactNode } from "react";

export const surface = "rounded-2xl border border-line shadow-card";
export const eyebrow = "text-[10px] font-extrabold tracking-[0.18em] text-muted";
export const field = "rounded-lg border border-line bg-white px-2.5 py-2 text-xs text-forest";

export function Page({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-6 pb-28 sm:px-6 md:px-8 md:pt-8 md:pb-20 xl:px-10 xl:pt-10">
      {children}
    </section>
  );
}

export function Panel({
  children,
  className = "",
  tone = "default",
}: {
  children: ReactNode;
  className?: string;
  tone?: "default" | "dark" | "streak";
}) {
  const background =
    tone === "dark" ? "bg-forest text-white" : tone === "streak" ? "bg-streak" : "bg-white";
  return <section className={`${surface} ${background} ${className}`}>{children}</section>;
}

export function PageHeader({
  label,
  title,
  description,
  badge,
}: {
  label: string;
  title: string;
  description: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start justify-between gap-6 md:mb-8">
      <div>
        <div className={eyebrow}>{label}</div>
        <h1 className="my-2 text-[32px] leading-tight font-semibold tracking-[-0.04em] md:text-[38px]">
          {title}
        </h1>
        <p className="m-0 text-sm text-subtle">{description}</p>
      </div>
      {badge && (
        <span className="hidden shrink-0 whitespace-nowrap rounded-lg border border-line bg-white px-3.5 py-2.5 text-xs font-bold text-muted sm:inline-block">
          {badge}
        </span>
      )}
    </header>
  );
}

export function StateMessage({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div className={`${surface} bg-white p-8 text-muted`} role={error ? "alert" : undefined}>
      {children}
    </div>
  );
}

export function RangePicker({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="my-6 flex flex-wrap gap-1" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={value === option}
          className={`rounded-lg px-2.5 py-2 text-[11px] font-extrabold ${value === option ? "bg-soft text-leaf" : "text-subtle hover:bg-soft/60"}`}
        >
          {option.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-[10px] font-bold text-subtle">
      {label}
      <select className={field} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function MetricCell({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-b border-line px-1 py-3.5">
      <span className="text-[11px] text-subtle">{label}</span>
      <strong className="text-lg text-forest">{value}</strong>
    </div>
  );
}
