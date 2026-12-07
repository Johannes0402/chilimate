import { ensureMigrations } from "@/lib/db";

/**
 * Ensure schema is ready. Never wipe or insert financial/personal data on HTTP requests.
 * Default settings come from migrations at migrate time.
 */
export async function ensureSeeded() {
  await ensureMigrations();
}
