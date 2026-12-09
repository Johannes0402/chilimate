import { Hint } from "@/components/hint";

/** Surfaces import inconsistencies so admins can correct them later. */
export function OpenCorrections({ items }: { items: string | null }) {
  if (!items?.trim()) return null;
  const lines = items
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="mt-6 rounded-2xl border border-[#c9844c]/60 bg-[#fff8f0] p-5 shadow-sm">
      <h2 className="font-heading text-lg font-semibold text-[#8a5a28]">
        Open correcties (nicarevolut)
      </h2>
      <Hint>
        Deze punten komen uit inconsistenties of open posten in de spreadsheet.
        Ze zijn bewust zo gelaten — pas bedragen later aan in Beheer / Kasboek /
        Investeerders wanneer de groep ze bevestigt.
      </Hint>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[#5c4030]">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
