-- Log of admin/member emails sent from the portal (broadcasts, meetings, targeted).
create table if not exists outbound_emails (
  id text primary key,
  kind text not null check (kind in ('broadcast', 'meeting', 'targeted')),
  subject text not null,
  body text not null default '',
  sent_by text references users(id) on delete set null,
  sent_by_name text not null default '',
  recipient_count int not null default 0,
  recipients jsonb not null default '[]'::jsonb,
  sent_count int not null default 0,
  failed_count int not null default 0,
  error text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_outbound_emails_created
  on outbound_emails (created_at desc);
