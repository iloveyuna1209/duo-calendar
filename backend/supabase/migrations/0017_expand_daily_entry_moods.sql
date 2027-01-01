-- 0017: Expand public.daily_entries.mood check constraint to support new moods
-- ('blissful' = 幸福, 'down' = 沮喪, 'angry' = 憤怒) alongside existing moods.

alter table public.daily_entries
  drop constraint if exists daily_entries_mood_check;

alter table public.daily_entries
  add constraint daily_entries_mood_check
  check (
    mood is null or mood in (
      'warm',
      'happy',
      'blissful',
      'calm',
      'excited',
      'tired',
      'stressed',
      'down',
      'angry'
    )
  );
