import AppIntents
import SwiftUI
import WidgetKit

/// systemMedium Widget: compact dual-status + linked days + partner latest cheer preview.
struct MediumDualView: View {
  let entry: DuoCalendarEntry

  private var inkColor: Color { Color(hex: entry.snapshot.theme.inkHex) }
  private var mutedColor: Color { Color(hex: entry.snapshot.theme.mutedInkHex) }
  private var accentColor: Color { Color(hex: entry.snapshot.theme.accentHex) }

  var body: some View {
    HStack(spacing: 12) {
      // Left: Compact Character Thumbnail (tap to poke)
      Button(intent: PokeCharacterIntent()) {
        if let uiImg = SharedWidgetStore.loadImage(relativePath: entry.snapshot.illustrationPngRelPath) {
          Image(uiImage: uiImg)
            .resizable()
            .scaledToFit()
            .frame(width: 96, height: 96)
        } else {
          Image(systemName: "pawprint.fill")
            .font(.system(size: 42))
            .foregroundStyle(inkColor)
            .frame(width: 96, height: 96)
        }
      }
      .buttonStyle(.plain)

      // Right: Date + Linked Days + Status + Latest Cheer
      VStack(alignment: .leading, spacing: 6) {
        HStack {
          Text(entry.snapshot.entryDate)
            .font(.system(size: 12, weight: .semibold, design: .rounded))
            .foregroundStyle(mutedColor)
          Spacer()
          if entry.snapshot.linkedDays > 0 {
            Text("🔥 \(entry.snapshot.linkedDays) 天")
              .font(.system(size: 11, weight: .bold, design: .rounded))
              .foregroundStyle(accentColor)
          }
        }

        if let cheer = entry.snapshot.latestCheerText, !cheer.isEmpty {
          Link(destination: URL(string: "duocal://compose?tab=cheer")!) {
            Text("「\(cheer)」")
              .font(.system(size: 13, weight: .medium))
              .lineLimit(2)
              .foregroundStyle(inkColor)
          }
        } else {
          Text(entry.snapshot.quoteText)
            .font(.system(size: 13, weight: .medium))
            .lineLimit(2)
            .foregroundStyle(inkColor)
        }

        Spacer(minLength: 0)

        HStack(spacing: 6) {
          Button(intent: CycleStatusIntent()) {
            Text("\(entry.snapshot.myName) \(entry.snapshot.myStatusLabel ?? "有空")")
              .font(.system(size: 10, weight: .medium))
              .padding(.horizontal, 7)
              .padding(.vertical, 3)
              .overlay(Capsule().stroke(inkColor.opacity(0.25), lineWidth: 1))
              .foregroundStyle(inkColor)
          }
          .buttonStyle(.plain)

          if let pName = entry.snapshot.partnerName {
            Text("\(pName) \(entry.snapshot.partnerStatusLabel ?? "有空")")
              .font(.system(size: 10, weight: .medium))
              .padding(.horizontal, 7)
              .padding(.vertical, 3)
              .overlay(Capsule().stroke(accentColor.opacity(0.5), lineWidth: 1))
              .foregroundStyle(inkColor)
          }
        }
      }
    }
    .padding(14)
    .containerBackground(for: .widget) {
      Color(hex: entry.snapshot.theme.bgHex)
    }
  }
}
