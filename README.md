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
export AUTH_SECRET="jouw-lokale-geheime-sleutel"
env -u DATABASE_URL npm run dev
```

Open [http://127.0.0.1:3457](http://127.0.0.1:3457).

Bij de eerste start: ga naar **Setup** en kies zelf een wachtwoord voor de twee admin-accounts (`tessafrunt@proton.me` en `johannes0402@proton.me`). Er staat geen standaardwachtwoord in de code.

Zonder `DATABASE_URL` gebruikt de app een lokale in-memory Postgres (PGlite) en seeden de community-startgegevens automatisch.

## Productie

Bij publish via Grok Build krijgt de app Postgres. Zet `AUTH_SECRET` in Secrets voor sessie-ondertekening (verplicht).

```bash
npm run build
npm start
```

## Rollen

| Rol | Mag |
|---|---|
| Lid | Alles zien, transacties indienen, actiepunten afvinken |
| Admin | Goedkeuren, investeerders/inleg/jaarbijdrage/begroting/users/verslagen beheren |
