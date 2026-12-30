import {
  ArrowLeft,
  Award,
  BookMarked,
  BookOpen,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  PenLine,
  PenTool,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  findMatchingAnniversaries,
  resolveTheme,
  selectDailyQuote,
} from '../core/engines/holidayRuleEngine';
import {
  formatLunarTraditional,
  monthAbbrevEn,
  solarToLunar,
  weekdayTraditional,
} from '../core/engines/lunarCalendar';
import {
  formatLocalIsoDate,
  MOOD_OPTIONS,
  parseIsoDateLocal,
  type DayMemoirRecord,
  type QuoteEntry,
  type ThemeRuleEntry,
} from '../core/models';
import holidayThemesJson from '../data/holiday_themes.json';
import quotesPunJson from '../data/quotes_pun.json';
import quotesWarmJson from '../data/quotes_warm.json';
import {
  fetchMonthMemoirRecords,
  type DuoWorkspaceState,
} from '../services/duoService';
import { MoodIcon } from './CustomIcons';

const THEME_CATALOG = holidayThemesJson as ThemeRuleEntry[];
const ALL_QUOTES: QuoteEntry[] = [
  ...(quotesWarmJson as QuoteEntry[]),
  ...(quotesPunJson as QuoteEntry[]),
];
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;
const TURN_DURATION_MS = 2000;

interface TurningLeafState {
  id: number;
  direction: 'next' | 'prev';
  isCover: boolean;
  labelTop: string;
  labelMain: string;
}

interface MemoirBookViewProps {
  workspace: DuoWorkspaceState;
  isDemoMode: boolean;
  onBack: () => void;
  onUpdateCoverTitle: (title: string) => Promise<void>;
}

export function MemoirBookView({
  workspace,
  isDemoMode,
  onBack,
  onUpdateCoverTitle,
}: MemoirBookViewProps) {
  const { profile, partner, room, anniversaries } = workspace;
  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => formatLocalIsoDate(today), [today]);

  // Starts closed on the tactile hardcover book cover
  const [showCover, setShowCover] = useState(true);
  const [editingTitle, setEditingTitle] = useState(false);
  const defaultCoverTitle = partner
    ? `${profile.display_name} & ${partner.display_name} 的歲月小誌`
    : `${profile.display_name} 的年曆回憶錄`;
  const effectiveCoverTitle = profile.memoir_cover_title?.trim() || defaultCoverTitle;
  const [coverTitleDraft, setCoverTitleDraft] = useState(effectiveCoverTitle);
  const [savingTitle, setSavingTitle] = useState(false);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth() + 1); // 1..12
  const [turningLeaf, setTurningLeaf] = useState<TurningLeafState | null>(null);

  const [selectedDateIso, setSelectedDateIso] = useState<string | null>(null);
  const [monthRecords, setMonthRecords] = useState<Record<string, DayMemoirRecord>>({});
  const [loadingMonth, setLoadingMonth] = useState(false);

  const swipeStartX = useRef<number | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const commitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCoverTitleDraft(effectiveCoverTitle);
  }, [effectiveCoverTitle]);

  useEffect(() => {
    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    };
  }, []);

  const monthKey = `${viewYear}-${String(viewMonth).padStart(2, '0')}`;

  // Live today record
  const todayLiveRecord: DayMemoirRecord = useMemo(
    () => ({
      dateIso: todayIso,
      myIllustration: workspace.myIllustration,
      partnerIllustration: partner ? workspace.partnerIllustration : null,
      myWins: workspace.tasks,
      partnerWins: partner ? workspace.partnerTasks : [],
      myEntry: workspace.entry,
      partnerEntry: partner ? workspace.partnerEntry : null,
      interactions: partner ? workspace.interactions : [],
    }),
    [
      todayIso,
      workspace.myIllustration,
      workspace.partnerIllustration,
      workspace.tasks,
      workspace.partnerTasks,
      workspace.entry,
      workspace.partnerEntry,
      workspace.interactions,
      partner,
    ],
  );

  useEffect(() => {
    let active = true;
    if (isDemoMode) {
      const merged: Record<string, DayMemoirRecord> = {
        ...(workspace.demoHistory ?? {}),
        [todayIso]: todayLiveRecord,
      };
      setMonthRecords(merged);
      setLoadingMonth(false);
      return;
    }

    setLoadingMonth(true);
    fetchMonthMemoirRecords({
      userId: profile.id,
      partnerId: partner?.id ?? null,
      roomId: room?.id ?? null,
      year: viewYear,
      month: viewMonth,
    })
      .then((records) => {
        if (!active) return;
        setMonthRecords({
          ...records,
          ...(todayIso.startsWith(monthKey) ? { [todayIso]: todayLiveRecord } : {}),
        });
      })
      .catch(() => {
        if (!active) return;
        setMonthRecords(todayIso.startsWith(monthKey) ? { [todayIso]: todayLiveRecord } : {});
      })
      .finally(() => {
        if (active) setLoadingMonth(false);
      });

    return () => {
      active = false;
    };
  }, [
    isDemoMode,
    workspace.demoHistory,
    todayIso,
    todayLiveRecord,
    profile.id,
    partner?.id,
    room?.id,
    viewYear,
    viewMonth,
    monthKey,
  ]);

  const triggerLeafTurn = (leaf: Omit<TurningLeafState, 'id'>, onMidOrLand?: () => void) => {
    if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    if (commitTimerRef.current) window.clearTimeout(commitTimerRef.current);
    setTurningLeaf({ ...leaf, id: Date.now() });

    if (onMidOrLand) {
      // For backward turns (-172deg -> 0deg), commit destination right as the leaf settles
      // so the previous page doesn't pop in underneath before the leaf lands on top.
      commitTimerRef.current = window.setTimeout(() => {
        onMidOrLand();
        commitTimerRef.current = null;
      }, TURN_DURATION_MS - 100);
    }

    turnTimerRef.current = window.setTimeout(() => {
      setTurningLeaf(null);
      turnTimerRef.current = null;
    }, TURN_DURATION_MS);
  };

  const openBookFromCover = () => {
    if (turningLeaf || editingTitle) return;
    triggerLeafTurn({
      direction: 'next',
      isCover: true,
      labelTop: `${today.getFullYear()} MEMOIR`,
      labelMain: effectiveCoverTitle,
    });
    setShowCover(false);
  };

  const closeBookToCover = () => {
    if (turningLeaf) return;
    setSelectedDateIso(null);
    triggerLeafTurn(
      {
        direction: 'prev',
        isCover: true,
        labelTop: `${today.getFullYear()} MEMOIR`,
        labelMain: effectiveCoverTitle,
      },
      () => setShowCover(true),
    );
  };

  const turnMonth = (delta: -1 | 1) => {
    if (turningLeaf) return;
    const nextDate = new Date(viewYear, viewMonth - 1 + delta, 1);
    const nextY = nextDate.getFullYear();
    const nextM = nextDate.getMonth() + 1;

    setSelectedDateIso(null);

    if (delta > 0) {
      triggerLeafTurn({
        direction: 'next',
        isCover: false,
        labelTop: String(nextY),
        labelMain: `${nextM} 月回憶錄`,
      });
      setViewYear(nextY);
      setViewMonth(nextM);
    } else {
      triggerLeafTurn(
        {
          direction: 'prev',
          isCover: false,
          labelTop: String(nextY),
          labelMain: `${nextM} 月回憶錄`,
        },
        () => {
          setViewYear(nextY);
          setViewMonth(nextM);
        },
      );
    }
  };

  const handleSaveCoverTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = coverTitleDraft.trim().slice(0, 32);
    if (!cleaned) return;
    setSavingTitle(true);
    try {
      await onUpdateCoverTitle(cleaned);
      setEditingTitle(false);
    } finally {
      setSavingTitle(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (swipeStartX.current === null || editingTitle || selectedDateIso) return;
    const dx = e.clientX - swipeStartX.current;
    swipeStartX.current = null;
    if (Math.abs(dx) > 54) {
      if (showCover) {
        if (dx < 0) openBookFromCover();
      } else {
        if (dx < 0) turnMonth(1);
        else turnMonth(-1);
      }
    }
  };

  const calendarCells = useMemo(() => {
    const firstDow = new Date(viewYear, viewMonth - 1, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: Array<{
      dateIso: string;
      dayNum: number;
      dateObj: Date;
    } | null> = [];

    for (let i = 0; i < firstDow; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(viewYear, viewMonth - 1, d);
      cells.push({
        dateIso: formatLocalIsoDate(dateObj),
        dayNum: d,
        dateObj,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthStats = useMemo(() => {
    let recordedDays = 0;
    let totalWins = 0;
    let totalCheers = 0;
    for (const [iso, rec] of Object.entries(monthRecords)) {
      if (!iso.startsWith(monthKey)) continue;
      const partnerWinsCount = partner ? rec.partnerWins.length : 0;
      const hasContent =
        rec.myWins.length > 0 ||
        partnerWinsCount > 0 ||
        Boolean(rec.myEntry?.mood || rec.myEntry?.reflection) ||
        Boolean(partner && (rec.partnerEntry?.mood || rec.partnerEntry?.reflection)) ||
        (partner && rec.interactions.some((i) => i.kind !== 'poke')) ||
        Boolean(rec.myIllustration);
      if (hasContent) recordedDays += 1;
      totalWins += rec.myWins.length + partnerWinsCount;
      if (partner) {
        totalCheers += rec.interactions.filter((i) => i.kind !== 'poke').length;
      }
    }
    return { recordedDays, totalWins, totalCheers };
  }, [monthRecords, monthKey, partner]);

  const selectedDayData = useMemo(() => {
    if (!selectedDateIso) return null;
    const dateObj = parseIsoDateLocal(selectedDateIso);
    if (!dateObj) return null;
    const rec = monthRecords[selectedDateIso] ?? null;
    const lunar = solarToLunar(dateObj);
    const theme = resolveTheme({
      date: dateObj,
      catalog: THEME_CATALOG,
      anniversaries,
      pairAnniversary: parseIsoDateLocal(room?.anniversary_date),
      myBirthday: parseIsoDateLocal(profile.birthday),
      userCustomBgHex: profile.custom_bg_hex,
    });
    const myFallbackQuote = selectDailyQuote({
      dateIso: selectedDateIso,
      quotes: ALL_QUOTES,
      holidayTag: theme.holidayTag,
      scopeSeed: profile.id,
    }).text;
    const partnerFallbackQuote = partner
      ? selectDailyQuote({
          dateIso: selectedDateIso,
          quotes: ALL_QUOTES,
          holidayTag: theme.holidayTag,
          scopeSeed: partner.id,
        }).text
      : null;

    const matchedAnnivs = findMatchingAnniversaries(dateObj, anniversaries);
    return {
      dateIso: selectedDateIso,
      dateObj,
      lunar,
      theme,
      rec,
      myQuote: rec?.myIllustration?.quote_text_snapshot || myFallbackQuote,
      partnerQuote: partner
        ? rec?.partnerIllustration?.quote_text_snapshot || partnerFallbackQuote
        : null,
      matchedAnnivs,
    };
  }, [
    selectedDateIso,
    monthRecords,
    anniversaries,
    room?.anniversary_date,
    profile.birthday,
    profile.custom_bg_hex,
    profile.id,
    partner,
  ]);

  const getMoodLabel = (code?: string | null) =>
    MOOD_OPTIONS.find((m) => m.code === code)?.label ?? null;

  return (
    <div className="page-scroll">
      <div className="subpage-nav">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          返回今日年曆
        </button>
      </div>

      <header className="top-bar">
        <div>
          <h1 className="brand-title">
            <BookOpen size={20} />
            年曆回憶錄
          </h1>
          <p className="brand-subtitle">
            自訂專屬精裝封面，緩緩翻頁回顧每月份的手繪插畫與日常紀錄。
          </p>
        </div>
      </header>

      {/* Tactile Hardcover Book Container with Realistic 3D Turning Leaf */}
      <section
        className={`memoir-book-shell ${showCover ? 'is-cover-closed' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
      >
        <div className="book-spine" aria-hidden="true" />
        {!showCover && <div className="book-bookmark" aria-hidden="true" />}

        <div className="book-stage">
          {/* Underneath Active Page */}
          <div className={`book-page-under ${turningLeaf ? 'is-revealing' : ''}`}>
            {showCover ? (
              /* Hardcover Front Cover */
              <div className="book-cover-page">
                <div className="book-cover-frame">
                  <div className="book-cover-crest" aria-hidden="true">
                    <svg
                      width="44"
                      height="44"
                      viewBox="0 0 48 48"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <rect x="8" y="10" width="32" height="30" rx="6" />
                      <path d="M16 6v8M32 6v8M8 19h32" />
                      <path d="M24 33c-3.2-2.2-6-4.5-6-7.3 0-1.9 1.4-3.2 3.1-3.2 1.2 0 2.2.7 2.9 1.7.7-1 1.7-1.7 2.9-1.7 1.7 0 3.1 1.3 3.1 3.2 0 2.8-2.8 5.1-6 7.3Z" />
                    </svg>
                  </div>

                  <span className="book-cover-kicker">HAND-DRAWN MEMOIR · {today.getFullYear()}</span>

                  {editingTitle ? (
                    <form className="cover-title-edit-form" onSubmit={handleSaveCoverTitle}>
                      <input
                        type="text"
                        className="input cover-title-input"
                        maxLength={32}
                        value={coverTitleDraft}
                        onChange={(e) => setCoverTitleDraft(e.target.value)}
                        placeholder="輸入回憶錄封面名稱…"
                        autoFocus
                      />
                      <div className="cover-edit-actions">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '7px 12px', fontSize: 12.5 }}
                          onClick={() => {
                            setCoverTitleDraft(effectiveCoverTitle);
                            setEditingTitle(false);
                          }}
                        >
                          <X size={14} />
                          取消
                        </button>
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={savingTitle || !coverTitleDraft.trim()}
                          style={{ padding: '7px 12px', fontSize: 12.5 }}
                        >
                          {savingTitle ? (
                            <Loader2 size={14} className="spin" />
                          ) : (
                            <Check size={14} />
                          )}
                          儲存書名
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="bookplate">
                      <h2 className="book-cover-title">{effectiveCoverTitle}</h2>
                      <button
                        type="button"
                        className="cover-rename-btn"
                        onClick={() => setEditingTitle(true)}
                      >
                        <PenLine size={13} />
                        修改封面名稱
                      </button>
                    </div>
                  )}

                  <p className="book-cover-owners">
                    {partner
                      ? `${profile.display_name} & ${partner.display_name}`
                      : profile.display_name}
                  </p>

                  <button
                    id="btn-open-memoir-cover"
                    type="button"
                    className="cover-open-btn"
                    onClick={openBookFromCover}
                  >
                    <span>翻開回憶錄</span>
                    <ChevronRight size={16} />
                  </button>

                  <span className="book-cover-hint">點按鈕或向左滑動緩緩翻開封面</span>
                </div>
              </div>
            ) : (
              /* Inside Paper Page (Month Grid or Single Day Detail) */
              <div className="book-page">
                {selectedDayData ? (
                  <div className="day-detail-page">
                    <div className="day-detail-top">
                      <button
                        type="button"
                        className="back-btn"
                        style={{ padding: '5px 10px', fontSize: 12.5 }}
                        onClick={() => setSelectedDateIso(null)}
                      >
                        <ChevronLeft size={15} />
                        回到 {viewMonth} 月總覽
                      </button>
                      <span className="page-folio">{selectedDayData.dateIso}</span>
                    </div>

                    <div
                      className="day-detail-hero"
                      style={{
                        background: `linear-gradient(150deg, ${selectedDayData.theme.bgHex}, ${selectedDayData.theme.bgGradientEndHex})`,
                        color: selectedDayData.theme.inkHex,
                      }}
                    >
                      <div className="day-detail-date-row">
                        <div className="date-lockup">
                          <span className="date-month" style={{ fontSize: 16 }}>
                            {monthAbbrevEn(selectedDayData.dateObj)}
                          </span>
                          <span className="date-day" style={{ fontSize: 38 }}>
                            {selectedDayData.dateObj.getDate()}
                          </span>
                        </div>
                        <div
                          className="date-meta-right"
                          style={{ color: selectedDayData.theme.mutedInkHex }}
                        >
                          <span className="date-weekday" style={{ fontSize: 12.5 }}>
                            {weekdayTraditional(selectedDayData.dateObj)}
                          </span>
                          {profile.show_lunar && selectedDayData.lunar && (
                            <span className="date-lunar" style={{ fontSize: 12 }}>
                              {formatLunarTraditional(selectedDayData.lunar)}
                            </span>
                          )}
                          {selectedDayData.theme.id !== 'default_paper' &&
                            selectedDayData.theme.id !== 'user_custom' && (
                              <span
                                className="theme-tag-badge"
                                style={{ color: selectedDayData.theme.accentHex }}
                              >
                                {selectedDayData.theme.name}
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Independent illustrations for me (and partner if linked) */}
                      <div className={`memoir-illus-pair ${partner ? 'has-two' : ''}`}>
                        <div className="memoir-illus-card">
                          <span className="memoir-who">{profile.display_name}</span>
                          {selectedDayData.rec?.myIllustration?.signed_image_url && (
                            <img
                              src={selectedDayData.rec.myIllustration.signed_image_url}
                              alt={`${profile.display_name} 當日手繪插畫`}
                              className="day-detail-illus"
                            />
                          )}
                          <p className="quote-text" style={{ fontSize: 17, marginTop: 4 }}>
                            {selectedDayData.myQuote}
                          </p>
                        </div>

                        {partner && (
                          <div className="memoir-illus-card">
                            <span className="memoir-who memoir-who-partner">
                              {partner.display_name}
                            </span>
                            {selectedDayData.rec?.partnerIllustration?.signed_image_url && (
                              <img
                                src={selectedDayData.rec.partnerIllustration.signed_image_url}
                                alt={`${partner.display_name} 當日手繪插畫`}
                                className="day-detail-illus"
                              />
                            )}
                            {selectedDayData.partnerQuote && (
                              <p className="quote-text" style={{ fontSize: 17, marginTop: 4 }}>
                                {selectedDayData.partnerQuote}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {selectedDayData.matchedAnnivs.length > 0 && (
                      <div className="memoir-anniv-banner">
                        <CalendarHeart size={15} />
                        <span>
                          專屬紀念日：
                          {selectedDayData.matchedAnnivs.map((a) => a.title).join('、')}
                        </span>
                      </div>
                    )}

                    {/* Day's Completed Wins */}
                    <div className="memoir-block">
                      <h3 className="memoir-block-title">
                        <Award size={15} />
                        當日完成小事
                      </h3>
                      {selectedDayData.rec &&
                      (selectedDayData.rec.myWins.length > 0 ||
                        (partner && selectedDayData.rec.partnerWins.length > 0)) ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {selectedDayData.rec.myWins.map((w) => (
                            <div key={w.id} className="memoir-win-row">
                              <span className="memoir-who">{profile.display_name}</span>
                              <span>{w.title}</span>
                            </div>
                          ))}
                          {partner &&
                            selectedDayData.rec.partnerWins.map((w) => (
                              <div key={w.id} className="memoir-win-row">
                                <span className="memoir-who memoir-who-partner">
                                  {partner.display_name}
                                </span>
                                <span>{w.title}</span>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <p className="section-hint">這一天沒有紀錄完成小事。</p>
                      )}
                    </div>

                    {/* Day's Mood & Reflection */}
                    <div className="memoir-block">
                      <h3 className="memoir-block-title">
                        <Sparkles size={15} />
                        當日心情小記
                      </h3>
                      {selectedDayData.rec?.myEntry ||
                      (partner && selectedDayData.rec?.partnerEntry) ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {selectedDayData.rec?.myEntry &&
                            (selectedDayData.rec.myEntry.mood ||
                              selectedDayData.rec.myEntry.reflection) && (
                              <div className="cheer-history-item">
                                <div className="cheer-meta">
                                  <strong>{profile.display_name}</strong>
                                  {selectedDayData.rec.myEntry.mood && (
                                    <span className="inline-icon-text">
                                      <MoodIcon code={selectedDayData.rec.myEntry.mood} size={13} />
                                      {getMoodLabel(selectedDayData.rec.myEntry.mood)}
                                    </span>
                                  )}
                                </div>
                                {selectedDayData.rec.myEntry.reflection && (
                                  <p style={{ margin: 0, fontSize: 13.5 }}>
                                    {selectedDayData.rec.myEntry.reflection}
                                  </p>
                                )}
                              </div>
                            )}

                          {partner &&
                            selectedDayData.rec?.partnerEntry &&
                            (selectedDayData.rec.partnerEntry.mood ||
                              selectedDayData.rec.partnerEntry.reflection) && (
                              <div className="cheer-history-item">
                                <div className="cheer-meta">
                                  <strong>{partner.display_name}</strong>
                                  {selectedDayData.rec.partnerEntry.mood && (
                                    <span className="inline-icon-text">
                                      <MoodIcon
                                        code={selectedDayData.rec.partnerEntry.mood}
                                        size={13}
                                      />
                                      {getMoodLabel(selectedDayData.rec.partnerEntry.mood)}
                                    </span>
                                  )}
                                </div>
                                {selectedDayData.rec.partnerEntry.reflection && (
                                  <p style={{ margin: 0, fontSize: 13.5 }}>
                                    {selectedDayData.rec.partnerEntry.reflection}
                                  </p>
                                )}
                              </div>
                            )}
                        </div>
                      ) : (
                        <p className="section-hint">這一天沒有寫下心情小記。</p>
                      )}
                    </div>

                    {/* Day's Sticky Notes */}
                    {partner &&
                      selectedDayData.rec &&
                      selectedDayData.rec.interactions.some((i) => i.kind !== 'poke') && (
                        <div className="memoir-block">
                          <h3 className="memoir-block-title">
                            <PenTool size={15} />
                            當日打氣便利貼
                          </h3>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {selectedDayData.rec.interactions
                              .filter((i) => i.kind !== 'poke')
                              .map((item) => (
                                <div key={item.id} className="cheer-history-item">
                                  <div className="cheer-meta">
                                    <strong>
                                      {item.sender_id === profile.id
                                        ? profile.display_name
                                        : partner.display_name}
                                    </strong>
                                  </div>
                                  {item.content && (
                                    <p
                                      style={{
                                        margin: 0,
                                        fontFamily: 'var(--font-hand)',
                                        fontSize: 18,
                                      }}
                                    >
                                      {item.content}
                                    </p>
                                  )}
                                  {item.signed_asset_url && (
                                    <img
                                      src={item.signed_asset_url}
                                      alt="當日手繪便利貼"
                                      className="sticky-doodle-img"
                                    />
                                  )}
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                  </div>
                ) : (
                  /* Monthly Calendar Spread */
                  <>
                    <div className="book-header">
                      <div>
                        <button
                          type="button"
                          className="cover-return-pill"
                          onClick={closeBookToCover}
                        >
                          <BookMarked size={12} />
                          回到封面
                        </button>
                        <div className="book-year" style={{ marginTop: 4 }}>
                          {viewYear}
                        </div>
                        <h2 className="book-month-title">{viewMonth} 月回憶錄</h2>
                      </div>
                      <div className="book-pager">
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={Boolean(turningLeaf)}
                          aria-label="翻到上一個月"
                          onClick={() => turnMonth(-1)}
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={Boolean(turningLeaf)}
                          aria-label="翻到下一個月"
                          onClick={() => turnMonth(1)}
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="book-month-summary">
                      <span>有紀錄 {monthStats.recordedDays} 天</span>
                      <span>完成小事 {monthStats.totalWins} 件</span>
                      {partner && <span>便利貼 {monthStats.totalCheers} 張</span>}
                    </div>

                    {loadingMonth ? (
                      <div
                        style={{
                          padding: '44px 0',
                          textAlign: 'center',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <Loader2 size={22} className="spin" />
                        <p className="section-hint" style={{ marginTop: 8 }}>
                          正在翻開 {viewMonth} 月書頁…
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="memoir-weekdays">
                          {WEEKDAYS.map((w) => (
                            <span key={w}>{w}</span>
                          ))}
                        </div>
                        <div className="memoir-grid">
                          {calendarCells.map((cell, idx) => {
                            if (!cell) {
                              return <div key={`empty-${idx}`} className="memoir-cell empty" />;
                            }
                            const rec = monthRecords[cell.dateIso];
                            const hasWins = Boolean(
                              rec &&
                                (rec.myWins.length > 0 ||
                                  (partner && rec.partnerWins.length > 0)),
                            );
                            const hasEntry = Boolean(
                              rec &&
                                (rec.myEntry?.mood ||
                                  rec.myEntry?.reflection ||
                                  (partner &&
                                    (rec.partnerEntry?.mood || rec.partnerEntry?.reflection))),
                            );
                            const hasCheer = Boolean(
                              partner && rec && rec.interactions.some((i) => i.kind !== 'poke'),
                            );
                            const hasAnniv =
                              findMatchingAnniversaries(cell.dateObj, anniversaries).length > 0;
                            const isToday = cell.dateIso === todayIso;
                            const hasAny = hasWins || hasEntry || hasCheer || hasAnniv;

                            return (
                              <button
                                key={cell.dateIso}
                                type="button"
                                className={`memoir-cell ${hasAny ? 'has-record' : ''} ${
                                  isToday ? 'is-today' : ''
                                } ${hasAnniv ? 'is-anniv' : ''}`}
                                onClick={() => setSelectedDateIso(cell.dateIso)}
                              >
                                <span className="memoir-day-num">{cell.dayNum}</span>
                                <span className="memoir-dots" aria-hidden="true">
                                  {hasAnniv && <span className="dot dot-anniv" />}
                                  {hasWins && <span className="dot dot-win" />}
                                  {hasEntry && <span className="dot dot-mood" />}
                                  {hasCheer && <span className="dot dot-cheer" />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </>
                    )}

                    <div className="book-footer">
                      <div className="book-legend">
                        <span>
                          <i className="dot dot-win" /> 小事
                        </span>
                        <span>
                          <i className="dot dot-mood" /> 心情
                        </span>
                        {partner && (
                          <span>
                            <i className="dot dot-cheer" /> 便利貼
                          </span>
                        )}
                        <span>
                          <i className="dot dot-anniv" /> 紀念日
                        </span>
                      </div>
                      <span className="page-folio">
                        {effectiveCoverTitle} · 左右滑動翻頁
                      </span>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Realistic 3D Physical Turning Leaf Overlay */}
          {turningLeaf && (
            <div
              key={turningLeaf.id}
              className="book-turn-overlay"
              aria-hidden="true"
            >
              <div
                className={`book-cast-shadow cast-${turningLeaf.direction}`}
              />
              <div
                className={`book-turning-leaf leaf-${turningLeaf.direction} ${
                  turningLeaf.isCover ? 'leaf-cover' : ''
                }`}
              >
                <div className="leaf-face leaf-front">
                  <div className="leaf-shine" />
                  <div className="leaf-ghost-content">
                    <span className="leaf-ghost-top">{turningLeaf.labelTop}</span>
                    <strong className="leaf-ghost-main">{turningLeaf.labelMain}</strong>
                    <div className="leaf-ghost-lines">
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
                <div className="leaf-face leaf-back">
                  <div className="leaf-back-spine-shade" />
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
