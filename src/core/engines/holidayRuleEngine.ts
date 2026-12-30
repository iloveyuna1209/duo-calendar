import {
  DEFAULT_PAPER_THEME,
  parseIsoDateLocal,
  type AnniversaryItem,
  type CalendarRule,
  type QuoteEntry,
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
  anniversaries?: readonly AnniversaryItem[];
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

export function findMatchingAnniversaries(
  date: Date,
  anniversaries?: readonly AnniversaryItem[],
): AnniversaryItem[] {
  if (!anniversaries || anniversaries.length === 0) return [];
  return anniversaries.filter((item) =>
    sameMonthDay(date, parseIsoDateLocal(item.anniversary_date)),
  );
}

/**
 * Resolves active calendar theme by priority:
 * 1. userForceOverride
 * 2. custom anniversaries (supports multiple) / legacy pairAnniversary
 * 3. myBirthday / partnerBirthday
 * 4. public holiday (Gregorian / Lunar)
 * 5. linkedDays milestone (7 / 30 / 100 / 365)
 * 6. userCustomBgHex (with automatic WCAG ink contrast)
 * 7. default_paper
 */
export function resolveTheme(input: ResolveThemeInput): ThemeTokens {
  const {
    date,
    catalog,
    userForceOverride,
    anniversaries,
    pairAnniversary,
    myBirthday,
    partnerBirthday,
    linkedDays = 0,
    userCustomBgHex,
  } = input;

  if (userForceOverride) return userForceOverride;

  const matchedAnnivs = findMatchingAnniversaries(date, anniversaries);
  if (matchedAnnivs.length > 0) {
    const primary = matchedAnnivs[0];
    const parsed = parseIsoDateLocal(primary.anniversary_date);
    const years = parsed ? date.getFullYear() - parsed.getFullYear() : 0;
    const label =
      matchedAnnivs.length > 1
        ? `${primary.title} 等 ${matchedAnnivs.length} 個紀念日`
        : years > 0
          ? `${primary.title} · ${years}週年`
          : primary.title;
    return {
      id: 'pair_anniversary',
      name: label,
      bgHex: '#FFF2F4',
      bgGradientEndHex: '#FBE0E6',
      inkHex: '#3A1F28',
      mutedInkHex: '#825B67',
      accentHex: '#D95D7E',
      frameStyle: 'anniversary_ribbon',
      holidayTag: 'anniversary',
    };
  }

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
 * Deterministic daily quote picker (no user style filter, no manual shuffle).
 * Uses dateIso (+ optional scopeSeed such as roomId) so both partners and the
 * nightly pre-generation cron pick the exact same quote for a given day.
 */
export function selectDailyQuote(options: {
  dateIso: string;
  quotes: readonly QuoteEntry[];
  holidayTag?: string | null;
  scopeSeed?: string;
}): QuoteEntry {
  const { dateIso, quotes, holidayTag, scopeSeed = '' } = options;

  if (holidayTag) {
    const seasonalMatches = quotes.filter((q) => q.holiday_tag === holidayTag);
    if (seasonalMatches.length > 0) {
      const seedStr = `${dateIso}:${scopeSeed}:${holidayTag}`;
      let h = 0;
      for (let i = 0; i < seedStr.length; i += 1) {
        h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
      }
      return seasonalMatches[h % seasonalMatches.length];
    }
  }

  const generalPool = quotes.filter((q) => q.category !== 'seasonal');
  const pool = generalPool.length > 0 ? generalPool : quotes;

  const seedStr = scopeSeed ? `${dateIso}:${scopeSeed}` : dateIso;
  let hash = 0;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return pool[hash % pool.length];
}
