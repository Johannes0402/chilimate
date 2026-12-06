alter table users add column if not exists active boolean not null default true;
alter table users add column if not exists failed_login_count int not null default 0;
alter table users add column if not exists locked_at timestamptz;

create table if not exists password_reset_requests (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  email text not null,
  status text not null check (status in ('pending', 'approved', 'rejected')),
  note text not null default '',
  reviewed_by text references users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_password_reset_status
  on password_reset_requests(status, created_at desc);
create index if not exists idx_users_email_lower on users (lower(email));
