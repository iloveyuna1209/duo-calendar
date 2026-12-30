-- 0005: DuoCalendar v4 Product Overhaul
-- 1. App background color & onboarding flag on profiles
-- 2. Multiple custom anniversaries per room/user (room_anniversaries)
-- 3. Dual + Solo daily illustration variants for nightly automated generation
-- 4. RLS updates so paired users can view each other's solo illustrations & shared daily data

-- 1. Profiles additions
alter table public.profiles
  add column if not exists app_bg_hex text
    check (app_bg_hex is null or app_bg_hex ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists onboarding_completed boolean not null default false;

-- 2. Multiple Custom Anniversaries
create table if not exists public.room_anniversaries (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 30),
  anniversary_date date not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_room_anniversaries_room
  on public.room_anniversaries (room_id, anniversary_date);
create index if not exists idx_room_anniversaries_owner
  on public.room_anniversaries (owner_id, anniversary_date);

alter table public.room_anniversaries enable row level security;

drop policy if exists "anniversaries_select_owner_or_room" on public.room_anniversaries;
create policy "anniversaries_select_owner_or_room" on public.room_anniversaries
  for select using (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
    or public.shares_room_with(owner_id)
  );

drop policy if exists "anniversaries_write_owner_or_room" on public.room_anniversaries;
create policy "anniversaries_write_owner_or_room" on public.room_anniversaries
  for all using (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
  )
  with check (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
  );

-- Migrate legacy single room anniversary_date if present
insert into public.room_anniversaries (room_id, owner_id, title, anniversary_date)
select
  r.id,
  (
    select rm.user_id
    from public.room_members rm
    where rm.room_id = r.id
    order by rm.joined_at asc
    limit 1
  ),
  '專屬紀念日',
  r.anniversary_date
from public.rooms r
where r.anniversary_date is not null
  and exists (select 1 from public.room_members rm where rm.room_id = r.id)
  and not exists (
    select 1
    from public.room_anniversaries ra
    where ra.room_id = r.id
      and ra.anniversary_date = r.anniversary_date
  );

-- 3. Daily Illustrations: support both 'dual' (room) and 'solo' (per-user) variants on the same date
alter table public.daily_illustrations
  add column if not exists illustration_variant text not null default 'dual'
    check (illustration_variant in ('dual', 'solo'));

-- Backfill solo records where room_id is null
update public.daily_illustrations
set illustration_variant = 'solo'
where room_id is null;

drop index if exists public.idx_daily_illus_room_date;
drop index if exists public.idx_daily_illus_solo_date;

create unique index if not exists idx_daily_illus_dual_room_date
  on public.daily_illustrations (room_id, entry_date)
  where room_id is not null and illustration_variant = 'dual';

create unique index if not exists idx_daily_illus_solo_owner_date
  on public.daily_illustrations (owner_id, entry_date)
  where illustration_variant = 'solo';

-- Allow room partners to read each other's solo illustrations (for '僅TA' view mode & memoir book)
drop policy if exists "illustrations_select_owner_or_room" on public.daily_illustrations;
create policy "illustrations_select_owner_or_room" on public.daily_illustrations
  for select using (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
    or public.shares_room_with(owner_id)
  );

-- 4. Default visibility for linked users: make existing pair/default entries visible to room partners
alter table public.daily_entries
  alter column reflection_visibility set default 'pair';

alter table public.daily_tasks
  alter column visibility set default 'pair',
  alter column is_done set default true;

-- 5. Optional Supabase pg_cron schedule reference (run in Supabase Dashboard SQL Editor if using pg_cron):
-- select cron.schedule(
--   'duo-calendar-pregenerate-tomorrow',
--   '0 14 * * *', -- 22:00 Asia/Taipei daily
--   $$
--   select net.http_post(
--     url := current_setting('app.settings.supabase_url') || '/functions/v1/schedule-tomorrow-scenes',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', current_setting('app.settings.cron_secret')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
