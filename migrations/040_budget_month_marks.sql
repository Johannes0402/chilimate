-- Een maand kan op betaald staan zonder boeking.
-- Zo'n markering telt niet mee in de potjes of de kasstand.
create table if not exists budget_month_marks (
  investor_id text not null references investors(id) on delete cascade,
  contribution_month date not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  primary key (investor_id, contribution_month)
);

alter table budget_month_marks enable row level security;
revoke all on table budget_month_marks from anon, authenticated;

insert into budget_month_marks (investor_id, contribution_month, note)
select id, date '2026-12-01', 'Op betaald gezet zonder boeking'
from investors
where display_name = 'Ferry/Yashodra'
  and active = true
on conflict (investor_id, contribution_month) do nothing;
