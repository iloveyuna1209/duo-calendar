import AppIntents
import WidgetKit

/// 1-Tap character poke right from the iOS Home Screen.
struct PokeCharacterIntent: AppIntent {
  static var title: LocalizedStringResource = "戳一下角色"

  func perform() async throws -> some IntentResult {
    var snap = SharedWidgetStore.loadSnapshot()
    snap.pokeCountToday += 1
    SharedWidgetStore.saveSnapshot(snap)
    WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
    return .result()
  }
}

/// 1-Tap status cycle (有空 -> 忙碌中 -> 活動中 -> 休息中) with 2h auto-expiry.
struct CycleStatusIntent: AppIntent {
  static var title: LocalizedStringResource = "快速切換狀態"

  private static let cycle: [(code: String, label: String)] = [
    ("free", "有空"),
    ("busy", "忙碌中"),
    ("event", "活動中"),
    ("resting", "休息中"),
  ]

  func perform() async throws -> some IntentResult {
    var snap = SharedWidgetStore.loadSnapshot()
    let idx = Self.cycle.firstIndex(where: { $0.code == snap.myStatus }) ?? 0
    let next = Self.cycle[(idx + 1) % Self.cycle.count]
    snap.myStatus = next.code
    snap.myStatusLabel = next.label
    if next.code == "free" {
      snap.myStatusExpiresAtIso = nil
    } else {
      snap.myStatusExpiresAtIso = ISO8601DateFormatter().string(
        from: Date().addingTimeInterval(2 * 3600)
      )
    }
    SharedWidgetStore.saveSnapshot(snap)
    WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
    return .result()
  }
}

/// 1-Tap view switch (dual -> me -> partner).
struct SwitchViewIntent: AppIntent {
  static var title: LocalizedStringResource = "切換年曆視角"

  func perform() async throws -> some IntentResult {
    var snap = SharedWidgetStore.loadSnapshot()
    switch snap.viewMode {
    case "dual": snap.viewMode = "me"
    case "me": snap.viewMode = "partner"
    default: snap.viewMode = "dual"
    }
    SharedWidgetStore.saveSnapshot(snap)
    WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
    return .result()
  }
}

/// 1-Tap checkbox toggle for pinned daily tasks.
struct ToggleTaskIntent: AppIntent {
  static var title: LocalizedStringResource = "勾選今日事項"

  @Parameter(title: "Task ID")
  var taskId: String

  init() {}
  init(taskId: String) {
    self.taskId = taskId
  }

  func perform() async throws -> some IntentResult {
    var snap = SharedWidgetStore.loadSnapshot()
    if let i = snap.pinnedTasks.firstIndex(where: { $0.id == taskId }) {
      snap.pinnedTasks[i].isDone.toggle()
      SharedWidgetStore.saveSnapshot(snap)
      WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
    }
    return .result()
  }
}
