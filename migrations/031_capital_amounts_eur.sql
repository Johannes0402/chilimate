-- Kapitaalinleg is een eurobedrag. De cijfers blijven gelijk;
-- alleen de vastgelegde valuta verandert van USD naar EUR.
-- Targets blijven in target_usd staan, zodat de huidige site de
-- target niet live naar dollars omrekent voordat de nieuwe code live is.
update contributions
set currency = 'EUR'
where currency = 'USD';
