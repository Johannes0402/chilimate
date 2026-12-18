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
      <VaultPanel
        isAdmin={user?.role === "admin"}
        configured={configured}
        unlocked={unlocked}
        documents={documents}
      />
    </div>
  );
}
