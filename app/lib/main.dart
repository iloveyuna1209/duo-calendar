import 'dart:async';
import 'package:app_links/app_links.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'core/routing/deep_link_router.dart';
import 'features/ai_studio/ai_studio_screen.dart';
import 'features/auth/login_screen.dart';
import 'features/calendar_home/calendar_home_screen.dart';
import 'features/compose/doodle_canvas.dart';
import 'services/supabase_sync_service.dart';

bool _supabaseReady = false;

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  const supabaseAnonKey = String.fromEnvironment('SUPABASE_ANON_KEY');
  if (supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty) {
    await Supabase.initialize(
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    );
    _supabaseReady = true;
  }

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
      home: const _AuthGate(),
    );
  }
}

class _AuthGate extends StatefulWidget {
  const _AuthGate();

  @override
  State<_AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<_AuthGate> {
  bool _offlineDemo = false;
  StreamSubscription<AuthState>? _authSub;

  @override
  void initState() {
    super.initState();
    if (_supabaseReady) {
      _authSub = Supabase.instance.client.auth.onAuthStateChange.listen((_) {
        if (mounted) setState(() {});
      });
    }
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = SupabaseSyncService.currentUser != null;
    if (signedIn || _offlineDemo) {
      return const _RootShell();
    }
    return LoginScreen(
      onContinueOfflineDemo: () => setState(() => _offlineDemo = true),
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
  StreamSubscription<Uri>? _linkSub;

  static const _pages = [
    CalendarHomeScreen(),
    AiStudioScreen(),
    DoodleCheerScreen(),
  ];

  @override
  void initState() {
    super.initState();
    final appLinks = AppLinks();
    _linkSub = appLinks.uriLinkStream.listen(_handleDeepLink);
  }

  void _handleDeepLink(Uri uri) {
    final route = DeepLinkRoute.parse(uri);
    if (!mounted) return;
    switch (route.destination) {
      case DeepLinkDestination.aiStudio:
        setState(() => _index = 1);
      case DeepLinkDestination.composeCheer:
      case DeepLinkDestination.composeTasks:
        setState(() => _index = 2);
      case DeepLinkDestination.home:
      case DeepLinkDestination.milestones:
        setState(() => _index = 0);
    }
  }

  @override
  void dispose() {
    _linkSub?.cancel();
    super.dispose();
  }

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
