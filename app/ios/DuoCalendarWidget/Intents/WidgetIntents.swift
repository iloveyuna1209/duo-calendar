import AppIntents
import WidgetKit

/// Widget configuration intent — users long-press the Home Screen Widget -> "編輯小工具"
/// and paste their 8-char sync code once. Works with Free Apple ID (zero App Group required).
struct DuoCalendarConfigIntent: WidgetConfigurationIntent {
  static var title: LocalizedStringResource = "設定雙人互動年曆"
  static var description = IntentDescription("貼上 App 首頁顯示的 8 碼綁定碼，即可同步語錄、AI 插畫與對方狀態。")

  @Parameter(title: "8 碼綁定碼", default: "")
  var syncCode: String
}

/// 1-Tap character poke right from the iOS Home Screen (syncs to Supabase).
struct PokeCharacterIntent: AppIntent {
  static var title: LocalizedStringResource = "戳一下角色"

  func perform() async throws -> some IntentResult {
    var snap = SharedWidgetStore.loadSnapshot()
    snap.pokeCountToday += 1
    SharedWidgetStore.saveSnapshot(snap)
    await WidgetRemoteClient.postAction(action: "poke")
    WidgetCenter.shared.reloadTimelines(ofKind: WidgetConfig.widgetKind)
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
    snap.myStatusExpiresAtIso = next.code == "free"
      ? nil
      : ISO8601DateFormatter().string(from: Date().addingTimeInterval(2 * 3600))
    SharedWidgetStore.saveSnapshot(snap)
    await WidgetRemoteClient.postAction(action: "cycle_status")
    WidgetCenter.shared.reloadTimelines(ofKind: WidgetConfig.widgetKind)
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
    await WidgetRemoteClient.postAction(action: "switch_view")
    WidgetCenter.shared.reloadTimelines(ofKind: WidgetConfig.widgetKind)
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
      await WidgetRemoteClient.postAction(action: "toggle_task", taskId: taskId)
      WidgetCenter.shared.reloadTimelines(ofKind: WidgetConfig.widgetKind)
    }
    return .result()
  }
}
