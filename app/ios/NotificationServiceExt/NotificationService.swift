import UserNotifications
import WidgetKit

/// iOS 17–18 Push Fallback Extension:
/// Wakes up on incoming `mutable-content: 1` partner push notifications,
/// updates shared App Group state, and triggers immediate Widget reload.
final class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttemptContent: UNMutableNotificationContent?

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    bestAttemptContent = (request.content.mutableCopy() as? UNMutableNotificationContent)

    if let duoEvent = request.content.userInfo["duo_event"] as? [String: Any],
       let eventKind = duoEvent["event_kind"] as? String {
      var snap = SharedWidgetStore.loadSnapshot()
      if eventKind == "cheer_text" {
        snap.latestCheerText = request.content.body
      } else if eventKind == "poke" {
        snap.pokeCountToday += 1
      }
      SharedWidgetStore.saveSnapshot(snap)
      WidgetCenter.shared.reloadTimelines(ofKind: AppGroupConfig.widgetKind)
    }

    if let content = bestAttemptContent {
      contentHandler(content)
    }
  }

  override func serviceExtensionTimeWillExpire() {
    if let contentHandler = contentHandler, let content = bestAttemptContent {
      contentHandler(content)
    }
  }
}
