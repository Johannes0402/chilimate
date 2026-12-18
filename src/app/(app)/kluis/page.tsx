import { PageIntro } from "@/components/hint";
import { VaultPanel } from "@/components/vault-panel";
import { getSessionUser } from "@/lib/auth";
import {
  isVaultUnlocked,
  listVaultDocuments,
  vaultPasswordConfigured,
} from "@/lib/vault";

export default async function KluisPage() {
  const user = await getSessionUser();
  const configured = await vaultPasswordConfigured();
  const unlocked = user ? await isVaultUnlocked(user.id) : false;
  const documents = unlocked ? await listVaultDocuments() : [];

  return (
    <div>
      <PageIntro
        title="Kluis"
        description="Tekeningen, aankoopstukken en andere landgoeddocumenten, achter het gedeelde kluiswachtwoord."
        hint="Elk lid kan openen en downloaden. Alleen een admin voegt documenten toe of haalt ze weg."
      />
      <section className="mb-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Welk wachtwoord</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Het wachtwoord van de kluis is niet je persoonlijke inlogwachtwoord.
          Het is een apart, gedeeld kluiswachtwoord. Dat wachtwoord kun je
          ontvangen via Johannes.
        </p>
      </section>
      <section className="mb-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-lg font-semibold">Wat mag erin</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Toegestaan: PDF, JPG, PNG, WEBP en HEIC.</li>
          <li>Een PDF mag maximaal 4 MB zijn. Grotere PDF’s worden niet verkleind.</li>
          <li>
            Een foto mag tot 25 MB zijn. Is die groter dan 4 MB, dan wordt hij
            verkleind tot hij in de kluis past. Een foto die al binnen 4 MB valt,
            blijft ongewijzigd.
          </li>
          <li>Een Apple-foto (HEIC) wordt omgezet naar JPG.</li>
        </ul>
      </section>
      <VaultPanel
        isAdmin={user?.role === "admin"}
        configured={configured}
        unlocked={unlocked}
        documents={documents}
      />
    </div>
  );
}
