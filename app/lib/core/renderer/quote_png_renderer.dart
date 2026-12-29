import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flutter/painting.dart';

/// Pre-renders Traditional Chinese handwritten quotes on the Host App into
/// pure-black, transparent-background Alpha Template PNGs.
///
/// iOS WidgetKit renders this with `.renderingMode(.template).foregroundStyle(inkColor)`
/// and Android Glance with `ColorFilter.tint(inkColor)` — zero CJK font binary
/// inside the Widget Extension, zero OOM risk, and dynamic recoloring on any theme.
class QuotePngRenderer {
  const QuotePngRenderer({
    this.fontFamily = 'HandwrittenTC',
    this.canvasWidth = 720,
    this.fontSize = 44,
    this.lineHeight = 1.42,
    this.horizontalPadding = 32,
  });

  final String fontFamily;
  final int canvasWidth;
  final double fontSize;
  final double lineHeight;
  final double horizontalPadding;

  Future<Uint8List> renderAlphaTemplatePng(String quoteText) async {
    final recorder = ui.PictureRecorder();
    final canvas = ui.Canvas(recorder);

    final textSpan = TextSpan(
      text: quoteText,
      style: TextStyle(
        fontFamily: fontFamily,
        fontSize: fontSize,
        height: lineHeight,
        // Pure black ink on transparent canvas -> works as alpha template mask
        color: const ui.Color(0xFF000000),
        letterSpacing: 1.2,
      ),
    );

    final painter = TextPainter(
      text: textSpan,
      textAlign: TextAlign.center,
      textDirection: TextDirection.ltr,
      maxLines: 3,
      ellipsis: '…',
    );

    final maxTextWidth = (canvasWidth - horizontalPadding * 2).toDouble();
    painter.layout(minWidth: maxTextWidth, maxWidth: maxTextWidth);

    final verticalPadding = 16.0;
    final height = (painter.height + verticalPadding * 2).ceil().clamp(64, 320);

    painter.paint(canvas, Offset(horizontalPadding, verticalPadding));

    final picture = recorder.endRecording();
    final uiImage = await picture.toImage(canvasWidth, height);
    final byteData = await uiImage.toByteData(format: ui.ImageByteFormat.png);
    uiImage.dispose();

    if (byteData == null) {
      throw StateError('Failed to encode quote PNG');
    }
    return byteData.buffer.asUint8List();
  }

  /// Batch pre-renders up to 14 days of quotes into [outputDir] as
  /// `quote_YYYY-MM-DD.png` so Widget works 100% offline at midnight.
  Future<Map<String, String>> renderBatch({
    required Map<String, String> dateToQuote,
    required Directory outputDir,
  }) async {
    if (!await outputDir.exists()) {
      await outputDir.create(recursive: true);
    }

    final result = <String, String>{};
    for (final entry in dateToQuote.entries) {
      final pngBytes = await renderAlphaTemplatePng(entry.value);
      final file = File('${outputDir.path}/quote_${entry.key}.png');
      await file.writeAsBytes(pngBytes, flush: true);
      result[entry.key] = file.path;
    }
    return result;
  }
}
