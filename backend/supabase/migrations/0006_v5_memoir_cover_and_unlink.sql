-- 0006: Memoir Custom Cover Title & Independent Per-User Calendar Architecture
-- Add memoir_cover_title to profiles so each user can name their own memoir book cover.
-- (Note: idx_daily_illus_solo_owner_date was already created in 0005_v4_product_overhaul.sql.)

alter table public.profiles
  add column if not exists memoir_cover_title text
    check (memoir_cover_title is null or char_length(memoir_cover_title) <= 32);
