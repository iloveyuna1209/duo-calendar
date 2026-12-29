import AppIntents
import SwiftUI
import WidgetKit

/// systemLarge Widget faithful to the minimalist hand-drawn desk calendar card:
/// Top-left: JAN. 25 | Top-right: 星期一 + 十二月十八 + 🔥 Linked Days
/// Center: Pre-processed transparent Gemini illustration (tap to poke)
/// Bottom: Alpha Template PNG handwritten quote tinted dynamically to `inkColor`
/// Footer: Compact status cycle pill + quick deep-link cheer preview
struct LargeCalendarView: View {
  let entry: DuoCalendarEntry

  @Environment(\.isLuminanceReduced) private var isLuminanceReduced

  private var inkColor: Color { Color(hex: entry.snapshot.theme.inkHex) }
  private var mutedColor: Color { Color(hex: entry.snapshot.theme.mutedInkHex) }
  private var accentColor: Color { Color(hex: entry.snapshot.theme.accentHex) }

  private var monthAbbrev: String {
    let f = DateFormatter()
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "MMM."
    return f.string(from: entry.date).uppercased()
  }

  private var dayNumber: String {
    "\(Calendar.current.component(.day, from: entry.date))"
  }

  var body: some View {
    VStack(spacing: 8) {
      // Header Row
      HStack(alignment: .top) {
        HStack(alignment: .firstTextBaseline, spacing: 5) {
          Text(monthAbbrev)
            .font(.system(size: 19, weight: .medium, design: .rounded))
            .foregroundStyle(inkColor)
          Text(dayNumber)
            .font(.system(size: 40, weight: .semibold, design: .rounded))
            .foregroundStyle(inkColor)
            .contentTransition(.numericText())
        }

        Spacer()

        VStack(alignment: .trailing, spacing: 2) {
          HStack(spacing: 6) {
            if entry.snapshot.linkedDays > 0 {
              Link(destination: URL(string: "duocal://room/milestones")!) {
                Text("🔥 \(entry.snapshot.linkedDays)")
                  .font(.system(size: 11, weight: .semibold, design: .rounded))
                  .foregroundStyle(accentColor)
              }
            }
            Button(intent: SwitchViewIntent()) {
              Text(entry.snapshot.viewMode == "partner" ? "TA" : (entry.snapshot.viewMode == "me" ? "我" : "雙人"))
                .font(.system(size: 10, weight: .medium))
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .overlay(Capsule().stroke(mutedColor.opacity(0.35), lineWidth: 1))
                .foregroundStyle(mutedColor)
            }
            .buttonStyle(.plain)
          }

          Text(SharedWidgetStore.weekdayTraditional(for: entry.date))
            .font(.system(size: 12, weight: .regular))
            .foregroundStyle(mutedColor)

          if entry.snapshot.showLunar {
            Text(SharedWidgetStore.chineseLunarString(for: entry.date))
              .font(.system(size: 12, weight: .regular))
              .foregroundStyle(mutedColor)
          }
        }
      }

      // Center Stage: Pre-processed Transparent Gemini AI Illustration + Tap to Poke
      Button(intent: PokeCharacterIntent()) {
        ZStack(alignment: .topTrailing) {
          if let uiImg = SharedWidgetStore.loadImage(relativePath: entry.snapshot.illustrationPngRelPath) {
            Image(uiImage: uiImg)
              .resizable()
              .scaledToFit()
              .frame(maxHeight: 150)
          } else {
            Image(systemName: "pawprint.fill")
              .font(.system(size: 56))
              .foregroundStyle(inkColor.opacity(0.85))
              .frame(height: 130)
          }

          if entry.snapshot.pokeCountToday > 0 && !isLuminanceReduced {
            Text("♡ \(entry.snapshot.pokeCountToday)")
              .font(.system(size: 10, weight: .bold, design: .rounded))
              .foregroundStyle(accentColor)
              .padding(4)
              .transition(.scale.combined(with: .opacity))
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
      .buttonStyle(.plain)
      .animation(.spring(duration: 0.45), value: entry.snapshot.pokeCountToday)

      // Bottom Quote Slot: Alpha Template PNG dynamically tinted to match any background
      Link(destination: URL(string: "duocal://studio?date=\(entry.snapshot.entryDate)")!) {
        if let quoteImg = SharedWidgetStore.loadImage(relativePath: entry.snapshot.quotePngRelPath) {
          Image(uiImage: quoteImg)
            .renderingMode(.template)
            .resizable()
            .scaledToFit()
            .frame(maxHeight: 54)
            .foregroundStyle(inkColor)
        } else {
          Text(entry.snapshot.quoteText)
            .font(.system(size: 15, weight: .medium, design: .rounded))
            .multilineTextAlignment(.center)
            .lineLimit(2)
            .foregroundStyle(inkColor)
        }
      }

      // Footer Micro-bar: Quick Status Toggle + Latest Cheer Deep-Link
      HStack(spacing: 8) {
        Button(intent: CycleStatusIntent()) {
          Text("\(entry.snapshot.myName): \(entry.snapshot.myStatusLabel ?? "有空")")
            .font(.system(size: 11, weight: .medium))
            .padding(.horizontal, 8)
            .padding(.vertical, 3)
            .overlay(Capsule().stroke(inkColor.opacity(0.22), lineWidth: 1))
            .foregroundStyle(inkColor)
        }
        .buttonStyle(.plain)

        if let partnerName = entry.snapshot.partnerName {
          Link(destination: URL(string: "duocal://compose?tab=cheer")!) {
            Text("\(partnerName): \(entry.snapshot.partnerStatusLabel ?? "有空")")
              .font(.system(size: 11, weight: .medium))
              .padding(.horizontal, 8)
              .padding(.vertical, 3)
              .overlay(Capsule().stroke(accentColor.opacity(0.45), lineWidth: 1))
              .foregroundStyle(inkColor)
          }
        }
      }
    }
    .padding(16)
    .containerBackground(for: .widget) {
      LinearGradient(
        colors: [
          Color(hex: entry.snapshot.theme.bgHex),
          Color(hex: entry.snapshot.theme.bgGradientEndHex),
        ],
        startPoint: .topLeading,
        endPoint: .bottomTrailing
      )
    }
  }
}
