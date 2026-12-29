import Foundation
import SwiftUI

enum AppGroupConfig {
  static let suiteName = "group.com.duocalendar.app"
  static let widgetKind = "DuoCalendarWidget"
  static let snapshotKey = "widget_snapshot_json"
}

struct WidgetThemeTokens: Codable {
  let id: String
  let name: String
  let bgHex: String
  let bgGradientEndHex: String
  let inkHex: String
  let mutedInkHex: String
  let accentHex: String
  let frameStyle: String
  let holidayTag: String?

  static let defaultPaper = WidgetThemeTokens(
    id: "default_paper",
    name: "極簡手繪白紙",
    bgHex: "#FDFCF9",
    bgGradientEndHex: "#F8F6F0",
    inkHex: "#1F1F1F",
    mutedInkHex: "#6E6A63",
    accentHex: "#E88D67",
    frameStyle: "none",
    holidayTag: nil
  )
}

struct WidgetTaskDTO: Codable, Identifiable {
  let id: String
  let title: String
  var isDone: Bool
}

struct WidgetSnapshotDTO: Codable {
  var entryDate: String
  var quoteText: String
  var quotePngRelPath: String
  var illustrationPngRelPath: String?
  var theme: WidgetThemeTokens
  var linkedSinceDate: String?
  var linkedDays: Int
  var myName: String
  var myStatus: String
  var myStatusLabel: String?
  var myStatusExpiresAtIso: String?
  var partnerName: String?
  var partnerStatus: String?
  var partnerStatusLabel: String?
  var partnerStatusExpiresAtIso: String?
  var latestCheerText: String?
  var latestDoodlePngRelPath: String?
  var pinnedTasks: [WidgetTaskDTO]
  var viewMode: String
  var showLunar: Bool
  var pokeCountToday: Int

  static let placeholder = WidgetSnapshotDTO(
    entryDate: "2026-12-29",
    quoteText: "慢慢來也沒關係，每一步都在算數。",
    quotePngRelPath: "rendered/quote_2026-12-29.png",
    illustrationPngRelPath: nil,
    theme: .defaultPaper,
    linkedSinceDate: "2026-11-18",
    linkedDays: 42,
    myName: "我",
    myStatus: "free",
    myStatusLabel: "有空",
    myStatusExpiresAtIso: nil,
    partnerName: "TA",
    partnerStatus: "free",
    partnerStatusLabel: "有空",
    partnerStatusExpiresAtIso: nil,
    latestCheerText: "今天也要加油喔！",
    latestDoodlePngRelPath: nil,
    pinnedTasks: [],
    viewMode: "dual",
    showLunar: true,
    pokeCountToday: 0
  )
}

enum SharedWidgetStore {
  static func loadSnapshot() -> WidgetSnapshotDTO {
    guard
      let defaults = UserDefaults(suiteName: AppGroupConfig.suiteName),
      let jsonStr = defaults.string(forKey: AppGroupConfig.snapshotKey),
      let data = jsonStr.data(using: .utf8),
      let dto = try? JSONDecoder().decode(WidgetSnapshotDTO.self, from: data)
    else {
      return .placeholder
    }
    return dto
  }

  static func saveSnapshot(_ snapshot: WidgetSnapshotDTO) {
    guard
      let defaults = UserDefaults(suiteName: AppGroupConfig.suiteName),
      let data = try? JSONEncoder().encode(snapshot),
      let jsonStr = String(data: data, encoding: .utf8)
    else { return }
    defaults.set(jsonStr, forKey: AppGroupConfig.snapshotKey)
  }

  static func loadImage(relativePath: String?) -> UIImage? {
    guard
      let rel = relativePath,
      let defaults = UserDefaults(suiteName: AppGroupConfig.suiteName),
      let fullPath = defaults.string(forKey: "asset:\(rel)")
    else { return nil }
    return UIImage(contentsOfFile: fullPath)
  }

  /// Offline pure linked-days recalculation at midnight
  static func recomputeLinkedDays(linkedSinceIso: String?, on date: Date) -> Int {
    guard let iso = linkedSinceIso else { return 0 }
    let fmt = DateFormatter()
    fmt.dateFormat = "yyyy-MM-dd"
    fmt.calendar = Calendar(identifier: .gregorian)
    guard let start = fmt.date(from: iso) else { return 0 }
    let cal = Calendar(identifier: .gregorian)
    let diff = cal.dateComponents([.day], from: cal.startOfDay(for: start), to: cal.startOfDay(for: date)).day ?? 0
    return max(0, diff + 1)
  }

  /// Traditional Chinese lunar label using built-in Foundation Chinese calendar (zero extra size)
  static func chineseLunarString(for date: Date) -> String {
    let cal = Calendar(identifier: .chinese)
    let comps = cal.dateComponents([.month, .day, .isLeapMonth], from: date)
    let months = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]
    let tens = ["初", "十", "廿", "三"]
    let ones = ["十", "一", "二", "三", "四", "五", "六", "七", "八", "九"]
    let m = comps.month ?? 1
    let d = comps.day ?? 1
    let leapPrefix = (comps.isLeapMonth ?? false) ? "閏" : ""
    let dStr: String
    if d == 10 { dStr = "初十" }
    else if d == 20 { dStr = "二十" }
    else if d == 30 { dStr = "三十" }
    else { dStr = "\(tens[d / 10])\(ones[d % 10])" }
    return "\(leapPrefix)\(months[min(max(m, 1), 12)])\(dStr)"
  }

  static func weekdayTraditional(for date: Date) -> String {
    let w = Calendar(identifier: .gregorian).component(.weekday, from: date)
    let names = ["", "星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"]
    return names[min(max(w, 1), 7)]
  }
}

extension Color {
  init(hex: String) {
    let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
    var int: UInt64 = 0
    Scanner(string: cleaned).scanHexInt64(&int)
    let r = Double((int >> 16) & 0xFF) / 255.0
    let g = Double((int >> 8) & 0xFF) / 255.0
    let b = Double(int & 0xFF) / 255.0
    self.init(red: r, green: g, blue: b)
  }
}
