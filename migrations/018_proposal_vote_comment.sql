-- Optional remark when a unit votes Ok (agree with questions/comments).
alter table proposal_votes
  add column if not exists comment text not null default '';
