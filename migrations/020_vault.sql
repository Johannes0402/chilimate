-- Shared vault for estate documents. Files stay in Postgres, like receipts.
-- The vault password hash lives in settings (vault_password_hash, vault_epoch).

create table if not exists vault_documents (
  id text primary key,
  title text not null,
  kind text not null check (kind in ('tekening', 'aankoop', 'overig')),
  filename text not null,
  mime_type text not null,
  data bytea not null,
  size_bytes int not null,
  uploaded_by text references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_vault_documents_created
  on vault_documents (created_at desc);

alter table vault_documents enable row level security;
revoke all on table vault_documents from anon, authenticated;
grant all on table vault_documents to service_role;
