import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../services/supabase_sync_service.dart';

/// Google OAuth login screen (Supabase PKCE via `duocal://auth-callback`).
/// Compatible with Free Apple ID sideloading (no Sign in with Apple entitlement required).
class LoginScreen extends StatefulWidget {
  const LoginScreen({
    super.key,
    required this.onContinueOfflineDemo,
  });

  final VoidCallback onContinueOfflineDemo;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _loading = false;
  String? _error;

  Future<void> _signInWithGoogle() async {
    if (!SupabaseSyncService.isInitialized) {
      setState(() {
        _error = '此建置檔未注入 SUPABASE_URL / SUPABASE_ANON_KEY，請確認 Codemagic 的 supabase_prod 環境變數後重新建置 IPA。';
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      await Supabase.instance.client.auth.signInWithOAuth(
        OAuthProvider.google,
        redirectTo: kIsWeb ? null : 'duocal://auth-callback',
        authScreenLaunchMode: LaunchMode.externalApplication,
      );
    } catch (e) {
      if (mounted) {
        setState(() => _error = 'Google 登入啟動失敗，請確認 Supabase 與 Google OAuth 設定：$e');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF6F3EC),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Spacer(),
              Container(
                padding: const EdgeInsets.all(28),
                decoration: BoxDecoration(
                  color: const Color(0xFFFDFCF9),
                  borderRadius: BorderRadius.circular(28),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.06),
                      blurRadius: 18,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: const Column(
                  children: [
                    Icon(Icons.pets_rounded, size: 64, color: Color(0xFF1F1F1F)),
                    SizedBox(height: 16),
                    Text(
                      '雙人互動年曆',
                      style: TextStyle(
                        fontSize: 24,
                        fontWeight: FontWeight.w700,
                        color: Color(0xFF1F1F1F),
                      ),
                    ),
                    SizedBox(height: 8),
                    Text(
                      '每天一張專屬手繪劇情插畫、\n一句溫柔語錄，與你在乎的人同步日常。',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 14, color: Color(0xFF6E6A63), height: 1.5),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 32),

              FilledButton.icon(
                onPressed: _loading ? null : _signInWithGoogle,
                style: FilledButton.styleFrom(
                  backgroundColor: const Color(0xFF1F1F1F),
                  foregroundColor: const Color(0xFFFDFCF9),
                  padding: const EdgeInsets.symmetric(vertical: 16),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                ),
                icon: _loading
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Icon(Icons.login_rounded),
                label: const Text('使用 Google 帳號登入', style: TextStyle(fontSize: 16)),
              ),

              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(
                  _error!,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 12, color: Colors.redAccent),
                ),
              ],

              const SizedBox(height: 12),
              TextButton(
                onPressed: widget.onContinueOfflineDemo,
                child: const Text(
                  '先以單機預覽模式體驗',
                  style: TextStyle(color: Color(0xFF6E6A63)),
                ),
              ),
              const Spacer(),
            ],
          ),
        ),
      ),
    );
  }
}
