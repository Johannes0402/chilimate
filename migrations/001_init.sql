create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  role text not null check (role in ('admin', 'member')),
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists settings (
  key text primary key,
  value text not null
);

create table if not exists investors (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  target_usd numeric(12, 2) not null default 11000,
  notes text not null default '',
  active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists contributions (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references investors(id) on delete cascade,
  amount numeric(12, 2) not null,
  currency text not null check (currency in ('USD', 'EUR')),
  amount_usd numeric(12, 2) not null,
  contributed_on date not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  amount numeric(12, 2) not null,
  currency text not null check (currency in ('USD', 'EUR')),
  fx_rate numeric(8, 4) not null default 1.10,
  amount_usd numeric(12, 2) not null,
  category text not null,
  description text not null default '',
  funding text not null check (funding in ('kas', 'voorgeschoten')),
  direction text not null check (direction in ('in', 'uit')),
  status text not null check (status in ('pending', 'approved', 'rejected')),
  paid_by_name text not null default '',
  transaction_date date not null,
  created_by uuid references users(id) on delete set null,
  approved_by uuid references users(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists budget_items (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  label text not null,
  planned_usd numeric(12, 2) not null default 0,
  sort_order int not null default 0
);

create table if not exists meetings (
  id uuid primary key default gen_random_uuid(),
  meeting_date date not null,
  title text not null,
  attendees text not null default '',
  body text not null default '',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists action_items (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references meetings(id) on delete cascade,
  title text not null,
  owner text not null default '',
  due_date date,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_contributions_investor on contributions(investor_id);
create index if not exists idx_transactions_status on transactions(status);
create index if not exists idx_transactions_date on transactions(transaction_date);
create index if not exists idx_budget_year on budget_items(year);
create index if not exists idx_meetings_date on meetings(meeting_date desc);
create index if not exists idx_action_items_meeting on action_items(meeting_id);
