create table if not exists community_dues (
  id text primary key,
  investor_id text not null references investors(id) on delete cascade,
  year int not null,
  amount_usd numeric(12, 2) not null,
  paid_on date not null,
  period_label text not null default 'jaar',
  note text not null default '',
  created_by text references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_community_dues_investor_year
  on community_dues(investor_id, year);
