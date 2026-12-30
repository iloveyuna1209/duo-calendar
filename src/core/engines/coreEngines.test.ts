import { describe, expect, it } from 'vitest';
import {
  autoInkForBackground,
  DARK_INK_HEX,
  LIGHT_INK_HEX,
} from './contrastHelper';
import { getWinterSolsticeDay, resolveTheme, selectDailyQuote } from './holidayRuleEngine';
import holidayThemesJson from '../../data/holiday_themes.json';
import quotesPunJson from '../../data/quotes_pun.json';
import quotesWarmJson from '../../data/quotes_warm.json';
import { activeMilestone, computeLinkedDays, nextMilestone } from './linkedDaysCalculator';
import { formatLunarTraditional, solarToLunar, weekdayTraditional } from './lunarCalendar';
import { removeOuterWhiteBackgroundRgba } from '../renderer/floodFillCutout';
import { resolveEffectiveStatus, type AnniversaryItem, type QuoteEntry, type ThemeRuleEntry } from '../models';

describe('LinkedDaysCalculator', () => {
  it('counts inclusive days with zero interaction requirement', () => {
    const start = new Date(2026, 0, 1);
    expect(computeLinkedDays(start, new Date(2026, 0, 1))).toBe(1);
    expect(computeLinkedDays(start, new Date(2026, 0, 7))).toBe(7);
    expect(activeMilestone(7)).toBe(7);
    expect(activeMilestone(100)).toBe(100);
    expect(activeMilestone(730)).toBe(365);
    expect(activeMilestone(12)).toBeNull();
    expect(nextMilestone(12)).toBe(30);
    expect(nextMilestone(400)).toBe(730);
  });
});

describe('LunarCalendar', () => {
  it('converts known Lunar New Year and Mid-Autumn dates accurately', () => {
    const cny2026 = solarToLunar(new Date(2026, 1, 17));
    expect(cny2026).not.toBeNull();
    expect(cny2026?.month).toBe(1);
    expect(cny2026?.day).toBe(1);
    expect(formatLunarTraditional(cny2026!)).toBe('正月初一');

    const midAutumn2026 = solarToLunar(new Date(2026, 8, 25));
    expect(midAutumn2026?.month).toBe(8);
    expect(midAutumn2026?.day).toBe(15);
    expect(formatLunarTraditional(midAutumn2026!)).toBe('八月十五');
    expect(weekdayTraditional(new Date(2026, 11, 29))).toBe('星期二');
  });
});

describe('ContrastHelper & HolidayRuleEngine', () => {
  it('auto-flips ink color for dark vs light custom backgrounds', () => {
    const light = autoInkForBackground('#FDFCF9');
    expect(light.isDarkBg).toBe(false);
    expect(light.inkHex).toBe(DARK_INK_HEX);

    const dark = autoInkForBackground('#232B42');
    expect(dark.isDarkBg).toBe(true);
    expect(dark.inkHex).toBe(LIGHT_INK_HEX);
  });

  it('supports multiple custom anniversaries and prioritizes them over public holidays', () => {
    const catalog: ThemeRuleEntry[] = [
      {
        id: 'holiday_christmas',
        name: '聖誕暖冬松針',
        priority: 55,
        milestone_day: null,
        calendar_rule: { type: 'gregorian', month: 12, day: 25 },
        tokens: {
          bgHex: '#F2F6F1',
          bgGradientEndHex: '#E3EDE2',
          inkHex: '#1E3024',
          mutedInkHex: '#566E5E',
          accentHex: '#C44536',
          frameStyle: 'holly_snow',
          holidayTag: 'christmas',
        },
      },
    ];

    const anniversaries: AnniversaryItem[] = [
      {
        id: 'a1',
        room_id: 'r1',
        owner_id: 'u1',
        title: '交往紀念日',
        anniversary_date: '2024-05-20',
      },
      {
        id: 'a2',
        room_id: 'r1',
        owner_id: 'u1',
        title: '第一次去東京',
        anniversary_date: '2024-12-25',
      },
    ];

    const onAnniv = resolveTheme({
      date: new Date(2026, 11, 25),
      catalog,
      anniversaries,
      linkedDays: 100,
    });
    expect(onAnniv.id).toBe('pair_anniversary');
    expect(onAnniv.name).toBe('第一次去東京 · 2週年');

    const onMay20 = resolveTheme({
      date: new Date(2026, 4, 20),
      catalog,
      anniversaries,
    });
    expect(onMay20.id).toBe('pair_anniversary');
    expect(onMay20.name).toBe('交往紀念日 · 2週年');

    const onXmasOnly = resolveTheme({
      date: new Date(2026, 11, 25),
      catalog,
      linkedDays: 100,
    });
    expect(onXmasOnly.id).toBe('holiday_christmas');
  });

  it('picks deterministic random daily quote from full pool and seasonal quote on holidays', () => {
    const quotes: QuoteEntry[] = [
      { category: 'motivation_warm', text: '暖心句', holiday_tag: null, weight: 10 },
      { category: 'pun', text: '諧音句', holiday_tag: null, weight: 10 },
      { category: 'seasonal', text: '聖誕快樂！', holiday_tag: 'christmas', weight: 20 },
    ];
    expect(
      selectDailyQuote({
        dateIso: '2026-12-25',
        quotes,
        holidayTag: 'christmas',
        scopeSeed: 'room-1',
      }).text,
    ).toBe('聖誕快樂！');

    const pickA = selectDailyQuote({
      dateIso: '2026-12-29',
      quotes,
      holidayTag: null,
      scopeSeed: 'room-1',
    });
    const pickB = selectDailyQuote({
      dateIso: '2026-12-29',
      quotes,
      holidayTag: null,
      scopeSeed: 'room-1',
    });
    expect(pickA.text).toBe(pickB.text);
    expect(['暖心句', '諧音句']).toContain(pickA.text);

    // Anti-repeat cycle check: 10 distinct quotes across 10 consecutive days produce 0 repeats
    const tenQuotes: QuoteEntry[] = Array.from({ length: 10 }, (_, idx) => ({
      category: 'motivation_warm',
      text: `語錄-${idx + 1}`,
      holiday_tag: null,
      weight: 10,
    }));
    const seen = new Set<string>();
    for (let day = 1; day <= 10; day += 1) {
      const iso = `2026-05-${String(day).padStart(2, '0')}`;
      seen.add(selectDailyQuote({ dateIso: iso, quotes: tenQuotes, scopeSeed: 'user-1' }).text);
    }
    expect(seen.size).toBe(10);
  });

  it('resolves Winter Solstice (冬至) accurately and varies seasonal quotes across multi-day holidays', () => {
    expect(getWinterSolsticeDay(2021)).toBe(21);
    expect(getWinterSolsticeDay(2024)).toBe(21);
    expect(getWinterSolsticeDay(2025)).toBe(21);
    expect(getWinterSolsticeDay(2026)).toBe(22);
    expect(getWinterSolsticeDay(2027)).toBe(22);
    expect(getWinterSolsticeDay(2028)).toBe(21);

    const fullCatalog = holidayThemesJson as ThemeRuleEntry[];
    const fullQuotes = quotesWarmJson as QuoteEntry[];

    const onSolstice2026 = resolveTheme({
      date: new Date(2026, 11, 22),
      catalog: fullCatalog,
    });
    expect(onSolstice2026.id).toBe('holiday_winter_solstice');
    expect(onSolstice2026.holidayTag).toBe('winter_solstice');

    const solsticeQuote = selectDailyQuote({
      dateIso: '2026-12-22',
      quotes: fullQuotes,
      holidayTag: onSolstice2026.holidayTag,
      scopeSeed: 'user-1',
    });
    expect(solsticeQuote.holiday_tag).toBe('winter_solstice');

    // Dec 21, 2026 is NOT winter solstice
    const dec21 = resolveTheme({
      date: new Date(2026, 11, 21),
      catalog: fullCatalog,
    });
    expect(dec21.holidayTag).toBeNull();

    // Lunar New Year 2026 (Feb 17 - Feb 21): 5 consecutive days should pick 5 distinct quotes
    const cnyPicked = new Set<string>();
    for (let d = 17; d <= 21; d += 1) {
      const iso = `2026-02-${String(d).padStart(2, '0')}`;
      const q = selectDailyQuote({
        dateIso: iso,
        quotes: fullQuotes,
        holidayTag: 'lunar_new_year',
        scopeSeed: 'user-1',
      });
      expect(q.holiday_tag).toBe('lunar_new_year');
      cnyPicked.add(q.text);
    }
    expect(cnyPicked.size).toBe(5);
  });

  it('supports switching between warm and pun quote styles while sharing seasonal quotes and anti-repeat', () => {
    const combined: QuoteEntry[] = [
      ...(quotesWarmJson as QuoteEntry[]),
      ...(quotesPunJson as QuoteEntry[]),
    ];

    // Regular day respects chosen quoteStyle
    const warmPick = selectDailyQuote({
      dateIso: '2026-07-10',
      quotes: combined,
      holidayTag: null,
      scopeSeed: 'user-1',
      quoteStyle: 'motivation_warm',
    });
    const punPick = selectDailyQuote({
      dateIso: '2026-07-10',
      quotes: combined,
      holidayTag: null,
      scopeSeed: 'user-1',
      quoteStyle: 'pun',
    });
    expect(warmPick.category).toBe('motivation_warm');
    expect(punPick.category).toBe('pun');

    // Holiday day (e.g. Christmas & Winter Solstice) still delivers seasonal quotes even in pun mode
    const punXmas = selectDailyQuote({
      dateIso: '2026-12-25',
      quotes: combined,
      holidayTag: 'christmas',
      scopeSeed: 'user-1',
      quoteStyle: 'pun',
    });
    expect(punXmas.category).toBe('seasonal');
    expect(punXmas.holiday_tag).toBe('christmas');

    // Pun anti-repeat check: 365 consecutive regular days have 0 duplicates (400-quote pool)
    const punYear = new Set<string>();
    const start = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 365; i += 1) {
      const d = new Date(start + i * 86_400_000);
      const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
      const q = selectDailyQuote({
        dateIso: iso,
        quotes: combined,
        holidayTag: null,
        scopeSeed: 'user-pun',
        quoteStyle: 'pun',
      });
      expect(q.category).toBe('pun');
      punYear.add(q.text);
    }
    expect(punYear.size).toBe(365);
  });
});

describe('FloodFillCutout', () => {
  it('removes exterior white background while keeping enclosed white mascot body opaque', () => {
    const w = 60;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    for (let y = 18; y <= 42; y += 1) {
      for (let x = 18; x <= 42; x += 1) {
        const isBorder = x <= 20 || x >= 40 || y <= 20 || y >= 40;
        if (isBorder) {
          const p = (y * w + x) * 4;
          data[p] = 20;
          data[p + 1] = 20;
          data[p + 2] = 20;
          data[p + 3] = 255;
        }
      }
    }

    const out = removeOuterWhiteBackgroundRgba(
      { data, width: w, height: h },
      { cropPadding: 4 },
    );

    expect(out.data[3]).toBe(0);
    const cx = Math.floor(out.width / 2);
    const cy = Math.floor(out.height / 2);
    const centerIdx = (cy * out.width + cx) * 4;
    expect(out.data[centerIdx + 3]).toBe(255);
    expect(out.data[centerIdx]).toBe(255);
  });
});

describe('StatusExpiry', () => {
  it('reverts expired temporary statuses back to free', () => {
    const now = Date.parse('2026-12-30T10:00:00Z');
    const expired = resolveEffectiveStatus(
      {
        current_status: 'custom',
        status_label: '買珍奶中',
        status_expires_at: '2026-12-30T09:59:59Z',
      },
      now,
    );
    expect(expired).toEqual({ code: 'free', label: '有空', isExpired: true });

    const active = resolveEffectiveStatus(
      {
        current_status: 'custom',
        status_label: '買珍奶中',
        status_expires_at: '2026-12-30T11:30:00Z',
      },
      now,
    );
    expect(active).toEqual({ code: 'custom', label: '買珍奶中', isExpired: false });
  });
});
