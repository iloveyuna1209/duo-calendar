import {
  DEFAULT_PAPER_THEME,
  parseIsoDateLocal,
  type AnniversaryItem,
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

/**
 * Returns the Gregorian day of December (21 or 22) for Winter Solstice (冬至, UTC+8).
 * Accurate across 2000-2099 using the 21st-century Shouxing solar-term formula
 * (with the single known 2021-12-21 23:59 CST adjustment).
 */
export function getWinterSolsticeDay(year: number): number {
  if (year === 2021) return 21;
  const y = year - 2000;
  if (y >= 0 && y < 100) {
    return Math.floor(y * 0.2422 + 21.94) - Math.floor(y / 4);
  }
  return 22;
}

function matchesCalendarRule(
  rule: CalendarRule | null | undefined,
  solar: Date,
  lunar: LunarDate | null,
): boolean {
  if (!rule) return false;

  if (rule.type === 'solar_term') {
    if (rule.term === 'winter_solstice') {
      return (
        solar.getMonth() === 11 &&
        solar.getDate() === getWinterSolsticeDay(solar.getFullYear())
      );
    }
    return false;
  }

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

function hashString32(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function isoToEpochDay(dateIso: string): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Deterministic anti-repeat daily quote picker.
 * Uses a seeded Fisher-Yates cycle permutation so every quote in the pool is visited
 * once before any quote can repeat (eliminates Birthday-Paradox short-term collisions).
 */
export function selectDailyQuote(options: {
  dateIso: string;
  quotes: readonly QuoteEntry[];
  holidayTag?: string | null;
  scopeSeed?: string;
  quoteStyle?: QuoteStyle;
}): QuoteEntry {
  const {
    dateIso,
    quotes,
    holidayTag,
    scopeSeed = '',
    quoteStyle = 'motivation_warm',
  } = options;

  if (holidayTag) {
    const seasonalMatches = quotes.filter((q) => q.holiday_tag === holidayTag);
    if (seasonalMatches.length > 0) {
      // Combine year + day-of-year so consecutive years, multi-day holidays (e.g. CNY 1/1-1/5),
      // and multiple anniversaries in the same year all step cleanly through distinct quotes.
      const [y, m, d] = dateIso.split('-').map(Number);
      const yearNum = y || 2026;
      const dayOfYear =
        y && m && d
          ? Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000)
          : 0;
      const order = seasonalMatches.map((_, idx) => idx);
      const rng = mulberry32(hashString32(`seasonal:${scopeSeed}:${holidayTag}`));
      for (let i = order.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      return seasonalMatches[order[Math.abs(yearNum + dayOfYear) % order.length]];
    }
  }

  const preferredCategory: QuoteStyle = quoteStyle === 'pun' ? 'pun' : 'motivation_warm';
  const styledPool = quotes.filter((q) => q.category === preferredCategory);
  const generalPool = quotes.filter((q) => q.category !== 'seasonal');
  const pool =
    styledPool.length > 0 ? styledPool : generalPool.length > 0 ? generalPool : quotes;

  const epochDay = Math.max(0, isoToEpochDay(dateIso));
  const posInCycle = epochDay % pool.length;

  const order = pool.map((_, idx) => idx);
  const rng = mulberry32(hashString32(`ring:${scopeSeed}:${preferredCategory}`));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return pool[order[posInCycle]];
}
