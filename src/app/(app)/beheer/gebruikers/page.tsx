import { redirect } from "next/navigation";
import { EmailTestForm } from "@/components/email-test-form";
import { PageIntro } from "@/components/hint";
import { UserForm } from "@/components/user-form";
import { UsersAdmin } from "@/components/users-admin";
import { getSessionUser } from "@/lib/auth";
import { listPendingPasswordResets, listUsers } from "@/lib/queries";

export default async function UsersAdminPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") redirect("/");
  const [users, resets] = await Promise.all([
    listUsers(),
    listPendingPasswordResets(),
  ]);

  return (
    <div>
      <PageIntro
        title="Gebruikers"
        description="Accounts, rollen, vergrendelingen, laatste bezoek en wachtwoord-resets."
        hint="‘Laatst gezien’ is alleen voor admins: zo zie je of iemand nog meeleest. Bij elke andere gebruiker kun je ‘Nieuw wachtwoord’ zetten. Je eigen wachtwoord wijzig je niet hier."
      />

      <UsersAdmin
        users={users}
        resets={resets}
        currentUserId={user.id}
      />

      <div className="mt-8">
        <UserForm />
      </div>

      <EmailTestForm defaultTo="johannes0402@proton.me" />
    </div>
  );
}
