-- Admin may declare final outcome (without changing votes) and spawn a new
-- voting round from a counter-proposal. Linked proposals via parent_id.

alter table proposals
  add column if not exists parent_proposal_id text references proposals(id) on delete set null;

alter table proposals
  add column if not exists source_vote_id text references proposal_votes(id) on delete set null;

alter table proposals
  add column if not exists outcome_source text
    check (outcome_source is null or outcome_source in ('auto', 'admin'));

alter table proposals
  add column if not exists outcome_set_by text references users(id) on delete set null;

alter table proposals
  add column if not exists outcome_set_at timestamptz;

create index if not exists idx_proposals_parent
  on proposals (parent_proposal_id);
