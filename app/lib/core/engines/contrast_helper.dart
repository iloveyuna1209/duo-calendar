import 'dart:math' as math;

/// WCAG 2.1 contrast helper so user-chosen custom background colors always
/// pair with crisp, readable hand-drawn ink & muted secondary typography.
class ContrastHelper {
  static const String darkInkHex = '#1F1F1F';
  static const String darkMutedHex = '#6E6A63';
  static const String lightInkHex = '#F9F7F2';
  static const String lightMutedHex = '#C8C4BC';

  static int parseHexToRgb(String hex) {
    final cleaned = hex.replaceFirst('#', '').trim();
    if (cleaned.length != 6) return 0xFDFCF9;
    return int.tryParse(cleaned, radix: 16) ?? 0xFDFCF9;
  }

  static double relativeLuminance(String hex) {
    final rgb = parseHexToRgb(hex);
    final r = ((rgb >> 16) & 0xFF) / 255.0;
    final g = ((rgb >> 8) & 0xFF) / 255.0;
    final b = (rgb & 0xFF) / 255.0;

    double linearize(double c) =>
        c <= 0.03928 ? c / 12.92 : math.pow((c + 0.055) / 1.055, 2.4).toDouble();

    return 0.2126 * linearize(r) +
        0.7152 * linearize(g) +
        0.0722 * linearize(b);
  }

  static double contrastRatio(String hexA, String hexB) {
    final l1 = relativeLuminance(hexA);
    final l2 = relativeLuminance(hexB);
    final lighter = math.max(l1, l2);
    final darker = math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  /// Automatically chooses dark charcoal ink or warm cream ink for max readability.
  static ({String inkHex, String mutedInkHex, bool isDarkBg}) autoInkForBackground(
    String bgHex,
  ) {
    final darkRatio = contrastRatio(bgHex, darkInkHex);
    final lightRatio = contrastRatio(bgHex, lightInkHex);
    if (lightRatio > darkRatio) {
      return (inkHex: lightInkHex, mutedInkHex: lightMutedHex, isDarkBg: true);
    }
    return (inkHex: darkInkHex, mutedInkHex: darkMutedHex, isDarkBg: false);
  }
}
