import { Info } from "lucide-react";
import { CollapsibleHint } from "@/components/collapsible-hint";

export function Hint({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
      <Info className="mt-0.5 size-4 shrink-0 text-[var(--lake)]" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

export function PageIntro({
  title,
  description,
  hint,
}: {
  title: string;
  description: string;
  hint?: string;
}) {
  return (
    <header className="mb-6 max-w-2xl md:mb-8">
      <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground md:text-4xl">
        {title}
      </h1>
      <p className="mt-2 text-base text-muted-foreground">{description}</p>
      {hint ? <CollapsibleHint>{hint}</CollapsibleHint> : null}
    </header>
  );
}
