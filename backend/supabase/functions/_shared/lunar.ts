const BASE_YEAR = 2020;
const BASE_UTC_MS = Date.UTC(2020, 0, 25);
const MS_PER_DAY = 86_400_000;

const LUNAR_INFO: readonly number[] = [
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60,
  0x0a6e6, 0x0a4f0, 0x05260, 0x0ea65, 0x0d520,
  0x0daa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0,
  0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
  0x0b5a0,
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

export function solarIsoToLunar(dateIso: string): {
  month: number;
  day: number;
  isLeapMonth: boolean;
} | null {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || !m || !d) return null;
  let offset = Math.floor((Date.UTC(y, m - 1, d) - BASE_UTC_MS) / MS_PER_DAY);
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
      return { month, day: offset + 1, isLeapMonth: isLeap };
    }
    offset -= daysInMonth;
    if (isLeap) isLeap = false;
    month += 1;
  }
  return null;
}

export function getWinterSolsticeDay(year: number): number {
  if (year === 2021) return 21; // 2021-12-21 23:59 CST
  const y = year - 2000;
  if (y >= 0 && y < 100) {
    return Math.floor(y * 0.2422 + 21.94) - Math.floor(y / 4);
  }
  return 22;
}

export function isWinterSolsticeIso(dateIso: string): boolean {
  const [y, m, d] = dateIso.split("-").map(Number);
  if (!y || m !== 12 || !d) return false;
  return d === getWinterSolsticeDay(y);
}

const LUNAR_MONTH_NAMES = [
  "",
  "正月",
  "二月",
  "三月",
  "四月",
  "五月",
  "六月",
  "七月",
  "八月",
  "九月",
  "十月",
  "十一月",
  "十二月",
] as const;
const LUNAR_DAY_TENS = ["初", "十", "廿", "三"] as const;
const LUNAR_DAY_ONES = ["十", "一", "二", "三", "四", "五", "六", "七", "八", "九"] as const;

export function formatLunarIsoTraditional(dateIso: string): string | null {
  const lunar = solarIsoToLunar(dateIso);
  if (!lunar) return null;
  const prefix = lunar.isLeapMonth ? "閏" : "";
  const mStr = `${prefix}${LUNAR_MONTH_NAMES[lunar.month]}`;
  let dStr: string;
  if (lunar.day === 10) {
    dStr = "初十";
  } else if (lunar.day === 20) {
    dStr = "二十";
  } else if (lunar.day === 30) {
    dStr = "三十";
  } else {
    dStr = `${LUNAR_DAY_TENS[Math.floor(lunar.day / 10)]}${LUNAR_DAY_ONES[lunar.day % 10]}`;
  }
  return `${mStr}${dStr}`;
}

export function resolveLunarHolidayTag(dateIso: string): string | null {
  const lunar = solarIsoToLunar(dateIso);
  if (!lunar || lunar.isLeapMonth) return null;
  if (lunar.month === 1 && lunar.day >= 1 && lunar.day <= 5) return "lunar_new_year";
  if (lunar.month === 5 && lunar.day === 5) return "dragon_boat";
  if (lunar.month === 8 && lunar.day === 15) return "mid_autumn";
  return null;
}
