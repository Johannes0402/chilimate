# Plan: e-mail bij nieuw vergaderverslag

Status: **uitgesteld** — eerst e-mail/DNS uitzoeken; daarna oppakken.  
Laatst bijgewerkt: 2026-03-10

## Doel

Als een admin een nieuw verslag plaatst op `/vergaderingen`, ontvangen alle actieve gebruikers automatisch een e-mail met (minstens) titel, datum en link naar het verslag.

## Huidige situatie

- Verslagen: `POST /api/meetings` (admin-only) → Postgres `meetings` (+ `action_items`).
- Gebruikers hebben `email` in tabel `users`.
- Er is **geen** e-mailverzending in de app (wachtwoord-reset mailt ook niet).
- `chilimate.com` is nu vooral **URL/hosting** (Vercel), geen mailbox-hosting.

## Kan dit via Resend? (ja)

Resend stuurt de mail; Chilamate hoeft geen inbox/SMTP te hosten.

1. Account op [resend.com](https://resend.com).
2. API-key aanmaken.
3. **Afzender-domein** verifiëren:
   - DNS bij de registrar/DNS van `chilimate.com` (niet per se “e-mailhosting”).
   - Resend geeft SPF + DKIM (+ optioneel DMARC) records; die toevoegen volstaat voor *verzenden*.
   - Ontvangen mail (`info@…`) is optioneel en los — daarvoor is aparte mailbox-hosting nodig.
4. Tijdens testen: Resend onboarding-adres (`@resend.dev`) werkt beperkt; productie: eigen domein.
5. Secrets in Vercel: `RESEND_API_KEY`, `EMAIL_FROM` (bijv. `vergaderingen@chilimate.com`), plus bestaande `APP_ORIGIN`.

## Implementatie (als we verdergaan)

1. Kleine mail-helper (`src/lib/email.ts`) met Resend SDK of `fetch` naar Resend API.
2. Na succesvolle insert in `POST /api/meetings`: actieve users ophalen → mailen.
3. Fail-soft: verslag blijft opgeslagen als mail faalt; admin-toast met status.
4. Per ontvanger sturen (geen zichtbare BCC-lijst).
5. Inhoud — keuze open:
   - **A (aanbevolen):** samenvatting + link naar `/vergaderingen/{id}`
   - **B:** volledige verslagtekst in de mail (Markdown → HTML)

Geen DB-migratie nodig voor de basisvariant. Later optioneel: opt-out / voorkeuren in Beheer.

## Checklist vóór bouw

- [ ] Resend-account + API-key
- [ ] Domein `chilimate.com` (of subdomein) geverifieerd in Resend, of tijdelijk test-from
- [ ] DNS SPF/DKIM gezet waar DNS van chilimate beheerd wordt
- [ ] Keuze A of B voor mailinhoud
- [ ] `RESEND_API_KEY` + `EMAIL_FROM` in Vercel env

## Niet in scope (nu)

- Wachtwoord-reset per e-mail (zelfde infrastructuur later herbruikbaar)
- Inbox / IMAP op chilimate.com
- Opt-out UI
