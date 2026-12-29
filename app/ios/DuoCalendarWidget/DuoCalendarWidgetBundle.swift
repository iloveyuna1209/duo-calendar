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
  let kind: String = WidgetConfig.widgetKind

  var body: some WidgetConfiguration {
    AppIntentConfiguration(
      kind: kind,
      intent: DuoCalendarConfigIntent.self,
      provider: CalendarTimelineProvider()
    ) { entry in
      DuoCalendarWidgetView(entry: entry)
    }
    .configurationDisplayName("雙人互動年曆")
    .description("手繪風每日 AI 角色語錄、對方即時狀態與連動天數。")
    .supportedFamilies([.systemLarge, .systemMedium])
  }
}

@main
struct DuoCalendarWidgetBundle: WidgetBundle {
  var body: some Widget {
    DuoCalendarWidget()
  }
}
