-- After an accepted vote, an admin may optionally record the decision in Kompas.
-- Not every accepted proposal needs to become a Kompas agreement.

alter table proposals
  add column if not exists kompas_choice text
    check (kompas_choice is null or kompas_choice in ('recorded', 'skipped'));

alter table proposals
  add column if not exists kompas_agreement_id text
    references community_agreements(id) on delete set null;

create unique index if not exists proposals_kompas_agreement_uidx
  on proposals (kompas_agreement_id)
  where kompas_agreement_id is not null;
