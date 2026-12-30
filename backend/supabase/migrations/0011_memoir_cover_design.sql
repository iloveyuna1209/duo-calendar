-- 0011: Customizable Memoir Book Cover Design (color/theme, frame, SVG icon or uploaded photo, subtitle)

alter table public.profiles
  add column if not exists memoir_cover_design jsonb;
