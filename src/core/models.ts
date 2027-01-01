export type UserStatusCode = 'free' | 'busy' | 'event' | 'studying' | 'resting' | 'custom';

export interface UserStatusMeta {
  code: UserStatusCode;
  defaultLabel: string;
}

export const USER_STATUSES: readonly UserStatusMeta[] = [
  { code: 'free', defaultLabel: '有空' },
  { code: 'busy', defaultLabel: '忙碌中' },
  { code: 'event', defaultLabel: '活動中' },
  { code: 'studying', defaultLabel: '專注中' },
  { code: 'resting', defaultLabel: '休息中' },
  { code: 'custom', defaultLabel: '自訂' },
] as const;

export function getStatusMeta(code?: string | null): UserStatusMeta {
  return USER_STATUSES.find((s) => s.code === code) ?? USER_STATUSES[0];
}

export function resolveEffectiveStatus(
  profile: Pick<UserProfile, 'current_status' | 'status_label' | 'status_expires_at'>,
  nowMs: number = Date.now(),
): { code: UserStatusCode; label: string; isExpired: boolean } {
  const isExpired = Boolean(
    profile.status_expires_at && Date.parse(profile.status_expires_at) <= nowMs,
  );
  if (isExpired) {
    return { code: 'free', label: USER_STATUSES[0].defaultLabel, isExpired: true };
  }
  const meta = getStatusMeta(profile.current_status);
  return {
    code: meta.code,
    label: profile.status_label || meta.defaultLabel,
    isExpired: false,
  };
}

export type MoodCode =
  | 'warm'
  | 'happy'
  | 'blissful'
  | 'calm'
  | 'excited'
  | 'tired'
  | 'stressed'
  | 'down'
  | 'angry';

export const MOOD_OPTIONS: ReadonlyArray<{ code: MoodCode; label: string }> = [
  { code: 'warm', label: '暖暖的' },
  { code: 'happy', label: '開心' },
  { code: 'blissful', label: '幸福' },
  { code: 'calm', label: '平靜' },
  { code: 'excited', label: '期待' },
  { code: 'tired', label: '有點累' },
  { code: 'stressed', label: '壓力' },
  { code: 'down', label: '沮喪' },
  { code: 'angry', label: '憤怒' },
];

export type ViewMode = 'dual' | 'me' | 'partner';
export type VisibilityMode = 'pair' | 'private';
export type IllustrationVariant = 'dual' | 'solo';
export type QuoteStyle = 'motivation_warm' | 'pun';

export type ReactionTargetType = 'interaction' | 'task' | 'entry';
export type ReactionCode =
  | 'heart'
  | 'hug'
  | 'clap'
  | 'sparkle'
  | 'happy'
  | 'laugh'
  | 'fire'
  | 'cry'
  | 'sad'
  | 'thumbs_up';

export interface ItemReaction {
  id: string;
  room_id: string;
  entry_date: string;
  target_type: ReactionTargetType;
  target_id: string;
  user_id: string;
  reaction_code: ReactionCode;
  created_at: string;
}

export type MemoirCoverThemeId =
  | 'terracotta'
  | 'forest'
  | 'navy'
  | 'oatmeal'
  | 'blush'
  | 'charcoal';

export type MemoirCoverFrameId = 'stitched' | 'double' | 'corners' | 'minimal';

export type MemoirCoverIconId =
  | 'calendar_heart'
  | 'sparkle_moon'
  | 'botanical_leaf'
  | 'coffee_cup'
  | 'paw_print'
  | 'book_ribbon'
  | 'sun_flower'
  | 'star_constellation';

export interface MemoirCoverDesign {
  themeId: MemoirCoverThemeId;
  customColorHex?: string | null;
  frameStyle: MemoirCoverFrameId;
  iconType: 'svg' | 'photo';
  iconId: MemoirCoverIconId;
  photoPath?: string | null;
  subtitle?: string | null;
}

export const DEFAULT_MEMOIR_COVER_DESIGN: MemoirCoverDesign = {
  themeId: 'terracotta',
  customColorHex: null,
  frameStyle: 'stitched',
  iconType: 'svg',
  iconId: 'calendar_heart',
  photoPath: null,
  subtitle: null,
};

export const MEMOIR_COVER_THEMES: ReadonlyArray<{
  id: MemoirCoverThemeId;
  label: string;
  baseHex: string;
  spineHex: string;
  gradientCss: string;
  inkHex: string;
  accentHex: string;
  isLight: boolean;
}> = [
  {
    id: 'terracotta',
    label: '陶土磚紅',
    baseHex: '#6D4435',
    spineHex: '#4B2F23',
    gradientCss: 'linear-gradient(145deg, #865745 0%, #6d4435 55%, #5b372a 100%)',
    inkHex: '#F8EBDA',
    accentHex: '#F5D8B2',
    isLight: false,
  },
  {
    id: 'forest',
    label: '森林松綠',
    baseHex: '#355143',
    spineHex: '#23382D',
    gradientCss: 'linear-gradient(145deg, #456957 0%, #355143 55%, #273D32 100%)',
    inkHex: '#F2F5EE',
    accentHex: '#E5D5B0',
    isLight: false,
  },
  {
    id: 'navy',
    label: '午夜星藍',
    baseHex: '#2C3956',
    spineHex: '#1B2438',
    gradientCss: 'linear-gradient(145deg, #3B4C70 0%, #2C3956 55%, #202A40 100%)',
    inkHex: '#F3F5FA',
    accentHex: '#F2D28B',
    isLight: false,
  },
  {
    id: 'oatmeal',
    label: '燕麥亞麻',
    baseHex: '#E7DEC8',
    spineHex: '#C7B79A',
    gradientCss: 'linear-gradient(145deg, #EFE7D5 0%, #E5DBC4 55%, #D9CCB1 100%)',
    inkHex: '#3B2F24',
    accentHex: '#8C583A',
    isLight: true,
  },
  {
    id: 'blush',
    label: '乾燥玫瑰',
    baseHex: '#A66876',
    spineHex: '#7D4A56',
    gradientCss: 'linear-gradient(145deg, #B97B89 0%, #A66876 55%, #8D5360 100%)',
    inkHex: '#FDF4F6',
    accentHex: '#F9DFC8',
    isLight: false,
  },
  {
    id: 'charcoal',
    label: '炭黑燙金',
    baseHex: '#2A2927',
    spineHex: '#171615',
    gradientCss: 'linear-gradient(145deg, #3A3835 0%, #2A2927 55%, #1E1D1B 100%)',
    inkHex: '#F4EDE1',
    accentHex: '#DFBE7E',
    isLight: false,
  },
];

export interface ThemeTokens {
  id: string;
  name: string;
  bgHex: string;
  bgGradientEndHex: string;
  inkHex: string;
  mutedInkHex: string;
  accentHex: string;
  frameStyle: string;
  holidayTag?: string | null;
}

export const DEFAULT_PAPER_THEME: ThemeTokens = {
  id: 'default_paper',
  name: '極簡手繪白紙',
  bgHex: '#FDFCF9',
  bgGradientEndHex: '#F8F6F0',
  inkHex: '#1F1F1F',
  mutedInkHex: '#6E6A63',
  accentHex: '#E88D67',
  frameStyle: 'none',
  holidayTag: null,
};

export type CalendarRule =
  | {
      type: 'gregorian' | 'lunar';
      month: number;
      day: number;
      spanDays?: number;
    }
  | {
      type: 'solar_term';
      term: 'winter_solstice';
    };

export interface ThemeRuleEntry {
  id: string;
  name: string;
  calendar_rule: CalendarRule | null;
  milestone_day: number | null;
  priority: number;
  tokens: Omit<ThemeTokens, 'id' | 'name'>;
}

export interface QuoteEntry {
  id?: string;
  category: 'motivation_warm' | 'pun' | 'seasonal';
  text: string;
  holiday_tag: string | null;
  weight: number;
}

export interface UserProfile {
  id: string;
  display_name: string;
  timezone: string;
  birthday: string | null;
  raw_cutout_url: string | null;
  character_sheet_url: string | null;
  character_prompt_desc: string | null;
  current_status: UserStatusCode;
  status_label: string | null;
  status_expires_at: string | null;
  widget_theme_id: string;
  custom_bg_hex: string | null;
  app_bg_hex: string | null;
  memoir_cover_title: string | null;
  memoir_cover_design?: MemoirCoverDesign | null;
  daily_reminder_enabled?: boolean;
  daily_reminder_time?: string | null;
  quote_style?: QuoteStyle;
  widget_sync_code?: string | null;
  onboarding_completed: boolean;
  latest_quote_text: string | null;
  show_lunar: boolean;
  widget_view_mode: ViewMode;
}

export interface RoomInfo {
  id: string;
  invite_code: string;
  max_members: number;
  anchor_timezone: string;
  linked_since_date: string | null;
  anniversary_date: string | null;
  status: 'waiting' | 'active' | 'archived';
}

export interface AnniversaryItem {
  id: string;
  room_id: string | null;
  owner_id: string;
  title: string;
  anniversary_date: string; // YYYY-MM-DD
  created_at?: string;
}

export interface DailyTask {
  id: string;
  user_id: string;
  entry_date: string;
  title: string;
  is_done: boolean;
  is_pinned_widget: boolean;
  visibility: VisibilityMode;
  sort_order: number;
  created_at?: string;
}

export interface DailyEntry {
  id?: string;
  user_id: string;
  entry_date: string;
  mood: MoodCode | null;
  reflection: string | null;
  reflection_visibility: VisibilityMode;
}

export interface InteractionItem {
  id: string;
  room_id: string;
  sender_id: string;
  receiver_id: string | null;
  entry_date: string;
  kind: 'cheer_text' | 'cheer_doodle' | 'poke';
  content: string | null;
  asset_url: string | null;
  signed_asset_url?: string | null;
  created_at: string;
}

export interface DailyIllustration {
  id: string;
  room_id: string | null;
  owner_id: string;
  entry_date: string;
  illustration_variant?: IllustrationVariant;
  quote_text_snapshot: string;
  holiday_tag: string | null;
  prompt_script: string | null;
  raw_image_url: string | null;
  processed_png_url: string | null;
  signed_image_url?: string | null;
  status: 'draft' | 'approved';
  reroll_count: number;
  model_used: string;
}

export interface DayMemoirRecord {
  dateIso: string;
  myIllustration: DailyIllustration | null;
  partnerIllustration: DailyIllustration | null;
  myWins: DailyTask[];
  partnerWins: DailyTask[];
  myEntry: DailyEntry | null;
  partnerEntry: DailyEntry | null;
  interactions: InteractionItem[];
}

export const PRESET_BG_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#FDFCF9', label: '手繪白紙' },
  { hex: '#FFF5E8', label: '暖奶油' },
  { hex: '#F2F7F1', label: '鼠尾草綠' },
  { hex: '#FFF1F4', label: '淡櫻粉' },
  { hex: '#EEF3FA', label: '晴空藍' },
  { hex: '#232B42', label: '月夜深藍' },
];

export const PRESET_APP_BG_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#F6F3EC', label: '暖米紙' },
  { hex: '#F4EDE4', label: '燕麥拿鐵' },
  { hex: '#EEF3EC', label: '晨霧綠' },
  { hex: '#F8EEF1', label: '柔霧粉' },
  { hex: '#ECF1F7', label: '靜謐霧藍' },
  { hex: '#ECEAE4', label: '溫潤石灰' },
  { hex: '#1E222B', label: '深夜墨藍' },
];

export function formatLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(iso?: string | null): Date | null {
  if (!iso) return null;
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}
