-- DuoCalendar Widget v3 Initial Schema
-- Pure linked_days counter (no streak penalty), Photo-First Character Sheet,
-- Daily Gemini AI Illustrations (shared per room), Warm Motivation + Future Pun Quotes,
-- OTA Holiday & Milestone Themes.

create extension if not exists pgcrypto;

-- Helper trigger for updated_at
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '新夥伴',
  timezone text not null default 'Asia/Taipei',
  birthday date,
  quote_style text not null default 'motivation_warm'
    check (quote_style in ('motivation_warm', 'pun', 'mixed')),
  raw_cutout_url text,
  character_sheet_url text,
  character_prompt_desc text,
  current_status text not null default 'free'
    check (current_status in ('free', 'busy', 'event', 'studying', 'resting', 'custom')),
  status_label text check (status_label is null or char_length(status_label) <= 16),
  status_expires_at timestamptz,
  widget_theme_id text not null default 'default_paper',
  custom_bg_hex text check (custom_bg_hex is null or custom_bg_hex ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Device Push Tokens (iOS Alert / iOS 26+ WidgetPushHandler / Android FCM)
create table public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('ios', 'android')),
  token text not null,
  token_kind text not null check (token_kind in ('alert', 'widget', 'fcm')),
  widget_kind text,
  os_major_version int not null default 18,
  updated_at timestamptz not null default now(),
  unique (user_id, token, token_kind)
);

create trigger trg_device_tokens_updated_at
  before update on public.device_tokens
  for each row execute function public.set_updated_at();

-- 3. Pairing Rooms (default dual, expandable to small groups)
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  invite_code char(6) unique not null,
  max_members int not null default 2 check (max_members between 2 and 6),
  anchor_timezone text not null default 'Asia/Taipei',
  linked_since_date date,
  anniversary_date date,
  status text not null default 'waiting' check (status in ('waiting', 'active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_rooms_updated_at
  before update on public.rooms
  for each row execute function public.set_updated_at();

create table public.room_members (
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

-- 4. Daily AI Illustrations (Room-shared in dual mode; owner-scoped in solo mode)
create table public.daily_illustrations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null,
  quote_id uuid,
  quote_text_snapshot text not null,
  holiday_tag text,
  prompt_script text,
  raw_image_url text,
  processed_png_url text,
  status text not null default 'draft' check (status in ('draft', 'approved')),
  reroll_count int not null default 0,
  model_used text not null default 'gemini-nano-banana-3',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_daily_illustrations_updated_at
  before update on public.daily_illustrations
  for each row execute function public.set_updated_at();

-- 5. Daily Entries (Mood & Reflection)
create table public.daily_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null,
  mood text check (mood is null or mood in ('warm', 'happy', 'tired', 'calm', 'stressed', 'excited')),
  reflection text check (reflection is null or char_length(reflection) <= 500),
  reflection_visibility text not null default 'pair' check (reflection_visibility in ('pair', 'private')),
  updated_at timestamptz not null default now(),
  unique (user_id, entry_date)
);

create trigger trg_daily_entries_updated_at
  before update on public.daily_entries
  for each row execute function public.set_updated_at();

-- 6. Daily Tasks (Completed highlights)
create table public.daily_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null,
  title text not null check (char_length(title) between 1 and 40),
  is_done boolean not null default false,
  is_pinned_widget boolean not null default false,
  visibility text not null default 'pair' check (visibility in ('pair', 'private')),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

-- 7. Interactions (Daily cheer text, hand-drawn doodle, character poke)
create table public.interactions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid references public.profiles(id) on delete cascade,
  entry_date date not null,
  kind text not null check (kind in ('cheer_text', 'cheer_doodle', 'poke')),
  content text check (content is null or char_length(content) <= 80),
  asset_url text,
  created_at timestamptz not null default now()
);

-- 8. Curated Quotes Pool
create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('motivation_warm', 'pun', 'seasonal')),
  text text not null unique,
  holiday_tag text,
  weight int not null default 10,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 9. OTA Holiday & Milestone Themes
create table public.themes (
  id text primary key,
  name text not null,
  calendar_rule jsonb,
  milestone_day int,
  priority int not null default 10,
  tokens jsonb not null,
  is_active boolean not null default true
);

-- Indexes
create unique index idx_daily_illus_room_date
  on public.daily_illustrations (room_id, entry_date) where room_id is not null;
create unique index idx_daily_illus_solo_date
  on public.daily_illustrations (owner_id, entry_date) where room_id is null;
create index idx_room_members_user on public.room_members (user_id);
create index idx_daily_tasks_lookup on public.daily_tasks (user_id, entry_date);
create index idx_interactions_room_date on public.interactions (room_id, entry_date desc, created_at desc);
create index idx_device_tokens_user on public.device_tokens (user_id);
create index idx_quotes_active_cat on public.quotes (category, is_active);

-- Storage Buckets
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', false),
  ('illustrations', 'illustrations', false),
  ('doodles', 'doodles', false)
on conflict (id) do nothing;
