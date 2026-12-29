/// Self-contained Traditional Chinese Lunar Calendar converter (2020–2040)
/// for offline Widget & HolidayRuleEngine use (zero external dependency).
class LunarDate {
  const LunarDate({
    required this.year,
    required this.month,
    required this.day,
    required this.isLeapMonth,
  });

  final int year;
  final int month; // 1..12
  final int day; // 1..30
  final bool isLeapMonth;

  static const _monthNames = [
    '', '正月', '二月', '三月', '四月', '五月', '六月',
    '七月', '八月', '九月', '十月', '十一月', '十二月',
  ];

  static const _dayTens = ['初', '十', '廿', '三'];
  static const _dayOnes = ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  /// Formats like "十二月十八" or "正月十五" (matching reference calendar card).
  String formatTraditional() {
    final prefix = isLeapMonth ? '閏' : '';
    final mStr = '$prefix${_monthNames[month]}';
    final String dStr;
    if (day == 10) {
      dStr = '初十';
    } else if (day == 20) {
      dStr = '二十';
    } else if (day == 30) {
      dStr = '三十';
    } else {
      dStr = '${_dayTens[day ~/ 10]}${_dayOnes[day % 10]}';
    }
    return '$mStr$dStr';
  }
}

class LunarCalendar {
  // Bitmask table for lunar years 2020..2040:
  // bits 0..3: leap month (0 if none)
  // bits 4..15: month 1..12 length (1 = 30 days, 0 = 29 days), bit 15 = month 1
  // bit 16: leap month length (1 = 30 days, 0 = 29 days)
  static const int _baseYear = 2020;
  // Base anchor: 2020-01-25 is Lunar 2020-01-01
  static final DateTime _baseDateUtc = DateTime.utc(2020, 1, 25);

  static const List<int> _lunarInfo = [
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

  static int _leapMonth(int year) => _lunarInfo[year - _baseYear] & 0xf;

  static int _leapDays(int year) {
    if (_leapMonth(year) == 0) return 0;
    return (_lunarInfo[year - _baseYear] & 0x10000) != 0 ? 30 : 29;
  }

  static int _monthDays(int year, int month) {
    return (_lunarInfo[year - _baseYear] & (0x10000 >> month)) != 0 ? 30 : 29;
  }

  static int _yearDays(int year) {
    var sum = 348;
    final info = _lunarInfo[year - _baseYear];
    for (var mask = 0x8000; mask > 0x8; mask >>= 1) {
      if ((info & mask) != 0) sum += 1;
    }
    return sum + _leapDays(year);
  }

  static LunarDate? fromSolar(DateTime solar) {
    final target = DateTime.utc(solar.year, solar.month, solar.day);
    var offset = target.difference(_baseDateUtc).inDays;
    if (offset < 0) return null;

    var year = _baseYear;
    while (year < _baseYear + _lunarInfo.length) {
      final daysInYear = _yearDays(year);
      if (offset < daysInYear) break;
      offset -= daysInYear;
      year++;
    }
    if (year >= _baseYear + _lunarInfo.length) return null;

    final leap = _leapMonth(year);
    var isLeap = false;
    var leapHandled = false;
    var month = 1;
    while (month <= 12) {
      final int daysInMonth;
      if (leap > 0 && month == leap + 1 && !leapHandled) {
        month--;
        isLeap = true;
        leapHandled = true;
        daysInMonth = _leapDays(year);
      } else {
        daysInMonth = _monthDays(year, month);
      }

      if (offset < daysInMonth) {
        return LunarDate(
          year: year,
          month: month,
          day: offset + 1,
          isLeapMonth: isLeap,
        );
      }

      offset -= daysInMonth;
      if (isLeap) {
        isLeap = false;
      }
      month++;
    }
    return null;
  }

  static String weekdayTraditional(DateTime date) {
    const names = ['', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
    return names[date.weekday];
  }
}
