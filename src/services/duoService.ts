import type {
  AnniversaryItem,
  DailyEntry,
  DailyIllustration,
  DailyTask,
  DayMemoirRecord,
  InteractionItem,
  ItemReaction,
  MemoirCoverDesign,
  MoodCode,
  QuoteStyle,
  ReactionCode,
  ReactionTargetType,
  RoomInfo,
  UserProfile,
  UserStatusCode,
  ViewMode,
} from '../core/models';
import { DEFAULT_MEMOIR_COVER_DESIGN, formatLocalIsoDate } from '../core/models';
import { supabase } from './supabaseClient';
import quotesPunJson from '../data/quotes_pun.json';

const PUN_QUOTE_SET = new Set<string>(
  (quotesPunJson as Array<{ text: string }>).map((q) => q.text),
);

export interface TomorrowIllustrationStatus {
  entryDate: string;
  exists: boolean;
  rerollCount: number;
  holidayTag: string | null;
  quoteCategory: 'motivation_warm' | 'pun' | 'seasonal' | null;
  quoteText: string | null;
}

export interface DuoWorkspaceState {
  profile: UserProfile;
  partner: UserProfile | null;
  room: RoomInfo | null;
  anniversaries: AnniversaryItem[];
  myIllustration: DailyIllustration | null;
  partnerIllustration: DailyIllustration | null;
  interactions: InteractionItem[];
  reactions: ItemReaction[];
  latestPoke: InteractionItem | null;
  tasks: DailyTask[];
  partnerTasks: DailyTask[];
  entry: DailyEntry | null;
  partnerEntry: DailyEntry | null;
  characterSheetSignedUrl: string | null;
  partnerCharacterSheetSignedUrl: string | null;
  memoirCoverPhotoSignedUrl: string | null;
  demoHistory?: Record<string, DayMemoirRecord>;
}

const DEMO_STORAGE_KEY = 'duocalendar_demo_state_v5';

export function createDemoPartnerBundle(todayIso = formatLocalIsoDate()): {
  partner: UserProfile;
  partnerIllustration: DailyIllustration;
  partnerTasks: DailyTask[];
  partnerEntry: DailyEntry;
  welcomeCheer: InteractionItem;
} {
  return {
    partner: {
      id: 'demo-partner',
      display_name: '兔兔',
      timezone: 'Asia/Taipei',
      birthday: null,
      raw_cutout_url: null,
      character_sheet_url: null,
      character_prompt_desc: '軟綿綿垂耳白兔',
      current_status: 'studying',
      status_label: '專注中',
      status_expires_at: new Date(Date.now() + 90 * 60_000).toISOString(),
      widget_theme_id: 'default_paper',
      custom_bg_hex: '#FFF5E8',
      app_bg_hex: '#F6F3EC',
      memoir_cover_title: null,
      quote_style: 'motivation_warm',
      widget_sync_code: 'DEMOPART',
      onboarding_completed: true,
      latest_quote_text: null,
      show_lunar: true,
      widget_view_mode: 'dual',
    },
    partnerIllustration: {
      id: `demo-illus-partner-${todayIso}`,
      room_id: null,
      owner_id: 'demo-partner',
      entry_date: todayIso,
      illustration_variant: 'solo',
      quote_text_snapshot: '把心放輕一點，好運才擠得進來。',
      holiday_tag: null,
      prompt_script: 'Solo cozy white rabbit reading a mini notebook with a floating sage leaf.',
      raw_image_url: null,
      processed_png_url: '/images/demo-rabbit.svg',
      signed_image_url: '/images/demo-rabbit.svg',
      status: 'approved',
      reroll_count: 0,
      model_used: 'auto-scheduled-solo',
    },
    partnerTasks: [
      {
        id: 'demo-ptask-1',
        user_id: 'demo-partner',
        entry_date: todayIso,
        title: '整理完今天的專案簡報',
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: 0,
      },
    ],
    partnerEntry: {
      id: 'demo-entry-partner',
      user_id: 'demo-partner',
      entry_date: todayIso,
      mood: 'calm',
      reflection: '泡了一杯熱可可，慢慢把手邊的事情收尾中。',
      reflection_visibility: 'pair',
    },
    welcomeCheer: {
      id: `demo-cheer-${Date.now()}`,
      room_id: 'demo-room',
      sender_id: 'demo-partner',
      receiver_id: 'demo-me',
      entry_date: todayIso,
      kind: 'cheer_text',
      content: '今天也要記得多喝溫水，下班一起吃熱騰騰的晚餐！',
      asset_url: null,
      created_at: new Date(Date.now() - 45 * 60_000).toISOString(),
    },
  };
}

function buildDemoHistory(today: Date): Record<string, DayMemoirRecord> {
  const records: Record<string, DayMemoirRecord> = {};
  const makeDateIso = (offsetDays: number) => {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offsetDays);
    return formatLocalIsoDate(d);
  };

  const sampleDays: Array<{
    offset: number;
    myQuote: string;
    partnerQuote: string;
    myWins: string[];
    partnerWins: string[];
    myMood: MoodCode;
    myText: string;
    partnerMood: MoodCode;
    partnerText: string;
    cheer?: string;
  }> = [
    {
      offset: -1,
      myQuote: '把心放輕一點，好運才擠得進來。',
      partnerQuote: '不必急著發光，安靜長大就很迷人。',
      myWins: ['準時收工沒有加班', '睡前拉筋 15 分鐘'],
      partnerWins: ['自己煮了番茄滑蛋麵'],
      myMood: 'calm',
      myText: '晚上微風很舒服，散步聊了好久。',
      partnerMood: 'happy',
      partnerText: '今天煮的麵意外超成功！',
      cheer: '昨天辛苦了，今天也要順順利利。',
    },
    {
      offset: -3,
      myQuote: '不必等大事發生，今天的一口熱茶就值得慶祝。',
      partnerQuote: '今天的雲形狀剛好，適合把煩惱放一邊。',
      myWins: ['把拖延一週的信件回完了', '喝滿 2000ml 水'],
      partnerWins: ['早起去公園慢跑 3 公里', '整理好書桌'],
      myMood: 'excited',
      myText: '終於解決卡關的案子，心情超輕盈！',
      partnerMood: 'warm',
      partnerText: '買到剛出爐的可頌當早餐。',
    },
    {
      offset: -6,
      myQuote: '微風會把疲憊吹散，留下剛剛好的溫柔。',
      partnerQuote: '小步前進也是一種很棒的節奏。',
      myWins: ['看完半本想讀很久的書'],
      partnerWins: ['挑好週末出遊的咖啡廳清單'],
      myMood: 'tired',
      myText: '雖然有點累，但靜靜看書很療癒。',
      partnerMood: 'warm',
      partnerText: '週末一起去吃肉桂捲吧。',
      cheer: '累了就早點靠過來休息一下！',
    },
    {
      offset: -14,
      myQuote: '有你在的日子，連陰天都像套了暖色濾鏡。',
      partnerQuote: '雨天配熱可可，是今天最剛好的搭配。',
      myWins: ['一起逛完手作市集'],
      partnerWins: ['拍到一張超喜歡的底片照'],
      myMood: 'happy',
      myText: '下雨天在騎樓喝熱可可也是很棒的約會。',
      partnerMood: 'happy',
      partnerText: '下次還要再去同一家小店。',
    },
    {
      offset: -32,
      myQuote: '今天的你已經很努力了，記得拍拍自己。',
      partnerQuote: '把喜歡的事放進日常，每一天都會發亮。',
      myWins: ['第一次嘗試手沖耶加雪菲'],
      partnerWins: ['完成每週讀書筆記'],
      myMood: 'warm',
      myText: '上個月的今天竟然已經這麼遠了，時間過好快。',
      partnerMood: 'calm',
      partnerText: '手沖咖啡香氣滿屋子。',
    },
  ];

  for (const s of sampleDays) {
    const iso = makeDateIso(s.offset);
    records[iso] = {
      dateIso: iso,
      myIllustration: {
        id: `demo-hist-my-${iso}`,
        room_id: null,
        owner_id: 'demo-me',
        entry_date: iso,
        illustration_variant: 'solo',
        quote_text_snapshot: s.myQuote,
        holiday_tag: null,
        prompt_script: null,
        raw_image_url: null,
        processed_png_url: '/images/demo-bear.svg',
        signed_image_url: '/images/demo-bear.svg',
        status: 'approved',
        reroll_count: 0,
        model_used: 'auto-scheduled-solo',
      },
      partnerIllustration: {
        id: `demo-hist-pt-${iso}`,
        room_id: null,
        owner_id: 'demo-partner',
        entry_date: iso,
        illustration_variant: 'solo',
        quote_text_snapshot: s.partnerQuote,
        holiday_tag: null,
        prompt_script: null,
        raw_image_url: null,
        processed_png_url: '/images/demo-rabbit.svg',
        signed_image_url: '/images/demo-rabbit.svg',
        status: 'approved',
        reroll_count: 0,
        model_used: 'auto-scheduled-solo',
      },
      myWins: s.myWins.map((title, idx) => ({
        id: `hist-my-${iso}-${idx}`,
        user_id: 'demo-me',
        entry_date: iso,
        title,
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: idx,
      })),
      partnerWins: s.partnerWins.map((title, idx) => ({
        id: `hist-pt-${iso}-${idx}`,
        user_id: 'demo-partner',
        entry_date: iso,
        title,
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: idx,
      })),
      myEntry: {
        id: `hist-me-entry-${iso}`,
        user_id: 'demo-me',
        entry_date: iso,
        mood: s.myMood,
        reflection: s.myText,
        reflection_visibility: 'pair',
      },
      partnerEntry: {
        id: `hist-pt-entry-${iso}`,
        user_id: 'demo-partner',
        entry_date: iso,
        mood: s.partnerMood,
        reflection: s.partnerText,
        reflection_visibility: 'pair',
      },
      interactions: s.cheer
        ? [
            {
              id: `hist-cheer-${iso}`,
              room_id: 'demo-room',
              sender_id: 'demo-partner',
              receiver_id: 'demo-me',
              entry_date: iso,
              kind: 'cheer_text',
              content: s.cheer,
              asset_url: null,
              created_at: `${iso}T13:20:00.000Z`,
            },
          ]
        : [],
    };
  }

  return records;
}

export function createDefaultDemoState(): DuoWorkspaceState {
  const now = new Date();
  const today = formatLocalIsoDate(now);
  const linkedSinceDate = new Date(now);
  linkedSinceDate.setDate(linkedSinceDate.getDate() - 41);

  const partnerBundle = createDemoPartnerBundle(today);

  return {
    profile: {
      id: 'demo-me',
      display_name: '小熊',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei',
      birthday: null,
      raw_cutout_url: null,
      character_sheet_url: null,
      character_prompt_desc: '戴著條紋圍巾的圓圓小白熊',
      current_status: 'free',
      status_label: '有空',
      status_expires_at: null,
      widget_theme_id: 'default_paper',
      custom_bg_hex: '#FDFCF9',
      app_bg_hex: '#F6F3EC',
      memoir_cover_title: '小熊與兔兔的日常小誌',
      memoir_cover_design: { ...DEFAULT_MEMOIR_COVER_DESIGN },
      daily_reminder_enabled: true,
      daily_reminder_time: '08:30',
      quote_style: 'motivation_warm',
      widget_sync_code: 'DUODEMO1',
      onboarding_completed: false,
      latest_quote_text: null,
      show_lunar: true,
      widget_view_mode: 'dual',
    },
    partner: partnerBundle.partner,
    room: {
      id: 'demo-room',
      invite_code: 'DUO826',
      max_members: 2,
      anchor_timezone: 'Asia/Taipei',
      linked_since_date: formatLocalIsoDate(linkedSinceDate),
      anniversary_date: '2025-05-20',
      status: 'active',
    },
    anniversaries: [
      {
        id: 'demo-anniv-1',
        room_id: 'demo-room',
        owner_id: 'demo-me',
        title: '交往紀念日',
        anniversary_date: '2025-05-20',
      },
      {
        id: 'demo-anniv-2',
        room_id: 'demo-room',
        owner_id: 'demo-me',
        title: '第一次一起旅行',
        anniversary_date: '2025-10-12',
      },
    ],
    myIllustration: {
      id: 'demo-illus-me',
      room_id: null,
      owner_id: 'demo-me',
      entry_date: today,
      illustration_variant: 'solo',
      quote_text_snapshot: '慢慢來也沒關係，每一步都在算數。',
      holiday_tag: null,
      prompt_script: 'Solo cozy bear mascot sipping warm tea with a striped scarf.',
      raw_image_url: null,
      processed_png_url: '/images/demo-bear.svg',
      signed_image_url: '/images/demo-bear.svg',
      status: 'approved',
      reroll_count: 0,
      model_used: 'auto-scheduled-solo',
    },
    partnerIllustration: partnerBundle.partnerIllustration,
    interactions: [partnerBundle.welcomeCheer],
    reactions: [],
    latestPoke: null,
    tasks: [
      {
        id: 'demo-task-1',
        user_id: 'demo-me',
        entry_date: today,
        title: '喝滿 1500ml 溫水',
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: 0,
      },
      {
        id: 'demo-task-2',
        user_id: 'demo-me',
        entry_date: today,
        title: '提早 10 分鐘出門沒有趕車',
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: 1,
      },
    ],
    partnerTasks: partnerBundle.partnerTasks,
    entry: {
      id: 'demo-entry-me',
      user_id: 'demo-me',
      entry_date: today,
      mood: 'warm',
      reflection: '今天陽光剛剛好，感覺是很舒服的一天。',
      reflection_visibility: 'pair',
    },
    partnerEntry: partnerBundle.partnerEntry,
    characterSheetSignedUrl: null,
    partnerCharacterSheetSignedUrl: null,
    memoirCoverPhotoSignedUrl: null,
    demoHistory: buildDemoHistory(now),
  };
}

export function loadDemoState(): DuoWorkspaceState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return createDefaultDemoState();
    const parsed = JSON.parse(raw) as Partial<DuoWorkspaceState>;
    if (!parsed?.profile?.id) return createDefaultDemoState();
    const defaults = createDefaultDemoState();
    return {
      ...defaults,
      ...parsed,
      profile: {
        ...defaults.profile,
        ...parsed.profile,
      },
      partner: parsed.partner === undefined ? defaults.partner : parsed.partner,
      room: parsed.room === undefined ? defaults.room : parsed.room,
      anniversaries: Array.isArray(parsed.anniversaries) ? parsed.anniversaries : [],
      reactions: Array.isArray(parsed.reactions) ? parsed.reactions : [],
      // Drop dead blob: URLs that cannot survive page reload
      characterSheetSignedUrl: parsed.characterSheetSignedUrl?.startsWith('blob:')
        ? null
        : (parsed.characterSheetSignedUrl ?? null),
      memoirCoverPhotoSignedUrl: parsed.memoirCoverPhotoSignedUrl?.startsWith('blob:')
        ? null
        : (parsed.memoirCoverPhotoSignedUrl ?? null),
    };
  } catch {
    return createDefaultDemoState();
  }
}

export function saveDemoState(state: DuoWorkspaceState): void {
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in private browsing
  }
}

async function createSignedUrlSafe(
  bucket: 'avatars' | 'illustrations' | 'doodles',
  path: string | null | undefined,
): Promise<string | null> {
  if (!supabase || !path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/')) {
    return path;
  }
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

async function hydrateIllustration(
  row: DailyIllustration | null | undefined,
): Promise<DailyIllustration | null> {
  if (!row) return null;
  const displayPath = row.processed_png_url ?? row.raw_image_url;
  const signedUrl = await createSignedUrlSafe('illustrations', displayPath);
  return { ...row, signed_image_url: signedUrl };
}

export async function fetchSupabaseWorkspace(userId: string): Promise<DuoWorkspaceState> {
  if (!supabase) throw new Error('Supabase 未設定');
  const today = formatLocalIsoDate();

  // 1. Load or create own profile
  let { data: profileData } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (!profileData) {
    const { data: userResp } = await supabase.auth.getUser();
    const metaName =
      (userResp.user?.user_metadata?.full_name as string | undefined) ||
      (userResp.user?.user_metadata?.name as string | undefined) ||
      userResp.user?.email?.split('@')[0] ||
      '新夥伴';
    const { data: created, error: createErr } = await supabase
      .from('profiles')
      .insert({
        id: userId,
        display_name: metaName,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei',
      })
      .select('*')
      .single();
    if (createErr || !created) {
      throw new Error(`無法建立使用者資料：${createErr?.message ?? '未知錯誤'}`);
    }
    profileData = created;
  }

  const profile: UserProfile = {
    app_bg_hex: '#F6F3EC',
    memoir_cover_title: null,
    daily_reminder_enabled: true,
    daily_reminder_time: '08:30',
    onboarding_completed: true,
    ...(profileData as Partial<UserProfile>),
  } as UserProfile;

  // 2. Find active or waiting room membership
  const { data: memberships } = await supabase
    .from('room_members')
    .select('room_id, rooms(*)')
    .eq('user_id', userId);

  let room: RoomInfo | null = null;
  for (const row of memberships ?? []) {
    const r = row.rooms as unknown as RoomInfo | null;
    if (r && r.status !== 'archived') {
      room = r;
      if (r.status === 'active') break;
    }
  }

  // 3. Load partner profile if paired
  let partner: UserProfile | null = null;
  if (room) {
    const { data: roomMembers } = await supabase
      .from('room_members')
      .select('user_id')
      .eq('room_id', room.id);

    const partnerRow = (roomMembers ?? []).find((m) => m.user_id !== userId);
    if (partnerRow) {
      const { data: partnerProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', partnerRow.user_id)
        .maybeSingle();
      if (partnerProfile) partner = partnerProfile as UserProfile;
    }
  }

  // 4. Load multiple custom anniversaries
  let anniversaries: AnniversaryItem[] = [];
  const { data: annivRows, error: annivErr } = await supabase
    .from('room_anniversaries')
    .select('*')
    .order('anniversary_date', { ascending: true });

  if (!annivErr && annivRows) {
    anniversaries = annivRows as AnniversaryItem[];
  } else if (room?.anniversary_date) {
    anniversaries = [
      {
        id: 'legacy-room-anniv',
        room_id: room.id,
        owner_id: userId,
        title: '專屬紀念日',
        anniversary_date: room.anniversary_date,
      },
    ];
  }

  // 5. Load today's independent solo illustrations (mine + partner's)
  const { data: illusRows } = await supabase
    .from('daily_illustrations')
    .select('*')
    .eq('entry_date', today);

  const allIllus = (illusRows ?? []) as DailyIllustration[];
  const myIllusRow =
    allIllus.find((i) => i.owner_id === userId && i.illustration_variant === 'solo') ??
    allIllus.find((i) => i.owner_id === userId) ??
    null;
  const partnerIllusRow = partner
    ? allIllus.find((i) => i.owner_id === partner.id && i.illustration_variant === 'solo') ??
      allIllus.find((i) => i.owner_id === partner.id) ??
      null
    : null;

  const [myIllustration, partnerIllustration] = await Promise.all([
    hydrateIllustration(myIllusRow),
    hydrateIllustration(partnerIllusRow),
  ]);

  // 6. Load today's interactions, reactions & latest poke across the room
  let interactions: InteractionItem[] = [];
  let reactions: ItemReaction[] = [];
  let latestPoke: InteractionItem | null = null;
  if (room) {
    const [{ data: intRows }, { data: reactRows }, { data: lastPokeRow }] = await Promise.all([
      supabase
        .from('interactions')
        .select('*')
        .eq('room_id', room.id)
        .eq('entry_date', today)
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('item_reactions')
        .select('*')
        .eq('room_id', room.id)
        .eq('entry_date', today)
        .order('created_at', { ascending: true }),
      supabase
        .from('interactions')
        .select('*')
        .eq('room_id', room.id)
        .eq('kind', 'poke')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    interactions = await Promise.all(
      ((intRows ?? []) as InteractionItem[]).map(async (item) => {
        if (item.kind === 'cheer_doodle' && item.asset_url) {
          const signed = await createSignedUrlSafe('doodles', item.asset_url);
          return { ...item, signed_asset_url: signed };
        }
        return item;
      }),
    );
    reactions = (reactRows ?? []) as ItemReaction[];
    latestPoke = (lastPokeRow as InteractionItem | null) ?? null;
  }

  // 7. Load today's shared wins (daily_tasks)
  const { data: taskRows } = await supabase
    .from('daily_tasks')
    .select('*')
    .eq('entry_date', today)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  const allTasks = (taskRows ?? []) as DailyTask[];
  const tasks = allTasks.filter((t) => t.user_id === userId);
  const partnerTasks = partner ? allTasks.filter((t) => t.user_id === partner.id) : [];

  // 8. Load today's mood & reflection entries
  const { data: entryRows } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('entry_date', today);

  const allEntries = (entryRows ?? []) as DailyEntry[];
  const entry = allEntries.find((e) => e.user_id === userId) ?? null;
  const partnerEntry = partner
    ? allEntries.find((e) => e.user_id === partner.id) ?? null
    : null;

  // 9. Signed URLs for character sheets & custom memoir cover photo
  const coverPhotoPath = profile.memoir_cover_design?.photoPath ?? null;
  const [characterSheetSignedUrl, partnerCharacterSheetSignedUrl, memoirCoverPhotoSignedUrl] =
    await Promise.all([
      createSignedUrlSafe('avatars', profile.character_sheet_url ?? profile.raw_cutout_url),
      createSignedUrlSafe('avatars', partner?.character_sheet_url ?? partner?.raw_cutout_url),
      createSignedUrlSafe('avatars', coverPhotoPath),
    ]);

  return {
    profile,
    partner,
    room,
    anniversaries,
    myIllustration,
    partnerIllustration,
    interactions,
    reactions,
    latestPoke,
    tasks,
    partnerTasks,
    entry,
    partnerEntry,
    characterSheetSignedUrl,
    partnerCharacterSheetSignedUrl,
    memoirCoverPhotoSignedUrl,
  };
}

export async function fetchMonthMemoirRecords(params: {
  userId: string;
  partnerId: string | null;
  roomId: string | null;
  year: number;
  month: number; // 1-12
}): Promise<Record<string, DayMemoirRecord>> {
  if (!supabase) return {};
  const { userId, partnerId, roomId, year, month } = params;
  const startIso = `${year}-${String(month).padStart(2, '0')}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const endIso = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const [illusRes, tasksRes, entriesRes, intRes] = await Promise.all([
    supabase
      .from('daily_illustrations')
      .select('*')
      .gte('entry_date', startIso)
      .lte('entry_date', endIso),
    supabase
      .from('daily_tasks')
      .select('*')
      .gte('entry_date', startIso)
      .lte('entry_date', endIso)
      .order('sort_order', { ascending: true }),
    supabase
      .from('daily_entries')
      .select('*')
      .gte('entry_date', startIso)
      .lte('entry_date', endIso),
    roomId
      ? supabase
          .from('interactions')
          .select('*')
          .eq('room_id', roomId)
          .gte('entry_date', startIso)
          .lte('entry_date', endIso)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);

  const map: Record<string, DayMemoirRecord> = {};
  const ensure = (dateIso: string): DayMemoirRecord => {
    if (!map[dateIso]) {
      map[dateIso] = {
        dateIso,
        myIllustration: null,
        partnerIllustration: null,
        myWins: [],
        partnerWins: [],
        myEntry: null,
        partnerEntry: null,
        interactions: [],
      };
    }
    return map[dateIso];
  };

  for (const rawIllus of (illusRes.data ?? []) as DailyIllustration[]) {
    const hydrated = await hydrateIllustration(rawIllus);
    if (!hydrated) continue;
    const rec = ensure(hydrated.entry_date);
    if (hydrated.owner_id === userId) {
      rec.myIllustration = hydrated;
    } else if (partnerId && hydrated.owner_id === partnerId) {
      rec.partnerIllustration = hydrated;
    }
  }

  for (const t of (tasksRes.data ?? []) as DailyTask[]) {
    const rec = ensure(t.entry_date);
    if (t.user_id === userId) rec.myWins.push(t);
    else if (partnerId && t.user_id === partnerId) rec.partnerWins.push(t);
  }

  for (const e of (entriesRes.data ?? []) as DailyEntry[]) {
    const rec = ensure(e.entry_date);
    if (e.user_id === userId) rec.myEntry = e;
    else if (partnerId && e.user_id === partnerId) rec.partnerEntry = e;
  }

  for (const item of (intRes.data ?? []) as InteractionItem[]) {
    const rec = ensure(item.entry_date);
    if (item.kind === 'cheer_doodle' && item.asset_url) {
      const signed = await createSignedUrlSafe('doodles', item.asset_url);
      rec.interactions.push({ ...item, signed_asset_url: signed });
    } else {
      rec.interactions.push(item);
    }
  }

  return map;
}

export async function updateProfileFields(
  userId: string,
  fields: Partial<{
    display_name: string;
    birthday: string | null;
    custom_bg_hex: string | null;
    app_bg_hex: string | null;
    memoir_cover_title: string | null;
    memoir_cover_design: MemoirCoverDesign | null;
    daily_reminder_enabled: boolean;
    daily_reminder_time: string;
    quote_style: QuoteStyle;
    widget_sync_code: string;
    onboarding_completed: boolean;
    character_prompt_desc: string | null;
    latest_quote_text: string | null;
    show_lunar: boolean;
    widget_view_mode: ViewMode;
    current_status: UserStatusCode;
    status_label: string | null;
    status_expires_at: string | null;
  }>,
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('profiles').update(fields).eq('id', userId);
  if (error) throw new Error(error.message);
}

export async function invokeRecordAction(payload: {
  action:
    | 'update_status'
    | 'poke'
    | 'cheer_text'
    | 'cheer_doodle'
    | 'daily_win'
    | 'daily_entry'
    | 'approve_illustration'
    | 'test_push';
  room_id?: string | null;
  entry_date?: string;
  status?: UserStatusCode;
  status_label?: string | null;
  expires_in_minutes?: number;
  content?: string | null;
  asset_url?: string | null;
  illustration_id?: string;
  processed_png_url?: string;
}): Promise<void> {
  if (!supabase) return;
  const { data, error } = await supabase.functions.invoke('record-action', { body: payload });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
}

export async function invokePairRoom(
  action: 'create' | 'join' | 'leave',
  options?: { inviteCode?: string; roomId?: string | null },
): Promise<RoomInfo | null> {
  if (!supabase) throw new Error('請先設定 Supabase 環境變數');
  const { data, error } = await supabase.functions.invoke('pair-join', {
    body: {
      action,
      invite_code: options?.inviteCode,
      room_id: options?.roomId,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei',
    },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return (data?.room as RoomInfo | undefined) ?? null;
}

export async function createRoomAnniversary(params: {
  roomId: string | null;
  ownerId: string;
  title: string;
  anniversaryDate: string;
}): Promise<AnniversaryItem> {
  if (!supabase) throw new Error('Supabase 未設定');
  const { data, error } = await supabase
    .from('room_anniversaries')
    .insert({
      room_id: params.roomId,
      owner_id: params.ownerId,
      title: params.title.trim(),
      anniversary_date: params.anniversaryDate,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as AnniversaryItem;
}

export async function deleteRoomAnniversary(anniversaryId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('room_anniversaries')
    .delete()
    .eq('id', anniversaryId);
  if (error) throw new Error(error.message);
}

export async function toggleItemReaction(params: {
  roomId: string;
  entryDate: string;
  targetType: ReactionTargetType;
  targetId: string;
  userId: string;
  reactionCode: ReactionCode;
  removingSameReaction: boolean;
}): Promise<ItemReaction | null> {
  if (!supabase) return null;
  if (params.removingSameReaction) {
    const { error } = await supabase
      .from('item_reactions')
      .delete()
      .eq('target_type', params.targetType)
      .eq('target_id', params.targetId)
      .eq('user_id', params.userId);
    if (error) throw new Error(error.message);
    return null;
  }

  const { data, error } = await supabase
    .from('item_reactions')
    .upsert(
      {
        room_id: params.roomId,
        entry_date: params.entryDate,
        target_type: params.targetType,
        target_id: params.targetId,
        user_id: params.userId,
        reaction_code: params.reactionCode,
      },
      { onConflict: 'target_type,target_id,user_id' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as ItemReaction;
}

export function getTomorrowIsoLocal(now: Date = new Date()): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return formatLocalIsoDate(tomorrow);
}

export async function fetchTomorrowIllustrationStatus(
  userId: string,
): Promise<TomorrowIllustrationStatus> {
  const entryDate = getTomorrowIsoLocal();
  if (!supabase) {
    return {
      entryDate,
      exists: false,
      rerollCount: 0,
      holidayTag: null,
      quoteCategory: null,
      quoteText: null,
    };
  }

  const { data } = await supabase
    .from('daily_illustrations')
    .select('id, status, reroll_count, holiday_tag, quote_text_snapshot')
    .eq('owner_id', userId)
    .eq('entry_date', entryDate)
    .eq('illustration_variant', 'solo')
    .maybeSingle();

  if (!data || data.status !== 'approved') {
    return {
      entryDate,
      exists: false,
      rerollCount: 0,
      holidayTag: null,
      quoteCategory: null,
      quoteText: null,
    };
  }

  const quoteText = (data.quote_text_snapshot as string | null) ?? null;
  const holidayTag = (data.holiday_tag as string | null) ?? null;
  const quoteCategory: TomorrowIllustrationStatus['quoteCategory'] = holidayTag
    ? 'seasonal'
    : quoteText && PUN_QUOTE_SET.has(quoteText)
      ? 'pun'
      : 'motivation_warm';

  return {
    entryDate,
    exists: true,
    rerollCount: Number(data.reroll_count ?? 0),
    holidayTag,
    quoteCategory,
    quoteText,
  };
}

export async function invokeRerollTomorrowIllustration(): Promise<{
  entry_date: string;
  quote_text: string;
  holiday_tag: string | null;
  quote_category: 'motivation_warm' | 'pun' | 'seasonal';
  reroll_count: number;
}> {
  if (!supabase) throw new Error('請先登入雲端帳號後再使用重繪功能');
  const { data, error } = await supabase.functions.invoke('schedule-tomorrow-scenes', {
    body: { action: 'reroll_tomorrow' },
  });

  if (error) {
    // Extract exact server error JSON message when Edge Function responds with 4xx/5xx
    let serverMsg: string | null = null;
    try {
      const ctx = (error as unknown as { context?: Response }).context;
      if (ctx && typeof ctx.json === 'function') {
        const parsed = (await ctx.json()) as { error?: string };
        if (parsed?.error) serverMsg = parsed.error;
      }
    } catch {
      // ignore parse failure
    }
    throw new Error(serverMsg || error.message);
  }

  if (data?.error) throw new Error(String(data.error));
  return data as {
    entry_date: string;
    quote_text: string;
    holiday_tag: string | null;
    quote_category: 'motivation_warm' | 'pun' | 'seasonal';
    reroll_count: number;
  };
}

export async function uploadDoodleAndSend(params: {
  userId: string;
  roomId: string;
  entryDate: string;
  cheerText: string;
  doodleBlob: Blob | null;
}): Promise<void> {
  if (!supabase) return;
  let assetPath: string | null = null;

  if (params.doodleBlob) {
    assetPath = `rooms/${params.roomId}/${params.entryDate}_${Date.now()}.png`;
    const { error: upErr } = await supabase.storage
      .from('doodles')
      .upload(assetPath, params.doodleBlob, { contentType: 'image/png', upsert: true });
    if (upErr) throw new Error(upErr.message);

    await invokeRecordAction({
      action: 'cheer_doodle',
      room_id: params.roomId,
      entry_date: params.entryDate,
      content: params.cheerText.trim() || null,
      asset_url: assetPath,
    });
  } else if (params.cheerText.trim()) {
    await invokeRecordAction({
      action: 'cheer_text',
      room_id: params.roomId,
      entry_date: params.entryDate,
      content: params.cheerText.trim(),
    });
  }
}

export async function uploadMemoirCoverPhoto(params: {
  userId: string;
  blob: Blob;
}): Promise<{ path: string; signedUrl: string | null }> {
  if (!supabase) throw new Error('Supabase 未設定');
  const path = `${params.userId}/memoir_cover_${Date.now()}.png`;
  const { error: upErr } = await supabase.storage
    .from('avatars')
    .upload(path, params.blob, { contentType: 'image/png', upsert: true });
  if (upErr) throw new Error(upErr.message);
  const signedUrl = await createSignedUrlSafe('avatars', path);
  return { path, signedUrl };
}

export async function uploadAndGenerateCharacterSheet(params: {
  userId: string;
  blob: Blob;
  description: string;
}): Promise<{ character_sheet_path: string; signed_url: string | null }> {
  if (!supabase) throw new Error('請先登入並設定 Supabase 與 GEMINI_API_KEY');
  const rawPath = `${params.userId}/raw_cutout_${Date.now()}.png`;

  const { error: upErr } = await supabase.storage
    .from('avatars')
    .upload(rawPath, params.blob, { contentType: 'image/png', upsert: true });
  if (upErr) throw new Error(upErr.message);

  const { data, error } = await supabase.functions.invoke('generate-character-sheet', {
    body: {
      raw_cutout_path: rawPath,
      character_prompt_desc: params.description.trim() || null,
    },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data;
}

export async function upsertDailyEntry(params: {
  userId: string;
  entryDate: string;
  mood: MoodCode | null;
  reflection: string;
}): Promise<DailyEntry> {
  if (!supabase) throw new Error('Supabase 未設定');
  const { data, error } = await supabase
    .from('daily_entries')
    .upsert(
      {
        user_id: params.userId,
        entry_date: params.entryDate,
        mood: params.mood,
        reflection: params.reflection.trim() || null,
        reflection_visibility: 'pair',
      },
      { onConflict: 'user_id,entry_date' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DailyEntry;
}

export async function createDailyWin(params: {
  userId: string;
  entryDate: string;
  title: string;
  sortOrder: number;
}): Promise<DailyTask> {
  if (!supabase) throw new Error('Supabase 未設定');
  const { data, error } = await supabase
    .from('daily_tasks')
    .insert({
      user_id: params.userId,
      entry_date: params.entryDate,
      title: params.title.trim(),
      is_done: true,
      is_pinned_widget: true,
      visibility: 'pair',
      sort_order: params.sortOrder,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DailyTask;
}

export async function deleteDailyWin(taskId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('daily_tasks').delete().eq('id', taskId);
  if (error) throw new Error(error.message);
}
