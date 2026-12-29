import SwiftUI
import WidgetKit

struct DuoCalendarWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: DuoCalendarEntry

  var body: some View {
    switch family {
    case .systemLarge:
      LargeCalendarView(entry: entry)
    case .systemMedium:
      MediumDualView(entry: entry)
    default:
      LargeCalendarView(entry: entry)
    }
  }
}

struct DuoCalendarWidget: Widget {
  let kind: String = AppGroupConfig.widgetKind

  var body: some WidgetConfiguration {
    let config = StaticConfiguration(kind: kind, provider: CalendarTimelineProvider()) { entry in
      DuoCalendarWidgetView(entry: entry)
    }
    .configurationDisplayName("雙人互動年曆")
    .description("手繪風每日 AI 角色語錄、對方即時狀態與連動天數。")
    .supportedFamilies([.systemLarge, .systemMedium])

    if #available(iOS 26.0, *) {
      return config.pushHandler(DuoWidgetPushHandler.self)
    } else {
      return config
    }
  }
}

@main
struct DuoCalendarWidgetBundle: WidgetBundle {
  var body: some Widget {
    DuoCalendarWidget()
  }
}
