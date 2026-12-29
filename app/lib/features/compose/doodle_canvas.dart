import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';

class DoodleStroke {
  DoodleStroke({required this.points, required this.color, required this.width});
  final List<Offset> points;
  final Color color;
  final double width;
}

/// Hand-drawn cheer note (手繪便利貼) canvas supporting smooth quadratic Bezier
/// curves and exporting compact transparent PNGs directly to partner's Widget.
class DoodleCheerScreen extends StatefulWidget {
  const DoodleCheerScreen({super.key});

  @override
  State<DoodleCheerScreen> createState() => _DoodleCheerScreenState();
}

class _DoodleCheerScreenState extends State<DoodleCheerScreen> {
  final List<DoodleStroke> _strokes = [];
  Color _activeColor = const Color(0xFF1F1F1F);
  final double _strokeWidth = 4.0;
  final _cheerTextController = TextEditingController();

  static const _inkPalette = [
    Color(0xFF1F1F1F),
    Color(0xFFD95D7E),
    Color(0xFFE07A5F),
    Color(0xFF4A8B5C),
    Color(0xFF3D5A80),
  ];

  @override
  void dispose() {
    _cheerTextController.dispose();
    super.dispose();
  }

  Future<Uint8List> exportTransparentPng(Size size) async {
    final recorder = ui.PictureRecorder();
    final canvas = ui.Canvas(recorder);
    _DoodlePainter(_strokes).paint(canvas, size);
    final picture = recorder.endRecording();
    final img = await picture.toImage(size.width.ceil(), size.height.ceil());
    final data = await img.toByteData(format: ui.ImageByteFormat.png);
    img.dispose();
    return data!.buffer.asUint8List();
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              '寫給對方的打氣 & 手繪便利貼',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _cheerTextController,
              maxLength: 60,
              decoration: const InputDecoration(
                hintText: '寫一句今日打氣話語…（會同步到對方桌面 Widget）',
                border: OutlineInputBorder(),
                filled: true,
                fillColor: Colors.white,
              ),
            ),
            const SizedBox(height: 8),
            Expanded(
              child: Container(
                decoration: BoxDecoration(
                  color: const Color(0xFFFDFCF9),
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: Colors.black12),
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(20),
                  child: GestureDetector(
                    onPanStart: (d) {
                      setState(() {
                        _strokes.add(
                          DoodleStroke(
                            points: [d.localPosition],
                            color: _activeColor,
                            width: _strokeWidth,
                          ),
                        );
                      });
                    },
                    onPanUpdate: (d) {
                      setState(() {
                        _strokes.last.points.add(d.localPosition);
                      });
                    },
                    child: CustomPaint(
                      painter: _DoodlePainter(_strokes),
                      size: Size.infinite,
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                ..._inkPalette.map((c) {
                  final selected = c == _activeColor;
                  return GestureDetector(
                    onTap: () => setState(() => _activeColor = c),
                    child: Container(
                      width: 28,
                      height: 28,
                      margin: const EdgeInsets.only(right: 8),
                      decoration: BoxDecoration(
                        color: c,
                        shape: BoxShape.circle,
                        border: selected
                            ? Border.all(color: const Color(0xFFE88D67), width: 3)
                            : null,
                      ),
                    ),
                  );
                }),
                const Spacer(),
                IconButton(
                  tooltip: '復原',
                  onPressed: _strokes.isEmpty
                      ? null
                      : () => setState(() => _strokes.removeLast()),
                  icon: const Icon(Icons.undo),
                ),
                IconButton(
                  tooltip: '清除',
                  onPressed: _strokes.isEmpty
                      ? null
                      : () => setState(() => _strokes.clear()),
                  icon: const Icon(Icons.delete_outline),
                ),
              ],
            ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: () async {
                final png = await exportTransparentPng(const Size(600, 360));
                if (!context.mounted) return;
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(content: Text('已匯出透明手繪便利貼（${(png.length / 1024).toStringAsFixed(1)} KB）')),
                );
              },
              icon: const Icon(Icons.send_rounded),
              label: const Text('傳送到對方小工具'),
            ),
          ],
        ),
      ),
    );
  }
}

class _DoodlePainter extends CustomPainter {
  _DoodlePainter(this.strokes);
  final List<DoodleStroke> strokes;

  @override
  void paint(Canvas canvas, Size size) {
    for (final s in strokes) {
      if (s.points.isEmpty) continue;
      final paint = Paint()
        ..color = s.color
        ..strokeWidth = s.width
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round
        ..style = PaintingStyle.stroke;

      if (s.points.length == 1) {
        canvas.drawCircle(s.points.first, s.width / 2, paint..style = PaintingStyle.fill);
        continue;
      }

      final path = Path()..moveTo(s.points.first.dx, s.points.first.dy);
      for (var i = 1; i < s.points.length - 1; i++) {
        final mid = Offset(
          (s.points[i].dx + s.points[i + 1].dx) / 2,
          (s.points[i].dy + s.points[i + 1].dy) / 2,
        );
        path.quadraticBezierTo(s.points[i].dx, s.points[i].dy, mid.dx, mid.dy);
      }
      path.lineTo(s.points.last.dx, s.points.last.dy);
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _DoodlePainter oldDelegate) => true;
}
