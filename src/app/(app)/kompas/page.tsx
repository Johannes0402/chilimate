import { AgreementsManager } from "@/components/agreements-manager";
import { PageIntro } from "@/components/hint";
import { getSessionUser } from "@/lib/auth";
import { listAgreements } from "@/lib/queries";

export default async function KompasPage() {
  const user = await getSessionUser();
  const isAdmin = user?.role === "admin";
  const agreements = await listAgreements({ includeInactive: isAdmin });

  return (
    <div>
      <PageIntro
        title="Kompas"
        description="Onze gedeelde afspraken — licht, helder en bij te werken wanneer de cirkel iets nieuws besluit."
        hint="Geen zwaar reglement, wel een gezamenlijk kompas: wat we samen afspreken over inleg, bijdragen, onderhoud en overleg."
      />
      {user ? <AgreementsManager user={user} agreements={agreements} /> : null}
    </div>
  );
}
