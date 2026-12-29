import 'package:flutter/services.dart';

/// Platform MethodChannel bridging to:
/// - iOS 17+: Vision `VNGenerateForegroundInstanceMaskRequest`
/// - Android (Phase 3): Google ML Kit Subject Segmentation
class SubjectCutoutChannel {
  static const _channel = MethodChannel('com.duocalendar.app/subject_cutout');

  /// Takes raw image bytes (JPEG/PNG from gallery) and returns transparent
  /// foreground cutout PNG bytes computed entirely on-device.
  static Future<Uint8List> extractForegroundPng(Uint8List sourceImageBytes) async {
    final result = await _channel.invokeMethod<Uint8List>(
      'extractForeground',
      {'imageBytes': sourceImageBytes},
    );
    if (result == null) {
      throw PlatformException(
        code: 'CUTOUT_EMPTY',
        message: 'On-device foreground cutout returned empty data',
      );
    }
    return result;
  }
}
