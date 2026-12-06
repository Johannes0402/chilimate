create table if not exists login_throttle (
  scope text primary key,
  fail_count int not null default 0,
  window_started_at timestamptz not null default now(),
  locked_at timestamptz,
  updated_at timestamptz not null default now()
);
