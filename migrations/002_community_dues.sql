create table if not exists community_dues (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references investors(id) on delete cascade,
  year int not null,
  amount_usd numeric(12, 2) not null,
  paid_on date not null,
  period_label text not null default 'jaar',
  note text not null default '',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_community_dues_investor_year
  on community_dues(investor_id, year);

create unique index if not exists idx_community_dues_unique_note
  on community_dues(investor_id, year, period_label, paid_on, amount_usd);
