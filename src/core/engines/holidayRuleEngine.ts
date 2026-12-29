import {
  DEFAULT_PAPER_THEME,
  type CalendarRule,
  type QuoteEntry,
  type QuoteStyle,
  type ThemeRuleEntry,
  type ThemeTokens,
} from '../models';
import { autoInkForBackground } from './contrastHelper';
import { activeMilestone } from './linkedDaysCalculator';
import { solarToLunar, type LunarDate } from './lunarCalendar';

export interface ResolveThemeInput {
  date: Date;
  catalog: readonly ThemeRuleEntry[];
  userForceOverride?: ThemeTokens | null;
  pairAnniversary?: Date | null;
  myBirthday?: Date | null;
  partnerBirthday?: Date | null;
  linkedDays?: number;
  userCustomBgHex?: string | null;
}

function sameMonthDay(a: Date, b?: Date | null): boolean {
  if (!b) return false;
  return a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function matchesCalendarRule(
  rule: CalendarRule | null | undefined,
  solar: Date,
  lunar: LunarDate | null,
): boolean {
  if (!rule) return false;
  const spanDays = rule.spanDays ?? 1;

  if (rule.type === 'gregorian') {
    for (let offset = 0; offset < spanDays; offset += 1) {
      const d = new Date(solar.getFullYear(), rule.month - 1, rule.day + offset);
      if (d.getMonth() === solar.getMonth() && d.getDate() === solar.getDate()) {
        return true;
      }
    }
    return false;
  }

  if (rule.type === 'lunar' && lunar && !lunar.isLeapMonth) {
    return (
      lunar.month === rule.month &&
      lunar.day >= rule.day &&
      lunar.day < rule.day + spanDays
    );
  }

  return false;
}

/**
 * Resolves active calendar theme by priority:
 * 1. userForceOverride
 * 2. pairAnniversary / myBirthday / partnerBirthday
 * 3. public holiday (Gregorian / Lunar)
 * 4. linkedDays milestone (7 / 30 / 100 / 365)
 * 5. userCustomBgHex (with automatic WCAG ink contrast)
 * 6. default_paper
 */
export function resolveTheme(input: ResolveThemeInput): ThemeTokens {
  const {
    date,
    catalog,
    userForceOverride,
    pairAnniversary,
    myBirthday,
    partnerBirthday,
    linkedDays = 0,
    userCustomBgHex,
  } = input;

  if (userForceOverride) return userForceOverride;

  if (sameMonthDay(date, pairAnniversary)) {
    return {
      id: 'pair_anniversary',
      name: '專屬紀念日',
      bgHex: '#FFF2F4',
      bgGradientEndHex: '#FBE0E6',
      inkHex: '#3A1F28',
      mutedInkHex: '#825B67',
      accentHex: '#D95D7E',
      frameStyle: 'anniversary_ribbon',
      holidayTag: 'anniversary',
    };
  }

  if (sameMonthDay(date, myBirthday) || sameMonthDay(date, partnerBirthday)) {
    return {
      id: 'special_birthday',
      name: '生日快樂',
      bgHex: '#FFF8EB',
      bgGradientEndHex: '#FCE6C2',
      inkHex: '#2E2318',
      mutedInkHex: '#7D6A54',
      accentHex: '#E07A5F',
      frameStyle: 'confetti',
      holidayTag: 'birthday',
    };
  }

  const lunar = solarToLunar(date);
  const holidayMatches = catalog
    .filter((entry) => matchesCalendarRule(entry.calendar_rule, date, lunar))
    .sort((a, b) => b.priority - a.priority);

  if (holidayMatches.length > 0) {
    const top = holidayMatches[0];
    return {
      id: top.id,
      name: top.name,
      ...top.tokens,
    };
  }

  const milestone = activeMilestone(linkedDays);
  if (milestone !== null) {
    const match = catalog.find((e) => e.milestone_day === milestone);
    if (match) {
      return {
        id: match.id,
        name: match.name,
        ...match.tokens,
      };
    }
  }

  if (userCustomBgHex && userCustomBgHex.trim().length > 0) {
    const ink = autoInkForBackground(userCustomBgHex);
    return {
      id: 'user_custom',
      name: '自訂背景',
      bgHex: userCustomBgHex,
      bgGradientEndHex: userCustomBgHex,
      inkHex: ink.inkHex,
      mutedInkHex: ink.mutedInkHex,
      accentHex: ink.isDarkBg ? '#F2C96B' : '#E88D67',
      frameStyle: 'none',
      holidayTag: null,
    };
  }

  return DEFAULT_PAPER_THEME;
}

/**
 * Deterministic daily quote picker supporting seasonal holiday match + style preference.
 */
export function selectDailyQuote(options: {
  dateIso: string;
  quotes: readonly QuoteEntry[];
  style: QuoteStyle;
  holidayTag?: string | null;
  offset?: number;
}): QuoteEntry {
  const { dateIso, quotes, style, holidayTag, offset = 0 } = options;

  if (holidayTag && offset === 0) {
    const seasonal = quotes.find((q) => q.holiday_tag === holidayTag);
    if (seasonal) return seasonal;
  }

  const filtered = quotes.filter((q) => {
    if (q.category === 'seasonal') return false;
    if (style === 'mixed') return true;
    return q.category === style;
  });

  const pool = filtered.length > 0 ? filtered : quotes;
  let hash = 0;
  for (let i = 0; i < dateIso.length; i += 1) {
    hash = (hash * 31 + dateIso.charCodeAt(i)) >>> 0;
  }
  const index = (hash + Math.abs(offset)) % pool.length;
  return pool[index];
}
