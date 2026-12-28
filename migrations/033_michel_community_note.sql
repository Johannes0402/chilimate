-- Michel: overlegnotitie op Investeerders bijwerken. De Erlin-regel, de
-- sheet-noot en de Revolut-openpost gaan eraf. Het aandeel extra grond Bos
-- wordt $3.500.
update investors
set notes = $note$Overleg met community:
• $3.500 — extra grond Bos Tom + Michel (deel Michel; Tom = Tommie)$note$
where display_name = 'Michel'
  and notes = $old$Overleg met community:
• $800 — Land Erlin roundabout (deel Michel)
• $2.000 — extra grond Bos Tom + Michel (deel Michel; Tom = Tommie)

Sheet-noot: Tom (=Tommie) + Michel kochten voor $4.000 extra grond Bos — $2.000 betaald door Michel, $2.000 door Tom.
nicarevolut:OPEN: topsamenvatting $230 vs Revolut-in $200 — contribution geboekt op $200. Corrigeer later indien nodig.$old$;
