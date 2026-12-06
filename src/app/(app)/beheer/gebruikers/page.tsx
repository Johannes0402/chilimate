import { redirect } from "next/navigation";
import { PageIntro } from "@/components/hint";
import { UserForm } from "@/components/user-form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getSessionUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { listUsers } from "@/lib/queries";

export default async function UsersAdminPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") redirect("/");
  const users = await listUsers();

  return (
    <div>
      <PageIntro
        title="Gebruikers"
        description="Accounts voor investeerders. Later voeg je iedereen toe zodra e-mails rond zijn."
        hint="Admins mogen data wijzigen en goedkeuren. Leden zien alles en mogen transacties indienen."
      />

      <div className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Naam</TableHead>
              <TableHead>E-mail</TableHead>
              <TableHead>Rol</TableHead>
              <TableHead>Sinds</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.name}</TableCell>
                <TableCell>{u.email}</TableCell>
                <TableCell>{u.role === "admin" ? "Admin" : "Lid"}</TableCell>
                <TableCell>{formatDate(u.created_at)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="mt-8">
        <UserForm />
      </div>
    </div>
  );
}
