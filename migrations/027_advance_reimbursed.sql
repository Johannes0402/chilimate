-- Manual check-off: a privately advanced expense has been repaid.
-- This does not change the cash balance.
alter table transactions
  add column if not exists reimbursed_at timestamptz;

alter table transactions
  add column if not exists reimbursed_by text references users(id) on delete set null;
