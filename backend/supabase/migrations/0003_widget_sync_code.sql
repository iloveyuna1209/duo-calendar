-- 0003: Support App-Group-free iOS Widget sync (Free Apple ID sideloading compatible)
-- Each user gets a random secret `widget_sync_code` used by WidgetKit ConfigurationIntent
-- to fetch their non-private calendar snapshot & pre-rendered PNG URLs directly over HTTPS.

create or replace function public.generate_widget_sync_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i int;
begin
  for i in 1..8 loop
    result := result || substr(chars, 1 + floor(random() * length(chars))::int, 1);
  end loop;
  return result;
end;
$$;

alter table public.profiles
  add column if not exists widget_sync_code text unique default public.generate_widget_sync_code(),
  add column if not exists latest_quote_text text,
  add column if not exists latest_quote_png_path text,
  add column if not exists show_lunar boolean not null default true,
  add column if not exists widget_view_mode text not null default 'dual'
    check (widget_view_mode in ('dual', 'me', 'partner'));

-- Backfill existing profiles if any
update public.profiles
set widget_sync_code = public.generate_widget_sync_code()
where widget_sync_code is null;

-- Auto-create profile row on new Supabase Auth signup (Google / Email / Apple)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      split_part(coalesce(new.email, '新夥伴'), '@', 1)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
