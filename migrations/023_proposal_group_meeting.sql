-- Group consultation replaces "geen mening" on new ballots.
-- A groepsoverleg vote pauses the yes/no round until a Portal Call time is chosen.
-- Old geen_mening votes stay valid as historical ballots.

alter table proposal_votes drop constraint if exists proposal_votes_choice_check;
alter table proposal_votes
  add constraint proposal_votes_choice_check
  check (choice in ('ok', 'nee', 'geen_mening', 'groepsoverleg'));

alter table proposals
  add column if not exists vote_round int not null default 1;
alter table proposals
  add column if not exists meeting_status text
    check (meeting_status is null or meeting_status in ('collecting'));
alter table proposals
  add column if not exists meeting_requested_by text references investors(id) on delete set null;
alter table proposals
  add column if not exists meeting_chosen_slot_id text;
alter table proposals
  add column if not exists meeting_chosen_at timestamptz;

create table if not exists proposal_meeting_slots (
  id text primary key,
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  starts_at timestamptz not null,
  sort_order int not null check (sort_order between 1 and 3),
  created_at timestamptz not null default now(),
  unique (proposal_id, vote_round, sort_order)
);

create table if not exists proposal_meeting_responses (
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  investor_id text not null references investors(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  none_available boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (proposal_id, vote_round, investor_id)
);

create table if not exists proposal_meeting_availability (
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  investor_id text not null references investors(id) on delete cascade,
  slot_id text not null references proposal_meeting_slots(id) on delete cascade,
  primary key (proposal_id, vote_round, investor_id, slot_id)
);

create table if not exists proposal_vote_history (
  id text primary key,
  proposal_id text not null references proposals(id) on delete cascade,
  vote_round int not null,
  user_id text references users(id) on delete set null,
  investor_id text references investors(id) on delete set null,
  choice text not null,
  counter_proposal text not null default '',
  comment text not null default '',
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create index if not exists idx_proposal_meeting_slots_proposal
  on proposal_meeting_slots (proposal_id, vote_round, sort_order);
create index if not exists idx_proposal_vote_history_proposal
  on proposal_vote_history (proposal_id, vote_round, updated_at);

alter table proposal_meeting_slots enable row level security;
alter table proposal_meeting_responses enable row level security;
alter table proposal_meeting_availability enable row level security;
alter table proposal_vote_history enable row level security;
revoke all on table proposal_meeting_slots from anon, authenticated;
revoke all on table proposal_meeting_responses from anon, authenticated;
revoke all on table proposal_meeting_availability from anon, authenticated;
revoke all on table proposal_vote_history from anon, authenticated;
grant all on table proposal_meeting_slots to service_role;
grant all on table proposal_meeting_responses to service_role;
grant all on table proposal_meeting_availability to service_role;
grant all on table proposal_vote_history to service_role;
