-- Jaarbijdrage is EUR-denominated; investor targets may also be EUR (live FX → USD).
insert into settings (key, value) values
  ('annual_community_due_eur', '2500')
on conflict (key) do update set value = excluded.value;

-- Keep legacy key in sync as documentation only; app reads EUR + live FX.
insert into settings (key, value) values
  ('annual_community_due_usd', '2500')
on conflict (key) do update set value = excluded.value;

alter table community_dues
  add column if not exists amount_eur numeric(12, 2);

alter table investors
  add column if not exists target_eur numeric(12, 2);

-- Confirmed open-unit entry fee: €17.000 within 24 months
update investors
set
  target_eur = 17000,
  notes = 'Instap 2026: €17.000 per huis/koppel, te betalen binnen 24 maanden (2 jaar). Target USD volgt live EUR/USD-koers.'
where display_name ilike 'Nieuwe mensen%';
