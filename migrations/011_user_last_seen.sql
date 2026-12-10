alter table users
  add column if not exists last_seen_at timestamptz;

create index if not exists idx_users_last_seen_at on users (last_seen_at desc nulls last);
