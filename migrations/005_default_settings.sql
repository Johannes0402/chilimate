insert into settings (key, value) values
  ('annual_community_due_usd', '2500'),
  ('community_dues_start_year', '2027'),
  ('community_name', 'Chilamate / New Earth'),
  ('fx_eur_usd', '1.10'),
  ('import_source', 'Geen demodata in broncode; vul via Beheer'),
  ('data_import_version', 'empty_v1'),
  ('import_notes', 'Geen seed van personen of bedragen in de app-bron. Voer data in via Beheer.')
on conflict (key) do nothing;
