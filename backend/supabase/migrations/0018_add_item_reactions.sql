-- 0018: Add colorful SVG reaction support for partner sticky notes, completed wins, and mood journals.

create table if not exists public.item_reactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  entry_date date not null,
  target_type text not null check (target_type in ('interaction', 'task', 'entry')),
  target_id text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction_code text not null check (
    reaction_code in ('heart', 'hug', 'clap', 'sparkle', 'laugh', 'fire', 'cry', 'thumbs_up')
  ),
  created_at timestamptz not null default now(),
  unique (target_type, target_id, user_id, reaction_code)
);

create index if not exists idx_item_reactions_room_date
  on public.item_reactions (room_id, entry_date desc);

create index if not exists idx_item_reactions_target
  on public.item_reactions (target_type, target_id);

alter table public.item_reactions enable row level security;

drop policy if exists "item_reactions_select_room" on public.item_reactions;
create policy "item_reactions_select_room" on public.item_reactions
  for select using (public.is_room_member(room_id));

drop policy if exists "item_reactions_insert_self" on public.item_reactions;
create policy "item_reactions_insert_self" on public.item_reactions
  for insert with check (
    user_id = auth.uid() and public.is_room_member(room_id)
  );

drop policy if exists "item_reactions_delete_self" on public.item_reactions;
create policy "item_reactions_delete_self" on public.item_reactions
  for delete using (
    user_id = auth.uid() and public.is_room_member(room_id)
  );

grant select, insert, delete on table public.item_reactions to authenticated;
grant all on table public.item_reactions to service_role;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'item_reactions'
    ) then
      alter publication supabase_realtime add table public.item_reactions;
    end if;
  end if;
end;
$$;
