-- Tom: overlegnotitie op Investeerders bijwerken. De regels van $6.000 en
-- $800 gaan eraf, en het aandeel extra grond Bos wordt $3.500.
update investors
set notes = $note$Overleg met community:
• $300 — land achter Veer + Niels
• $3.500 — extra grond Bos Tom + Michel (deel Tom)$note$
where display_name = 'Tom'
  and notes = $old$Overleg met community:
• $6.000 — nog terug te betalen aan Pieter + Duco
• $800 — Land Erlin roundabout (deel Tom)
• $300 — land achter Veer + Niels
• $2.000 — extra grond Bos Tom + Michel (deel Tom; Tom = Tommie)$old$;
