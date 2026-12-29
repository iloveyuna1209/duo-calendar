import type {
  DailyEntry,
  DailyIllustration,
  DailyTask,
  InteractionItem,
  MoodCode,
  QuoteStyle,
  RoomInfo,
  UserProfile,
  UserStatusCode,
  ViewMode,
  VisibilityMode,
} from '../core/models';
import { formatLocalIsoDate } from '../core/models';
import { supabase } from './supabaseClient';

export interface DuoWorkspaceState {
  profile: UserProfile;
  partner: UserProfile | null;
  room: RoomInfo | null;
  illustration: DailyIllustration | null;
  interactions: InteractionItem[];
  tasks: DailyTask[];
  partnerTasks: DailyTask[];
  entry: DailyEntry | null;
  partnerEntry: DailyEntry | null;
  characterSheetSignedUrl: string | null;
  partnerCharacterSheetSignedUrl: string | null;
}

const DEMO_STORAGE_KEY = 'duocalendar_demo_state_v1';

export function createDefaultDemoState(): DuoWorkspaceState {
  const today = formatLocalIsoDate();
  const linkedSinceDate = new Date();
  linkedSinceDate.setDate(linkedSinceDate.getDate() - 41);

  return {
    profile: {
      id: 'demo-me',
      display_name: '小熊',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei',
      birthday: null,
      quote_style: 'motivation_warm',
      raw_cutout_url: null,
      character_sheet_url: null,
      character_prompt_desc: '戴著條紋圍巾的圓圓小白熊',
      current_status: 'free',
      status_label: '有空',
      status_expires_at: null,
      widget_theme_id: 'default_paper',
      custom_bg_hex: '#FDFCF9',
      latest_quote_text: null,
      show_lunar: true,
      widget_view_mode: 'dual',
    },
    partner: {
      id: 'demo-partner',
      display_name: '兔兔',
      timezone: 'Asia/Taipei',
      birthday: null,
      quote_style: 'motivation_warm',
      raw_cutout_url: null,
      character_sheet_url: null,
      character_prompt_desc: '軟綿綿垂耳白兔',
      current_status: 'studying',
      status_label: '專注中',
      status_expires_at: new Date(Date.now() + 90 * 60_000).toISOString(),
      widget_theme_id: 'default_paper',
      custom_bg_hex: '#FDFCF9',
      latest_quote_text: null,
      show_lunar: true,
      widget_view_mode: 'dual',
    },
    room: {
      id: 'demo-room',
      invite_code: 'DUO826',
      max_members: 2,
      anchor_timezone: 'Asia/Taipei',
      linked_since_date: formatLocalIsoDate(linkedSinceDate),
      anniversary_date: null,
      status: 'active',
    },
    illustration: {
      id: 'demo-illus',
      room_id: 'demo-room',
      owner_id: 'demo-me',
      entry_date: today,
      quote_text_snapshot: '慢慢來也沒關係，每一步都在算數。',
      holiday_tag: null,
      prompt_script: 'Two cozy doodle mascots sharing a warm mug at a curved wooden desk.',
      raw_image_url: null,
      processed_png_url: '/images/default-vignette.png',
      signed_image_url: '/images/default-vignette.png',
      status: 'approved',
      reroll_count: 0,
      model_used: 'default-handdrawn',
    },
    interactions: [
      {
        id: 'demo-cheer-1',
        room_id: 'demo-room',
        sender_id: 'demo-partner',
        receiver_id: 'demo-me',
        entry_date: today,
        kind: 'cheer_text',
        content: '今天也要記得多喝溫水，下班一起吃熱騰騰的晚餐！',
        asset_url: null,
        created_at: new Date(Date.now() - 45 * 60_000).toISOString(),
      },
    ],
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
        title: '晚上一起散步 20 分鐘',
        is_done: false,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: 1,
      },
    ],
    partnerTasks: [
      {
        id: 'demo-ptask-1',
        user_id: 'demo-partner',
        entry_date: today,
        title: '整理今天的待辦簡報',
        is_done: true,
        is_pinned_widget: true,
        visibility: 'pair',
        sort_order: 0,
      },
    ],
    entry: {
      id: 'demo-entry-me',
      user_id: 'demo-me',
      entry_date: today,
      mood: 'warm',
      reflection: '今天陽光剛剛好，感覺是很舒服的一天。',
      reflection_visibility: 'pair',
    },
    partnerEntry: {
      id: 'demo-entry-partner',
      user_id: 'demo-partner',
      entry_date: today,
      mood: 'calm',
      reflection: '泡了一杯熱可可，慢慢把手邊的事情收尾中。',
      reflection_visibility: 'pair',
    },
    characterSheetSignedUrl: null,
    partnerCharacterSheetSignedUrl: null,
  };
}

export function loadDemoState(): DuoWorkspaceState {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return createDefaultDemoState();
    const parsed = JSON.parse(raw) as DuoWorkspaceState;
    if (!parsed?.profile?.id) return createDefaultDemoState();
    return parsed;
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

  const profile = profileData as UserProfile;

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

  // 4. Load today's illustration (room-shared or solo)
  let illusQuery = supabase
    .from('daily_illustrations')
    .select('*')
    .eq('entry_date', today);

  illusQuery = room
    ? illusQuery.eq('room_id', room.id)
    : illusQuery.is('room_id', null).eq('owner_id', userId);

  const { data: illusRow } = await illusQuery.maybeSingle();
  let illustration: DailyIllustration | null = null;
  if (illusRow) {
    const typed = illusRow as DailyIllustration;
    const displayPath = typed.processed_png_url ?? typed.raw_image_url;
    const signedUrl = await createSignedUrlSafe('illustrations', displayPath);
    illustration = { ...typed, signed_image_url: signedUrl };
  }

  // 5. Load today's interactions for room
  let interactions: InteractionItem[] = [];
  if (room) {
    const { data: intRows } = await supabase
      .from('interactions')
      .select('*')
      .eq('room_id', room.id)
      .eq('entry_date', today)
      .order('created_at', { ascending: false })
      .limit(40);

    interactions = await Promise.all(
      ((intRows ?? []) as InteractionItem[]).map(async (item) => {
        if (item.kind === 'cheer_doodle' && item.asset_url) {
          const signed = await createSignedUrlSafe('doodles', item.asset_url);
          return { ...item, signed_asset_url: signed };
        }
        return item;
      }),
    );
  }

  // 6. Load today's tasks (mine + partner's shared tasks via RLS)
  const { data: taskRows } = await supabase
    .from('daily_tasks')
    .select('*')
    .eq('entry_date', today)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  const allTasks = (taskRows ?? []) as DailyTask[];
  const tasks = allTasks.filter((t) => t.user_id === userId);
  const partnerTasks = allTasks.filter((t) => t.user_id !== userId);

  // 7. Load today's mood & reflection entries
  const { data: entryRows } = await supabase
    .from('daily_entries')
    .select('*')
    .eq('entry_date', today);

  const allEntries = (entryRows ?? []) as DailyEntry[];
  const entry = allEntries.find((e) => e.user_id === userId) ?? null;
  const partnerEntry = allEntries.find((e) => e.user_id !== userId) ?? null;

  // 8. Signed URLs for character sheets
  const [characterSheetSignedUrl, partnerCharacterSheetSignedUrl] = await Promise.all([
    createSignedUrlSafe('avatars', profile.character_sheet_url ?? profile.raw_cutout_url),
    createSignedUrlSafe('avatars', partner?.character_sheet_url ?? partner?.raw_cutout_url),
  ]);

  return {
    profile,
    partner,
    room,
    illustration,
    interactions,
    tasks,
    partnerTasks,
    entry,
    partnerEntry,
    characterSheetSignedUrl,
    partnerCharacterSheetSignedUrl,
  };
}

export async function updateProfileFields(
  userId: string,
  fields: Partial<{
    display_name: string;
    birthday: string | null;
    quote_style: QuoteStyle;
    custom_bg_hex: string | null;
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
  action: 'update_status' | 'poke' | 'cheer_text' | 'cheer_doodle' | 'approve_illustration';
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
  const { error } = await supabase.functions.invoke('record-action', { body: payload });
  if (error) throw new Error(error.message);
}

export async function invokePairRoom(
  action: 'create' | 'join',
  inviteCode?: string,
): Promise<RoomInfo> {
  if (!supabase) throw new Error('請先設定 Supabase 環境變數');
  const { data, error } = await supabase.functions.invoke('pair-join', {
    body: {
      action,
      invite_code: inviteCode,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei',
    },
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data.room as RoomInfo;
}

export async function updateRoomAnniversary(roomId: string, anniversaryDate: string | null): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('rooms')
    .update({ anniversary_date: anniversaryDate })
    .eq('id', roomId);
  if (error) throw new Error(error.message);
}

export async function invokeGenerateDailyScene(params: {
  entry_date: string;
  quote_text: string;
  holiday_tag?: string | null;
  room_id?: string | null;
  is_reroll?: boolean;
}): Promise<{
  id: string;
  raw_image_path: string;
  signed_url: string | null;
  prompt_script: string;
  reroll_count: number;
  rerolls_remaining: number;
  model_used: string;
}> {
  if (!supabase) throw new Error('請先登入並設定 Supabase 與 GEMINI_API_KEY');
  const { data, error } = await supabase.functions.invoke('generate-daily-scene', {
    body: params,
  });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data;
}

export async function uploadApprovedIllustration(params: {
  userId: string;
  roomId: string | null;
  entryDate: string;
  blob: Blob;
  illustrationId?: string;
  quoteText: string;
  holidayTag?: string | null;
}): Promise<string> {
  if (!supabase) throw new Error('Supabase 未設定');
  const scopeDir = params.roomId ? `rooms/${params.roomId}` : `solo/${params.userId}`;
  const path = `${scopeDir}/${params.entryDate}_processed_${Date.now()}.png`;

  const { error: upErr } = await supabase.storage
    .from('illustrations')
    .upload(path, params.blob, { contentType: 'image/png', upsert: true });
  if (upErr) throw new Error(upErr.message);

  if (params.illustrationId) {
    await invokeRecordAction({
      action: 'approve_illustration',
      room_id: params.roomId,
      entry_date: params.entryDate,
      illustration_id: params.illustrationId,
      processed_png_url: path,
    });
  } else {
    // Allow users to approve locally uploaded hand-drawn artwork directly as today's illustration
    let existingQuery = supabase
      .from('daily_illustrations')
      .select('id')
      .eq('entry_date', params.entryDate);
    existingQuery = params.roomId
      ? existingQuery.eq('room_id', params.roomId)
      : existingQuery.is('room_id', null).eq('owner_id', params.userId);
    const { data: existing } = await existingQuery.maybeSingle();

    if (existing?.id) {
      await supabase
        .from('daily_illustrations')
        .update({
          processed_png_url: path,
          quote_text_snapshot: params.quoteText,
          holiday_tag: params.holidayTag ?? null,
          status: 'approved',
        })
        .eq('id', existing.id);
    } else {
      await supabase.from('daily_illustrations').insert({
        room_id: params.roomId,
        owner_id: params.userId,
        entry_date: params.entryDate,
        quote_text_snapshot: params.quoteText,
        holiday_tag: params.holidayTag ?? null,
        processed_png_url: path,
        status: 'approved',
        model_used: 'custom-upload',
      });
    }
  }

  return path;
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
  visibility: VisibilityMode;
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
        reflection_visibility: params.visibility,
      },
      { onConflict: 'user_id,entry_date' },
    )
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DailyEntry;
}

export async function createDailyTask(params: {
  userId: string;
  entryDate: string;
  title: string;
  visibility: VisibilityMode;
  sortOrder: number;
}): Promise<DailyTask> {
  if (!supabase) throw new Error('Supabase 未設定');
  const { data, error } = await supabase
    .from('daily_tasks')
    .insert({
      user_id: params.userId,
      entry_date: params.entryDate,
      title: params.title.trim(),
      is_done: false,
      is_pinned_widget: true,
      visibility: params.visibility,
      sort_order: params.sortOrder,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as DailyTask;
}

export async function toggleDailyTaskDone(taskId: string, isDone: boolean): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('daily_tasks')
    .update({ is_done: isDone })
    .eq('id', taskId);
  if (error) throw new Error(error.message);
}

export async function deleteDailyTask(taskId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from('daily_tasks').delete().eq('id', taskId);
  if (error) throw new Error(error.message);
}
