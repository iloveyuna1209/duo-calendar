import 'dart:collection';
import 'dart:math' as math;
import 'dart:typed_data';
import 'package:image/image.dart' as img;

/// Removes ONLY the exterior white/near-white background via 4-corner BFS flood fill.
///
/// Crucial for minimalist white doodle characters (like the reference calendar mascot):
/// enclosed white bodies inside black ink outlines remain 100% opaque while the outer
/// white margin becomes cleanly transparent so any custom or holiday widget background
/// shows through seamlessly.
class FloodFillCutout {
  /// Processes raw PNG/JPEG bytes from Gemini and returns a tightly cropped,
  /// resized transparent PNG (<= [maxWidth] x [maxHeight]).
  static Uint8List removeOuterWhiteBackground(
    Uint8List inputBytes, {
    int whiteThreshold = 236,
    int softFeatherRange = 18,
    int cropPadding = 12,
    int maxWidth = 800,
    int maxHeight = 600,
  }) {
    final decoded = img.decodeImage(inputBytes);
    if (decoded == null) {
      throw ArgumentError('Could not decode illustration image');
    }

    final work = decoded.convert(numChannels: 4);
    final w = work.width;
    final h = work.height;
    final visited = Uint8List(w * h);
    final isExteriorBg = Uint8List(w * h);

    bool isNearWhite(int x, int y) {
      final p = work.getPixel(x, y);
      if (p.a < 20) return true;
      final r = p.r.toInt();
      final g = p.g.toInt();
      final b = p.b.toInt();
      final minC = math.min(r, math.min(g, b));
      final maxC = math.max(r, math.max(g, b));
      // Low saturation + high brightness -> background paper white
      return minC >= whiteThreshold && (maxC - minC) <= 22;
    }

    final queue = Queue<int>();
    void trySeed(int x, int y) {
      final idx = y * w + x;
      if (visited[idx] == 0 && isNearWhite(x, y)) {
        visited[idx] = 1;
        isExteriorBg[idx] = 1;
        queue.add(idx);
      }
    }

    // Seed along all 4 image edges so disconnected corner regions are reached
    for (var x = 0; x < w; x++) {
      trySeed(x, 0);
      trySeed(x, h - 1);
    }
    for (var y = 0; y < h; y++) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }

    const dx = [1, -1, 0, 0];
    const dy = [0, 0, 1, -1];

    while (queue.isNotEmpty) {
      final curr = queue.removeFirst();
      final cx = curr % w;
      final cy = curr ~/ w;

      for (var dir = 0; dir < 4; dir++) {
        final nx = cx + dx[dir];
        final ny = cy + dy[dir];
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        final nIdx = ny * w + nx;
        if (visited[nIdx] != 0) continue;
        visited[nIdx] = 1;
        if (isNearWhite(nx, ny)) {
          isExteriorBg[nIdx] = 1;
          queue.add(nIdx);
        }
      }
    }

    // Apply transparency to exterior background + subtle 1px anti-alias feathering
    var minX = w;
    var minY = h;
    var maxX = -1;
    var maxY = -1;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        final idx = y * w + x;
        if (isExteriorBg[idx] == 1) {
          work.setPixelRgba(x, y, 0, 0, 0, 0);
          continue;
        }

        // Soft edge anti-aliasing if adjacent to exterior background
        var touchesBg = false;
        for (var dir = 0; dir < 4; dir++) {
          final nx = x + dx[dir];
          final ny = y + dy[dir];
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && isExteriorBg[ny * w + nx] == 1) {
            touchesBg = true;
            break;
          }
        }

        if (touchesBg && softFeatherRange > 0) {
          final p = work.getPixel(x, y);
          final lum = (0.299 * p.r + 0.587 * p.g + 0.114 * p.b).round();
          if (lum > whiteThreshold - softFeatherRange) {
            final t = ((whiteThreshold - lum) / softFeatherRange).clamp(0.0, 1.0);
            work.setPixelRgba(x, y, p.r, p.g, p.b, (p.a * t).round());
          }
        }

        if (work.getPixel(x, y).a > 12) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    // Crop to tight content bounds + padding
    img.Image result = work;
    if (maxX >= minX && maxY >= minY) {
      final cx = math.max(0, minX - cropPadding);
      final cy = math.max(0, minY - cropPadding);
      final cw = math.min(w - cx, (maxX - minX + 1) + cropPadding * 2);
      final ch = math.min(h - cy, (maxY - minY + 1) + cropPadding * 2);
      result = img.copyCrop(work, x: cx, y: cy, width: cw, height: ch);
    }

    // Downscale if exceeding Widget-safe dimensions
    if (result.width > maxWidth || result.height > maxHeight) {
      final scale = math.min(maxWidth / result.width, maxHeight / result.height);
      result = img.copyResize(
        result,
        width: (result.width * scale).round(),
        height: (result.height * scale).round(),
        interpolation: img.Interpolation.average,
      );
    }

    return Uint8List.fromList(img.encodePng(result, level: 6));
  }
}
