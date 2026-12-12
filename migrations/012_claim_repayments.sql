-- Link kasboek transactions to open community claims (repayments).
alter table transactions
  add column if not exists claim_id text;
