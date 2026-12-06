# Chilimate investeerdersportaal

Webportaal voor de Chilimate / New Earth community op Ometepe: gedeeld overzicht van kapitaalinleg, community-jaarbijdrage, kasboek, begroting en vergaderverslagen.

## Wat zit erin

- **Dashboard** met kasstand, inleg, openstaande bedragen en hero-foto van Ometepe
- **Investeerders** — target vs gestort kapitaal
- **Jaarbijdrage** — vanaf 2027: **$2.500 / jaar** per investeerder (of **/12** maandelijks), met status betaald / deels / due
- **Kasboek** — leden dienen in, admins keuren goed
- **Begroting** en **vergaderingen** met actiepunten
- **Gebruikersbeheer** (alleen admin)

## Lokaal starten

```bash
npm install
env -u DATABASE_URL npm run dev
```

Open [http://127.0.0.1:3457](http://127.0.0.1:3457).

Startaccounts (seed):

- `tessafrunt@proton.me`
- `johannes0402@proton.me`
- wachtwoord: `Chilimate2026!` (wijzig na livegang)

Zonder `DATABASE_URL` gebruikt de app een lokale in-memory Postgres (PGlite) en seeden de startgegevens automatisch.

## Productie

Bij publish via Grok Build krijgt de app Postgres. Zet optioneel `AUTH_SECRET` in Secrets voor sessie-ondertekening (lokaal is er een fallback).

```bash
npm run build
npm start
```

## Rollen

| Rol | Mag |
|---|---|
| Lid | Alles zien, transacties indienen, actiepunten afvinken |
| Admin | Goedkeuren, investeerders/inleg/jaarbijdrage/begroting/users/verslagen beheren |
