import 'package:flutter/foundation.dart';

enum UserStatusKind {
  free('free', '有空', '🟢'),
  busy('busy', '忙碌中', '🔴'),
  event('event', '活動中', '🎉'),
  studying('studying', '專注中', '📖'),
  resting('resting', '休息中', '🌙'),
  custom('custom', '自訂', '✨');

  const UserStatusKind(this.code, this.defaultLabel, this.emoji);
  final String code;
  final String defaultLabel;
  final String emoji;

  static UserStatusKind fromCode(String? code) {
    return UserStatusKind.values.firstWhere(
      (e) => e.code == code,
      orElse: () => UserStatusKind.free,
    );
  }
}

@immutable
class ThemeTokens {
  const ThemeTokens({
    required this.id,
    required this.name,
    required this.bgHex,
    required this.bgGradientEndHex,
    required this.inkHex,
    required this.mutedInkHex,
    required this.accentHex,
    this.frameStyle = 'none',
    this.holidayTag,
  });

  final String id;
  final String name;
  final String bgHex;
  final String bgGradientEndHex;
  final String inkHex;
  final String mutedInkHex;
  final String accentHex;
  final String frameStyle;
  final String? holidayTag;

  static const defaultPaper = ThemeTokens(
    id: 'default_paper',
    name: '極簡手繪白紙',
    bgHex: '#FDFCF9',
    bgGradientEndHex: '#F8F6F0',
    inkHex: '#1F1F1F',
    mutedInkHex: '#6E6A63',
    accentHex: '#E88D67',
  );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'bgHex': bgHex,
        'bgGradientEndHex': bgGradientEndHex,
        'inkHex': inkHex,
        'mutedInkHex': mutedInkHex,
        'accentHex': accentHex,
        'frameStyle': frameStyle,
        'holidayTag': holidayTag,
      };

  factory ThemeTokens.fromJson(Map<String, dynamic> json) => ThemeTokens(
        id: json['id'] as String? ?? 'default_paper',
        name: json['name'] as String? ?? '極簡手繪白紙',
        bgHex: json['bgHex'] as String? ?? '#FDFCF9',
        bgGradientEndHex: json['bgGradientEndHex'] as String? ?? '#F8F6F0',
        inkHex: json['inkHex'] as String? ?? '#1F1F1F',
        mutedInkHex: json['mutedInkHex'] as String? ?? '#6E6A63',
        accentHex: json['accentHex'] as String? ?? '#E88D67',
        frameStyle: json['frameStyle'] as String? ?? 'none',
        holidayTag: json['holidayTag'] as String?,
      );
}

@immutable
class WidgetTaskItem {
  const WidgetTaskItem({
    required this.id,
    required this.title,
    required this.isDone,
  });

  final String id;
  final String title;
  final bool isDone;

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'isDone': isDone,
      };
}

/// Shared JSON contract stored inside iOS App Group / Android Shared Storage
@immutable
class WidgetSnapshot {
  const WidgetSnapshot({
    required this.entryDate,
    required this.quoteText,
    required this.quotePngRelPath,
    required this.theme,
    this.illustrationPngRelPath,
    this.linkedSinceDate,
    this.linkedDays = 0,
    this.myName = '我',
    this.myStatus = UserStatusKind.free,
    this.myStatusLabel,
    this.myStatusExpiresAtIso,
    this.partnerName,
    this.partnerStatus,
    this.partnerStatusLabel,
    this.partnerStatusExpiresAtIso,
    this.latestCheerText,
    this.latestDoodlePngRelPath,
    this.pinnedTasks = const [],
    this.viewMode = 'dual',
    this.showLunar = true,
    this.pokeCountToday = 0,
  });

  final String entryDate; // YYYY-MM-DD
  final String quoteText;
  final String quotePngRelPath; // e.g. rendered/quote_2026-12-29.png
  final String? illustrationPngRelPath; // e.g. illustrations/2026-12-29.png
  final ThemeTokens theme;
  final String? linkedSinceDate; // YYYY-MM-DD
  final int linkedDays;
  final String myName;
  final UserStatusKind myStatus;
  final String? myStatusLabel;
  final String? myStatusExpiresAtIso;
  final String? partnerName;
  final UserStatusKind? partnerStatus;
  final String? partnerStatusLabel;
  final String? partnerStatusExpiresAtIso;
  final String? latestCheerText;
  final String? latestDoodlePngRelPath;
  final List<WidgetTaskItem> pinnedTasks;
  final String viewMode; // 'dual' | 'me' | 'partner'
  final bool showLunar;
  final int pokeCountToday;

  Map<String, dynamic> toJson() => {
        'entryDate': entryDate,
        'quoteText': quoteText,
        'quotePngRelPath': quotePngRelPath,
        'illustrationPngRelPath': illustrationPngRelPath,
        'theme': theme.toJson(),
        'linkedSinceDate': linkedSinceDate,
        'linkedDays': linkedDays,
        'myName': myName,
        'myStatus': myStatus.code,
        'myStatusLabel': myStatusLabel ?? myStatus.defaultLabel,
        'myStatusExpiresAtIso': myStatusExpiresAtIso,
        'partnerName': partnerName,
        'partnerStatus': partnerStatus?.code,
        'partnerStatusLabel': partnerStatusLabel ?? partnerStatus?.defaultLabel,
        'partnerStatusExpiresAtIso': partnerStatusExpiresAtIso,
        'latestCheerText': latestCheerText,
        'latestDoodlePngRelPath': latestDoodlePngRelPath,
        'pinnedTasks': pinnedTasks.map((t) => t.toJson()).toList(),
        'viewMode': viewMode,
        'showLunar': showLunar,
        'pokeCountToday': pokeCountToday,
      };
}
