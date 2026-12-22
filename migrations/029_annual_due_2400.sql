-- Jaarbijdrage per investeerder: €2.400 per jaar (was €2.500).
update settings
set value = '2400'
where key in ('annual_community_due_eur', 'annual_community_due_usd')
  and value = '2500';

update community_agreements
set body = replace(body, '€2.500', '€2.400'),
    updated_at = now()
where id in ('agree-jaarbijdrage', 'agree-instap-nieuw')
  and body like '%€2.500%';
