import '../models/models.dart';
import 'contrast_helper.dart';
import 'linked_days_calculator.dart';
import 'lunar_calendar.dart';

class ThemeRuleEntry {
  const ThemeRuleEntry({
    required this.id,
    required this.name,
    required this.priority,
    required this.tokens,
    this.calendarRule,
    this.milestoneDay,
  });

  final String id;
  final String name;
  final int priority;
  final ThemeTokens tokens;
  final Map<String, dynamic>? calendarRule;
  final int? milestoneDay;

  factory ThemeRuleEntry.fromJson(Map<String, dynamic> json) {
    final tokensMap = Map<String, dynamic>.from(json['tokens'] as Map);
    tokensMap['id'] = json['id'];
    tokensMap['name'] = json['name'];
    return ThemeRuleEntry(
      id: json['id'] as String,
      name: json['name'] as String,
      priority: json['priority'] as int? ?? 10,
      tokens: ThemeTokens.fromJson(tokensMap),
      calendarRule: json['calendar_rule'] != null
          ? Map<String, dynamic>.from(json['calendar_rule'] as Map)
          : null,
      milestoneDay: json['milestone_day'] as int?,
    );
  }
}

/// Resolves active widget theme by priority:
/// 1. userForceOverride
/// 2. pairAnniversary / myBirthday / partnerBirthday
/// 3. public holiday (Gregorian / Lunar / Nth weekday)
/// 4. linkedDays milestone (7 / 30 / 100 / 365)
/// 5. userCustomBgHex (with automatic WCAG ink contrast)
/// 6. default_paper
class HolidayRuleEngine {
  static ThemeTokens resolveTheme({
    required DateTime date,
    required List<ThemeRuleEntry> catalog,
    ThemeTokens? userForceOverride,
    DateTime? pairAnniversary,
    DateTime? myBirthday,
    DateTime? partnerBirthday,
    int linkedDays = 0,
    String? userCustomBgHex,
  }) {
    if (userForceOverride != null) return userForceOverride;

    // 2. Pair anniversary & birthdays
    if (_sameMonthDay(date, pairAnniversary)) {
      return const ThemeTokens(
        id: 'pair_anniversary',
        name: '專屬紀念日',
        bgHex: '#FFF2F4',
        bgGradientEndHex: '#FBE0E6',
        inkHex: '#3A1F28',
        mutedInkHex: '#825B67',
        accentHex: '#D95D7E',
        frameStyle: 'anniversary_ribbon',
        holidayTag: 'anniversary',
      );
    }

    if (_sameMonthDay(date, myBirthday) || _sameMonthDay(date, partnerBirthday)) {
      return const ThemeTokens(
        id: 'special_birthday',
        name: '生日快樂',
        bgHex: '#FFF8EB',
        bgGradientEndHex: '#FCE6C2',
        inkHex: '#2E2318',
        mutedInkHex: '#7D6A54',
        accentHex: '#E07A5F',
        frameStyle: 'confetti',
        holidayTag: 'birthday',
      );
    }

    // 3. Holiday rules (highest priority wins)
    final lunar = LunarCalendar.fromSolar(date);
    final holidayMatches = catalog
        .where((entry) => _matchesCalendarRule(entry.calendarRule, date, lunar))
        .toList()
      ..sort((a, b) => b.priority.compareTo(a.priority));

    if (holidayMatches.isNotEmpty) {
      return holidayMatches.first.tokens;
    }

    // 4. Linked days milestone
    final milestone = LinkedDaysCalculator.activeMilestone(linkedDays);
    if (milestone != null) {
      final match = catalog.where((e) => e.milestoneDay == milestone).toList();
      if (match.isNotEmpty) return match.first.tokens;
    }

    // 5. User custom background color with WCAG auto ink
    if (userCustomBgHex != null && userCustomBgHex.isNotEmpty) {
      final ink = ContrastHelper.autoInkForBackground(userCustomBgHex);
      return ThemeTokens(
        id: 'user_custom',
        name: '自訂背景',
        bgHex: userCustomBgHex,
        bgGradientEndHex: userCustomBgHex,
        inkHex: ink.inkHex,
        mutedInkHex: ink.mutedInkHex,
        accentHex: ink.isDarkBg ? '#F2C96B' : '#E88D67',
      );
    }

    // 6. Default minimalist hand-drawn paper
    return ThemeTokens.defaultPaper;
  }

  static bool _sameMonthDay(DateTime a, DateTime? b) {
    if (b == null) return false;
    return a.month == b.month && a.day == b.day;
  }

  static bool _matchesCalendarRule(
    Map<String, dynamic>? rule,
    DateTime solar,
    LunarDate? lunar,
  ) {
    if (rule == null) return false;
    final type = rule['type'] as String?;
    final month = rule['month'] as int?;
    final day = rule['day'] as int?;
    final spanDays = rule['spanDays'] as int? ?? 1;

    if (type == 'gregorian' && month != null && day != null) {
      for (var offset = 0; offset < spanDays; offset++) {
        final d = DateTime(solar.year, month, day + offset);
        if (d.month == solar.month && d.day == solar.day) return true;
      }
      return false;
    }

    if (type == 'lunar' && lunar != null && !lunar.isLeapMonth && month != null && day != null) {
      return lunar.month == month &&
          lunar.day >= day &&
          lunar.day < day + spanDays;
    }

    return false;
  }
}
