/// Pure linked-days counter: increments automatically every calendar day
/// while the room is paired, with zero broken-streak penalties.
class LinkedDaysCalculator {
  static const List<int> milestones = [7, 30, 100, 365];

  /// Computes inclusive linked days between [linkedSince] and [today].
  /// Returns 0 if not yet paired or [today] is before [linkedSince].
  static int computeDays({
    required DateTime? linkedSince,
    required DateTime today,
  }) {
    if (linkedSince == null) return 0;
    final start = DateTime.utc(linkedSince.year, linkedSince.month, linkedSince.day);
    final current = DateTime.utc(today.year, today.month, today.day);
    final diff = current.difference(start).inDays;
    return diff < 0 ? 0 : diff + 1;
  }

  /// Returns milestone day if [linkedDays] matches a special day (7, 30, 100, 365, or yearly multiples).
  static int? activeMilestone(int linkedDays) {
    if (linkedDays <= 0) return null;
    if (milestones.contains(linkedDays)) return linkedDays;
    if (linkedDays > 365 && linkedDays % 365 == 0) return 365;
    return null;
  }

  /// Next upcoming milestone target for UI progress bar.
  static int nextMilestone(int linkedDays) {
    for (final m in milestones) {
      if (linkedDays < m) return m;
    }
    final nextYear = ((linkedDays ~/ 365) + 1) * 365;
    return nextYear;
  }
}
