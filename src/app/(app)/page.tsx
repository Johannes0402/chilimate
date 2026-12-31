import Link from "next/link";
import { UsdAmount } from "@/components/euro-amount";
import { HeroBanner } from "@/components/hero-banner";
import { Hint } from "@/components/hint";
import { OpenClaimsAlert } from "@/components/open-claims-alert";
import { StatCard } from "@/components/stat-card";
import { DueStatusBadge } from "@/components/due-status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSessionUser } from "@/lib/auth";
import { categoryLabel, eurToUsd, money, formatAmsterdamDeadline, formatDate, num, usdToEur } from "@/lib/format";
import { openCommunityClaimBalances } from "@/lib/open-community-claims";
import { processProposalJobs } from "@/lib/proposal-jobs";
import {
  claimRepaymentsPaidByClaimId,
  communityDueStatus,
  dashboardStats,
  getCommunityDueSettings,
  getCommunityName,
  getFxRates,
  getInvestorMembership,
  listMeetings,
  listProposals,
  listTransactions,
  spendingByCategory,
} from "@/lib/queries";

export default async function DashboardPage() {
  const user = await getSessionUser();
  try {
    await processProposalJobs();
  } catch (error) {
    console.error("proposal jobs (dashboard) failed", error);
  }
  const [
    stats,
    communityName,
    categories,
    pending,
    meetings,
    dueSettings,
    claimPaid,
    proposals,
    membership,
    rates,
  ] = await Promise.all([
    dashboardStats(),
    getCommunityName(),
    spendingByCategory(),
    listTransactions("pending"),
    listMeetings(),
    getCommunityDueSettings(),
    claimRepaymentsPaidByClaimId(),
    listProposals(user?.id),
    user ? getInvestorMembership(user.id) : Promise.resolve(null),
    getFxRates(),
  ]);
  const openProposals = proposals.filter((proposal) => proposal.status === "open");
  const hasVoteRight = Boolean(membership);
  const dues = await communityDueStatus(dueSettings.startYear);
  const dueOpen = dues.filter((d) => d.status !== "betaald").length;
  const duePaid = dues.filter((d) => d.status === "betaald").length;
  const claimBalances = openCommunityClaimBalances(
    claimPaid,
    dueSettings.fx.eurUsd,
  );
  const kasboekEur = usdToEur(stats.kasboekBalance, rates);
  const budgetUsd = eurToUsd(stats.budgetEur, rates);
  const kasstandUsd = stats.kasboekBalance + budgetUsd;
  const kasstandEur = kasboekEur == null ? null : kasboekEur + stats.budgetEur;
  const kasboekEurLabel = kasboekEur == null ? "—" : money(kasboekEur, "EUR");

  return (
    <div>
      <HeroBanner
        communityName={communityName}
        userName={user?.name ?? "investeerder"}
      />

      {openProposals.length > 0 ? (
        <section className="mb-8 rounded-2xl border border-[var(--canopy)]/30 bg-card/90 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-heading text-xl font-semibold">
                Open stemrondes
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Niet stemmen telt stilzwijgend als akkoord, zolang de Ja/Nee-ronde
                loopt. Groepsoverleg pauzeert de stemming. Deadlines staan in
                Amsterdamse tijd. Heeft jullie unit al gestemd, dan kun je nog
                een opmerking toevoegen zonder de stem te wijzigen.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/voorstellen">Alle voorstellen</Link>
            </Button>
          </div>
          <ul className="mt-4 space-y-3">
            {openProposals.map((proposal) => {
              const unitVoted = Boolean(proposal.my_choice);
              const meetingOpen = proposal.meeting_status === "collecting";
              const meetingAnswered = Boolean(proposal.my_meeting_answered);
              return (
                <li key={proposal.id}>
                  <Link
                    href={`/voorstellen/${proposal.id}`}
                    className="block rounded-xl border border-border/70 bg-background/60 px-3 py-3 transition hover:border-[var(--canopy)]/40"
                  >
                    <p className="font-medium">{proposal.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {meetingOpen
                        ? "Ja/Nee-stemming gepauzeerd voor groepsoverleg"
                        : `Stemtermijn tot ${formatAmsterdamDeadline(proposal.ends_at)}`}
                    </p>
                    <p className="mt-1 text-sm">
                      {meetingOpen
                        ? hasVoteRight || user?.role === "admin"
                          ? meetingAnswered
                            ? "Beschikbaarheid doorgegeven · wacht op de datum van de Portal Call"
                            : hasVoteRight
                              ? "Geef aan op welke data jullie unit kan voor de Portal Call"
                              : "Geef aan op welke data jij kunt voor de Portal Call"
                          : "Groepsoverleg loopt"
                        : hasVoteRight
                          ? unitVoted
                            ? "Jullie unit heeft gestemd · nog een opmerking mogelijk"
                            : "Jullie unit moet nog stemmen"
                          : "Je hebt geen stemrecht"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Kasstand"
          value={kasstandEur == null ? "—" : money(kasstandEur, "EUR")}
          detail={`≈ ${money(kasstandUsd)} live · Kasboek ${kasboekEurLabel} (≈ ${money(stats.kasboekBalance)}) · budget ${money(stats.budgetEur, "EUR")}`}
          tone="lake"
          hint="Goedgekeurde kas-inkomsten min kas-uitgaven, plus het saldo van de budgetpotjes. De kasstand staat in euro. Het kasboek wordt met de live koers naar euro omgerekend. Het dollarbedrag staat eronder ter referentie. Maandbijdragen op de budgetpagina tellen meteen mee. Een goedgekeurde afboeking uit een potje verlaagt de kasstand. Voorgeschoten bedragen tellen niet mee. In het kasboek vink je af wanneer zo'n voorschot is terugbetaald; dat vinkje wijzigt de kasstand niet."
        />
        <StatCard
          label="Totale inleg"
          value={money(stats.totalContributed, "EUR")}
          detail={`≈ ${money(eurToUsd(stats.totalContributed, rates))} live`}
          tone="good"
          hint="Som van alle kapitaalinleg door investeerders, in euro. Het dollarbedrag is de live omrekening, ter referentie. Los van de jaarbijdrage vanaf 2026."
        />
        <StatCard
          label="Nog openstaande inleg"
          value={money(stats.openInleg, "EUR")}
          detail={`≈ ${money(eurToUsd(stats.openInleg, rates))} live`}
          tone={stats.openInleg > 0 ? "warn" : "good"}
          hint="Verschil tussen target-inleg per unit en wat al is gestort, in euro. Het dollarbedrag is de live omrekening, ter referentie."
        />
        <StatCard
          label="Wacht op goedkeuring"
          value={String(stats.pendingCount)}
          tone={stats.pendingCount > 0 ? "warn" : "default"}
          hint="Transacties die een lid heeft ingediend. Admins keuren ze goed of af in het kasboek."
        />
      </div>

      <OpenClaimsAlert balances={claimBalances} rates={rates} />

      <section className="mb-8 rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-semibold">
              Community-jaarbijdrage {dueSettings.startYear}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Vanaf 1 januari {dueSettings.startYear}:{" "}
              {money(dueSettings.annualDueEur, "EUR")} per investeerder per jaar
              (of {money(dueSettings.annualDueEur / 12, "EUR")} / maand; ≈{" "}
              {money(dueSettings.annualDueUsd)} live USD).
            </p>
            <Hint>
              Dit is apart van de eenmalige/kapitaalinleg. Groen = volledig
              bij, oranje = deels, rood/due = nog niets of rest-open.
            </Hint>
          </div>
          <Button asChild variant="outline">
            <Link href="/community-bijdrage">Bekijk status</Link>
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Badge className="bg-[var(--canopy)] text-white">{duePaid} betaald</Badge>
          <Badge variant="outline" className="border-[#b42318]/40 text-[#b42318]">
            {dueOpen} nog due / deels
          </Badge>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {dues.slice(0, 6).map((d) => (
            <div
              key={d.investor_id}
              className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3 py-2"
            >
              <div>
                <p className="text-sm font-medium">{d.display_name}</p>
                <p className="text-xs text-muted-foreground">
                  {money(d.paid_eur, "EUR")} / {money(d.annual_due_eur, "EUR")}
                  <span className="mt-0.5 block">
                    ≈ {money(eurToUsd(d.paid_eur, rates))} / {money(eurToUsd(d.annual_due_eur, rates))}
                  </span>
                </p>
              </div>
              <DueStatusBadge status={d.status} />
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
          <h2 className="font-heading text-xl font-semibold">Uitgaven per categorie</h2>
          <Hint>
            Gebaseerd op goedgekeurde uitgaande transacties, eerst in euro.
            Het dollarbedrag is de live omrekening. Aanschaf
            land/grond, Bouw, Water en Rancho staan apart.
          </Hint>
          <div className="mt-4 space-y-3">
            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nog geen uitgaven.</p>
            ) : (
              <>
                {categories.map((c) => {
                  const pct =
                    stats.totalSpent > 0
                      ? (num(c.total) / stats.totalSpent) * 100
                      : 0;
                  return (
                    <div key={c.category}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>{categoryLabel(c.category)}</span>
                        <span className="text-right font-medium">
                          <UsdAmount usd={c.total} rates={rates} />
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-[var(--canopy)]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="flex justify-between border-t border-border/70 pt-3 text-sm font-semibold">
                  <span>Totaal</span>
                  <span className="text-right">
                    <UsdAmount usd={stats.totalSpent} rates={rates} />
                  </span>
                </div>
              </>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-xl font-semibold">Te keuren</h2>
            <Button asChild size="sm" variant="outline">
              <Link href="/kasboek">Kasboek</Link>
            </Button>
          </div>
          <Hint>
            Leden boeken hier hun uitgaven of voorschotten. Pas na admin-goedkeuring
            tellen ze mee in kas en totalen.
          </Hint>
          {pending.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              Geen openstaande goedkeuringen — netjes.
            </p>
          ) : (
            <>
              <div className="mt-4 space-y-2 md:hidden">
                {pending.slice(0, 6).map((t) => (
                  <div
                    key={t.id}
                    className="flex items-start justify-between gap-3 rounded-xl border bg-background/60 px-3 py-2.5"
                  >
                    <div>
                      <p className="font-medium">{categoryLabel(t.category)}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(t.transaction_date)} ·{" "}
                        {t.description || t.paid_by_name}
                      </p>
                    </div>
                    <p className="shrink-0 text-right font-medium">
                      <UsdAmount usd={t.amount_usd} rates={rates} />
                    </p>
                  </div>
                ))}
              </div>
              <div className="mt-4 hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Datum</TableHead>
                      <TableHead>Wat</TableHead>
                      <TableHead className="text-right">Bedrag</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pending.slice(0, 6).map((t) => (
                      <TableRow key={t.id}>
                        <TableCell>{formatDate(t.transaction_date)}</TableCell>
                        <TableCell>
                          <p className="font-medium">{categoryLabel(t.category)}</p>
                          <p className="text-xs text-muted-foreground">
                            {t.description || t.paid_by_name}
                          </p>
                        </TableCell>
                        <TableCell className="text-right">
                          <UsdAmount usd={t.amount_usd} rates={rates} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </section>
      </div>

      <section className="mt-6 rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-xl font-semibold">Recente vergaderingen</h2>
          <Button asChild variant="outline" size="sm">
            <Link href="/vergaderingen">Alles</Link>
          </Button>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {meetings.slice(0, 4).map((m) => (
            <Link
              key={m.id}
              href={`/vergaderingen/${m.id}`}
              className="rounded-xl border border-border/70 bg-background/50 p-4 transition hover:border-[var(--canopy)]/40"
            >
              <p className="text-xs text-muted-foreground">{formatDate(m.meeting_date)}</p>
              <p className="mt-1 font-medium">{m.title}</p>
              <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                {m.attendees || "Geen aanwezigen genoteerd"}
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
