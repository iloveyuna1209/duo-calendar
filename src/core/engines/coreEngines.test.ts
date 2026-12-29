import { describe, expect, it } from 'vitest';
import {
  autoInkForBackground,
  DARK_INK_HEX,
  LIGHT_INK_HEX,
} from './contrastHelper';
import { resolveTheme, selectDailyQuote } from './holidayRuleEngine';
import { activeMilestone, computeLinkedDays, nextMilestone } from './linkedDaysCalculator';
import { formatLunarTraditional, solarToLunar, weekdayTraditional } from './lunarCalendar';
import { removeOuterWhiteBackgroundRgba } from '../renderer/floodFillCutout';
import type { QuoteEntry, ThemeRuleEntry } from '../models';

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

  it('prioritizes anniversary over public holiday and milestone', () => {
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

    const onAnniv = resolveTheme({
      date: new Date(2026, 11, 25),
      catalog,
      pairAnniversary: new Date(2024, 11, 25),
      linkedDays: 100,
    });
    expect(onAnniv.id).toBe('pair_anniversary');

    const onXmasOnly = resolveTheme({
      date: new Date(2026, 11, 25),
      catalog,
      linkedDays: 100,
    });
    expect(onXmasOnly.id).toBe('holiday_christmas');
  });

  it('picks seasonal quote on holidays and respects style otherwise', () => {
    const quotes: QuoteEntry[] = [
      { category: 'motivation_warm', text: '暖心句', holiday_tag: null, weight: 10 },
      { category: 'pun', text: '諧音句', holiday_tag: null, weight: 10 },
      { category: 'seasonal', text: '聖誕快樂！', holiday_tag: 'christmas', weight: 20 },
    ];
    expect(
      selectDailyQuote({
        dateIso: '2026-12-25',
        quotes,
        style: 'motivation_warm',
        holidayTag: 'christmas',
      }).text,
    ).toBe('聖誕快樂！');
    expect(
      selectDailyQuote({
        dateIso: '2026-12-29',
        quotes,
        style: 'pun',
        holidayTag: null,
      }).text,
    ).toBe('諧音句');
  });
});

describe('FloodFillCutout', () => {
  it('removes exterior white background while keeping enclosed white mascot body opaque', () => {
    const w = 60;
    const h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    // Fill solid white
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    // Draw a closed black outline box (18..42) keeping center (21..39) pure white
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

    // Exterior corner must be transparent
    expect(out.data[3]).toBe(0);
    // Center of enclosed white mascot body MUST remain fully opaque white!
    const cx = Math.floor(out.width / 2);
    const cy = Math.floor(out.height / 2);
    const centerIdx = (cy * out.width + cx) * 4;
    expect(out.data[centerIdx + 3]).toBe(255);
    expect(out.data[centerIdx]).toBe(255);
  });
});
