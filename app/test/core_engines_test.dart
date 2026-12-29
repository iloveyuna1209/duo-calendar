import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:duo_calendar/core/engines/contrast_helper.dart';
import 'package:duo_calendar/core/engines/holiday_rule_engine.dart';
import 'package:duo_calendar/core/engines/linked_days_calculator.dart';
import 'package:duo_calendar/core/engines/lunar_calendar.dart';
import 'package:duo_calendar/core/models/models.dart';
import 'package:duo_calendar/core/renderer/flood_fill_cutout.dart';

void main() {
  group('LinkedDaysCalculator', () {
    test('counts inclusive days with zero interaction requirement', () {
      final start = DateTime(2026, 1, 1);
      expect(
        LinkedDaysCalculator.computeDays(linkedSince: start, today: DateTime(2026, 1, 1)),
        1,
      );
      expect(
        LinkedDaysCalculator.computeDays(linkedSince: start, today: DateTime(2026, 1, 7)),
        7,
      );
      expect(LinkedDaysCalculator.activeMilestone(7), 7);
      expect(LinkedDaysCalculator.activeMilestone(100), 100);
      expect(LinkedDaysCalculator.activeMilestone(730), 365);
      expect(LinkedDaysCalculator.activeMilestone(12), isNull);
    });
  });

  group('LunarCalendar', () {
    test('converts known Lunar New Year dates accurately', () {
      // 2026-02-17 is Lunar 2026-01-01
      final cny2026 = LunarCalendar.fromSolar(DateTime(2026, 2, 17));
      expect(cny2026, isNotNull);
      expect(cny2026!.month, 1);
      expect(cny2026.day, 1);
      expect(cny2026.formatTraditional(), '正月初一');

      // 2026-09-25 is Lunar 2026-08-15 (Mid-Autumn)
      final midAutumn2026 = LunarCalendar.fromSolar(DateTime(2026, 9, 25));
      expect(midAutumn2026!.month, 8);
      expect(midAutumn2026.day, 15);
      expect(midAutumn2026.formatTraditional(), '八月十五');
    });
  });

  group('ContrastHelper & HolidayRuleEngine', () {
    test('auto-flips ink color for dark vs light custom backgrounds', () {
      final lightResult = ContrastHelper.autoInkForBackground('#FDFCF9');
      expect(lightResult.isDarkBg, isFalse);
      expect(lightResult.inkHex, ContrastHelper.darkInkHex);

      final darkResult = ContrastHelper.autoInkForBackground('#232B42');
      expect(darkResult.isDarkBg, isTrue);
      expect(darkResult.inkHex, ContrastHelper.lightInkHex);
    });

    test('anniversary overrides public holiday and milestone', () {
      final catalog = [
        ThemeRuleEntry(
          id: 'holiday_christmas',
          name: '聖誕節',
          priority: 55,
          calendarRule: const {'type': 'gregorian', 'month': 12, 'day': 25},
          tokens: const ThemeTokens(
            id: 'holiday_christmas',
            name: '聖誕節',
            bgHex: '#F2F6F1',
            bgGradientEndHex: '#E3EDE2',
            inkHex: '#1E3024',
            mutedInkHex: '#566E5E',
            accentHex: '#C44536',
            holidayTag: 'christmas',
          ),
        ),
      ];

      final onAnniv = HolidayRuleEngine.resolveTheme(
        date: DateTime(2026, 12, 25),
        catalog: catalog,
        pairAnniversary: DateTime(2024, 12, 25),
        linkedDays: 100,
      );
      expect(onAnniv.id, 'pair_anniversary');

      final onXmasOnly = HolidayRuleEngine.resolveTheme(
        date: DateTime(2026, 12, 25),
        catalog: catalog,
        linkedDays: 100,
      );
      expect(onXmasOnly.id, 'holiday_christmas');
    });
  });

  group('FloodFillCutout', () {
    test('removes exterior white background while keeping white mascot body opaque', () {
      // Draw a 60x60 white image with a closed black square outline (20..40) filled with white inside
      final src = img.Image(width: 60, height: 60, numChannels: 4);
      img.fill(src, color: img.ColorRgba8(255, 255, 255, 255));
      img.drawRect(
        src,
        x1: 18,
        y1: 18,
        x2: 42,
        y2: 42,
        color: img.ColorRgba8(20, 20, 20, 255),
        thickness: 3,
      );

      final encoded = Uint8List.fromList(img.encodePng(src));
      final outBytes = FloodFillCutout.removeOuterWhiteBackground(
        encoded,
        cropPadding: 4,
      );
      final out = img.decodePng(outBytes)!;

      // Exterior corner must be transparent
      expect(out.getPixel(0, 0).a, 0);
      // Center of the enclosed white mascot body MUST remain fully opaque white!
      final center = out.getPixel(out.width ~/ 2, out.height ~/ 2);
      expect(center.a, 255);
      expect(center.r, 255);
    });
  });
}
