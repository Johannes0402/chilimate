-- Bijboekingen per investeerder: één groep, verdeeld over de potjes.
alter table budget_bookings add column if not exists group_id text;
alter table budget_bookings add column if not exists investor_id text references investors(id) on delete set null;
alter table budget_bookings add column if not exists source text not null default 'pot';

create index if not exists idx_budget_bookings_group on budget_bookings (group_id);
create index if not exists idx_budget_bookings_investor on budget_bookings (investor_id, status);
