-- Bij een inboeking vastleggen voor welke maand de bijdrage is.
alter table budget_bookings add column if not exists contribution_month date;

create index if not exists idx_budget_bookings_contribution_month
  on budget_bookings (investor_id, contribution_month);
