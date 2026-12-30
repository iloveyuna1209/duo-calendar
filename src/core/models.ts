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

export type MoodCode = 'warm' | 'happy' | 'tired' | 'calm' | 'stressed' | 'excited';

export const MOOD_OPTIONS: ReadonlyArray<{ code: MoodCode; label: string }> = [
  { code: 'warm', label: '暖暖的' },
  { code: 'happy', label: '開心' },
  { code: 'calm', label: '平靜' },
  { code: 'excited', label: '期待' },
  { code: 'tired', label: '有點累' },
  { code: 'stressed', label: '緊繃' },
];

export type ViewMode = 'dual' | 'me' | 'partner';
export type VisibilityMode = 'pair' | 'private';
export type IllustrationVariant = 'dual' | 'solo';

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

export interface CalendarRule {
  type: 'gregorian' | 'lunar';
  month: number;
  day: number;
  spanDays?: number;
}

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
