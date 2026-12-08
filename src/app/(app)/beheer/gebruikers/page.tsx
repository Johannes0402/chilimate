import { redirect } from "next/navigation";
import { DataMigrate } from "@/components/data-migrate";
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
        description="Accounts, rollen, vergrendelingen en wachtwoord-resets."
        hint="Bij elke andere gebruiker kun je ‘Nieuw wachtwoord’ zetten en dat veilig delen. Je eigen wachtwoord wijzig je niet hier."
      />

      <UsersAdmin
        users={users}
        resets={resets}
        currentUserId={user.id}
      />

      <div className="mt-8">
        <UserForm />
      </div>

      <DataMigrate />
    </div>
  );
}
