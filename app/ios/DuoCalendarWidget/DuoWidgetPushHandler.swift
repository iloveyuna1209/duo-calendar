#if ENABLE_WIDGET_PUSH
import WidgetKit
import Foundation

/// Optional iOS 26+ native WidgetKit push token handler (activated when upgrading
/// to a paid Apple Developer account with APNs push enabled and Xcode 26+ SDK).
@available(iOS 26.0, *)
struct DuoWidgetPushHandler: WidgetPushHandler {
  func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
    let tokenHex = pushInfo.token.map { String(format: "%02x", $0) }.joined()
    UserDefaults.standard.set(tokenHex, forKey: "pending_widget_push_token")
  }
}
#endif
