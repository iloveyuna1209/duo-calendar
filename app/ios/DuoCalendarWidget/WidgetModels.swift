import Foundation
import SwiftUI
import UIKit

enum WidgetConfig {
  static let widgetKind = "DuoCalendarWidget"
  static let snapshotKey = "widget_snapshot_json"
  static let syncCodeKey = "widget_sync_code"

  static var supabaseUrl: String {
    (Bundle.main.object(forInfoDictionaryKey: "SUPABASE_URL") as? String ?? "")
      .trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
  }

  static var supabaseAnonKey: String {
    (Bundle.main.object(forInfoDictionaryKey: "SUPABASE_ANON_KEY") as? String ?? "")
      .trimmingCharacters(in: .whitespacesAndNewlines)
  }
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
  var quotePngUrl: String?
  var illustrationPngRelPath: String?
  var illustrationUrl: String?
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
  var latestDoodleUrl: String?
  var pinnedTasks: [WidgetTaskDTO]
  var viewMode: String
  var showLunar: Bool
  var pokeCountToday: Int

  static let placeholder = WidgetSnapshotDTO(
    entryDate: "2026-12-29",
    quoteText: "長按小工具 → 編輯小工具，貼上 App 內的 8 碼綁定碼即可連動。",
    quotePngRelPath: "quote.png",
    quotePngUrl: nil,
    illustrationPngRelPath: "illustration.png",
    illustrationUrl: nil,
    theme: .defaultPaper,
    linkedSinceDate: nil,
    linkedDays: 0,
    myName: "我",
    myStatus: "free",
    myStatusLabel: "有空",
    myStatusExpiresAtIso: nil,
    partnerName: nil,
    partnerStatus: nil,
    partnerStatusLabel: nil,
    partnerStatusExpiresAtIso: nil,
    latestCheerText: nil,
    latestDoodleUrl: nil,
    pinnedTasks: [],
    viewMode: "dual",
    showLunar: true,
    pokeCountToday: 0
  )
}

/// Self-contained Widget cache (uses Widget's own sandbox + cachesDirectory —
/// 100% compatible with Free Apple ID sideloading with zero App Group entitlement).
enum SharedWidgetStore {
  private static var cacheDir: URL {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first!
  }

  static func loadSyncCode() -> String {
    UserDefaults.standard.string(forKey: WidgetConfig.syncCodeKey) ?? ""
  }

  static func saveSyncCode(_ code: String) {
    let trimmed = code.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    if !trimmed.isEmpty {
      UserDefaults.standard.set(trimmed, forKey: WidgetConfig.syncCodeKey)
    }
  }

  static func loadSnapshot() -> WidgetSnapshotDTO {
    guard
      let jsonStr = UserDefaults.standard.string(forKey: WidgetConfig.snapshotKey),
      let data = jsonStr.data(using: .utf8),
      let dto = try? JSONDecoder().decode(WidgetSnapshotDTO.self, from: data)
    else {
      return .placeholder
    }
    return dto
  }

  static func saveSnapshot(_ snapshot: WidgetSnapshotDTO) {
    guard
      let data = try? JSONEncoder().encode(snapshot),
      let jsonStr = String(data: data, encoding: .utf8)
    else { return }
    UserDefaults.standard.set(jsonStr, forKey: WidgetConfig.snapshotKey)
  }

  static func cacheFileUrl(name: String) -> URL {
    cacheDir.appendingPathComponent(name)
  }

  static func loadCachedImage(name: String) -> UIImage? {
    let url = cacheFileUrl(name: name)
    guard FileManager.default.fileExists(atPath: url.path) else { return nil }
    return UIImage(contentsOfFile: url.path)
  }

  static func loadImage(relativePath: String?) -> UIImage? {
    guard let rel = relativePath else { return nil }
    if rel.contains("quote") {
      return loadCachedImage(name: "quote.png")
    }
    return loadCachedImage(name: "illustration.png")
  }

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

/// Direct HTTPS client to Supabase `widget-feed` Edge Function.
enum WidgetRemoteClient {
  static func fetchAndCache(syncCode: String) async -> WidgetSnapshotDTO? {
    let code = syncCode.trimmingCharacters(in: .whitespacesAndNewlines).uppercased()
    let baseUrl = WidgetConfig.supabaseUrl
    let anonKey = WidgetConfig.supabaseAnonKey
    guard !code.isEmpty, !baseUrl.isEmpty, !baseUrl.contains("__SUPABASE_URL__"),
          let url = URL(string: "\(baseUrl)/functions/v1/widget-feed?code=\(code)")
    else {
      return nil
    }

    var req = URLRequest(url: url)
    req.timeoutInterval = 12
    req.setValue(anonKey, forHTTPHeaderField: "apikey")
    req.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")

    do {
      let (data, response) = try await URLSession.shared.data(for: req)
      guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
        return nil
      }
      var dto = try JSONDecoder().decode(WidgetSnapshotDTO.self, from: data)
      dto.quotePngRelPath = "quote.png"
      dto.illustrationPngRelPath = "illustration.png"

      // Download & cache pre-rendered PNGs into Widget sandbox cache
      if let quoteUrlStr = dto.quotePngUrl, let quoteUrl = URL(string: quoteUrlStr) {
        await downloadToCache(from: quoteUrl, fileName: "quote.png")
      }
      if let illusUrlStr = dto.illustrationUrl, let illusUrl = URL(string: illusUrlStr) {
        await downloadToCache(from: illusUrl, fileName: "illustration.png")
      }

      SharedWidgetStore.saveSnapshot(dto)
      return dto
    } catch {
      return nil
    }
  }

  static func postAction(action: String, taskId: String? = nil) async {
    let code = SharedWidgetStore.loadSyncCode()
    let baseUrl = WidgetConfig.supabaseUrl
    let anonKey = WidgetConfig.supabaseAnonKey
    guard !code.isEmpty, !baseUrl.isEmpty, !baseUrl.contains("__SUPABASE_URL__"),
          let url = URL(string: "\(baseUrl)/functions/v1/widget-feed")
    else { return }

    var req = URLRequest(url: url)
    req.httpMethod = "POST"
    req.timeoutInterval = 8
    req.setValue("application/json", forHTTPHeaderField: "Content-Type")
    req.setValue(anonKey, forHTTPHeaderField: "apikey")
    req.setValue("Bearer \(anonKey)", forHTTPHeaderField: "Authorization")

    var payload: [String: String] = ["code": code, "action": action]
    if let tid = taskId { payload["task_id"] = tid }
    req.httpBody = try? JSONSerialization.data(withJSONObject: payload)

    _ = try? await URLSession.shared.data(for: req)
  }

  private static func downloadToCache(from url: URL, fileName: String) async {
    do {
      let (data, resp) = try await URLSession.shared.data(from: url)
      guard let http = resp as? HTTPURLResponse, http.statusCode == 200 else { return }
      try data.write(to: SharedWidgetStore.cacheFileUrl(name: fileName), options: .atomic)
    } catch {
      // Keep previous cached asset on transient network failure
    }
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
