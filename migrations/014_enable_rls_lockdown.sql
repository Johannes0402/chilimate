-- Lock down public tables against PostgREST anon/authenticated access.
-- Chilamate only talks to Postgres via the server DATABASE_URL (table owner /
-- postgres), never via the Supabase anon key. Enabling RLS with no policies
-- for anon/authenticated blocks the public API surface; the app connection
-- remains the table owner and is unaffected (RLS is not FORCED).

do $$
declare
  r record;
begin
  for r in
    select c.relname as table_name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
  loop
    execute format('alter table public.%I enable row level security', r.table_name);
  end loop;
end $$;

-- Strip table privileges from API roles (defense in depth alongside RLS).
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;

-- Future tables/sequences created by this role inherit the same lockdown.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges in schema public
  revoke all on functions from anon, authenticated;

-- service_role keeps full access for Supabase dashboard / tooling if needed.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
