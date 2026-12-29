import WidgetKit
import Foundation

struct DuoCalendarEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshotDTO
}

struct CalendarTimelineProvider: TimelineProvider {
  func placeholder(in context: Context) -> DuoCalendarEntry {
    DuoCalendarEntry(date: Date(), snapshot: .placeholder)
  }

  func getSnapshot(in context: Context, completion: @escaping (DuoCalendarEntry) -> Void) {
    completion(DuoCalendarEntry(date: Date(), snapshot: SharedWidgetStore.loadSnapshot()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<DuoCalendarEntry>) -> Void) {
    let now = Date()
    var current = SharedWidgetStore.loadSnapshot()
    current.linkedDays = SharedWidgetStore.recomputeLinkedDays(
      linkedSinceIso: current.linkedSinceDate,
      on: now
    )

    var entries: [DuoCalendarEntry] = [DuoCalendarEntry(date: now, snapshot: current)]

    // Schedule status auto-expiry entry if status_expires_at is upcoming
    let isoParser = ISO8601DateFormatter()
    if let expStr = current.myStatusExpiresAtIso,
       let expDate = isoParser.date(from: expStr),
       expDate > now {
      var reverted = current
      reverted.myStatus = "free"
      reverted.myStatusLabel = "有空"
      reverted.myStatusExpiresAtIso = nil
      entries.append(DuoCalendarEntry(date: expDate, snapshot: reverted))
    }

    // Schedule offline midnight swap entry so date, lunar & linked_days flip at 00:00 sharp
    let cal = Calendar.current
    if let tomorrowMidnight = cal.nextDate(
      after: now,
      matching: DateComponents(hour: 0, minute: 0, second: 2),
      matchingPolicy: .nextTime
    ) {
      var nextDay = current
      let fmt = DateFormatter()
      fmt.dateFormat = "yyyy-MM-dd"
      let nextIso = fmt.string(from: tomorrowMidnight)
      nextDay.entryDate = nextIso
      nextDay.quotePngRelPath = "rendered/quote_\(nextIso).png"
      nextDay.illustrationPngRelPath = "illustrations/\(nextIso).png"
      nextDay.linkedDays = SharedWidgetStore.recomputeLinkedDays(
        linkedSinceIso: current.linkedSinceDate,
        on: tomorrowMidnight
      )
      nextDay.pokeCountToday = 0
      entries.append(DuoCalendarEntry(date: tomorrowMidnight, snapshot: nextDay))

      completion(Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .after(tomorrowMidnight)))
      return
    }

    completion(Timeline(entries: entries, policy: .atEnd))
  }
}
