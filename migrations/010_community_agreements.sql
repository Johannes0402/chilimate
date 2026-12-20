create table if not exists community_agreements (
  id text primary key,
  title text not null,
  body text not null default '',
  sort_order int not null default 0,
  active boolean not null default true,
  created_by text references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_agreements_sort
  on community_agreements(active desc, sort_order, title);

-- Seed from bestaande portaal-/sheet-afspraken (alleen als tabel leeg is)
insert into community_agreements (id, title, body, sort_order)
select * from (values
  (
    'agree-jaarbijdrage',
    'Jaarbijdrage voor onderhoud en faciliteiten',
    'Vanaf 2026 legt elke actieve investeerder €2.500 per jaar in (of maandelijks 1/12). Deze bijdrage dekt onderhoud van het terrein en de aanleg van benodigde faciliteiten. Dit staat los van de kapitaalinleg voor land/bouw.',
    10
  ),
  (
    'agree-investeringen-overleg',
    'Grotere investeringen in overleg',
    'Grotere investeringen gebeuren altijd in overleg met alle actieve investeerders. Niemand boekt eenzijdig grote projecten op de community-kas zonder gedeelde afstemming.',
    20
  ),
  (
    'agree-kapitaalinleg',
    'Kapitaalinleg per unit',
    'Bestaande units hebben een kapitaaltarget van $11.000 (of hoger als zo afgesproken). Wat al is ingelegd blijft zichtbaar in het overzicht Investeerders; open saldo toont wat nog bij te leggen is.',
    30
  ),
  (
    'agree-instap-nieuw',
    'Instap nieuwe mensen',
    'Nieuwe mensen / open plek: €15.000 kapitaalinleg per huis of koppel binnen 24 maanden, plus €2.500 servicekosten in het 1e jaar (binnen 12 maanden). Het USD-equivalent van de inleg volgt de live EUR-koers in het portaal.',
    40
  ),
  (
    'agree-actief-inactief',
    'Actieve en inactieve investeerders',
    'Wie niet meer actief meedoet in de community kan als inactief worden gezet. Historische inleg blijft bewaard in de totalen, maar de unit verdwijnt uit actieve overzichten en de jaarbijdrage-status.',
    50
  ),
  (
    'agree-voorland-marius',
    'Voorland en lening Marius',
    'Het voorland is gekocht met een lening van Marius van €13.800. Aflossing start op 01-01-2027 door alle investeerders en dient binnen 24 maanden volledig terugbetaald te zijn, inclusief 3% rente over het openstaande bedrag. Deze aflossing is niet te compenseren met openstaande community-bedragen. Totaal terug te betalen: €14.231,28 (hoofdsom €13.800 + rente €431,28). Indicatief maandbedrag per persoon: bij 4 investeerders €148,24, bij 5 investeerders €118,59, bij 6 investeerders €98,83. Het USD-equivalent volgt de live EUR-koers. Exacte bedragen staan op het dashboard onder Expliciet open.',
    60
  )
) as v(id, title, body, sort_order)
where not exists (select 1 from community_agreements limit 1);
