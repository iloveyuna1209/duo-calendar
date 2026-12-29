/**
 * Self-contained Traditional Chinese Lunar Calendar converter (2020–2040)
 * for offline calendar & HolidayRuleEngine use (zero external dependency).
 */
export interface LunarDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..30
  isLeapMonth: boolean;
}

const MONTH_NAMES = [
  '',
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
] as const;

const DAY_TENS = ['初', '十', '廿', '三'] as const;
const DAY_ONES = ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'] as const;

// Bitmask table for lunar years 2020..2040:
// bits 0..3: leap month (0 if none)
// bits 4..15: month 1..12 length (1 = 30 days, 0 = 29 days), bit 15 = month 1
// bit 16: leap month length (1 = 30 days, 0 = 29 days)
const BASE_YEAR = 2020;
const BASE_UTC_MS = Date.UTC(2020, 0, 25); // 2020-01-25 is Lunar 2020-01-01
const MS_PER_DAY = 86_400_000;

const LUNAR_INFO: readonly number[] = [
  0x07954, // 2020 (leap 4)
  0x06aa0, // 2021
  0x0ad50, // 2022
  0x05b52, // 2023 (leap 2)
  0x04b60, // 2024
  0x0a6e6, // 2025 (leap 6)
  0x0a4f0, // 2026
  0x05260, // 2027
  0x0ea65, // 2028 (leap 5)
  0x0d520, // 2029
  0x0daa0, // 2030
  0x076a3, // 2031 (leap 3)
  0x096d0, // 2032
  0x04afb, // 2033 (leap 11)
  0x04ad0, // 2034
  0x0a4d0, // 2035
  0x1d0b6, // 2036 (leap 6)
  0x0d250, // 2037
  0x0d520, // 2038
  0x0dd45, // 2039 (leap 5)
  0x0b5a0, // 2040
];

function leapMonth(year: number): number {
  return LUNAR_INFO[year - BASE_YEAR] & 0xf;
}

function leapDays(year: number): number {
  if (leapMonth(year) === 0) return 0;
  return (LUNAR_INFO[year - BASE_YEAR] & 0x10000) !== 0 ? 30 : 29;
}

function monthDays(year: number, month: number): number {
  return (LUNAR_INFO[year - BASE_YEAR] & (0x10000 >> month)) !== 0 ? 30 : 29;
}

function yearDays(year: number): number {
  let sum = 348;
  const info = LUNAR_INFO[year - BASE_YEAR];
  for (let mask = 0x8000; mask > 0x8; mask >>= 1) {
    if ((info & mask) !== 0) sum += 1;
  }
  return sum + leapDays(year);
}

export function formatLunarTraditional(lunar: LunarDate): string {
  const prefix = lunar.isLeapMonth ? '閏' : '';
  const mStr = `${prefix}${MONTH_NAMES[lunar.month]}`;
  let dStr: string;
  if (lunar.day === 10) {
    dStr = '初十';
  } else if (lunar.day === 20) {
    dStr = '二十';
  } else if (lunar.day === 30) {
    dStr = '三十';
  } else {
    dStr = `${DAY_TENS[Math.floor(lunar.day / 10)]}${DAY_ONES[lunar.day % 10]}`;
  }
  return `${mStr}${dStr}`;
}

export function solarToLunar(solar: Date): LunarDate | null {
  const targetUtcMs = Date.UTC(solar.getFullYear(), solar.getMonth(), solar.getDate());
  let offset = Math.floor((targetUtcMs - BASE_UTC_MS) / MS_PER_DAY);
  if (offset < 0) return null;

  let year = BASE_YEAR;
  while (year < BASE_YEAR + LUNAR_INFO.length) {
    const daysInYear = yearDays(year);
    if (offset < daysInYear) break;
    offset -= daysInYear;
    year += 1;
  }
  if (year >= BASE_YEAR + LUNAR_INFO.length) return null;

  const leap = leapMonth(year);
  let isLeap = false;
  let leapHandled = false;
  let month = 1;

  while (month <= 12) {
    let daysInMonth: number;
    if (leap > 0 && month === leap + 1 && !leapHandled) {
      month -= 1;
      isLeap = true;
      leapHandled = true;
      daysInMonth = leapDays(year);
    } else {
      daysInMonth = monthDays(year, month);
    }

    if (offset < daysInMonth) {
      return {
        year,
        month,
        day: offset + 1,
        isLeapMonth: isLeap,
      };
    }

    offset -= daysInMonth;
    if (isLeap) {
      isLeap = false;
    }
    month += 1;
  }
  return null;
}

export function weekdayTraditional(date: Date): string {
  const names = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const;
  return names[date.getDay()];
}

export function monthAbbrevEn(date: Date): string {
  const months = [
    'JAN.',
    'FEB.',
    'MAR.',
    'APR.',
    'MAY',
    'JUN.',
    'JUL.',
    'AUG.',
    'SEP.',
    'OCT.',
    'NOV.',
    'DEC.',
  ] as const;
  return months[date.getMonth()];
}
