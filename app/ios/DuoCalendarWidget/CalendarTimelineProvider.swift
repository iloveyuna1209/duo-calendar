import WidgetKit
import Foundation

struct DuoCalendarEntry: TimelineEntry {
  let date: Date
  let snapshot: WidgetSnapshotDTO
}

struct CalendarTimelineProvider: AppIntentTimelineProvider {
  typealias Entry = DuoCalendarEntry
  typealias Intent = DuoCalendarConfigIntent

  func placeholder(in context: Context) -> DuoCalendarEntry {
    DuoCalendarEntry(date: Date(), snapshot: .placeholder)
  }

  func snapshot(for configuration: DuoCalendarConfigIntent, in context: Context) async -> DuoCalendarEntry {
    DuoCalendarEntry(date: Date(), snapshot: SharedWidgetStore.loadSnapshot())
  }

  func timeline(for configuration: DuoCalendarConfigIntent, in context: Context) async -> Timeline<DuoCalendarEntry> {
    let now = Date()
    let configuredCode = configuration.syncCode.trimmingCharacters(in: .whitespacesAndNewlines)
    let activeCode = configuredCode.isEmpty ? SharedWidgetStore.loadSyncCode() : configuredCode
    if !activeCode.isEmpty {
      SharedWidgetStore.saveSyncCode(activeCode)
    }

    // Fetch live snapshot from Supabase (falls back cleanly to cached snapshot if offline)
    var current = await WidgetRemoteClient.fetchAndCache(syncCode: activeCode)
      ?? SharedWidgetStore.loadSnapshot()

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

    // Schedule offline midnight swap entry
    let cal = Calendar.current
    if let tomorrowMidnight = cal.nextDate(
      after: now,
      matching: DateComponents(hour: 0, minute: 0, second: 2),
      matchingPolicy: .nextTime
    ) {
      var nextDay = current
      let fmt = DateFormatter()
      fmt.dateFormat = "yyyy-MM-dd"
      nextDay.entryDate = fmt.string(from: tomorrowMidnight)
      nextDay.linkedDays = SharedWidgetStore.recomputeLinkedDays(
        linkedSinceIso: current.linkedSinceDate,
        on: tomorrowMidnight
      )
      nextDay.pokeCountToday = 0
      entries.append(DuoCalendarEntry(date: tomorrowMidnight, snapshot: nextDay))
    }

    // Refresh every 20 minutes on Free Apple ID (no APNs push required)
    let nextRefresh = now.addingTimeInterval(20 * 60)
    return Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .after(nextRefresh))
  }
}
