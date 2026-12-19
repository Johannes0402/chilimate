-- Optional files submitted with a proposal. Every logged-in member can open them.
-- One attachment per proposal keeps the upload within the hosting body limit.

create table if not exists proposal_attachments (
  id text primary key,
  proposal_id text not null unique references proposals(id) on delete cascade,
  filename text not null,
  mime_type text not null,
  data bytea not null,
  size_bytes int not null,
  uploaded_by text references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_proposal_attachments_proposal
  on proposal_attachments (proposal_id);

alter table proposal_attachments enable row level security;
revoke all on table proposal_attachments from anon, authenticated;
grant all on table proposal_attachments to service_role;
