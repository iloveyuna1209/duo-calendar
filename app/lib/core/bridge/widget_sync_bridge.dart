import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:home_widget/home_widget.dart';
import 'package:path_provider/path_provider.dart';
import '../models/models.dart';

/// Synchronizes WidgetSnapshot JSON and pre-rendered PNG assets (handwritten
/// Alpha Template quotes, flood-filled AI illustrations, hand-drawn doodles)
/// into the shared iOS App Group / Android Widget storage and triggers reload.
class WidgetSyncBridge {
  static const String appGroupId = 'group.com.duocalendar.app';
  static const String iOSWidgetKind = 'DuoCalendarWidget';
  static const String androidWidgetName = 'DuoCalendarWidgetReceiver';

  static Future<void> initialize() async {
    await HomeWidget.setAppGroupId(appGroupId);
  }

  /// Writes binary PNG into shared storage and returns its relative path.
  static Future<String> saveSharedPng({
    required String relativePath,
    required Uint8List pngBytes,
  }) async {
    final baseDir = await getApplicationSupportDirectory();
    final file = File('${baseDir.path}/$relativePath');
    if (!await file.parent.exists()) {
      await file.parent.create(recursive: true);
    }
    await file.writeAsBytes(pngBytes, flush: true);
    await HomeWidget.saveWidgetData<String>('asset:$relativePath', file.path);
    return relativePath;
  }

  static Future<void> pushSnapshotAndReload(WidgetSnapshot snapshot) async {
    await HomeWidget.saveWidgetData<String>(
      'widget_snapshot_json',
      jsonEncode(snapshot.toJson()),
    );
    await HomeWidget.updateWidget(
      iOSName: iOSWidgetKind,
      androidName: androidWidgetName,
    );
  }
}
