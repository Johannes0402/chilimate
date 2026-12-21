-- Who last corrected a kasboek booking. Approval must come from someone else.
alter table transactions
  add column if not exists corrected_by text references users(id) on delete set null;

alter table transactions
  add column if not exists corrected_at timestamptz;
