-- 0019: Enforce single reaction per user per target item and add 'happy' & 'sad' reaction codes.

-- 1. Remove older duplicate reactions if a user already reacted more than once on the same target
delete from public.item_reactions a
using public.item_reactions b
where a.target_type = b.target_type
  and a.target_id = b.target_id
  and a.user_id = b.user_id
  and (
    a.created_at < b.created_at
    or (a.created_at = b.created_at and a.id < b.id)
  );

-- 2. Replace old multi-reaction unique constraint with single-reaction-per-user unique constraint
alter table public.item_reactions
  drop constraint if exists item_reactions_target_type_target_id_user_id_reaction_code_key;

alter table public.item_reactions
  drop constraint if exists item_reactions_single_per_user;

alter table public.item_reactions
  add constraint item_reactions_single_per_user unique (target_type, target_id, user_id);

-- 3. Expand reaction_code check constraint with 'happy' and 'sad'
alter table public.item_reactions
  drop constraint if exists item_reactions_reaction_code_check;

alter table public.item_reactions
  add constraint item_reactions_reaction_code_check check (
    reaction_code in (
      'heart',
      'hug',
      'clap',
      'sparkle',
      'happy',
      'laugh',
      'fire',
      'cry',
      'sad',
      'thumbs_up'
    )
  );

-- 4. Allow authenticated users to update (replace) their own reaction via upsert
drop policy if exists "item_reactions_update_self" on public.item_reactions;
create policy "item_reactions_update_self" on public.item_reactions
  for update using (
    user_id = auth.uid() and public.is_room_member(room_id)
  )
  with check (
    user_id = auth.uid() and public.is_room_member(room_id)
  );

grant update on table public.item_reactions to authenticated;
