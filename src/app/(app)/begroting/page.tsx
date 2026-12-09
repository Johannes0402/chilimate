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
import { money, num } from "@/lib/format";
import { listBudgetItems, spendingByCategory } from "@/lib/queries";

export default async function BudgetPage() {
  const user = await getSessionUser();
  const items = await listBudgetItems();
  const spent = await spendingByCategory();
  const spentMap = Object.fromEntries(spent.map((s) => [s.category.toLowerCase(), num(s.total)]));
  const years = [...new Set(items.map((i) => i.year))].sort();

  return (
    <div>
      <PageIntro
        title="Begroting"
        description="Geplande posten per jaar naast wat er al echt is uitgegeven (uit het kasboek)."
        hint="‘Werkelijk’ matcht grof op categorienaam. Exacte koppeling verbeteren we later; dit geeft alvast richting."
      />

      {years.map((year) => {
        const yearItems = items.filter((i) => i.year === year);
        const planned = yearItems.reduce((s, i) => s + num(i.planned_usd), 0);
        return (
          <section key={year} className="mb-8 rounded-2xl border bg-card/90 p-4 shadow-sm sm:p-5">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <h2 className="font-heading text-xl font-semibold">{year}</h2>
              <p className="text-sm text-muted-foreground">
                Gepland totaal: <span className="font-medium text-foreground">{money(planned)}</span>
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
                        {money(item.planned_usd)}
                      </span>
                      <span className="text-muted-foreground">
                        Werkelijk {money(match)}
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
                        <TableCell>{money(item.planned_usd)}</TableCell>
                        <TableCell className="text-muted-foreground">{money(match)}</TableCell>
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
        <Hint>Alleen admins kunnen begrotingsposten toevoegen.</Hint>
      )}
    </div>
  );
}
