import { PageIntro } from "@/components/hint";
import { listVisibleBunqAccounts } from "@/lib/bunq";
import { formatAmsterdamDateTime, money } from "@/lib/format";

function formatBalance(balance: string | null, currency: string | null) {
  if (balance == null) return "—";
  const amount = Number(balance);
  if (!Number.isFinite(amount)) return "—";
  if (currency === "EUR" || currency === "USD" || currency === "NIO") {
    return money(amount, currency);
  }
  return `${balance} ${currency ?? ""}`.trim();
}

export default async function RekeningenPage() {
  const { accounts, error, fetchedAt } = await listVisibleBunqAccounts();
  const amounts = accounts
    .map((account) => Number(account.balance))
    .filter((amount) => Number.isFinite(amount));
  const max = Math.max(0, ...amounts);

  return (
    <div>
      <PageIntro
        title="Rekeningen"
        description="Beschikbaar saldo van de drie communityrekeningen bij bunq."
        hint="Alleen chilamate, lening marius en chilamate begroting zijn zichtbaar. Andere bunq-rekeningen blijven buiten dit overzicht. De koppeling leest alleen saldi en doet geen betalingen."
      />

      {error ? (
        <p className="mb-4 rounded-2xl border border-[#c9844c]/40 bg-card/90 px-4 py-3 text-sm text-[#8a5a28]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-3 md:grid-cols-3">
        {accounts.map((account) => {
          const amount = Number(account.balance);
          const width =
            account.found && Number.isFinite(amount) && max > 0
              ? Math.max(6, (Math.max(amount, 0) / max) * 100)
              : 0;
          return (
            <article
              key={account.name}
              className="rounded-2xl border bg-card/90 p-4 shadow-sm"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {account.name}
              </p>
              <p className="font-heading mt-2 text-2xl font-semibold tracking-tight">
                {account.found
                  ? formatBalance(account.balance, account.currency)
                  : "—"}
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-[var(--lake)]"
                  style={{ width: `${width}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {account.found
                  ? account.status === "ACTIVE"
                    ? "Beschikbaar"
                    : account.status || "Saldo"
                  : "Deze rekening is niet gevonden"}
              </p>
            </article>
          );
        })}
      </div>

      {fetchedAt ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Bijgewerkt {formatAmsterdamDateTime(fetchedAt)}
        </p>
      ) : null}
    </div>
  );
}
