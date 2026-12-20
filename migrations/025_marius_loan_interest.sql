-- Kompas still divided the Marius loan by 24 without the 3% interest
-- that the dashboard already includes. Align the stored agreement with
-- that calculation. Leave a later admin edit untouched once it mentions the interest.

update community_agreements
set body = 'Het voorland is gekocht met een lening van Marius van €13.800. Aflossing start op 01-01-2027 door alle investeerders en dient binnen 24 maanden volledig terugbetaald te zijn, inclusief 3% rente over het openstaande bedrag. Deze aflossing is niet te compenseren met openstaande community-bedragen. Totaal terug te betalen: €14.231,28 (hoofdsom €13.800 + rente €431,28). Indicatief maandbedrag per persoon: bij 4 investeerders €148,24, bij 5 investeerders €118,59, bij 6 investeerders €98,83. Het USD-equivalent volgt de live EUR-koers. Exacte bedragen staan op het dashboard onder Expliciet open.',
    updated_at = now()
where id = 'agree-voorland-marius'
  and body like '%€13.800÷24÷4%'
  and body not like '%3% rente%';

update settings
set value = 'Lening Marius voorland €13.800. Aflossing vanaf 01-01-2027 door alle investeerders, binnen 24 maanden terugbetaald, inclusief 3% rente over het openstaande bedrag. Totaal €14.231,28. Niet te compenseren met openstaande bedragen. USD via live EUR-koers.'
where key = 'notes_land_loan'
  and value like '%€13.800%'
  and value not like '%3% rente%';
