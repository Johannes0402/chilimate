# Chilamate investeerdersportaal

Webportaal voor de Chilamate / New Earth community op Ometepe: gedeeld overzicht van kapitaalinleg, community-jaarbijdrage, kasboek, begroting en vergaderverslagen.

## Wat zit erin

- **Dashboard** met kasstand, inleg, openstaande bedragen en hero-foto van Ometepe. De kasstand is het kasboeksaldo plus het goedgekeurde saldo van de budgetpotjes, in euro. Het dollarbedrag staat eronder ter referentie, met de live koers. Op de kaart staat het kasboek en het budget apart.
- **Investeerders** — target vs gestort kapitaal, in euro. De dollarkoers staat eronder ter referentie. Bij een nieuwe unit koppel je meteen de personen met naam en e-mailadres, zodat het stemrecht klopt. Een bestaand account wordt gekoppeld; een nieuw e-mailadres krijgt een lid-account met een tijdelijk wachtwoord.
- **Jaarbijdrage** — vanaf 2026: **€2.400 / jaar** per investeerder (of **/12** maandelijks; USD via live koers)
- **Budget** — potjes 2027 met het verwachte jaarbedrag, de maandelijkse toedeling uit de community-inleg en het huidige saldo. Alle potjes starten op € 0. Johannes en Ferry boeken de maandbijdrage per investeerder in; die wordt verdeeld over de potjes. Afboeken gaat per potje. De andere financiële admin keurt goed. Op de pagina staat wie op tijd heeft betaald en wie achterligt. Een maand kan zonder boeking op betaald staan; dat bedrag telt niet mee in de potjes of de kasstand. Goedgekeurde budgetboekingen tellen mee in de kasstand op de homepage. De oude pagina Rekeningen stuurt door naar Budget.
- **Kasboek** — leden dienen in, admins keuren goed. Euro is de hoofdvaluta. Elke boeking staat eerst in euro; het dollarbedrag staat eronder ter referentie, met de huidige koers. Nieuwe boekingen starten in euro. Dollar en córdoba blijven mogelijk. De boeker of een admin kan een foute boeking aanpassen, bijvoorbeeld Community-kas naar Voorgeschoten (privé); daarna keurt een andere admin opnieuw goed. Een goedgekeurd voorschot vinkt een admin af wanneer het is terugbetaald; dat wijzigt de kasstand niet.
- **Begroting** — 2027 toont de begroting in euro: water, elektra, keuken Rancho, onderhoud Dennis en onvoorzien, plus de verwachte inleg en het open saldo. Het dollarbedrag staat erbij ter referentie. Loon bewaker hoort niet bij 2027. Eerdere jaren blijven de oude posten, ook eerst in euro. **Vergaderingen** met actiepunten
- **Online overleg** — als iemand groepsoverleg via een Portal Call aanvraagt, krijgen alle leden een mail met de link om hun beschikbaarheid door te geven. Admins geven ook hun eigen voorkeur door. Een admin zet de datum pas vast als minstens de helft plus één van de units heeft gereageerd, en bevestigt dat met een vinkje. Het gesprek open je standaard vanuit het portaal, in een nieuw venster op meet.ffmuc.net (een ingesloten gesprek stopt na 5 minuten). Op Online overleg staat hoe je de call start: camera en microfoon toestaan, naam invullen en joinen. Een plugin is niet nodig. Per browser staat wat je aanzet in Chrome, Edge, Firefox, Safari, Brave en op de telefoon. Een admin kan afwijken met een andere https-link. Investeerders krijgen een mail met de inloglink.
- **Voorstellen** — leden dienen verbeter-/investeringsvoorstellen in, optioneel met één bijlage (PDF tot 4 MB, foto tot 25 MB die zo nodig wordt verkleind) die alle investeerders kunnen openen; stemming per investeerder-unit (Ok met optionele opmerking; Nee met een verplicht tegenvoorstel, niet als onderbouwing van de Nee; Groepsoverleg benodigd via Portal Call is geen Ja en geen Nee: de aanvrager zet 3 momenten voor de Portal Call klaar, units en admins geven beschikbaarheid door, daarna zet een admin de datum vast als genoeg units hebben gereageerd en begint de Ja/Nee-ronde opnieuw; een oude stem Geen mening blijft leesbaar en telt nog als akkoord; niet anoniem; koppels zoals Ferry/Yashodra = 1 stem; na die stem kan een ander unitlid nog een extra opmerking toevoegen zonder de stem te wijzigen); niet stemmen = stilzwijgend akkoord tijdens een lopende Ja/Nee-ronde; deadlines in Amsterdamse tijd; afgeronde voorstellen blijven zichtbaar; admin kan uitslag formeel aangenomen/afgewezen verklaren (zonder stemmen te wijzigen) of een nieuwe ronde starten vanuit een tegenvoorstel; als alle units hebben gestemd kan een admin de ronde direct afronden zonder op de einddatum te wachten; na een aangenomen ronde kiest een admin of de afspraak ook in het Kompas komt; account↔unit-koppeling bij het aanmaken van een unit en onder Beheer; de indiener kan het eigen voorstel verwijderen, en een admin kan elk voorstel verwijderen
- **Kompas** — gedeelde community-afspraken (toevoegen/aanpassen door admin)
- **Weetjes** — live wisselkoersen, Nicaraguaanse landmaten en vaste Ometepe-feiten
- **Kluis** — landgoeddocumenten achter het gewone login plus een gedeeld kluiswachtwoord, niet het persoonlijke inlogwachtwoord; dat kluiswachtwoord is te ontvangen via Johannes. Leden openen en downloaden, admins uploaden, verwijderen en zetten het wachtwoord. PDF maximaal 4 MB; foto’s tot 25 MB worden zo nodig verkleind tot 4 MB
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

### nicarevolut-import (eenmalig / herhaalbaar)

```bash
DATABASE_URL="postgres://..." node scripts/import-nicarevolut.mjs
```

Het script is idempotent (`nicarevolut:`-prefix) en schrijft open inconsistenties naar setting `nicarevolut_open_items` (zichtbaar voor admins op Investeerders).

## Productie (git → Vercel)

Deploy via GitHub/`main` naar Vercel (`chilimate.com` / `www.chilimate.com`). Zet in Vercel Environment Variables:

- `DATABASE_URL` — Postgres (bijv. Supabase)
- `AUTH_SECRET` — sessie-ondertekening (lang en willekeurig)
- `SETUP_BOOTSTRAP_SECRET` — alleen nodig tot de eerste admin bestaat
- `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` / `ADMIN_BOOTSTRAP_NAME` — eerste admin bij setup
- `APP_ORIGIN` — `https://www.chilimate.com` (of `https://chilimate.com`)
- `RESEND_API_KEY` — Resend API-key (verslagen + urgente mail aan alle leden)
- `EMAIL_FROM` — geverifieerd from-adres, bijv. `noreply@mail.chilimate.com` (send-only)
- `EMAIL_REPLY_TO` — optioneel; standaard `johannes0402@proton.me` (Reply-To)
- `CRON_SECRET` — Bearer-token voor `/api/cron/proposals` (Vercel Cron; half-termijn-herinnering + auto-sluiten)
- `BUNQ_API_KEY` — bunq API-sleutel, alleen server-side. De koppeling doet `POST /installation`, `POST /device-server` en `POST /session-server`, en leest daarna alleen `GET /user/{id}/monetary-account`. Zet in de bunq-app bij die sleutel **Allow All IP Addresses** aan: de wildcard kan niet via de API, en Vercel wisselt van IP-adres.

```bash
npm run build
npm start
```

## Rollen

| Rol | Mag |
|---|---|
| Lid | Alles zien, transacties indienen, actiepunten afvinken, voorstellen indienen/stemmen, weetjes bekijken, kluis openen en documenten downloaden |
| Admin | Goedkeuren, investeerders/inleg/jaarbijdrage/begroting/users/verslagen beheren, kluisdocumenten uploaden en verwijderen, kluiswachtwoord zetten |
