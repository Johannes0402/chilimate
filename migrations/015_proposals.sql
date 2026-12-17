-- Member improvement / investment proposals with timed voting.

create table if not exists proposals (
  id text primary key,
  author_id text references users(id) on delete set null,
  title text not null,
  body text not null default '',
  category text not null check (category in ('verbetering', 'investering')),
  voting_days int not null check (voting_days between 3 and 30),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  outcome text check (outcome is null or outcome in ('aangenomen', 'afgewezen')),
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists proposal_votes (
  id text primary key,
  proposal_id text not null references proposals(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  choice text not null check (choice in ('ok', 'nee', 'geen_mening')),
  counter_proposal text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (proposal_id, user_id),
  check (
    (choice = 'nee' and length(trim(counter_proposal)) > 0)
    or (choice <> 'nee')
  )
);

create index if not exists idx_proposals_status_ends
  on proposals (status, ends_at);

create index if not exists idx_proposals_reminder
  on proposals (status, reminder_sent_at, starts_at, ends_at);

create index if not exists idx_proposal_votes_proposal
  on proposal_votes (proposal_id);

-- Allow proposal mails in the outbound log.
alter table outbound_emails drop constraint if exists outbound_emails_kind_check;
alter table outbound_emails
  add constraint outbound_emails_kind_check
  check (kind in ('broadcast', 'meeting', 'targeted', 'proposal'));

-- Match RLS lockdown from 014 for new tables.
alter table proposals enable row level security;
alter table proposal_votes enable row level security;
