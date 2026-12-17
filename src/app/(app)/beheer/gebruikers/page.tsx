import { redirect } from "next/navigation";
import { InvestorMembersAdmin } from "@/components/investor-members-admin";
import { MemberBroadcastForm } from "@/components/member-broadcast-form";
import { OutboundEmailsLog } from "@/components/outbound-emails-log";
import { PageIntro } from "@/components/hint";
import { UserForm } from "@/components/user-form";
import { UsersAdmin } from "@/components/users-admin";
import { getSessionUser } from "@/lib/auth";
import { processPendingTargetedMail } from "@/lib/email";
import {
  listInvestorMembers,
  listInvestors,
  listOutboundEmails,
  listPendingPasswordResets,
  listUsers,
} from "@/lib/queries";

export default async function UsersAdminPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") redirect("/");

  const pendingNote = await processPendingTargetedMail(user);

  const [users, resets, outbound, investors, members] = await Promise.all([
    listUsers(),
    listPendingPasswordResets(),
    listOutboundEmails(50),
    listInvestors(),
    listInvestorMembers(),
  ]);

  return (
    <div>
      <PageIntro
        title="Gebruikers"
        description="Accounts, rollen, vergrendelingen, laatste bezoek en wachtwoord-resets."
        hint="‘Laatst gezien’ is alleen voor admins: zo zie je of iemand nog meeleest. Bij elke andere gebruiker kun je ‘Nieuw wachtwoord’ zetten. Je eigen wachtwoord wijzig je niet hier."
      />

      {pendingNote ? (
        <p className="mb-6 rounded-xl border border-[var(--canopy)]/30 bg-[var(--canopy)]/8 px-4 py-3 text-sm text-[var(--canopy)]">
          {pendingNote}
        </p>
      ) : null}

      <UsersAdmin
        users={users}
        resets={resets}
        currentUserId={user.id}
      />

      <div className="mt-8">
        <UserForm />
      </div>

      <InvestorMembersAdmin
        users={users}
        investors={investors}
        members={members}
      />

      <MemberBroadcastForm />
      <OutboundEmailsLog emails={outbound} />

      <section className="mt-10 max-w-2xl rounded-2xl border border-border/80 bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Bronbestanden</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          De website is opgebouwd vanuit deze twee spreadsheets. Alleen admins
          zien deze links — handig om terug te kijken waar bedragen en namen
          vandaan kwamen.
        </p>
        <ul className="mt-4 space-y-3 text-sm">
          <li>
            <a
              href="https://docs.google.com/spreadsheets/d/1p5rIUBiwXMWYW4eV9W6zGkPB8jok_eBSEMgHYBLvnM4/edit?usp=sharing"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
            >
              Google Sheet — New earth financiële overview
            </a>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Oorspronkelijk community-overzicht (inleg, kas, overzicht).
            </p>
          </li>
          <li>
            <a
              href="https://1drv.ms/x/c/84b94760115ad446/IQCs7Okwzz1RSLhBgHb006sCAbvQNDxZyWkQrnkspod3JbI?e=xhEnF6"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[var(--canopy)] underline-offset-2 hover:underline"
            >
              OneDrive Excel — Ferry / nicarevolut
            </a>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Excel met uitgaven en aanvullende boekingen (importbron).
            </p>
          </li>
        </ul>
      </section>
    </div>
  );
}
