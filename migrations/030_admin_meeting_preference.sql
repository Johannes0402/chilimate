-- Admins without an investor unit can still give a personal Portal Call preference.
-- That preference is not an extra unit vote. Unit-linked admins keep using the unit response.

create table if not exists proposal_meeting_admin_responses (
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  user_id text not null references users(id) on delete cascade,
  none_available boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (proposal_id, vote_round, user_id)
);

create table if not exists proposal_meeting_admin_availability (
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  user_id text not null references users(id) on delete cascade,
  slot_id text not null references proposal_meeting_slots(id) on delete cascade,
  primary key (proposal_id, vote_round, user_id, slot_id)
);

create index if not exists idx_proposal_meeting_admin_responses_proposal
  on proposal_meeting_admin_responses (proposal_id, vote_round);

alter table proposal_meeting_admin_responses enable row level security;
alter table proposal_meeting_admin_availability enable row level security;
revoke all on table proposal_meeting_admin_responses from anon, authenticated;
revoke all on table proposal_meeting_admin_availability from anon, authenticated;
grant all on table proposal_meeting_admin_responses to service_role;
grant all on table proposal_meeting_admin_availability to service_role;
