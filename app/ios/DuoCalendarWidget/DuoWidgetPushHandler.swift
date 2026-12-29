import WidgetKit
import Foundation

/// iOS 26+ native WidgetKit push token handler.
/// Syncs the dedicated widget push token to Supabase so partner actions
/// can wake this Widget directly without relying on throttled silent pushes.
@available(iOS 26.0, *)
struct DuoWidgetPushHandler: WidgetPushHandler {
  func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
    let tokenHex = pushInfo.token.map { String(format: "%02x", $0) }.joined()
    guard let defaults = UserDefaults(suiteName: AppGroupConfig.suiteName) else { return }
    defaults.set(tokenHex, forKey: "pending_widget_push_token")
    // Host App (or lightweight URLSession upload when auth JWT is stored in Keychain)
    // registers this token in `public.device_tokens` with token_kind = 'widget'.
  }
}
