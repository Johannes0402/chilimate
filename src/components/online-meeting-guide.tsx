const browsers = [
  {
    name: "Chrome",
    steps: [
      "Kies Toestaan als Chrome vraagt om camera en microfoon te gebruiken.",
      "Staat er een geblokkeerd camera- of microfoonicoon in de adresbalk, klik erop, zet Camera en Microfoon op Toestaan en herlaad de pagina.",
      "Of ga naar Instellingen, Privacy en beveiliging, Site-instellingen, en zet Camera en Microfoon voor meet.jit.si op Toestaan.",
      "Wordt het inlogvenster van Google, GitHub of Facebook tegengehouden, klik dan in de adresbalk op Pop-up geblokkeerd en kies Pop-ups en omleidingen van deze site altijd toestaan.",
    ],
  },
  {
    name: "Edge",
    steps: [
      "Kies Toestaan als Edge vraagt om camera en microfoon te gebruiken.",
      "Klik op het slotje of het pictogram links in de adresbalk, open Machtigingen voor deze site, en zet Camera, Microfoon en Pop-ups en omleidingen op Toestaan. Herlaad daarna de pagina.",
      "Of ga naar Instellingen, Privacy, zoeken en services, Sitemachtigingen, Alle sites, open meet.jit.si en zet die drie op Toestaan.",
    ],
  },
  {
    name: "Firefox",
    steps: [
      "Kies Toestaan als Firefox vraagt om camera en microfoon te delen. Vink Deze beslissing onthouden aan als je dat wilt.",
      "Heb je eerder geblokkeerd, klik dan links in de adresbalk op het pictogram Toestemmingen, haal de blokkade weg, herlaad de pagina en kies opnieuw Toestaan.",
      "Of ga naar Instellingen, Toestemmingen en gegevens, en zet bij Camera en bij Microfoon de site meet.jit.si op Toestaan.",
      "Blokkeert Firefox het inlogvenster, klik dan op het pop-uppictogram in de adresbalk en kies Pop-ups toestaan voor deze website.",
    ],
  },
  {
    name: "Safari op de Mac",
    steps: [
      "Kies Sta toe als Safari vraagt om camera en microfoon te gebruiken.",
      "Klik in het adresveld en kies Website-instellingen. Zet Camera, Microfoon en Pop-upvensters op Sta toe.",
      "Of ga naar Safari, Instellingen, Websites. Kies links Camera, daarna Microfoon, daarna Pop-upvensters, en zet meet.jit.si telkens op Sta toe.",
      "Op de Mac moet Safari ook in Systeeminstellingen, Privacy en beveiliging, toegang hebben tot Camera en Microfoon.",
    ],
  },
  {
    name: "Safari op iPhone of iPad",
    steps: [
      "Kies Sta toe als Safari vraagt om camera en microfoon te gebruiken.",
      "Tik links bij het adres op het paginamenu, daarna op Website-instellingen, en zet Camera en Microfoon op Sta toe.",
      "Staat alles op Weigeren, open dan Instellingen, Apps, Safari, en zet Camera en Microfoon op Vraag of Sta toe.",
      "Op iPhone en iPad gebruiken Chrome, Firefox en Edge dezelfde Safari-motor. Dezelfde toestemming geldt daar ook.",
    ],
  },
  {
    name: "Brave",
    steps: [
      "Kies Toestaan als Brave vraagt om camera en microfoon te gebruiken. Een plugin is niet nodig.",
      "Klik op het leeuwtje naast de adresbalk en zet Shields voor meet.jit.si omlaag, zodat het inloggen bij Jitsi kan openen.",
      "Klik op het slotje of de site-instellingen, open Site-instellingen, en zet Camera, Microfoon en Pop-ups en omleidingen op Toestaan.",
      "Vraagt Brave of Google-inloggen mag, kies dan Toestaan. Lukt de start daarna nog niet, open dezelfde gesprekslink in Chrome, Edge of Firefox.",
    ],
  },
  {
    name: "Chrome of Firefox op Android",
    steps: [
      "Kies Toestaan als de browser vraagt om camera en microfoon te gebruiken.",
      "Werkt dat niet, open Instellingen van de telefoon, Apps, je browser, Machtigingen, en zet Camera en Microfoon aan. Herlaad daarna het gesprek.",
    ],
  },
] as const;

export function OnlineMeetingGuide({
  compact = false,
}: {
  compact?: boolean;
}) {
  return (
    <section
      className={
        compact
          ? "mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm"
          : "mb-6 rounded-2xl border bg-card/90 p-5 shadow-sm"
      }
    >
      <h2 className="font-heading text-xl font-semibold">
        Zo activeer je de call
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Het gesprek loopt via Jitsi, in een nieuw venster. Je hoeft geen plugin
        te installeren. De officiële uitbreiding Jitsi Meetings plant alleen
        agenda-afspraken. Kies hieronder je browser als camera, microfoon of het
        inloggen blijft hangen.
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed">
        <li>Log in op het portaal met je eigen account en open het overleg.</li>
        <li>
          Klik op <strong>Open het gesprek</strong>. Sta toe dat de link in een
          nieuw venster opent.
        </li>
        <li>
          Sta camera en microfoon toe als de browser erom vraagt. Zie je jezelf
          nog niet, klik dan eerst op het cameraknopje onderin.
        </li>
        <li>Vul je naam in en klik op Join meeting.</li>
        <li>
          Wie als eerste in de kamer komt, logt bij Jitsi in met Google, GitHub
          of Facebook. Tot die login is gedaan, blijft iedereen wachten en start
          de call niet.
        </li>
        <li>
          De anderen loggen niet in bij Jitsi. Zij vullen alleen hun naam in.
        </li>
      </ol>

      <h3 className="mt-5 font-heading text-base font-semibold">
        Per browser
      </h3>
      <p className="mt-2 text-sm leading-relaxed">
        Jitsi werkt in een recente Chrome, Edge, Firefox, Safari en Brave. Op
        Windows moeten camera en microfoon ook aan staan bij Instellingen,
        Privacy en beveiliging.
      </p>
      <div className="mt-3 space-y-2">
        {browsers.map((browser) => (
          <details
            key={browser.name}
            className="rounded-xl border bg-background/70 px-4 py-3"
          >
            <summary className="cursor-pointer font-medium">
              {browser.name}
            </summary>
            <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed">
              {browser.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
          </details>
        ))}
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
        Sluit andere apps die de camera gebruiken, zoals Zoom of Teams. Het
        gesprek kan tot 95 minuten duren. Een koptelefoon voorkomt echo. Als een
        admin een andere link heeft gekozen, volg je de instructies van die
        dienst.
      </p>
      <p className="mt-2 text-sm">
        <a
          href="https://jitsi.github.io/handbook/docs/user-guide/user-guide-start-a-jitsi-meeting/"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          Handleiding van Jitsi
        </a>
        {" · "}
        <a
          href="https://jitsi.github.io/handbook/docs/user-guide/supported-browsers/"
          target="_blank"
          rel="noreferrer"
          className="underline underline-offset-2"
        >
          Ondersteunde browsers
        </a>
      </p>
    </section>
  );
}
