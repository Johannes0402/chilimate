# Chilimate investeerdersportaal

Webportaal voor de Chilimate / New Earth community op Ometepe: gedeeld overzicht van kapitaalinleg, community-jaarbijdrage, kasboek, begroting en vergaderverslagen.

## Wat zit erin

- **Dashboard** met kasstand, inleg, openstaande bedragen en hero-foto van Ometepe
- **Investeerders** — target vs gestort kapitaal
- **Jaarbijdrage** — vanaf 2027: **$2.500 / jaar** per investeerder (of **/12** maandelijks)
- **Kasboek** — leden dienen in, admins keuren goed
- **Begroting** en **vergaderingen** met actiepunten
- **Gebruikersbeheer** (alleen admin)

## Lokaal starten

```bash
npm install
export AUTH_SECRET="jouw-lokale-geheime-sleutel"
export SETUP_BOOTSTRAP_SECRET="jouw-eenmalige-setup-code"
export ADMIN_BOOTSTRAP_EMAIL="admin@example.com"
export ADMIN_BOOTSTRAP_PASSWORD="sterk-wachtwoord-min-10"
env -u DATABASE_URL npm run dev
```

Open [http://127.0.0.1:3457](http://127.0.0.1:3457).

1. Ga naar **/setup**
2. Vul de setup-code in (= `SETUP_BOOTSTRAP_SECRET`)
3. De eerste admin komt uit `ADMIN_BOOTSTRAP_EMAIL` + `ADMIN_BOOTSTRAP_PASSWORD`
4. Log daarna in; nieuwe accounts alleen via **Beheer** (geen open registratie)
5. **Wachtwoord vergeten** vraagt een reset aan; een admin keurt goed onder Beheer
6. Te veel mislukte logins op één e-mailadres geven een korte cooldown; een admin kan resetten

De broncode bevat geen persoons- of investeerderdata; vul cijfers in via Beheer. Bestaande database-inhoud blijft onaangeroerd.

## Productie

Zet in Secrets:

- `AUTH_SECRET` — sessie-ondertekening (verplicht; wordt gehashed tot een 32-byte sleutel)
- `SETUP_BOOTSTRAP_SECRET` — eenmalige setup-code (verplicht tot de eerste admin bestaat)
- `ADMIN_BOOTSTRAP_EMAIL` — e-mail van de eerste admin (gebruik `johannes0402@proton.me`)
- `ADMIN_BOOTSTRAP_PASSWORD` — wachtwoord voor die admin (min. 10 tekens)
- `ADMIN_BOOTSTRAP_NAME` — optioneel weergavenaam (standaard `Admin`)
- `DATA_MIGRATE_SECRET` — optioneel, alleen tijdens one-shot data-overdracht; daarna verwijderen (na import wordt migratie vergrendeld)
- `APP_ORIGIN` — optioneel exacte publieke origin als die afwijkt van `https://chilimate.apps.grok.bot`

```bash
npm run build
npm start
```

## Rollen

| Rol | Mag |
|---|---|
| Lid | Alles zien, transacties indienen, actiepunten afvinken |
| Admin | Goedkeuren, investeerders/inleg/jaarbijdrage/begroting/users/verslagen beheren |
