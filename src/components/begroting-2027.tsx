import type { ReactNode } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  BEGROTING_2027_BALANCE,
  BEGROTING_2027_BALANCE_NOTE,
  BEGROTING_2027_COST,
  BEGROTING_2027_INCOME,
  BEGROTING_2027_INCOME_NOTE,
  BEGROTING_2027_SECTIONS,
  BEGROTING_2027_SUMMARY,
  type BegrotingAmount,
} from "@/lib/begroting-2027";
import { eurToUsd, money, type FxRates } from "@/lib/format";
import Link from "next/link";

function Amount({
  amount,
  rates,
  align = "end",
}: {
  amount: BegrotingAmount;
  rates: FxRates;
  align?: "start" | "end";
}) {
  const euro =
    amount.min === amount.max
      ? money(amount.min, "EUR")
      : `${money(amount.min, "EUR")} – ${money(amount.max, "EUR")}`;
  const usd =
    amount.min === amount.max
      ? money(eurToUsd(amount.min, rates))
      : `${money(eurToUsd(amount.min, rates))} – ${money(eurToUsd(amount.max, rates))}`;
  return (
    <span className={`inline-flex flex-col ${align === "end" ? "items-end" : "items-start"}`}>
      <span>
        {euro}
        {amount.suffix ? ` ${amount.suffix}` : ""}
      </span>
      <span className="text-xs font-normal text-muted-foreground">≈ {usd}</span>
    </span>
  );
}

export function Begroting2027({ rates }: { rates: FxRates }) {
  return (
    <section className="mb-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-heading text-xl font-semibold">2027</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Geplande basisinvesteringen voor water, elektra en onderhoud. Alle bedragen eerst in euro,
            met de dollaromrekening ernaast. Schattingen zijn gemarkeerd.
          </p>
        </div>
        <Link href="/budget" className="text-sm underline underline-offset-4">
          Naar de budgetpotjes
        </Link>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <SummaryCard
          label="Verwachte kosten"
          value={<Amount amount={BEGROTING_2027_COST} rates={rates} align="start" />}
          note="Som van de posten hieronder"
        />
        <SummaryCard
          label="Verwachte inleg"
          value={<Amount amount={BEGROTING_2027_INCOME} rates={rates} align="start" />}
          note="6 × € 2.400"
        />
        <SummaryCard
          label="Open saldo"
          value={<Amount amount={BEGROTING_2027_BALANCE} rates={rates} align="start" />}
          note="Buffer na de verwachte kosten"
        />
      </div>

      <div className="space-y-4">
        {BEGROTING_2027_SECTIONS.map((section) => (
          <article key={section.title} className="rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
            <h3 className="font-heading text-lg font-semibold">{section.title}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{section.intro}</p>

            <div className="mt-4 space-y-3 md:hidden">
              {section.lines.map((line) => (
                <div key={line.label} className="rounded-xl border bg-background/70 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">{line.label}</p>
                    {line.estimate ? <Badge variant="outline">Schatting</Badge> : null}
                  </div>
                  {line.note ? (
                    <p className="mt-1 text-xs text-muted-foreground">{line.note}</p>
                  ) : null}
                  <div className="mt-2 text-sm tabular-nums">
                    <Amount amount={line.amount} rates={rates} align="start" />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Omschrijving</TableHead>
                    <TableHead className="text-right">Bedrag</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {section.lines.map((line) => (
                    <TableRow key={line.label}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{line.label}</span>
                          {line.estimate ? <Badge variant="outline">Schatting</Badge> : null}
                        </div>
                        {line.note ? (
                          <p className="mt-1 text-xs text-muted-foreground">{line.note}</p>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <Amount amount={line.amount} rates={rates} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t pt-3">
              <p className="text-sm font-medium">{section.totalLabel}</p>
              <div className="text-sm font-semibold tabular-nums">
                <Amount amount={section.total} rates={rates} />
              </div>
            </div>
            {section.indication ? (
              <p className="mt-1 text-xs text-muted-foreground">{section.indication}</p>
            ) : null}
            {section.notes.map((note) => (
              <p key={note} className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {note}
              </p>
            ))}
            {section.question ? (
              <p className="mt-2 text-sm leading-relaxed">
                <span className="font-medium">Nog open: </span>
                {section.question}
              </p>
            ) : null}
          </article>
        ))}
      </div>

      <article className="mt-4 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
        <h3 className="font-heading text-lg font-semibold">Verwachte inleg investeerders 2027</h3>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{BEGROTING_2027_INCOME_NOTE}</p>
      </article>

      <article className="mt-4 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
        <h3 className="font-heading text-lg font-semibold">Samenvatting en saldo 2027</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Verwachte kosten tegenover de inleg van de investeerders.
        </p>
        <div className="mt-4 space-y-2 md:hidden">
          {BEGROTING_2027_SUMMARY.map((row) => (
            <div key={row.label} className="flex items-start justify-between gap-3 text-sm">
              <span>{row.label}</span>
              <span className="shrink-0 tabular-nums">
                <Amount amount={row.amount} rates={rates} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-4 hidden md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Post</TableHead>
                <TableHead className="text-right">Bedrag / indicatie</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {BEGROTING_2027_SUMMARY.map((row) => (
                <TableRow key={row.label}>
                  <TableCell>{row.label}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <Amount amount={row.amount} rates={rates} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <dl className="mt-4 space-y-2 border-t pt-3 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="font-medium">Totaal verwachte kosten</dt>
            <dd className="font-semibold tabular-nums">
              <Amount amount={BEGROTING_2027_COST} rates={rates} />
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt>Verwachte inleg investeerders</dt>
            <dd className="tabular-nums">
              <Amount amount={BEGROTING_2027_INCOME} rates={rates} />
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="font-medium">Open / overblijvend saldo</dt>
            <dd className="font-semibold tabular-nums">
              <Amount amount={BEGROTING_2027_BALANCE} rates={rates} />
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{BEGROTING_2027_BALANCE_NOTE}</p>
      </article>
    </section>
  );
}

function SummaryCard({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note: string;
}) {
  return (
    <article className="rounded-2xl border bg-card/90 p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-heading mt-2 text-xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </article>
  );
}
