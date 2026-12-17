-- One vote per investor unit (couple/household), not per portal login.
-- Example: Ferry + Yashodra share the Ferry/Yashodra unit → one ballot.

create table if not exists investor_members (
  user_id text primary key references users(id) on delete cascade,
  investor_id text not null references investors(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_investor_members_investor
  on investor_members (investor_id);

alter table investor_members enable row level security;
revoke all on table investor_members from anon, authenticated;
grant all on table investor_members to service_role;

-- Seed links from known name patterns (idempotent).
insert into investor_members (user_id, investor_id)
select u.id, i.id
from users u
join investors i on i.display_name = 'Ferry/Yashodra' and i.active = true
where u.active = true
  and (
    lower(u.name) like 'ferry%'
    or lower(u.name) like 'yashodra%'
  )
on conflict (user_id) do nothing;

insert into investor_members (user_id, investor_id)
select u.id, i.id
from users u
join investors i on i.display_name = 'Veer/Margot' and i.active = true
where u.active = true
  and (
    lower(u.name) like 'vera%'
    or lower(u.name) like 'veer%'
    or lower(u.name) like 'margot%'
  )
on conflict (user_id) do nothing;

insert into investor_members (user_id, investor_id)
select u.id, i.id
from users u
join investors i on i.display_name = 'Niels/Eric/Joris' and i.active = true
where u.active = true
  and (
    lower(u.name) like 'niels%'
    or lower(u.name) like 'eric%'
    or lower(u.name) like 'joris%'
  )
on conflict (user_id) do nothing;

insert into investor_members (user_id, investor_id)
select u.id, i.id
from users u
join investors i on i.display_name = 'Michel' and i.active = true
where u.active = true
  and lower(u.name) like 'michel%'
on conflict (user_id) do nothing;

insert into investor_members (user_id, investor_id)
select u.id, i.id
from users u
join investors i on i.display_name = 'Tom' and i.active = true
where u.active = true
  and lower(u.name) like 'tom%'
on conflict (user_id) do nothing;

-- Attach investor_id on votes; enforce one ballot per unit.
alter table proposal_votes
  add column if not exists investor_id text references investors(id) on delete cascade;

update proposal_votes v
set investor_id = m.investor_id
from investor_members m
where m.user_id = v.user_id
  and v.investor_id is null;

-- Drop ballots that cannot be tied to a unit.
delete from proposal_votes where investor_id is null;

-- Keep the latest ballot per (proposal, unit).
delete from proposal_votes v
using proposal_votes newer
where v.proposal_id = newer.proposal_id
  and v.investor_id = newer.investor_id
  and v.updated_at < newer.updated_at;

alter table proposal_votes
  alter column investor_id set not null;

alter table proposal_votes
  drop constraint if exists proposal_votes_proposal_id_user_id_key;

create unique index if not exists proposal_votes_proposal_investor_uidx
  on proposal_votes (proposal_id, investor_id);
