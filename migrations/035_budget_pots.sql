-- Budgetpotjes 2027. Saldo start op 0; bij- en afboekingen komen uit budget_bookings.
alter table users add column if not exists finance_admin boolean not null default false;

update users
set finance_admin = true
where id in (
  'c434b189-5a90-4751-8b88-49fba582ec1b',
  'fc46f218-6e38-43e7-aba9-a1ab913f8a75'
);

create table if not exists budget_pots (
  id text primary key,
  year int not null,
  label text not null,
  expected_eur numeric(12, 2) not null,
  expected_note text not null default '',
  monthly_eur numeric(12, 2) not null,
  share_pct numeric(6, 2) not null,
  sort_order int not null default 0
);

create table if not exists budget_bookings (
  id text primary key,
  pot_id text not null references budget_pots(id),
  direction text not null check (direction in ('bij', 'af')),
  amount_eur numeric(12, 2) not null check (amount_eur > 0),
  description text not null default '',
  booking_date date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_by text references users(id) on delete set null,
  approved_by text references users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_budget_bookings_pot on budget_bookings (pot_id, status);

insert into budget_pots (id, year, label, expected_eur, expected_note, monthly_eur, share_pct, sort_order)
values
  ('2027-water', 2027, 'Water basis', 885, 'Som van de posten. Budgetindicatie ongeveer € 1.000.', 83, 6.90, 1),
  ('2027-elektra', 2027, 'Elektra basis', 4825, 'Middenwaarde van € 4.500 tot € 5.150. Budgetindicatie ongeveer € 5.000.', 452, 37.70, 2),
  ('2027-keuken', 2027, 'Keuken Rancho', 2500, '', 234, 19.50, 3),
  ('2027-dennis', 2027, 'Onderhoud Dennis', 2100, 'Middenwaarde van € 1.800 tot € 2.400 per jaar.', 197, 16.40, 4),
  ('2027-onvoorzien', 2027, 'Onvoorziene kosten', 2500, 'Maaien, snoeien en herstel na noodweer.', 234, 19.50, 5)
on conflict (id) do nothing;

alter table budget_pots enable row level security;
alter table budget_bookings enable row level security;
revoke all on table budget_pots from anon, authenticated;
revoke all on table budget_bookings from anon, authenticated;
