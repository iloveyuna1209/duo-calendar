import {
  Check,
  Eye,
  EyeOff,
  Flame,
  Heart,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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
  getStatusMeta,
  MOOD_OPTIONS,
  parseIsoDateLocal,
  PRESET_BG_COLORS,
  USER_STATUSES,
  type DailyEntry,
  type MoodCode,
  type QuoteEntry,
  type ThemeRuleEntry,
  type UserStatusCode,
  type ViewMode,
  type VisibilityMode,
} from '../core/models';
import holidayThemesJson from '../data/holiday_themes.json';
import quotesPunJson from '../data/quotes_pun.json';
import quotesWarmJson from '../data/quotes_warm.json';
import type { DuoWorkspaceState } from '../services/duoService';
import { InstallBanner } from './InstallBanner';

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
  onPoke: () => Promise<void>;
  onSaveQuote: (quoteText: string) => Promise<void>;
  onAddTask: (title: string, visibility: VisibilityMode) => Promise<void>;
  onToggleTask: (taskId: string, isDone: boolean) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onSaveEntry: (entry: {
    mood: MoodCode | null;
    reflection: string;
    visibility: VisibilityMode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
  onGoToPartnerTab: () => void;
}

export function CalendarHomeView({
  workspace,
  isDemoMode,
  onStatusChange,
  onBgColorChange,
  onViewModeChange,
  onPoke,
  onSaveQuote,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onSaveEntry,
  onSignOut,
  onGoToPartnerTab,
}: CalendarHomeViewProps) {
  const { profile, partner, room, illustration, interactions, tasks, partnerTasks, entry, partnerEntry } =
    workspace;

  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => formatLocalIsoDate(now), [now]);
  const lunar = useMemo(() => solarToLunar(now), [now]);

  const linkedDays = useMemo(
    () => computeLinkedDays(parseIsoDateLocal(room?.linked_since_date), now),
    [room?.linked_since_date, now],
  );

  const activeTheme = useMemo(
    () =>
      resolveTheme({
        date: now,
        catalog: THEME_CATALOG,
        pairAnniversary: parseIsoDateLocal(room?.anniversary_date),
        myBirthday: parseIsoDateLocal(profile.birthday),
        partnerBirthday: parseIsoDateLocal(partner?.birthday),
        linkedDays,
        userCustomBgHex: profile.custom_bg_hex,
      }),
    [now, room?.anniversary_date, profile.birthday, partner?.birthday, linkedDays, profile.custom_bg_hex],
  );

  const [quoteOffset, setQuoteOffset] = useState(0);
  const autoQuote = useMemo(
    () =>
      selectDailyQuote({
        dateIso: todayIso,
        quotes: ALL_QUOTES,
        style: profile.quote_style,
        holidayTag: activeTheme.holidayTag,
        offset: quoteOffset,
      }),
    [todayIso, profile.quote_style, activeTheme.holidayTag, quoteOffset],
  );

  const displayQuote =
    quoteOffset > 0
      ? autoQuote.text
      : profile.latest_quote_text || illustration?.quote_text_snapshot || autoQuote.text;

  // Poke animation state
  const [bouncing, setBouncing] = useState(false);
  const [pokeBurstKey, setPokeBurstKey] = useState(0);

  // Custom status inline input
  const [customStatusDraft, setCustomStatusDraft] = useState(
    profile.current_status === 'custom' ? profile.status_label ?? '' : '',
  );

  // Tasks & daily journal state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskVis, setNewTaskVis] = useState<VisibilityMode>('pair');
  const [moodDraft, setMoodDraft] = useState<MoodCode | null>(entry?.mood ?? null);
  const [reflectionDraft, setReflectionDraft] = useState(entry?.reflection ?? '');
  const [reflectionVis, setReflectionVis] = useState<VisibilityMode>(
    entry?.reflection_visibility ?? 'pair',
  );
  const [savingJournal, setSavingJournal] = useState(false);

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

  const handleTapMascot = async () => {
    setBouncing(true);
    setPokeBurstKey((k) => k + 1);
    window.setTimeout(() => setBouncing(false), 320);
    await onPoke();
  };

  const handleShuffleQuote = async () => {
    const nextOffset = quoteOffset + 1;
    setQuoteOffset(nextOffset);
    const picked = selectDailyQuote({
      dateIso: todayIso,
      quotes: ALL_QUOTES,
      style: profile.quote_style,
      holidayTag: activeTheme.holidayTag,
      offset: nextOffset,
    });
    await onSaveQuote(picked.text);
  };

  const handleSubmitTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    setNewTaskTitle('');
    await onAddTask(trimmed, newTaskVis);
  };

  const handleSaveJournal = async () => {
    setSavingJournal(true);
    try {
      await onSaveEntry({
        mood: moodDraft,
        reflection: reflectionDraft,
        visibility: reflectionVis,
      });
    } finally {
      setSavingJournal(false);
    }
  };

  const myStatusMeta = getStatusMeta(profile.current_status);
  const partnerStatusMeta = partner ? getStatusMeta(partner.current_status) : null;
  const viewMode = profile.widget_view_mode ?? 'dual';

  const renderMoodLabel = (e: DailyEntry | null) => {
    if (!e?.mood) return null;
    const found = MOOD_OPTIONS.find((m) => m.code === e.mood);
    return found ? `${found.emoji} ${found.label}` : null;
  };

  return (
    <div className="page-scroll">
      <header className="top-bar">
        <div>
          <h1 className="brand-title">雙人互動年曆</h1>
          <p className="brand-subtitle">
            {room && partner
              ? `與 ${partner.display_name} 同步中`
              : room
                ? `等待夥伴輸入邀請碼 ${room.invite_code}`
                : '單人模式 · 可至「雙人設定」邀請夥伴'}
          </p>
        </div>
        <div className="top-actions">
          <button
            type="button"
            className="linked-pill"
            onClick={onGoToPartnerTab}
            title="檢視雙人連動與里程碑"
          >
            <Flame size={14} />
            {linkedDays > 0 ? `連動第 ${linkedDays} 天` : '尚未配對'}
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
          <span>目前為單機預覽模式（資料存於本機瀏覽器）</span>
          <button
            type="button"
            className="btn-ghost"
            style={{ fontSize: 12, padding: '2px 6px', fontWeight: 600 }}
            onClick={onSignOut}
          >
            登入同步
          </button>
        </div>
      )}

      {/* Hero Desk Calendar Card */}
      <section
        className={`calendar-card frame-${activeTheme.frameStyle}`}
        aria-label="今日手繪年曆卡"
        style={{
          background:
            activeTheme.bgHex === activeTheme.bgGradientEndHex
              ? activeTheme.bgHex
              : `linear-gradient(155deg, ${activeTheme.bgHex} 0%, ${activeTheme.bgGradientEndHex} 100%)`,
          color: activeTheme.inkHex,
        }}
      >
        <div className="calendar-card-top">
          <div className="date-lockup">
            <span className="date-month">{monthAbbrevEn(now)}</span>
            <span className="date-day">{now.getDate()}</span>
          </div>

          <div className="date-meta-right" style={{ color: activeTheme.mutedInkHex }}>
            <span className="date-weekday">{weekdayTraditional(now)}</span>
            {profile.show_lunar && lunar && (
              <span className="date-lunar">{formatLunarTraditional(lunar)}</span>
            )}
            {activeTheme.id !== 'default_paper' && activeTheme.id !== 'user_custom' && (
              <span
                className="theme-tag-badge"
                style={{ color: activeTheme.accentHex }}
              >
                {activeTheme.name}
              </span>
            )}
          </div>
        </div>

        <button
          id="btn-poke-mascot"
          type="button"
          className={`vignette-stage ${bouncing ? 'bouncing' : ''}`}
          onClick={handleTapMascot}
          style={{ color: activeTheme.mutedInkHex }}
        >
          {pokeBurstKey > 0 && (
            <span key={pokeBurstKey} className="poke-burst">
              輕輕戳了一下！ ✨
            </span>
          )}
          <img
            src={illustration?.signed_image_url || '/images/default-vignette.png'}
            alt="今日專屬手繪劇情插畫"
            className="vignette-img"
          />
          <span className="poke-hint">
            <Heart size={12} />
            點一下角色戳戳對方{todayPokes > 0 ? ` · 今日已戳 ${todayPokes} 次` : ''}
          </span>
        </button>

        <div className="quote-block">
          <p className="quote-text">{displayQuote}</p>
          <button
            type="button"
            className="quote-shuffle-btn"
            style={{ color: activeTheme.mutedInkHex }}
            onClick={handleShuffleQuote}
          >
            <RefreshCw size={12} />
            換一句今日語錄
          </button>
        </div>

        <div className="status-row">
          {(viewMode === 'dual' || viewMode === 'me') && (
            <span
              className="status-badge"
              style={{ borderColor: `${activeTheme.inkHex}33` }}
            >
              {profile.display_name} {myStatusMeta.emoji}{' '}
              {profile.status_label || myStatusMeta.defaultLabel}
            </span>
          )}
          {(viewMode === 'dual' || viewMode === 'partner') && partner && partnerStatusMeta && (
            <span
              className="status-badge"
              style={{ borderColor: `${activeTheme.inkHex}33` }}
            >
              {partner.display_name} {partnerStatusMeta.emoji}{' '}
              {partner.status_label || partnerStatusMeta.defaultLabel}
            </span>
          )}
        </div>
      </section>

      {/* Latest Partner Cheer / Hand-drawn Sticky Note */}
      {latestPartnerCheer && (
        <section className="sticky-note" aria-label="最新打氣便利貼">
          <div className="sticky-note-header">
            <span>
              {latestPartnerCheer.sender_id === profile.id
                ? `我剛剛寫下的打氣`
                : `來自 ${partner?.display_name ?? '夥伴'} 的便利貼`}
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
        </section>
      )}

      {/* Quick Status Switcher */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Sparkles size={16} />
            快速切換狀態
          </h2>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['dual', 'me', 'partner'] as ViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                className="privacy-pill"
                style={{
                  background: viewMode === mode ? '#1f1f1f' : '#fff',
                  color: viewMode === mode ? '#fff' : undefined,
                }}
                onClick={() => onViewModeChange(mode)}
              >
                {mode === 'dual' ? '雙人' : mode === 'me' ? '僅我' : '僅TA'}
              </button>
            ))}
          </div>
        </div>

        <div className="chip-group">
          {USER_STATUSES.filter((s) => s.code !== 'custom').map((s) => (
            <button
              key={s.code}
              type="button"
              className={`chip ${profile.current_status === s.code ? 'active' : ''}`}
              onClick={() => onStatusChange(s.code)}
            >
              <span>{s.emoji}</span>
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

      {/* Custom Paper Color with WCAG Contrast */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Palette size={16} />
            自訂卡片底色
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
                aria-label={`選擇底色：${preset.label}`}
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

      {/* Daily Highlights / Tasks (Pair & Private RLS) */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">今日完成小事</h2>
          <button
            type="button"
            className="privacy-pill"
            onClick={() => setNewTaskVis((v) => (v === 'pair' ? 'private' : 'pair'))}
          >
            {newTaskVis === 'pair' ? <Eye size={12} /> : <EyeOff size={12} />}
            新增預設：{newTaskVis === 'pair' ? '雙方可見' : '僅自己'}
          </button>
        </div>

        <form className="task-input-row" onSubmit={handleSubmitTask}>
          <input
            type="text"
            className="input"
            maxLength={40}
            placeholder="記下一件今天想完成的小事…"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            style={{ padding: '0 14px' }}
            aria-label="新增小事"
          >
            <Plus size={18} />
          </button>
        </form>

        {tasks.length > 0 ? (
          <ul className="task-list">
            {tasks.map((task) => (
              <li key={task.id} className="task-item">
                <button
                  type="button"
                  className={`task-check ${task.is_done ? 'done' : ''}`}
                  aria-label={task.is_done ? '取消完成' : '標記完成'}
                  onClick={() => onToggleTask(task.id, !task.is_done)}
                >
                  {task.is_done && <Check size={13} />}
                </button>
                <span className={`task-title ${task.is_done ? 'done' : ''}`}>{task.title}</span>
                {task.visibility === 'private' && (
                  <span className="privacy-pill">
                    <EyeOff size={11} />
                    私密
                  </span>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: 4 }}
                  aria-label="刪除小事"
                  onClick={() => onDeleteTask(task.id)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="section-hint">今天還沒有小事清單，寫一件簡單的小目標吧。</p>
        )}

        {partner && partnerTasks.length > 0 && (
          <div style={{ marginTop: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="field-label">{partner.display_name} 的今日小事</span>
            <ul className="task-list">
              {partnerTasks.map((t) => (
                <li key={t.id} className="task-item" style={{ opacity: 0.9 }}>
                  <span className={`task-check ${t.is_done ? 'done' : ''}`}>
                    {t.is_done && <Check size={13} />}
                  </span>
                  <span className={`task-title ${t.is_done ? 'done' : ''}`}>{t.title}</span>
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
          <button
            type="button"
            className="privacy-pill"
            onClick={() => setReflectionVis((v) => (v === 'pair' ? 'private' : 'pair'))}
          >
            {reflectionVis === 'pair' ? <Eye size={12} /> : <EyeOff size={12} />}
            {reflectionVis === 'pair' ? '分享給夥伴' : '僅自己可見'}
          </button>
        </div>

        <div className="chip-group">
          {MOOD_OPTIONS.map((m) => (
            <button
              key={m.code}
              type="button"
              className={`chip ${moodDraft === m.code ? 'active' : ''}`}
              onClick={() => setMoodDraft(moodDraft === m.code ? null : m.code)}
            >
              {m.emoji} {m.label}
            </button>
          ))}
        </div>

        <textarea
          className="textarea"
          maxLength={500}
          placeholder="記錄今天的小確幸或想說的話（設為私密時對方完全看不到）…"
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

        {partner && partnerEntry && (partnerEntry.mood || partnerEntry.reflection) && (
          <div className="cheer-history-item">
            <div className="cheer-meta">
              <strong>{partner.display_name} 的今日分享</strong>
              <span>{renderMoodLabel(partnerEntry)}</span>
            </div>
            {partnerEntry.reflection && (
              <p style={{ margin: 0, fontSize: 13.5 }}>{partnerEntry.reflection}</p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
