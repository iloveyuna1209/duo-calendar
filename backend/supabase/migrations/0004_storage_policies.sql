-- 0004: Supabase Storage RLS Policies for avatars, illustrations, and doodles
-- Safe against malformed folder names (validates UUID format before casting).

create or replace function public.try_cast_uuid(input text)
returns uuid
language plpgsql
immutable
as $$
begin
  if input ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return input::uuid;
  end if;
  return null;
end;
$$;

-- ============================================================================
-- 1. Bucket: avatars
-- Path convention: <user_id>/<filename>.png
-- ============================================================================
drop policy if exists "avatars_read_self_or_partner" on storage.objects;
create policy "avatars_read_self_or_partner" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.try_cast_uuid((storage.foldername(name))[1]) is not null
        and public.shares_room_with(public.try_cast_uuid((storage.foldername(name))[1]))
      )
    )
  );

drop policy if exists "avatars_write_self" on storage.objects;
create policy "avatars_write_self" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_update_self" on storage.objects;
create policy "avatars_update_self" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "avatars_delete_self" on storage.objects;
create policy "avatars_delete_self" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ============================================================================
-- 2. Bucket: illustrations
-- Path conventions:
--   quotes/<user_id>/quote_YYYY-MM-DD.png
--   solo/<user_id>/<filename>.png
--   rooms/<room_id>/<filename>.png
-- ============================================================================
drop policy if exists "illustrations_read_owner_or_room" on storage.objects;
create policy "illustrations_read_owner_or_room" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'illustrations'
    and (
      (
        (storage.foldername(name))[1] in ('quotes', 'solo')
        and (
          (storage.foldername(name))[2] = auth.uid()::text
          or (
            public.try_cast_uuid((storage.foldername(name))[2]) is not null
            and public.shares_room_with(public.try_cast_uuid((storage.foldername(name))[2]))
          )
        )
      )
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );

drop policy if exists "illustrations_insert_owner_or_room" on storage.objects;
create policy "illustrations_insert_owner_or_room" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'illustrations'
    and (
      (
        (storage.foldername(name))[1] in ('quotes', 'solo')
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );

drop policy if exists "illustrations_update_owner_or_room" on storage.objects;
create policy "illustrations_update_owner_or_room" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'illustrations'
    and (
      (
        (storage.foldername(name))[1] in ('quotes', 'solo')
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  )
  with check (
    bucket_id = 'illustrations'
    and (
      (
        (storage.foldername(name))[1] in ('quotes', 'solo')
        and (storage.foldername(name))[2] = auth.uid()::text
      )
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );

-- ============================================================================
-- 3. Bucket: doodles
-- Path conventions:
--   <user_id>/<filename>.png
--   rooms/<room_id>/<filename>.png
-- ============================================================================
drop policy if exists "doodles_read_owner_or_room" on storage.objects;
create policy "doodles_read_owner_or_room" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'doodles'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        public.try_cast_uuid((storage.foldername(name))[1]) is not null
        and public.shares_room_with(public.try_cast_uuid((storage.foldername(name))[1]))
      )
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );

drop policy if exists "doodles_write_owner_or_room" on storage.objects;
create policy "doodles_write_owner_or_room" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'doodles'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );

drop policy if exists "doodles_update_owner_or_room" on storage.objects;
create policy "doodles_update_owner_or_room" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'doodles'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or (
        (storage.foldername(name))[1] = 'rooms'
        and public.try_cast_uuid((storage.foldername(name))[2]) is not null
        and public.is_room_member(public.try_cast_uuid((storage.foldername(name))[2]))
      )
    )
  );
