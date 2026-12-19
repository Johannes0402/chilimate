-- Extra remarks from unit members after the unit has already cast its one vote.
-- A comment never changes the ballot or the tally.

create table if not exists proposal_vote_comments (
  id text primary key,
  proposal_id text not null references proposals(id) on delete cascade,
  investor_id text not null references investors(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  check (length(trim(body)) > 0)
);

create index if not exists idx_proposal_vote_comments_proposal
  on proposal_vote_comments (proposal_id, created_at);

alter table proposal_vote_comments enable row level security;
revoke all on table proposal_vote_comments from anon, authenticated;
grant all on table proposal_vote_comments to service_role;
