-- Row Level Security Policies for DuoCalendar Widget

-- Helper: check if two users share an active room
create or replace function public.shares_room_with(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members m1
    join public.room_members m2 on m1.room_id = m2.room_id
    join public.rooms r on r.id = m1.room_id
    where m1.user_id = auth.uid()
      and m2.user_id = target_user_id
      and r.status in ('waiting', 'active')
  );
$$;

create or replace function public.is_room_member(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members
    where room_id = target_room_id
      and user_id = auth.uid()
  );
$$;

-- Enable RLS on all user tables
alter table public.profiles enable row level security;
alter table public.device_tokens enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.daily_illustrations enable row level security;
alter table public.daily_entries enable row level security;
alter table public.daily_tasks enable row level security;
alter table public.interactions enable row level security;
alter table public.quotes enable row level security;
alter table public.themes enable row level security;

-- Profiles: read self or room partners; edit self only
create policy "profiles_select_self_or_partner" on public.profiles
  for select using (id = auth.uid() or public.shares_room_with(id));

create policy "profiles_insert_self" on public.profiles
  for insert with check (id = auth.uid());

create policy "profiles_update_self" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- Device tokens: self only
create policy "device_tokens_all_self" on public.device_tokens
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Rooms & Room Members
create policy "rooms_select_member" on public.rooms
  for select using (public.is_room_member(id));

create policy "rooms_update_member" on public.rooms
  for update using (public.is_room_member(id));

create policy "room_members_select_same_room" on public.room_members
  for select using (public.is_room_member(room_id));

-- Daily Illustrations: owner or same room member
create policy "illustrations_select_owner_or_room" on public.daily_illustrations
  for select using (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
  );

create policy "illustrations_write_owner_or_room" on public.daily_illustrations
  for all using (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
  )
  with check (
    owner_id = auth.uid()
    or (room_id is not null and public.is_room_member(room_id))
  );

-- Daily Entries: private reflections strictly hidden from partner
create policy "entries_select_self_or_shared" on public.daily_entries
  for select using (
    user_id = auth.uid()
    or (reflection_visibility = 'pair' and public.shares_room_with(user_id))
  );

create policy "entries_write_self" on public.daily_entries
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Daily Tasks: private tasks strictly hidden from partner
create policy "tasks_select_self_or_shared" on public.daily_tasks
  for select using (
    user_id = auth.uid()
    or (visibility = 'pair' and public.shares_room_with(user_id))
  );

create policy "tasks_write_self" on public.daily_tasks
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Interactions: room members read & send
create policy "interactions_select_room" on public.interactions
  for select using (public.is_room_member(room_id));

create policy "interactions_insert_sender" on public.interactions
  for insert with check (sender_id = auth.uid() and public.is_room_member(room_id));

-- Quotes & Themes: read-only for all authenticated users
create policy "quotes_read_authenticated" on public.quotes
  for select using (auth.role() = 'authenticated' and is_active = true);

create policy "themes_read_authenticated" on public.themes
  for select using (auth.role() = 'authenticated' and is_active = true);
