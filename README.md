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
export ADMIN_BOOTSTRAP_PASSWORD="wachtwoord-voor-johannes-min-10-tekens"
env -u DATABASE_URL npm run dev
```

Open [http://127.0.0.1:3457](http://127.0.0.1:3457).

1. Ga naar **/setup**
2. Vul de setup-code in (= `SETUP_BOOTSTRAP_SECRET`)
3. Admin `johannes0402@proton.me` krijgt het wachtwoord uit `ADMIN_BOOTSTRAP_PASSWORD`
4. Log daarna in; nieuwe accounts alleen via **Beheer** (geen open registratie)
5. **Wachtwoord vergeten** vraagt een reset aan; een admin keurt goed onder Beheer
6. Na **5 mislukte logins** is het account vergrendeld tot een admin vrijgeeft

Bij een lege (of oude demo-)database importeert de app eenmalig kerncijfers uit het Google Sheet *Chilimate/New earth financiële overview v2* (investeerders/inleg, kas-subtotalen, begroting, verslagen Erling/Yves). Bonnetjes en Ferry-logs zijn bewust niet regel-voor-regel meegenomen; open punten (lening Duco/Pieter, landkoop, open unit) staan in notities om later met de groep te zetten.

## Productie

Zet in Secrets:

- `AUTH_SECRET` — sessie-ondertekening (verplicht; wordt gehashed tot een 32-byte sleutel)
- `SETUP_BOOTSTRAP_SECRET` — eenmalige setup-code (verplicht tot de eerste admin bestaat)
- `ADMIN_BOOTSTRAP_PASSWORD` — wachtwoord voor `johannes0402@proton.me` (min. 10 tekens)

```bash
npm run build
npm start
```

## Rollen

| Rol | Mag |
|---|---|
| Lid | Alles zien, transacties indienen, actiepunten afvinken |
| Admin | Goedkeuren, investeerders/inleg/jaarbijdrage/begroting/users/verslagen beheren |
