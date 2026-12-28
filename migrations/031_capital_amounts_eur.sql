-- Kapitaalinleg en targets zijn eurobedragen. De cijfers blijven gelijk;
-- alleen de vastgelegde valuta verandert van USD naar EUR.
update contributions
set currency = 'EUR'
where currency = 'USD';

update investors
set target_eur = target_usd
where target_eur is null
  and target_usd is not null;
