import { Begroting2027 } from "@/components/begroting-2027";
import { UsdAmount } from "@/components/euro-amount";
import { PageIntro, Hint } from "@/components/hint";
import { BudgetForm } from "@/components/budget-form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSessionUser } from "@/lib/auth";
import { num } from "@/lib/format";
import { getFxRates, listBudgetItems, spendingByCategory } from "@/lib/queries";

export default async function BegrotingPage() {
  const user = await getSessionUser();
  const items = (await listBudgetItems()).filter((item) => item.year !== 2027);
  const [spent, rates] = await Promise.all([spendingByCategory(), getFxRates()]);
  const spentMap = Object.fromEntries(spent.map((s) => [s.category.toLowerCase(), num(s.total)]));
  const years = [...new Set(items.map((i) => i.year))].sort();

  return (
    <div>
      <PageIntro
        title="Begroting"
        description="Alle bedragen staan eerst in euro. Het dollarbedrag is de live omrekening, ter referentie. Eerdere jaren tonen de geplande posten naast wat er al echt is uitgegeven."
        hint="Voor 2025 en 2026 matcht ‘Werkelijk’ grof op categorienaam. 2027 volgt de begroting: water, elektra, keuken, onderhoud en onvoorzien. Loon bewaker hoort niet bij 2027."
      />

      <Begroting2027 rates={rates} />

      {years.map((year) => {
        const yearItems = items.filter((i) => i.year === year);
        const planned = yearItems.reduce((s, i) => s + num(i.planned_usd), 0);
        return (
          <section key={year} className="mb-8 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold">{year}</h2>
              <p className="text-sm text-muted-foreground">
                Gepland totaal:{" "}
                <span className="font-medium text-foreground">
                  <UsdAmount usd={planned} rates={rates} />
                </span>
              </p>
            </div>

            <div className="space-y-3 md:hidden">
              {yearItems.map((item) => {
                const key = item.label.toLowerCase();
                const match =
                  spent.find((s) =>
                    key.includes(s.category.toLowerCase().split(" ")[0] ?? "") ||
                    s.category.toLowerCase().includes(key.split(" ")[0] ?? ""),
                  )?.total ??
                  spentMap[key] ??
                  0;
                return (
                  <article key={item.id} className="rounded-xl border bg-background/70 p-3">
                    <p className="font-medium">{item.label}</p>
                    <div className="mt-2 flex justify-between gap-3 text-sm">
                      <span>
                        <span className="text-muted-foreground">Gepland </span>
                        <UsdAmount usd={item.planned_usd} rates={rates} />
                      </span>
                      <span className="text-muted-foreground">
                        Werkelijk <UsdAmount usd={match} rates={rates} />
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Post</TableHead>
                    <TableHead>Gepland</TableHead>
                    <TableHead>Indicatie werkelijk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {yearItems.map((item) => {
                    const key = item.label.toLowerCase();
                    const match =
                      spent.find((s) =>
                        key.includes(s.category.toLowerCase().split(" ")[0] ?? "") ||
                        s.category.toLowerCase().includes(key.split(" ")[0] ?? ""),
                      )?.total ??
                      spentMap[key] ??
                      0;
                    return (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.label}</TableCell>
                        <TableCell>
                          <UsdAmount usd={item.planned_usd} rates={rates} />
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          <UsdAmount usd={match} rates={rates} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>
        );
      })}

      {user?.role === "admin" ? (
        <BudgetForm />
      ) : (
        <Hint>Alleen admins kunnen begrotingsposten voor eerdere jaren toevoegen.</Hint>
      )}
    </div>
  );
}
