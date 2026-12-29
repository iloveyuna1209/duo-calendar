import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/models/models.dart';
import '../core/renderer/quote_png_renderer.dart';

/// Handles profile loading, widget_sync_code retrieval, and uploading
/// pre-rendered handwritten Alpha Template PNGs to Supabase Storage so
/// App-Group-free iOS Widgets (Free Apple ID) can fetch them over HTTPS.
class SupabaseSyncService {
  static bool get isInitialized {
    try {
      Supabase.instance.client;
      return true;
    } catch (_) {
      return false;
    }
  }

  static User? get currentUser =>
      isInitialized ? Supabase.instance.client.auth.currentUser : null;

  static Future<Map<String, dynamic>?> fetchMyProfile() async {
    final user = currentUser;
    if (user == null) return null;
    final res = await Supabase.instance.client
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
    return res;
  }

  /// Renders the quote text into a pure-black transparent Alpha Template PNG,
  /// uploads it to Supabase Storage, and updates profile fields for Widget pull.
  static Future<void> syncWidgetStateToCloud({
    required String quoteText,
    required UserStatusKind status,
    required String customBgHex,
  }) async {
    final user = currentUser;
    if (user == null) return;

    final todayIso = DateTime.now().toIso8601String().substring(0, 10);
    final pngBytes = await const QuotePngRenderer().renderAlphaTemplatePng(quoteText);
    final storagePath = 'quotes/${user.id}/quote_$todayIso.png';

    await Supabase.instance.client.storage.from('illustrations').uploadBinary(
          storagePath,
          pngBytes,
          fileOptions: const FileOptions(contentType: 'image/png', upsert: true),
        );

    final expiresAt = status == UserStatusKind.free
        ? null
        : DateTime.now().add(const Duration(hours: 2)).toUtc().toIso8601String();

    await Supabase.instance.client.from('profiles').update({
      'latest_quote_text': quoteText,
      'latest_quote_png_path': storagePath,
      'current_status': status.code,
      'status_label': status.defaultLabel,
      'status_expires_at': expiresAt,
      'custom_bg_hex': customBgHex,
    }).eq('id', user.id);
  }
}
