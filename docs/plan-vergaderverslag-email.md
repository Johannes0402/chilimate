# Plan: e-mail bij nieuw vergaderverslag

Status: **geïmplementeerd** — Resend + DNS verified; mail bij `POST /api/meetings`.  
From: `noreply@mail.chilimate.com` · Laatst bijgewerkt: 2026-03-10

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

## Resend setup (stap-voor-stap)

Chilamate.com is alleen website-hosting; Resend doet het verzenden. DNS-records voor SPF/DKIM zet je bij wie de DNS van `chilimate.com` beheert (registrar, Cloudflare, Vercel DNS, …).

### Stap 1 — Domein toevoegen in Resend

1. Open [resend.com/domains](https://resend.com/domains)
2. **Add Domain**
3. Advies voor Chilamate: subdomein `mail.chilimate.com` (reputatie apart van de website)
   - Alternatief: root `chilimate.com` als je `…@chilimate.com` wilt zonder subdomein
4. Kies regio dicht bij ontvangers (bijv. **eu-west-1** / Frankfurt als dat beschikbaar is, anders US)
5. Bevestig — Resend toont DNS-records (DKIM + SPF, vaak als `TXT` / `MX` / `CNAME`)

### Stap 2 — DNS-records zetten

1. Open het DNS-paneel waar `chilimate.com` nameservers naartoe wijzen
2. Kopieer **exact** elk record uit Resend (naam, type, waarde)
3. Let op:
   - bij Cloudflare: CNAME’s op **DNS only** (grijze wolk), niet proxied
   - geen trailing dots / typfouten; copy-paste
4. Wacht 5–15 min (soms tot 72 u)
5. In Resend: **Verify** / wacht tot status **Verified**
6. Check optioneel: [dns.email](https://dns.email) (Resend-tool)

### Stap 3 — DMARC (aanbevolen na verify)

Voeg bij DNS toe (als er nog geen `_dmarc` is), bijv.:

```text
Type: TXT
Name: _dmarc
Value: v=DMARC1; p=none; rua=mailto:jouw-admin@voorbeeld.nl
```

`p=none` = eerst monitoren; later strenger zetten.

### Stap 4 — API-key

1. [resend.com/api-keys](https://resend.com/api-keys) → **Create API Key**
2. Naam: `chilimate-production`
3. Permission: **Sending access**
4. Optioneel: beperk tot het geverifieerde domein
5. Kopieer de key **één keer** (daarna niet meer zichtbaar) → bewaar veilig voor Vercel

### Stap 5 — From-adres + Vercel secrets (later, bij code)

- From bij subdomein: `vergaderingen@mail.chilimate.com`
- From bij root: `vergaderingen@chilimate.com`
- Env: `RESEND_API_KEY`, `EMAIL_FROM`, bestaande `APP_ORIGIN`

### Stap 6 — Testmail (in Resend UI)

Dashboard → **Emails** / Send test naar je eigen inbox. Pas als dat aankomt: app-integratie bouwen.

## Checklist

- [x] Domein `mail.chilimate.com` in Resend
- [x] DNS SPF/DKIM (+ DMARC) bij mijn.host · **Verified**
- [x] API-key + `EMAIL_FROM=noreply@mail.chilimate.com` in Vercel
- [x] App: `src/lib/email.ts` + hook in `POST /api/meetings` (fail-soft, kopie + link)
- [ ] Productie-test: één echt verslag publiceren en inbox checken

## Niet in scope (nu)

- Wachtwoord-reset per e-mail (zelfde infrastructuur later herbruikbaar)
- Inbox / IMAP op chilimate.com
- Opt-out UI
