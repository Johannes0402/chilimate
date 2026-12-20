-- Scheduled group consultation can run inside the portal, or via an external call link.

alter table proposals
  add column if not exists meeting_call_mode text
    check (meeting_call_mode is null or meeting_call_mode in ('portal', 'external'));
alter table proposals
  add column if not exists meeting_external_url text;
alter table proposals
  add column if not exists meeting_room_name text;
