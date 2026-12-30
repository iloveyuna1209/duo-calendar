-- 0007: Seed Curated Quotes, Holiday/Milestone Themes & Enable Supabase Realtime
-- Fully idempotent: safe to run via `supabase db push` or Supabase Dashboard SQL Editor.

-- 1. Seed Quotes (50 warm motivation + 10 seasonal + 3 pun = 63 quotes)
insert into public.quotes (category, text, holiday_tag, weight)
values
  ('motivation_warm', '慢慢來也沒關係，每一步都在算數。', null, 10),
  ('motivation_warm', '今天的你已經很努力了，記得拍拍自己。', null, 10),
  ('motivation_warm', '就算只有前進一公分，也比昨天更靠近。', null, 10),
  ('motivation_warm', '世界很吵的時候，先照顧好自己的心跳。', null, 10),
  ('motivation_warm', '把煩惱折成紙飛機，今天只留好心情。', null, 10),
  ('motivation_warm', '你不需要完美，只要繼續發光就夠了。', null, 10),
  ('motivation_warm', '累了就暫停充電，不是所有路都要用跑的。', null, 10),
  ('motivation_warm', '雲散開之前，別忘了太陽一直在後面。', null, 10),
  ('motivation_warm', '好好吃飯、好好睡覺，就是今天最棒的成就。', null, 10),
  ('motivation_warm', '把微小的快樂收進口袋，日子就會變甜。', null, 10),
  ('motivation_warm', '願今天的風剛好溫柔，願你遇到的事都順心。', null, 10),
  ('motivation_warm', '不急著開花，你正在土裡安靜地長出根。', null, 10),
  ('motivation_warm', '給自己一杯熱飲的時間，重新啟動今天。', null, 10),
  ('motivation_warm', '每一個平凡的日子，都值得被認真對待。', null, 10),
  ('motivation_warm', '就算今天只完成一件小事，也值得慶祝。', null, 10),
  ('motivation_warm', '你比自己想像得更勇敢，也比想像得更被愛。', null, 10),
  ('motivation_warm', '把還沒發生的焦慮放下，先過好眼前的十分鐘。', null, 10),
  ('motivation_warm', '允許自己偶爾偷懶，明天會更有力氣。', null, 10),
  ('motivation_warm', '所有認真走過的彎路，最後都會變成風景。', null, 10),
  ('motivation_warm', '記得抬頭看天空，它每天都為你換新配色。', null, 10),
  ('motivation_warm', '有人正在世界的另一頭，默默替你加油。', null, 10),
  ('motivation_warm', '今天的運氣正在派送中，請保持微笑簽收。', null, 10),
  ('motivation_warm', '不用和別人比進度，你有自己的時區。', null, 10),
  ('motivation_warm', '一點點溫柔，就足以抵擋一整天的疲憊。', null, 10),
  ('motivation_warm', '把今天過成喜歡的小日子，就是贏家。', null, 10),
  ('motivation_warm', '難過的時候別硬撐，躲進被窩也是超能力。', null, 10),
  ('motivation_warm', '你正在悄悄變成，連自己都會喜歡的大人。', null, 10),
  ('motivation_warm', '今天也請對自己溫柔一點，像對待好朋友一樣。', null, 10),
  ('motivation_warm', '心裡有光的人，陰天也能走得很安穩。', null, 10),
  ('motivation_warm', '好事多磨，現在的等待都在幫驚喜鋪路。', null, 10),
  ('motivation_warm', '深呼吸三次，把肩膀放下來，你做得很棒。', null, 10),
  ('motivation_warm', '別小看每天的累積，它正默默替你翻盤。', null, 10),
  ('motivation_warm', '今天的陽光剛剛好，適合把心事拿出來曬一曬。', null, 10),
  ('motivation_warm', '跌倒了就在地上躺一下，順便看看天花板。', null, 10),
  ('motivation_warm', '你存在的本身，就已經讓某些人的日子亮起來。', null, 10),
  ('motivation_warm', '別讓別人的節奏，打亂你原本好看的舞步。', null, 10),
  ('motivation_warm', '今天如果覺得太難，先解決最簡單的那一題。', null, 10),
  ('motivation_warm', '把期待留給明天，把感謝留給今天的自己。', null, 10),
  ('motivation_warm', '生活偶爾會皺巴巴的，但我們可以慢慢熨平。', null, 10),
  ('motivation_warm', '喝口水、伸個懶腰，好運馬上就跟上來。', null, 10),
  ('motivation_warm', '不用一次想通全部，先走好眼前的這一步。', null, 10),
  ('motivation_warm', '再漫長的星期一，也擋不住我們迎向週末。', null, 10),
  ('motivation_warm', '願你的努力不被辜負，願你的真心都有回音。', null, 10),
  ('motivation_warm', '給自己留一點空白，好事才有地方住進來。', null, 10),
  ('motivation_warm', '有你在的日子，再普通的日常都帶點甜。', null, 10),
  ('motivation_warm', '別害怕重新開始，這次你是帶著經驗出發的。', null, 10),
  ('motivation_warm', '今天也要記得誇獎自己三次，不准反駁。', null, 10),
  ('motivation_warm', '就算外頭下著雨，我們也可以撐同一把傘。', null, 10),
  ('motivation_warm', '把煩心的事留在昨晚，今天是一張全新的白紙。', null, 10),
  ('motivation_warm', '所有的好運，都藏在你沒有放棄的瞬間裡。', null, 10),
  ('seasonal', '新年快樂！願我們今年也一起收集滿滿好運。', 'new_year', 20),
  ('seasonal', '紅包拿來、煩惱退散，新年一起吃飽睡好！', 'lunar_new_year', 20),
  ('seasonal', '情人節快樂，謝謝你讓每一天都像在過節。', 'valentines', 20),
  ('seasonal', '端午安康，願你跟粽子一樣被滿滿好料包圍。', 'dragon_boat', 20),
  ('seasonal', '中秋快樂，今晚的月亮再圓也沒有一起賞月甜。', 'mid_autumn', 20),
  ('seasonal', '不給糖就搗蛋，但給你的永遠是溫柔與抱抱。', 'halloween', 20),
  ('seasonal', '冬至吃湯圓，願我們把圓滿與溫暖都吞下肚。', 'winter_solstice', 20),
  ('seasonal', '聖誕快樂！今年最棒的禮物，就是有你陪在身邊。', 'christmas', 20),
  ('seasonal', '今天是特別的日子，記得對彼此說一聲謝謝。', 'anniversary', 25),
  ('seasonal', '生日快樂！願你新的一歲平安自由、笑口常開。', 'birthday', 25),
  ('pun', '世界上最甜的蜜不是蜂蜜，是 you and me。', null, 10),
  ('pun', '別再焦慮了，焦綠久了會變成抹茶。', null, 10),
  ('pun', '今天想當一顆草莓，因為這樣就能沒事（莓事）。', null, 10)
on conflict (text) do nothing;

-- 2. Seed Holiday & Milestone Themes
insert into public.themes (id, name, calendar_rule, milestone_day, priority, tokens)
values
  (
    'default_paper', '極簡手繪白紙', null, null, 1,
    '{"bgHex":"#FDFCF9","bgGradientEndHex":"#F8F6F0","inkHex":"#1F1F1F","mutedInkHex":"#6E6A63","accentHex":"#E88D67","frameStyle":"none","holidayTag":null}'::jsonb
  ),
  (
    'holiday_new_year', '元旦晨光', '{"type":"gregorian","month":1,"day":1}'::jsonb, null, 50,
    '{"bgHex":"#FFF8EB","bgGradientEndHex":"#FCE9C7","inkHex":"#2C241B","mutedInkHex":"#7A6855","accentHex":"#D96B43","frameStyle":"confetti","holidayTag":"new_year"}'::jsonb
  ),
  (
    'holiday_lunar_new_year', '農曆新年紅紙', '{"type":"lunar","month":1,"day":1,"spanDays":5}'::jsonb, null, 60,
    '{"bgHex":"#FFF0EC","bgGradientEndHex":"#FADAD2","inkHex":"#4A1815","mutedInkHex":"#8C4A45","accentHex":"#C93B32","frameStyle":"lantern_border","holidayTag":"lunar_new_year"}'::jsonb
  ),
  (
    'holiday_valentines', '情人節粉彩', '{"type":"gregorian","month":2,"day":14}'::jsonb, null, 55,
    '{"bgHex":"#FFF1F4","bgGradientEndHex":"#FCE0E8","inkHex":"#3A1F28","mutedInkHex":"#855A68","accentHex":"#D95D7E","frameStyle":"heart_doodle","holidayTag":"valentines"}'::jsonb
  ),
  (
    'holiday_dragon_boat', '端午艾草綠', '{"type":"lunar","month":5,"day":5}'::jsonb, null, 50,
    '{"bgHex":"#F1F7F1","bgGradientEndHex":"#DDECE0","inkHex":"#1F3325","mutedInkHex":"#597361","accentHex":"#4A8B5C","frameStyle":"leaf_border","holidayTag":"dragon_boat"}'::jsonb
  ),
  (
    'holiday_mid_autumn', '中秋月夜藍', '{"type":"lunar","month":8,"day":15}'::jsonb, null, 55,
    '{"bgHex":"#232B42","bgGradientEndHex":"#192033","inkHex":"#F9F7F2","mutedInkHex":"#B9C0D4","accentHex":"#F2C96B","frameStyle":"moon_stars","holidayTag":"mid_autumn"}'::jsonb
  ),
  (
    'holiday_halloween', '萬聖節南瓜夜', '{"type":"gregorian","month":10,"day":31}'::jsonb, null, 50,
    '{"bgHex":"#2C2438","bgGradientEndHex":"#1F1929","inkHex":"#FAF5EE","mutedInkHex":"#C2B6CF","accentHex":"#EB8A3E","frameStyle":"spooky_doodle","holidayTag":"halloween"}'::jsonb
  ),
  (
    'holiday_christmas', '聖誕暖冬松針', '{"type":"gregorian","month":12,"day":25}'::jsonb, null, 55,
    '{"bgHex":"#F2F6F1","bgGradientEndHex":"#E3EDE2","inkHex":"#1E3024","mutedInkHex":"#566E5E","accentHex":"#C44536","frameStyle":"holly_snow","holidayTag":"christmas"}'::jsonb
  ),
  (
    'milestone_7', '連動 7 天小紙花', null, 7, 40,
    '{"bgHex":"#FFFDF5","bgGradientEndHex":"#F9F2DC","inkHex":"#24211C","mutedInkHex":"#756D60","accentHex":"#E09F3E","frameStyle":"dashed_celebrate","holidayTag":"milestone_7"}'::jsonb
  ),
  (
    'milestone_30', '連動 30 天紙膠帶', null, 30, 42,
    '{"bgHex":"#F8F4FF","bgGradientEndHex":"#ECE4FA","inkHex":"#272033","mutedInkHex":"#6B6180","accentHex":"#8E6CEF","frameStyle":"washi_rainbow","holidayTag":"milestone_30"}'::jsonb
  ),
  (
    'milestone_100', '連動 100 天金箔手繪', null, 100, 45,
    '{"bgHex":"#FCF7EA","bgGradientEndHex":"#F4E7C5","inkHex":"#2B2417","mutedInkHex":"#786A4D","accentHex":"#C7962E","frameStyle":"gold_foil","holidayTag":"milestone_100"}'::jsonb
  ),
  (
    'milestone_365', '連動 365 天週年紀念', null, 365, 48,
    '{"bgHex":"#FFF4F2","bgGradientEndHex":"#FBE3DC","inkHex":"#2E1C19","mutedInkHex":"#7E5D57","accentHex":"#D95F4B","frameStyle":"anniversary_ribbon","holidayTag":"milestone_365"}'::jsonb
  )
on conflict (id) do update
set
  name = excluded.name,
  calendar_rule = excluded.calendar_rule,
  milestone_day = excluded.milestone_day,
  priority = excluded.priority,
  tokens = excluded.tokens,
  is_active = true;

-- 3. Enable Supabase Realtime publication for live partner sync
do $$
declare
  tbl text;
  tables text[] := array[
    'profiles',
    'rooms',
    'room_members',
    'room_anniversaries',
    'daily_illustrations',
    'daily_tasks',
    'daily_entries',
    'interactions'
  ];
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach tbl in array tables loop
      if not exists (
        select 1
        from pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = tbl
      ) then
        execute format('alter publication supabase_realtime add table public.%I', tbl);
      end if;
    end loop;
  end if;
end;
$$;
