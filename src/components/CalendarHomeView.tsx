import {
  Award,
  BookOpen,
  Flame,
  Hand,
  LogOut,
  Maximize2,
  Palette,
  PenTool,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatLunarTraditional,
  monthAbbrevEn,
  solarToLunar,
  weekdayTraditional,
} from '../core/engines/lunarCalendar';
import { computeLinkedDays } from '../core/engines/linkedDaysCalculator';
import { resolveTheme, selectDailyQuote } from '../core/engines/holidayRuleEngine';
import {
  formatLocalIsoDate,
  MOOD_OPTIONS,
  parseIsoDateLocal,
  PRESET_BG_COLORS,
  resolveEffectiveStatus,
  USER_STATUSES,
  type DailyEntry,
  type DailyIllustration,
  type MoodCode,
  type QuoteEntry,
  type ReactionCode,
  type ReactionTargetType,
  type ThemeRuleEntry,
  type ThemeTokens,
  type UserProfile,
  type UserStatusCode,
  type ViewMode,
} from '../core/models';
import holidayThemesJson from '../data/holiday_themes.json';
import quotesPunJson from '../data/quotes_pun.json';
import quotesWarmJson from '../data/quotes_warm.json';
import type { DuoWorkspaceState } from '../services/duoService';
import { HandDrawnHeartSvg, MoodIcon, StatusIcon } from './CustomIcons';
import {
  IllustrationLightbox,
  type IllustrationZoomTarget,
} from './IllustrationLightbox';
import { InstallBanner } from './InstallBanner';
import { ReactionBar } from './ReactionBar';

const THEME_CATALOG = holidayThemesJson as ThemeRuleEntry[];
const ALL_QUOTES: QuoteEntry[] = [
  ...(quotesWarmJson as QuoteEntry[]),
  ...(quotesPunJson as QuoteEntry[]),
];

interface CalendarHomeViewProps {
  workspace: DuoWorkspaceState;
  isDemoMode: boolean;
  onStatusChange: (status: UserStatusCode, customLabel?: string) => Promise<void>;
  onBgColorChange: (hex: string) => Promise<void>;
  onViewModeChange: (mode: ViewMode) => Promise<void>;
  onPoke: () => Promise<boolean>;
  onSimulatePartnerPokeBack?: () => void;
  onAddWin: (title: string) => Promise<void>;
  onDeleteWin: (taskId: string) => Promise<void>;
  onSaveEntry: (entry: {
    mood: MoodCode | null;
    reflection: string;
  }) => Promise<void>;
  onToggleReaction: (
    targetType: ReactionTargetType,
    targetId: string,
    code: ReactionCode,
  ) => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigate: (page: 'memoir' | 'doodle' | 'settings') => void;
}

export function CalendarHomeView({
  workspace,
  isDemoMode,
  onStatusChange,
  onBgColorChange,
  onViewModeChange,
  onPoke,
  onSimulatePartnerPokeBack,
  onAddWin,
  onDeleteWin,
  onSaveEntry,
  onToggleReaction,
  onSignOut,
  onNavigate,
}: CalendarHomeViewProps) {
  const {
    profile,
    partner,
    room,
    anniversaries,
    myIllustration,
    partnerIllustration,
    interactions,
    latestPoke,
    tasks,
    partnerTasks,
    entry,
    partnerEntry,
    reactions,
  } = workspace;

  const [now, setNow] = useState(() => new Date());

  // Automatically roll over date & re-evaluate 2h status expiration across midnight / tab resume
  useEffect(() => {
    const syncClock = () => setNow(new Date());
    const timer = window.setInterval(syncClock, 60_000);
    const onVis = () => {
      if (document.visibilityState === 'visible') syncClock();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const nowMs = now.getTime();
  const todayIso = useMemo(() => formatLocalIsoDate(now), [now]);
  const reactionUserNames = useMemo(() => {
    const map: Record<string, string> = { [profile.id]: profile.display_name };
    if (partner) map[partner.id] = partner.display_name;
    return map;
  }, [profile.id, profile.display_name, partner]);
  const lunar = useMemo(() => solarToLunar(now), [now]);
  const myEffectiveStatus = useMemo(
    () => resolveEffectiveStatus(profile, nowMs),
    [profile, nowMs],
  );

  const linkedDays = useMemo(
    () => computeLinkedDays(parseIsoDateLocal(room?.linked_since_date), now),
    [room?.linked_since_date, now],
  );

  // If not paired with a partner, always render solo personal calendar
  const effectiveViewMode: ViewMode = partner ? profile.widget_view_mode ?? 'dual' : 'me';

  // Independent theme for MY calendar
  const myTheme = useMemo(
    () =>
      resolveTheme({
        date: now,
        catalog: THEME_CATALOG,
        anniversaries,
        pairAnniversary: parseIsoDateLocal(room?.anniversary_date),
        myBirthday: parseIsoDateLocal(profile.birthday),
        linkedDays,
        userCustomBgHex: profile.custom_bg_hex,
      }),
    [now, anniversaries, room?.anniversary_date, profile.birthday, linkedDays, profile.custom_bg_hex],
  );

  // Independent theme for PARTNER's calendar
  const partnerTheme = useMemo(() => {
    if (!partner) return null;
    return resolveTheme({
      date: now,
      catalog: THEME_CATALOG,
      anniversaries,
      pairAnniversary: parseIsoDateLocal(room?.anniversary_date),
      myBirthday: parseIsoDateLocal(partner.birthday),
      linkedDays,
      userCustomBgHex: partner.custom_bg_hex,
    });
  }, [partner, now, anniversaries, room?.anniversary_date, linkedDays]);

  // Independent deterministic daily quote for ME
  const myQuote = useMemo(() => {
    if (myIllustration?.quote_text_snapshot) return myIllustration.quote_text_snapshot;
    return selectDailyQuote({
      dateIso: todayIso,
      quotes: ALL_QUOTES,
      holidayTag: myTheme.holidayTag,
      scopeSeed: profile.id,
      quoteStyle: profile.quote_style ?? 'motivation_warm',
    }).text;
  }, [
    myIllustration?.quote_text_snapshot,
    todayIso,
    myTheme.holidayTag,
    profile.id,
    profile.quote_style,
  ]);

  // Independent deterministic daily quote for PARTNER
  const partnerQuote = useMemo(() => {
    if (!partner || !partnerTheme) return '';
    if (partnerIllustration?.quote_text_snapshot) return partnerIllustration.quote_text_snapshot;
    return selectDailyQuote({
      dateIso: todayIso,
      quotes: ALL_QUOTES,
      holidayTag: partnerTheme.holidayTag,
      scopeSeed: partner.id,
      quoteStyle: partner.quote_style ?? 'motivation_warm',
    }).text;
  }, [partner, partnerTheme, partnerIllustration?.quote_text_snapshot, todayIso]);

  // Turn-taking poke rule
  const waitingForPartnerPokeBack = Boolean(
    partner && latestPoke && latestPoke.sender_id === profile.id,
  );
  const partnerPokedMeWaitingReply = Boolean(
    partner && latestPoke && latestPoke.sender_id !== profile.id,
  );

  // One-shot bounce & burst animation right when poking partner mascot
  const [partnerBouncing, setPartnerBouncing] = useState(false);
  const [pokeBurstKey, setPokeBurstKey] = useState(0);
  const [zoomTarget, setZoomTarget] = useState<IllustrationZoomTarget | null>(null);
  const pokeBounceTimerRef = useRef<number | null>(null);
  const pokeBurstTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pokeBounceTimerRef.current !== null) window.clearTimeout(pokeBounceTimerRef.current);
      if (pokeBurstTimerRef.current !== null) window.clearTimeout(pokeBurstTimerRef.current);
    };
  }, []);

  // Custom status inline input
  const [customStatusDraft, setCustomStatusDraft] = useState(
    myEffectiveStatus.code === 'custom' ? myEffectiveStatus.label : '',
  );

  useEffect(() => {
    setCustomStatusDraft(myEffectiveStatus.code === 'custom' ? myEffectiveStatus.label : '');
  }, [myEffectiveStatus.code, myEffectiveStatus.label]);

  // Daily shared wins & mood journal state
  const [newWinTitle, setNewWinTitle] = useState('');
  const [moodDraft, setMoodDraft] = useState<MoodCode | null>(entry?.mood ?? null);
  const [reflectionDraft, setReflectionDraft] = useState(entry?.reflection ?? '');
  const [savingJournal, setSavingJournal] = useState(false);

  useEffect(() => {
    setMoodDraft(entry?.mood ?? null);
    setReflectionDraft(entry?.reflection ?? '');
  }, [entry?.mood, entry?.reflection]);

  const todayPokes = useMemo(
    () => interactions.filter((i) => i.kind === 'poke').length,
    [interactions],
  );

  const latestPartnerCheer = useMemo(
    () =>
      interactions.find(
        (i) =>
          (i.kind === 'cheer_text' || i.kind === 'cheer_doodle') &&
          (partner ? i.sender_id === partner.id : true),
      ) ?? interactions.find((i) => i.kind === 'cheer_text' || i.kind === 'cheer_doodle'),
    [interactions, partner],
  );

  const handleTapPartnerMascot = async () => {
    const ok = await onPoke();
    if (ok) {
      if (pokeBounceTimerRef.current !== null) window.clearTimeout(pokeBounceTimerRef.current);
      if (pokeBurstTimerRef.current !== null) window.clearTimeout(pokeBurstTimerRef.current);
      setPartnerBouncing(true);
      setPokeBurstKey((k) => k + 1);
      pokeBounceTimerRef.current = window.setTimeout(() => {
        setPartnerBouncing(false);
        pokeBounceTimerRef.current = null;
      }, 320);
      pokeBurstTimerRef.current = window.setTimeout(() => {
        setPokeBurstKey(0);
        pokeBurstTimerRef.current = null;
      }, 1250);
    }
  };

  const handleSubmitWin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newWinTitle.trim();
    if (!trimmed) return;
    setNewWinTitle('');
    await onAddWin(trimmed);
  };

  const handleSaveJournal = async () => {
    setSavingJournal(true);
    try {
      await onSaveEntry({
        mood: moodDraft,
        reflection: reflectionDraft,
      });
    } finally {
      setSavingJournal(false);
    }
  };

  const renderMoodBadge = (e: DailyEntry | null) => {
    if (!e?.mood) return null;
    const found = MOOD_OPTIONS.find((m) => m.code === e.mood);
    if (!found) return null;
    return (
      <span className="inline-icon-text">
        <MoodIcon code={found.code} size={13} />
        {found.label}
      </span>
    );
  };

  const renderIndependentCalendarCard = (opts: {
    owner: UserProfile;
    isPartnerCard: boolean;
    theme: ThemeTokens;
    illustration: DailyIllustration | null;
    quote: string;
    compact: boolean;
  }) => {
    const { owner, isPartnerCard, theme, illustration, quote, compact } = opts;
    const effectiveStatus = resolveEffectiveStatus(owner, nowMs);
    const fallbackSrc = isPartnerCard ? '/images/demo-rabbit.svg' : '/images/demo-bear.svg';
    const imageSrc = illustration?.signed_image_url || fallbackSrc;

    const openZoom = () =>
      setZoomTarget({
        imageUrl: imageSrc,
        ownerName: owner.display_name,
        dateIso: todayIso,
        quote,
        bgHex: theme.bgHex,
        bgGradientEndHex: theme.bgGradientEndHex,
      });

    return (
      <section
        key={owner.id}
        className={`calendar-card frame-${theme.frameStyle} ${compact ? 'calendar-card-dual' : ''}`}
        aria-label={`${owner.display_name} 的今日年曆`}
        style={{
          background:
            theme.bgHex === theme.bgGradientEndHex
              ? theme.bgHex
              : `linear-gradient(155deg, ${theme.bgHex} 0%, ${theme.bgGradientEndHex} 100%)`,
          color: theme.inkHex,
        }}
      >
        {/* Owner identification strip when viewing dual or partner */}
        {(compact || isPartnerCard) && (
          <div className="card-owner-strip" style={{ color: theme.mutedInkHex }}>
            <span
              className="owner-pill"
              style={{ borderColor: `${theme.inkHex}26`, color: theme.inkHex }}
            >
              <User size={11} />
              {compact
                ? isPartnerCard
                  ? owner.display_name
                  : `我 · ${owner.display_name}`
                : isPartnerCard
                  ? `${owner.display_name} 的年曆`
                  : `我的年曆 · ${owner.display_name}`}
            </span>
          </div>
        )}

        <div className="calendar-card-top">
          <div className="date-lockup">
            <span className="date-month">{monthAbbrevEn(now)}</span>
            <span className="date-day">{now.getDate()}</span>
          </div>

          <div className="date-meta-right" style={{ color: theme.mutedInkHex }}>
            <span className="date-weekday">{weekdayTraditional(now)}</span>
            {profile.show_lunar && lunar && (
              <span className="date-lunar">{formatLunarTraditional(lunar)}</span>
            )}
            {theme.id !== 'default_paper' && theme.id !== 'user_custom' && (
              <span className="theme-tag-badge" style={{ color: theme.accentHex }}>
                {theme.name}
              </span>
            )}
          </div>
        </div>

        {isPartnerCard ? (
          <div
            className={`vignette-stage ${partnerBouncing ? 'bouncing' : ''} ${
              waitingForPartnerPokeBack ? 'poke-locked' : ''
            }`}
            style={{ color: theme.mutedInkHex }}
          >
            {pokeBurstKey > 0 && (
              <span key={pokeBurstKey} className="poke-burst">
                <Sparkles size={13} />
                輕輕戳了 {owner.display_name} 一下！
              </span>
            )}
            <button
              type="button"
              className="vignette-img-btn"
              onClick={openZoom}
              aria-label={`放大檢視 ${owner.display_name} 的今日插畫`}
              title="點擊放大並儲存插畫"
            >
              <img
                src={imageSrc}
                alt={`${owner.display_name} 的今日專屬手繪插畫`}
                className="vignette-img"
              />
              <span className="vignette-zoom-badge" aria-hidden="true">
                <Maximize2 size={11} />
              </span>
            </button>
            <button
              id="btn-poke-mascot"
              type="button"
              className={`poke-action-pill ${
                waitingForPartnerPokeBack ? 'locked' : partnerPokedMeWaitingReply ? 'incoming' : ''
              }`}
              onClick={handleTapPartnerMascot}
              style={{
                borderColor: partnerPokedMeWaitingReply
                  ? `${theme.accentHex}66`
                  : `${theme.inkHex}26`,
                color: partnerPokedMeWaitingReply ? theme.accentHex : theme.mutedInkHex,
              }}
            >
              {waitingForPartnerPokeBack ? (
                <>
                  <Hand size={11} />
                  {compact ? '等待對方回戳中' : `等待 ${owner.display_name} 回戳`}
                </>
              ) : partnerPokedMeWaitingReply ? (
                <>
                  <HandDrawnHeartSvg size={11} />
                  {compact ? `回戳${owner.display_name}` : `點此回戳 ${owner.display_name}`}
                </>
              ) : (
                <>
                  <HandDrawnHeartSvg size={11} />
                  {compact
                    ? `戳一下${owner.display_name}`
                    : `戳一下 ${owner.display_name}${todayPokes > 0 ? ` · 今日 ${todayPokes} 次` : ''}`}
                </>
              )}
            </button>
          </div>
        ) : (
          <div className="vignette-stage" style={{ color: theme.mutedInkHex }}>
            <button
              type="button"
              className="vignette-img-btn"
              onClick={openZoom}
              aria-label={`放大檢視 ${owner.display_name} 的今日插畫`}
              title="點擊放大並儲存插畫"
            >
              <img
                src={imageSrc}
                alt={`${owner.display_name} 的今日專屬手繪插畫`}
                className="vignette-img"
              />
              <span className="vignette-zoom-badge" aria-hidden="true">
                <Maximize2 size={11} />
              </span>
            </button>
            <span className="poke-hint">
              <Sparkles size={11} />
              {compact ? '我的今日插畫' : `${owner.display_name} 的專屬每日插畫`}
            </span>
          </div>
        )}

        <div className="quote-block">
          <p className="quote-text">{quote}</p>
        </div>

        <div className="status-row">
          <span className="status-badge" style={{ borderColor: `${theme.inkHex}33` }}>
            <StatusIcon code={effectiveStatus.code} size={compact ? 11 : 13} />
            <span className="status-badge-text">
              {compact
                ? effectiveStatus.label
                : `${owner.display_name} · ${effectiveStatus.label}`}
            </span>
          </span>
        </div>

        {/* Symmetric bottom-corner poke status badge */}
        {isPartnerCard && waitingForPartnerPokeBack && (
          <div className="poke-corner-row">
            <span
              className="poke-corner-tag"
              style={{ borderColor: `${theme.inkHex}22`, color: theme.mutedInkHex }}
            >
              <Hand size={11} />
              已戳了{owner.display_name}！
            </span>
          </div>
        )}
        {!isPartnerCard && partner && partnerPokedMeWaitingReply && (
          <div className="poke-corner-row">
            <span
              className="poke-corner-tag poke-corner-incoming"
              style={{ borderColor: `${theme.accentHex}55`, color: theme.accentHex }}
            >
              <HandDrawnHeartSvg size={11} />
              {partner.display_name}戳了你！
            </span>
          </div>
        )}
      </section>
    );
  };

  return (
    <div className="page-scroll">
      <header className="top-bar">
        <div>
          <h1 className="brand-title">互動年曆</h1>
          <p className="brand-subtitle">
            {room && partner
              ? `與 ${partner.display_name} 同步中`
              : room
                ? `等待夥伴輸入邀請碼 ${room.invite_code}`
                : '單人模式 · 可至「設定」建立或加入連動'}
          </p>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="linked-pill"
            onClick={() => onNavigate('settings')}
            title="檢視雙人連動與里程碑"
          >
            <Flame size={14} />
            {partner && linkedDays > 0 ? `連動第 ${linkedDays} 天` : '尚未連動'}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onNavigate('settings')}
            aria-label="開啟設定"
            title="設定"
          >
            <Settings size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={onSignOut}
            aria-label={isDemoMode ? '返回登入頁' : '登出帳號'}
            title={isDemoMode ? '返回登入頁' : '登出 Google'}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <InstallBanner />

      {isDemoMode && (
        <div className="mode-ribbon">
          <span>單機預覽模式（可至設定測試連動與斷連動）</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {waitingForPartnerPokeBack && onSimulatePartnerPokeBack && (
              <button
                type="button"
                className="privacy-pill"
                onClick={onSimulatePartnerPokeBack}
              >
                模擬對方回戳
              </button>
            )}
            <button
              type="button"
              className="btn-ghost"
              style={{ fontSize: 12, padding: '2px 6px', fontWeight: 600 }}
              onClick={onSignOut}
            >
              登入同步
            </button>
          </div>
        </div>
      )}

      {/* Calendar View Mode Switcher: 雙人 / 僅我 / 僅[對方名稱] */}
      {partner && (
        <div className="calendar-view-bar" role="tablist" aria-label="年曆檢視方式">
          <span className="calendar-view-caption">
            {effectiveViewMode === 'dual'
              ? '同時檢視雙方獨立年曆'
              : effectiveViewMode === 'me'
                ? `${profile.display_name} 的年曆`
                : `${partner.display_name} 的年曆`}
          </span>
          <div className="segmented-control">
            <button
              type="button"
              role="tab"
              aria-selected={effectiveViewMode === 'dual'}
              className={`seg-btn ${effectiveViewMode === 'dual' ? 'active' : ''}`}
              onClick={() => onViewModeChange('dual')}
            >
              <Users size={13} />
              雙人
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveViewMode === 'me'}
              className={`seg-btn ${effectiveViewMode === 'me' ? 'active' : ''}`}
              onClick={() => onViewModeChange('me')}
            >
              <User size={13} />
              僅我
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={effectiveViewMode === 'partner'}
              className={`seg-btn ${effectiveViewMode === 'partner' ? 'active' : ''}`}
              onClick={() => onViewModeChange('partner')}
            >
              <User size={13} />
              僅{partner.display_name}
            </button>
          </div>
        </div>
      )}

      {/* Independent Calendar Card(s) */}
      <div className={`calendars-stack ${effectiveViewMode === 'dual' && partner ? 'dual-stack' : ''}`}>
        {(effectiveViewMode === 'dual' || effectiveViewMode === 'me') &&
          renderIndependentCalendarCard({
            owner: profile,
            isPartnerCard: false,
            theme: myTheme,
            illustration: myIllustration,
            quote: myQuote,
            compact: effectiveViewMode === 'dual' && Boolean(partner),
          })}

        {(effectiveViewMode === 'dual' || effectiveViewMode === 'partner') &&
          partner &&
          partnerTheme &&
          renderIndependentCalendarCard({
            owner: partner,
            isPartnerCard: true,
            theme: partnerTheme,
            illustration: partnerIllustration,
            quote: partnerQuote,
            compact: effectiveViewMode === 'dual',
          })}
      </div>

      {/* Main Screen Quick Navigation Hub */}
      <nav className="home-hub-grid" aria-label="功能快速入口">
        <button
          id="hub-memoir"
          type="button"
          className="hub-card"
          onClick={() => onNavigate('memoir')}
        >
          <span className="hub-card-icon hub-icon-book">
            <BookOpen size={19} />
          </span>
          <span className="hub-card-title">年曆回憶錄</span>
          <span className="hub-card-sub">翻頁看每月紀錄</span>
        </button>

        <button
          id="hub-doodle"
          type="button"
          className="hub-card"
          onClick={() => onNavigate('doodle')}
        >
          <span className="hub-card-icon hub-icon-doodle">
            <PenTool size={19} />
          </span>
          <span className="hub-card-title">打氣便利貼</span>
          <span className="hub-card-sub">手繪塗鴉給對方</span>
        </button>

        <button
          id="hub-settings"
          type="button"
          className="hub-card"
          onClick={() => onNavigate('settings')}
        >
          <span className="hub-card-icon hub-icon-settings">
            <Settings size={19} />
          </span>
          <span className="hub-card-title">設定</span>
          <span className="hub-card-sub">連動・底色・紀念日</span>
        </button>
      </nav>

      {/* Latest Partner Cheer / Hand-drawn Sticky Note */}
      {partner && latestPartnerCheer && (
        <section className="sticky-note" aria-label="最新打氣便利貼">
          <div className="sticky-note-header">
            <span>
              {latestPartnerCheer.sender_id === profile.id
                ? '我剛剛寫下的打氣'
                : `來自 ${partner.display_name} 的便利貼`}
            </span>
            <span>
              {new Date(latestPartnerCheer.created_at).toLocaleTimeString('zh-TW', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          </div>
          {latestPartnerCheer.content && (
            <p className="sticky-note-text">{latestPartnerCheer.content}</p>
          )}
          {latestPartnerCheer.signed_asset_url && (
            <img
              src={latestPartnerCheer.signed_asset_url}
              alt="手繪便利貼"
              className="sticky-doodle-img"
            />
          )}
          <div className="item-reaction-corner">
            <ReactionBar
              targetType="interaction"
              targetId={latestPartnerCheer.id}
              reactions={reactions}
              myUserId={profile.id}
              userNames={reactionUserNames}
              canReact={latestPartnerCheer.sender_id !== profile.id}
              onToggleReaction={onToggleReaction}
            />
          </div>
        </section>
      )}

      {/* Quick Status Switcher */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Sparkles size={16} />
            快速切換我的狀態
          </h2>
          <span className="section-hint">
            {partner ? `即時同步給 ${partner.display_name}` : '個人即時狀態'}
          </span>
        </div>

        <div className="chip-group">
          {USER_STATUSES.filter((s) => s.code !== 'custom').map((s) => (
            <button
              key={s.code}
              type="button"
              className={`chip ${myEffectiveStatus.code === s.code ? 'active' : ''}`}
              onClick={() => onStatusChange(s.code)}
            >
              <StatusIcon code={s.code} size={14} />
              {s.defaultLabel}
            </button>
          ))}
        </div>

        <form
          className="task-input-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!customStatusDraft.trim()) return;
            onStatusChange('custom', customStatusDraft.trim().slice(0, 16));
          }}
        >
          <input
            type="text"
            className="input"
            maxLength={16}
            placeholder="或輸入自訂狀態（例如：買珍奶中，2 小時後自動恢復）"
            value={customStatusDraft}
            onChange={(e) => setCustomStatusDraft(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-secondary"
            style={{ padding: '0 14px', whiteSpace: 'nowrap' }}
          >
            套用
          </button>
        </form>
      </section>

      {/* Custom Calendar Card Paper Color */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Palette size={16} />
            我的年曆卡片底色
          </h2>
          <span className="section-hint">自動 WCAG 墨水對比</span>
        </div>

        <div className="swatch-row">
          {PRESET_BG_COLORS.map((preset) => {
            const active =
              (profile.custom_bg_hex ?? '#FDFCF9').toUpperCase() === preset.hex.toUpperCase();
            return (
              <button
                key={preset.hex}
                type="button"
                className={`swatch-btn ${active ? 'active' : ''}`}
                style={{ backgroundColor: preset.hex }}
                title={preset.label}
                aria-label={`選擇卡片底色：${preset.label}`}
                onClick={() => onBgColorChange(preset.hex)}
              />
            );
          })}
          <label className="color-input-wrap" title="自訂任意色碼">
            <Plus size={16} />
            <input
              type="color"
              value={profile.custom_bg_hex ?? '#FDFCF9'}
              onChange={(e) => onBgColorChange(e.target.value.toUpperCase())}
            />
          </label>
        </div>
      </section>

      {/* Daily Completed Wins (Sharing Feed) */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Award size={16} />
            今日完成小事
          </h2>
          <span className="section-hint">分享今天做到的事</span>
        </div>

        <form className="task-input-row" onSubmit={handleSubmitWin}>
          <input
            type="text"
            className="input"
            maxLength={40}
            placeholder="分享一件今天做到的小事（例：早起喝溫水、交完報告）"
            value={newWinTitle}
            onChange={(e) => setNewWinTitle(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            style={{ padding: '0 14px' }}
            aria-label="分享完成小事"
          >
            <Plus size={18} />
          </button>
        </form>

        {tasks.length > 0 ? (
          <ul className="task-list">
            {tasks.map((win) => (
              <li key={win.id} className="win-item">
                <span className="win-badge" aria-hidden="true">
                  <Award size={14} />
                </span>
                <span className="win-title">{win.title}</span>
                <ReactionBar
                  targetType="task"
                  targetId={win.id}
                  reactions={reactions}
                  myUserId={profile.id}
                  userNames={reactionUserNames}
                  canReact={false}
                  onToggleReaction={onToggleReaction}
                  compact
                />
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: 4 }}
                  aria-label="移除這則分享"
                  onClick={() => onDeleteWin(win.id)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="section-hint">今天還沒有分享完成小事，記下一件值得誇獎自己的事吧。</p>
        )}

        {partner && partnerTasks.length > 0 && (
          <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="field-label">{partner.display_name} 今天做到的事</span>
            <ul className="task-list">
              {partnerTasks.map((t) => (
                <li key={t.id} className="win-item win-item-partner">
                  <span className="win-badge win-badge-partner" aria-hidden="true">
                    <Sparkles size={13} />
                  </span>
                  <span className="win-title">{t.title}</span>
                  <ReactionBar
                    targetType="task"
                    targetId={t.id}
                    reactions={reactions}
                    myUserId={profile.id}
                    userNames={reactionUserNames}
                    canReact
                    onToggleReaction={onToggleReaction}
                    compact
                  />
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Mood & Reflection Journal */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">今日心情小記</h2>
          <span className="section-hint">
            {partner ? `與 ${partner.display_name} 共享` : '每日心情紀錄'}
          </span>
        </div>

        <div className="chip-group">
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.code}
              type="button"
              className={`chip ${moodDraft === m.code ? 'active' : ''}`}
              onClick={() => setMoodDraft(moodDraft === m.code ? null : m.code)}
            >
              <MoodIcon code={m.code} size={14} />
              {m.label}
            </button>
          ))}
        </div>

        <textarea
          className="textarea"
          maxLength={500}
          placeholder="記下今天的小確幸或想分享的話…"
          value={reflectionDraft}
          onChange={(e) => setReflectionDraft(e.target.value)}
        />

        <button
          type="button"
          className="btn btn-secondary"
          disabled={savingJournal}
          onClick={handleSaveJournal}
        >
          {savingJournal ? '儲存中…' : '儲存今日小記'}
        </button>

        {entry?.id && (
          <div className="item-reaction-corner">
            <ReactionBar
              targetType="entry"
              targetId={entry.id}
              reactions={reactions}
              myUserId={profile.id}
              userNames={reactionUserNames}
              canReact={false}
              onToggleReaction={onToggleReaction}
            />
          </div>
        )}

        {partner && partnerEntry && (partnerEntry.mood || partnerEntry.reflection) && (
          <div className="cheer-history-item">
            <div className="cheer-meta">
              <strong>{partner.display_name} 的今日心情</strong>
              {renderMoodBadge(partnerEntry)}
            </div>
            {partnerEntry.reflection && (
              <p style={{ margin: 0, fontSize: 13.5 }}>{partnerEntry.reflection}</p>
            )}
            <div className="item-reaction-corner">
              <ReactionBar
                targetType="entry"
                targetId={partnerEntry.id || `entry-${partner.id}-${todayIso}`}
                reactions={reactions}
                myUserId={profile.id}
                userNames={reactionUserNames}
                canReact
                onToggleReaction={onToggleReaction}
              />
            </div>
          </div>
        )}
      </section>

      {zoomTarget && (
        <IllustrationLightbox target={zoomTarget} onClose={() => setZoomTarget(null)} />
      )}
    </div>
  );
}
