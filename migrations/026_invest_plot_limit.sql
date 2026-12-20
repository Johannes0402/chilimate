-- Add the shared plot limit to the investment agreement, without
-- overwriting a later edit of that Kompas text.

update community_agreements
set body = 'De investering is prive, en Investeringen mogen maximaal gedaan worden met 3 investeerders, die gezamenlijk 1 kavel mogen plaatsen van maximaal 50 m².',
    updated_at = now()
where title = 'Hoe investeer ik in Chilamate'
  and body = 'De investering is prive, en Investeringen mogen maximaal gedaan worden met 3 investeerders.';
