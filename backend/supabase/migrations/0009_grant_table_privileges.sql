-- 0009: Grant Table & Schema Privileges for authenticated / service_role
-- RLS policies enforce row-level security, but Postgres also requires explicit
-- table-level GRANT privileges for PostgREST (authenticated role) to avoid HTTP 403.

grant usage on schema public to anon, authenticated, service_role;

-- User-scoped & room-scoped tables (protected by RLS policies in 0002 & 0005)
grant select, insert, update, delete on table
  public.profiles,
  public.device_tokens,
  public.rooms,
  public.room_members,
  public.room_anniversaries,
  public.daily_illustrations,
  public.daily_entries,
  public.daily_tasks,
  public.interactions
to authenticated;

-- Read-only catalog tables
grant select on table
  public.quotes,
  public.themes
to authenticated;

-- Service role full access
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Allow authenticated role to evaluate RLS helper functions
grant execute on function public.shares_room_with(uuid) to authenticated;
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.try_cast_uuid(text) to authenticated;
