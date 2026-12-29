import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'core/bridge/widget_sync_bridge.dart';
import 'features/ai_studio/ai_studio_screen.dart';
import 'features/calendar_home/calendar_home_screen.dart';
import 'features/compose/doodle_canvas.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  const supabaseAnonKey = String.fromEnvironment('SUPABASE_ANON_KEY');
  if (supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty) {
    await Supabase.initialize(url: supabaseUrl, anonKey: supabaseAnonKey);
  }

  await WidgetSyncBridge.initialize();
  runApp(const ProviderScope(child: DuoCalendarApp()));
}

class DuoCalendarApp extends StatelessWidget {
  const DuoCalendarApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '雙人互動年曆',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        scaffoldBackgroundColor: const Color(0xFFF6F3EC),
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFE88D67),
          surface: const Color(0xFFFDFCF9),
        ),
      ),
      home: const _RootShell(),
    );
  }
}

class _RootShell extends StatefulWidget {
  const _RootShell();

  @override
  State<_RootShell> createState() => _RootShellState();
}

class _RootShellState extends State<_RootShell> {
  int _index = 0;

  static const _pages = [
    CalendarHomeScreen(),
    AiStudioScreen(),
    DoodleCheerScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _index, children: _pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (i) => setState(() => _index = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.calendar_today_outlined), label: '今日年曆'),
          NavigationDestination(icon: Icon(Icons.auto_awesome_outlined), label: 'AI 前處理'),
          NavigationDestination(icon: Icon(Icons.draw_outlined), label: '打氣便利貼'),
        ],
      ),
    );
  }
}
