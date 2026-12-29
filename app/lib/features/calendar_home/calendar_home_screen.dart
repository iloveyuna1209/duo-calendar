import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../core/engines/contrast_helper.dart';
import '../../core/engines/linked_days_calculator.dart';
import '../../core/engines/lunar_calendar.dart';
import '../../core/models/models.dart';
import '../../services/supabase_sync_service.dart';

/// Home screen showing a faithful live preview of the iOS systemLarge
/// hand-drawn desk calendar card + Free-Apple-ID Widget Sync Code bar.
class CalendarHomeScreen extends StatefulWidget {
  const CalendarHomeScreen({super.key});

  @override
  State<CalendarHomeScreen> createState() => _CalendarHomeScreenState();
}

class _CalendarHomeScreenState extends State<CalendarHomeScreen> {
  UserStatusKind _myStatus = UserStatusKind.free;
  String _customBgHex = '#FDFCF9';
  int _pokeBounceTick = 0;
  String? _widgetSyncCode;
  bool _syncing = false;

  static const _todayQuote = '慢慢來也沒關係，每一步都在算數。';

  static const _presetColors = [
    '#FDFCF9', // 手繪白紙
    '#FFF5E8', // 暖奶油
    '#F2F7F1', // 鼠尾草綠
    '#FFF1F4', // 淡櫻粉
    '#EEF3FA', // 晴空藍
    '#232B42', // 月夜深藍（測試 WCAG 自動白墨水）
  ];

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  Future<void> _loadProfile() async {
    final profile = await SupabaseSyncService.fetchMyProfile();
    if (!mounted || profile == null) return;
    setState(() {
      _widgetSyncCode = profile['widget_sync_code'] as String?;
      _myStatus = UserStatusKind.fromCode(profile['current_status'] as String?);
      _customBgHex = profile['custom_bg_hex'] as String? ?? '#FDFCF9';
    });
  }

  Future<void> _syncNow() async {
    if (SupabaseSyncService.currentUser == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('目前為單機預覽模式，登入 Google 帳號後即可同步至 iPhone Widget')),
      );
      return;
    }

    setState(() => _syncing = true);
    try {
      await SupabaseSyncService.syncWidgetStateToCloud(
        quoteText: _todayQuote,
        status: _myStatus,
        customBgHex: _customBgHex,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('已預繪手寫語錄 PNG 並同步至雲端，iPhone Widget 刷新即可顯示！')),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('同步失敗：$e')),
      );
    } finally {
      if (mounted) setState(() => _syncing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final monthAbbrev = DateFormat('MMM.').format(now).toUpperCase();
    final lunar = LunarCalendar.fromSolar(now);
    final weekday = LunarCalendar.weekdayTraditional(now);
    final linkedDays = LinkedDaysCalculator.computeDays(
      linkedSince: now.subtract(const Duration(days: 41)),
      today: now,
    );

    final ink = ContrastHelper.autoInkForBackground(_customBgHex);
    final bgColor = Color(0xFF000000 | ContrastHelper.parseHexToRgb(_customBgHex));
    final inkColor = Color(0xFF000000 | ContrastHelper.parseHexToRgb(ink.inkHex));
    final mutedColor = Color(0xFF000000 | ContrastHelper.parseHexToRgb(ink.mutedInkHex));

    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                '雙人互動年曆',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
              Row(
                children: [
                  Chip(
                    label: Text('🔥 連動第 $linkedDays 天'),
                    backgroundColor: const Color(0xFFFFEFE6),
                  ),
                  if (SupabaseSyncService.currentUser != null)
                    IconButton(
                      tooltip: '登出 Google',
                      icon: const Icon(Icons.logout_rounded, size: 20),
                      onPressed: () => Supabase.instance.client.auth.signOut(),
                    ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),

          // Widget Sync Code Banner (Free Apple ID / No-App-Group Bridge)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Colors.black12),
            ),
            child: Row(
              children: [
                const Icon(Icons.widgets_outlined, size: 20, color: Color(0xFFE88D67)),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'iPhone 小工具綁定碼（長按桌面 Widget → 編輯小工具貼上）',
                        style: TextStyle(fontSize: 11, color: Colors.black54),
                      ),
                      Text(
                        _widgetSyncCode ?? '登入 Google 後自動產生 8 碼',
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          letterSpacing: 1.5,
                        ),
                      ),
                    ],
                  ),
                ),
                if (_widgetSyncCode != null)
                  IconButton(
                    tooltip: '複製綁定碼',
                    icon: const Icon(Icons.copy_rounded, size: 18),
                    onPressed: () {
                      Clipboard.setData(ClipboardData(text: _widgetSyncCode!));
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('已複製 Widget 綁定碼')),
                      );
                    },
                  ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // Faithful systemLarge Widget Preview Card
          AspectRatio(
            aspectRatio: 1,
            child: AnimatedContainer(
              duration: const Duration(milliseconds: 250),
              decoration: BoxDecoration(
                color: bgColor,
                borderRadius: BorderRadius.circular(28),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.08),
                    blurRadius: 20,
                    offset: const Offset(0, 8),
                  ),
                ],
              ),
              padding: const EdgeInsets.all(22),
              child: Column(
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.baseline,
                        textBaseline: TextBaseline.alphabetic,
                        children: [
                          Text(
                            monthAbbrev,
                            style: TextStyle(
                              fontSize: 22,
                              fontWeight: FontWeight.w500,
                              color: inkColor,
                            ),
                          ),
                          const SizedBox(width: 6),
                          Text(
                            '${now.day}',
                            style: TextStyle(
                              fontSize: 44,
                              fontWeight: FontWeight.w600,
                              height: 1.0,
                              color: inkColor,
                            ),
                          ),
                        ],
                      ),
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Text(weekday, style: TextStyle(fontSize: 13, color: mutedColor)),
                          if (lunar != null)
                            Text(
                              lunar.formatTraditional(),
                              style: TextStyle(fontSize: 13, color: mutedColor),
                            ),
                        ],
                      ),
                    ],
                  ),

                  Expanded(
                    child: GestureDetector(
                      onTap: () => setState(() => _pokeBounceTick++),
                      child: Center(
                        child: AnimatedScale(
                          key: ValueKey(_pokeBounceTick),
                          scale: _pokeBounceTick.isEven ? 1.0 : 1.06,
                          duration: const Duration(milliseconds: 220),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.pets_rounded, size: 78, color: inkColor),
                              const SizedBox(height: 6),
                              Text(
                                '（點我戳一下 · AI 前處理工作室產出圖將顯示於此）',
                                style: TextStyle(fontSize: 11, color: mutedColor),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),

                  Text(
                    _todayQuote,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontFamily: 'HandwrittenTC',
                      fontSize: 22,
                      color: inkColor,
                      letterSpacing: 1.1,
                    ),
                  ),
                  const SizedBox(height: 10),

                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      _StatusBadge(
                        text: '我 ${_myStatus.emoji} ${_myStatus.defaultLabel}',
                        inkColor: inkColor,
                      ),
                      const SizedBox(width: 8),
                      _StatusBadge(text: 'TA 🟢 有空', inkColor: inkColor),
                    ],
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: _syncing ? null : _syncNow,
            icon: _syncing
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                  )
                : const Icon(Icons.cloud_upload_outlined),
            label: const Text('預繪手寫字 PNG 並同步到 iPhone Widget'),
          ),

          const SizedBox(height: 20),
          const Text('快速切換狀態', style: TextStyle(fontWeight: FontWeight.w600)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: UserStatusKind.values
                .where((s) => s != UserStatusKind.custom)
                .map(
                  (s) => ChoiceChip(
                    label: Text('${s.emoji} ${s.defaultLabel}'),
                    selected: _myStatus == s,
                    onSelected: (_) => setState(() => _myStatus = s),
                  ),
                )
                .toList(),
          ),

          const SizedBox(height: 20),
          const Text(
            '自訂小工具背景色（自動 WCAG 墨水對比）',
            style: TextStyle(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 10),
          Row(
            children: _presetColors.map((hex) {
              final c = Color(0xFF000000 | ContrastHelper.parseHexToRgb(hex));
              final selected = hex == _customBgHex;
              return GestureDetector(
                onTap: () => setState(() => _customBgHex = hex),
                child: Container(
                  width: 36,
                  height: 36,
                  margin: const EdgeInsets.only(right: 10),
                  decoration: BoxDecoration(
                    color: c,
                    shape: BoxShape.circle,
                    border: Border.all(
                      color: selected ? const Color(0xFFE88D67) : Colors.black26,
                      width: selected ? 3 : 1,
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ),
    );
  }
}

class _StatusBadge extends StatelessWidget {
  const _StatusBadge({required this.text, required this.inkColor});

  final String text;
  final Color inkColor;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: inkColor.withValues(alpha: 0.2)),
      ),
      child: Text(text, style: TextStyle(fontSize: 12, color: inkColor)),
    );
  }
}
