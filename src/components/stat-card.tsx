import { CollapsibleHint } from "@/components/collapsible-hint";

export function StatCard({
  label,
  value,
  hint,
  detail,
  tone = "default",
}: {
  label: string;
  value: string;
  hint?: string;
  detail?: string;
  tone?: "default" | "good" | "warn" | "lake";
}) {
  const toneClass =
    tone === "good"
      ? "border-[color-mix(in_oklab,var(--canopy)_35%,white)]"
      : tone === "warn"
        ? "border-[color-mix(in_oklab,#c9844c_45%,white)]"
        : tone === "lake"
          ? "border-[color-mix(in_oklab,var(--lake)_40%,white)]"
          : "border-border/80";

  return (
    <div
      className={`rounded-2xl border bg-card/90 p-4 shadow-sm backdrop-blur ${toneClass}`}
    >
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="font-heading mt-2 text-2xl font-semibold tracking-tight md:text-3xl">
        {value}
      </p>
      {detail ? (
        <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
      ) : null}
      {hint ? <CollapsibleHint>{hint}</CollapsibleHint> : null}
    </div>
  );
}
