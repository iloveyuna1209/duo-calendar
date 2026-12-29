import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../core/renderer/flood_fill_cutout.dart';

/// App-side AI Pre-flight Studio:
/// Feeds ONLY `quote_text` (+ optional `holiday_tag`) into Supabase Edge Function
/// (`gemini-3.8-flash` director + `gemini-nano-banana-3` multi-ref image gen),
/// runs outer Flood-Fill cutout (keeping white character bodies opaque),
/// previews inside realistic Widget card, then approves & syncs to Widget.
class AiStudioScreen extends StatefulWidget {
  const AiStudioScreen({super.key});

  @override
  State<AiStudioScreen> createState() => _AiStudioScreenState();
}

class _AiStudioScreenState extends State<AiStudioScreen> {
  final _quoteController = TextEditingController(
    text: '今天的你已經很努力了，記得拍拍自己。',
  );
  String? _selectedHolidayTag;
  bool _applyOuterCutout = true;
  bool _isGenerating = false;
  Uint8List? _rawBytes;
  Uint8List? _processedBytes;
  String? _statusMessage;

  static const _holidayOptions = <String?, String>{
    null: '無（一般日）',
    'lunar_new_year': '農曆新年',
    'valentines': '情人節',
    'mid_autumn': '中秋節',
    'christmas': '聖誕節',
    'anniversary': '專屬紀念日',
    'birthday': '生日',
  };

  @override
  void dispose() {
    _quoteController.dispose();
    super.dispose();
  }

  Future<void> _generateDraft({bool isReroll = false}) async {
    setState(() {
      _isGenerating = true;
      _statusMessage = '正在呼叫 gemini-3.8-flash 編排場景與 gemini-nano-banana-3 繪製…';
    });

    try {
      final todayIso = DateTime.now().toIso8601String().substring(0, 10);
      final resp = await Supabase.instance.client.functions.invoke(
        'generate-daily-scene',
        body: {
          'entry_date': todayIso,
          'quote_text': _quoteController.text.trim(),
          'holiday_tag': _selectedHolidayTag,
          'is_reroll': isReroll,
        },
      );

      final data = resp.data as Map<String, dynamic>?;
      final rawPath = data?['raw_image_path'] as String?;
      if (rawPath == null) {
        throw StateError('Edge function returned no raw_image_path');
      }

      final bytes = await Supabase.instance.client.storage
          .from('illustrations')
          .download(rawPath);

      final processed = _applyOuterCutout
          ? FloodFillCutout.removeOuterWhiteBackground(bytes)
          : bytes;

      setState(() {
        _rawBytes = bytes;
        _processedBytes = processed;
        _statusMessage =
            '生成完成（剩餘重抽 ${data?['rerolls_remaining'] ?? 0} 次）— 確認無誤即可套用至 Widget';
      });
    } catch (e) {
      setState(() {
        _statusMessage = '請先設定 SUPABASE_URL 與 GEMINI_API_KEY（錯誤：$e）';
      });
    } finally {
      setState(() => _isGenerating = false);
    }
  }

  void _toggleCutout(bool value) {
    setState(() {
      _applyOuterCutout = value;
      if (_rawBytes != null) {
        _processedBytes = value
            ? FloodFillCutout.removeOuterWhiteBackground(_rawBytes!)
            : _rawBytes;
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'AI 劇情前處理工作室',
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 6),
          const Text(
            '僅輸入今日語錄（＋選配節日標籤），生圖去背預覽穩定後再推送至桌面小工具。',
            style: TextStyle(fontSize: 13, color: Colors.black54),
          ),
          const SizedBox(height: 16),

          TextField(
            controller: _quoteController,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: '今日語錄（純畫面參考，AI 嚴格禁字）',
              border: OutlineInputBorder(),
              filled: true,
              fillColor: Colors.white,
            ),
          ),
          const SizedBox(height: 12),

          DropdownButtonFormField<String?>(
            initialValue: _selectedHolidayTag,
            decoration: const InputDecoration(
              labelText: '節日標籤（選配）',
              border: OutlineInputBorder(),
              filled: true,
              fillColor: Colors.white,
            ),
            items: _holidayOptions.entries
                .map((e) => DropdownMenuItem(value: e.key, child: Text(e.value)))
                .toList(),
            onChanged: (v) => setState(() => _selectedHolidayTag = v),
          ),

          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('外圍白底透明去背（保留角色內部白填色）'),
            subtitle: const Text('讓插畫自然融入自訂底色與節日漸層'),
            value: _applyOuterCutout,
            onChanged: _toggleCutout,
          ),

          const SizedBox(height: 8),
          Container(
            height: 240,
            decoration: BoxDecoration(
              color: const Color(0xFFFFF5E8),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.black12),
            ),
            alignment: Alignment.center,
            child: _isGenerating
                ? const CircularProgressIndicator()
                : _processedBytes != null
                    ? Image.memory(_processedBytes!, fit: BoxFit.contain)
                    : const Text('尚未生成預覽圖', style: TextStyle(color: Colors.black45)),
          ),

          if (_statusMessage != null) ...[
            const SizedBox(height: 10),
            Text(_statusMessage!, style: const TextStyle(fontSize: 12, color: Colors.black87)),
          ],

          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: _isGenerating ? null : () => _generateDraft(isReroll: _rawBytes != null),
                  icon: Icon(_rawBytes == null ? Icons.auto_awesome : Icons.refresh),
                  label: Text(_rawBytes == null ? '生成今日劇情圖' : '重抽一張'),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _processedBytes == null ? null : () {},
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('套用至小工具'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
