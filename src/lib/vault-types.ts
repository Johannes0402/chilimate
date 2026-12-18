export type VaultKind = "tekening" | "aankoop" | "overig";

export type VaultDocument = {
  id: string;
  title: string;
  kind: VaultKind;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by_name: string | null;
  created_at: string;
};

export function isVaultKind(value: unknown): value is VaultKind {
  return value === "tekening" || value === "aankoop" || value === "overig";
}
