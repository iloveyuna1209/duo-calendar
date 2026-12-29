export type UserStatusCode = 'free' | 'busy' | 'event' | 'studying' | 'resting' | 'custom';

export interface UserStatusMeta {
  code: UserStatusCode;
  defaultLabel: string;
  emoji: string;
}

export const USER_STATUSES: readonly UserStatusMeta[] = [
  { code: 'free', defaultLabel: '有空', emoji: '🟢' },
  { code: 'busy', defaultLabel: '忙碌中', emoji: '🔴' },
  { code: 'event', defaultLabel: '活動中', emoji: '🎉' },
  { code: 'studying', defaultLabel: '專注中', emoji: '📖' },
  { code: 'resting', defaultLabel: '休息中', emoji: '🌙' },
  { code: 'custom', defaultLabel: '自訂', emoji: '✨' },
] as const;

export function getStatusMeta(code?: string | null): UserStatusMeta {
  return USER_STATUSES.find((s) => s.code === code) ?? USER_STATUSES[0];
}

export type MoodCode = 'warm' | 'happy' | 'tired' | 'calm' | 'stressed' | 'excited';

export const MOOD_OPTIONS: ReadonlyArray<{ code: MoodCode; label: string; emoji: string }> = [
  { code: 'warm', label: '暖暖的', emoji: '☀️' },
  { code: 'happy', label: '開心', emoji: '😊' },
  { code: 'calm', label: '平靜', emoji: '🍃' },
  { code: 'excited', label: '期待', emoji: '✨' },
  { code: 'tired', label: '有點累', emoji: '🫧' },
  { code: 'stressed', label: '緊繃', emoji: '🌧️' },
];

export type QuoteStyle = 'motivation_warm' | 'pun' | 'mixed';
export type ViewMode = 'dual' | 'me' | 'partner';
export type VisibilityMode = 'pair' | 'private';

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
  quote_style: QuoteStyle;
  raw_cutout_url: string | null;
  character_sheet_url: string | null;
  character_prompt_desc: string | null;
  current_status: UserStatusCode;
  status_label: string | null;
  status_expires_at: string | null;
  widget_theme_id: string;
  custom_bg_hex: string | null;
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

export interface DailyTask {
  id: string;
  user_id: string;
  entry_date: string;
  title: string;
  is_done: boolean;
  is_pinned_widget: boolean;
  visibility: VisibilityMode;
  sort_order: number;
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

export const PRESET_BG_COLORS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#FDFCF9', label: '手繪白紙' },
  { hex: '#FFF5E8', label: '暖奶油' },
  { hex: '#F2F7F1', label: '鼠尾草綠' },
  { hex: '#FFF1F4', label: '淡櫻粉' },
  { hex: '#EEF3FA', label: '晴空藍' },
  { hex: '#232B42', label: '月夜深藍' },
];

export const HOLIDAY_TAG_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: '無（一般日）' },
  { value: 'new_year', label: '元旦新年' },
  { value: 'lunar_new_year', label: '農曆新年' },
  { value: 'valentines', label: '情人節' },
  { value: 'dragon_boat', label: '端午節' },
  { value: 'mid_autumn', label: '中秋節' },
  { value: 'halloween', label: '萬聖節' },
  { value: 'christmas', label: '聖誕節' },
  { value: 'anniversary', label: '專屬紀念日' },
  { value: 'birthday', label: '生日' },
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
