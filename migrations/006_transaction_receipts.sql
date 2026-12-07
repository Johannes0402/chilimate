alter table transactions
  add column if not exists receipt_name text not null default '';

alter table transactions
  add column if not exists receipt_mime text not null default '';

create table if not exists transaction_receipts (
  transaction_id text primary key references transactions(id) on delete cascade,
  filename text not null,
  mime_type text not null,
  data bytea not null,
  size_bytes int not null,
  created_at timestamptz not null default now()
);
