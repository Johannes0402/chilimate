/**
 * Runtime seed is intentionally a no-op.
 * Default settings come from migrations/005_default_settings.sql at migrate time.
 * Never wipe or insert financial/personal data on HTTP requests.
 */
export async function ensureSeeded() {
  return;
}
