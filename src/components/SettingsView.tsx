import {
  ArrowLeft,
  Bell,
  BellOff,
  CalendarHeart,
  Camera,
  ChevronDown,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Flame,
  Heart,
  Laugh,
  Link2Off,
  Loader2,
  MessageSquareQuote,
  PaintBucket,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  UserPlus,
  UserRound,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { computeLinkedDays, nextMilestone } from '../core/engines/linkedDaysCalculator';
import { parseIsoDateLocal, PRESET_APP_BG_COLORS, type QuoteStyle } from '../core/models';
import { processIllustrationCutoutBlob } from '../core/renderer/floodFillCutout';
import {
  fetchTomorrowIllustrationStatus,
  getTomorrowIsoLocal,
  invokeRerollTomorrowIllustration,
  type DuoWorkspaceState,
  type TomorrowIllustrationStatus,
} from '../services/duoService';
import {
  disableWebPush,
  enableWebPush,
  getWebPushStatus,
  type PushPermissionState,
} from '../services/pushService';
import { buildScriptableWidgetCode } from '../utils/scriptableWidgetTemplate';

function generateWidgetSyncCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function CollapsibleSection(props: {
  icon: ReactNode;
  title: string;
  summary?: string;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const { icon, title, summary, isOpen, onToggle, children } = props;
  return (
    <section className="section-card collapsible-card">
      <button
        type="button"
        className="collapsible-trigger"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span className="section-title">
          {icon}
          {title}
        </span>
        <span className="collapsible-meta">
          {summary && <span>{summary}</span>}
          <ChevronDown
            size={16}
            className={`collapsible-chevron ${isOpen ? 'open' : ''}`}
          />
        </span>
      </button>
      {isOpen && <div className="collapsible-body">{children}</div>}
    </section>
  );
}

interface SettingsViewProps {
  workspace: DuoWorkspaceState;
  isDemoMode: boolean;
  onBack: () => void;
  onCreateRoom: () => Promise<void>;
  onJoinRoom: (inviteCode: string) => Promise<void>;
  onLeaveRoom: () => Promise<void>;
  onSimulatePartnerJoin?: () => void;
  onUpdateProfile: (fields: {
    display_name?: string;
    birthday?: string | null;
    app_bg_hex?: string | null;
    daily_reminder_enabled?: boolean;
    daily_reminder_time?: string;
    quote_style?: QuoteStyle;
    character_prompt_desc?: string | null;
    widget_sync_code?: string;
    show_lunar?: boolean;
  }) => Promise<void>;
  onAddAnniversary: (title: string, date: string) => Promise<void>;
  onDeleteAnniversary: (id: string) => Promise<void>;
  onGenerateCharacterSheet: (params: {
    blob: Blob;
    previewUrl: string;
    description: string;
  }) => Promise<void>;
  onSendTestPush?: () => Promise<void>;
  onResetDemo?: () => void;
  onNotify: (msg: string) => void;
}

function daysUntilNextAnniversary(
  dateIso: string,
  today: Date,
): { daysLeft: number; nextYearCount: number } {
  const parsed = parseIsoDateLocal(dateIso);
  if (!parsed) return { daysLeft: 0, nextYearCount: 0 };
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  let target = new Date(today.getFullYear(), parsed.getMonth(), parsed.getDate());
  if (target < todayStart) {
    target = new Date(today.getFullYear() + 1, parsed.getMonth(), parsed.getDate());
  }
  const daysLeft = Math.round((target.getTime() - todayStart.getTime()) / (24 * 60 * 60 * 1000));
  const nextYearCount = Math.max(0, target.getFullYear() - parsed.getFullYear());
  return { daysLeft, nextYearCount };
}

export function SettingsView({
  workspace,
  isDemoMode,
  onBack,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onSimulatePartnerJoin,
  onUpdateProfile,
  onAddAnniversary,
  onDeleteAnniversary,
  onGenerateCharacterSheet,
  onSendTestPush,
  onResetDemo,
  onNotify,
}: SettingsViewProps) {
  const { profile, partner, room, anniversaries } = workspace;

  const [inviteInput, setInviteInput] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [birthday, setBirthday] = useState(profile.birthday ?? '');
  const [savingSettings, setSavingSettings] = useState(false);

  // Multiple anniversaries form
  const [annivTitle, setAnnivTitle] = useState('');
  const [annivDate, setAnnivDate] = useState('');
  const [addingAnniv, setAddingAnniv] = useState(false);

  // Character sheet creation
  const [charDesc, setCharDesc] = useState(profile.character_prompt_desc ?? '');
  const [charPreviewUrl, setCharPreviewUrl] = useState<string | null>(
    workspace.characterSheetSignedUrl,
  );
  const [charFileBlob, setCharFileBlob] = useState<Blob | null>(null);
  const [generatingSheet, setGeneratingSheet] = useState(false);
  const [savingCharDesc, setSavingCharDesc] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Web Push notification state (iOS 16.4+ PWA / Android / Desktop)
  const [pushStatus, setPushStatus] = useState<PushPermissionState>('unsubscribed');
  const [pushBusy, setPushBusy] = useState(false);
  const [sendingTestPush, setSendingTestPush] = useState(false);
  const [reminderTimeDraft, setReminderTimeDraft] = useState(
    profile.daily_reminder_time || '08:30',
  );
  const reminderEnabled = profile.daily_reminder_enabled ?? true;

  // Tomorrow pre-generated illustration status (22:00 cutoff guard + 1x/day manual reroll)
  const [tomorrowStatus, setTomorrowStatus] = useState<TomorrowIllustrationStatus | null>(null);
  const [rerollingTomorrow, setRerollingTomorrow] = useState(false);
  const [rotatingWidgetCode, setRotatingWidgetCode] = useState(false);

  // Accordion collapse state for all sections except Application Background Color (always open)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    getWebPushStatus().then(setPushStatus);
  }, []);

  useEffect(() => {
    let active = true;
    const nowDate = new Date();
    const tomorrowIso = getTomorrowIsoLocal(nowDate);
    if (isDemoMode) {
      // Simulate post-22:00 pre-generated state in demo mode when local clock >= 22:00
      const afterCutoff = nowDate.getHours() >= 22;
      setTomorrowStatus({
        entryDate: tomorrowIso,
        exists: afterCutoff,
        rerollCount: 0,
        holidayTag: null,
        quoteCategory: afterCutoff ? (profile.quote_style === 'pun' ? 'pun' : 'motivation_warm') : null,
        quoteText: null,
      });
      return () => {
        active = false;
      };
    }
    fetchTomorrowIllustrationStatus(profile.id)
      .then((st) => {
        if (active) setTomorrowStatus(st);
      })
      .catch(() => {
        // ignore transient lookup failure
      });
    return () => {
      active = false;
    };
    // Intentionally load on profile.id / demo mode switch (not on quote_style change, so we detect mismatch!)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, isDemoMode]);

  useEffect(() => {
    setReminderTimeDraft(profile.daily_reminder_time || '08:30');
  }, [profile.daily_reminder_time]);

  // Keep form inputs synced when profile refreshes (Realtime or Demo reset)
  useEffect(() => {
    setDisplayName(profile.display_name);
    setBirthday(profile.birthday ?? '');
    setCharDesc(profile.character_prompt_desc ?? '');
  }, [profile.id, profile.display_name, profile.birthday, profile.character_prompt_desc]);

  useEffect(() => {
    setCharPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return workspace.characterSheetSignedUrl;
    });
  }, [workspace.characterSheetSignedUrl]);

  useEffect(() => {
    return () => {
      if (charPreviewUrl && charPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(charPreviewUrl);
      }
    };
  }, [charPreviewUrl]);

  const now = useMemo(() => new Date(), []);
  const linkedDays = useMemo(
    () => computeLinkedDays(parseIsoDateLocal(room?.linked_since_date), now),
    [room?.linked_since_date, now],
  );
  const upcomingMilestone = nextMilestone(linkedDays);
  const milestonePct = Math.min(100, Math.round((linkedDays / upcomingMilestone) * 100));

  const handleCopyInvite = async () => {
    if (!room?.invite_code) return;
    try {
      await navigator.clipboard.writeText(room.invite_code);
      onNotify(`已複製邀請碼 ${room.invite_code}`);
    } catch {
      onNotify(`邀請碼：${room.invite_code}`);
    }
  };

  const handleShareInvite = async () => {
    if (!room?.invite_code) return;
    const shareText = `來和我連動「雙人互動年曆」！打開網址後輸入邀請碼：${room.invite_code}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: '雙人互動年曆邀請',
          text: shareText,
          url: window.location.origin,
        });
        return;
      } catch {
        // user cancelled
      }
    }
    await handleCopyInvite();
  };

  const handleCreate = async () => {
    setPairingBusy(true);
    try {
      await onCreateRoom();
    } finally {
      setPairingBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteInput.trim().toUpperCase();
    if (cleaned.length !== 6) {
      onNotify('請輸入 6 碼房間邀請碼');
      return;
    }
    setPairingBusy(true);
    try {
      await onJoinRoom(cleaned);
      setInviteInput('');
    } finally {
      setPairingBusy(false);
    }
  };

  const handleConfirmLeave = async () => {
    setPairingBusy(true);
    try {
      await onLeaveRoom();
      setConfirmUnlink(false);
    } finally {
      setPairingBusy(false);
    }
  };

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processIllustrationCutoutBlob(file, {
        whiteThreshold: 248,
        cropPadding: 8,
        maxWidth: 768,
        maxHeight: 768,
      });
      setCharFileBlob(processed);
      setCharPreviewUrl(URL.createObjectURL(processed));
      onNotify('已載入角色參考照片，點下方按鈕即可生成手繪設定圖');
    } catch {
      setCharFileBlob(file);
      setCharPreviewUrl(URL.createObjectURL(file));
    } finally {
      e.target.value = '';
    }
  };

  const handleGenerateSheet = async () => {
    if (!charFileBlob || !charPreviewUrl) {
      onNotify('請先選擇一張照片作為角色參考');
      return;
    }
    setGeneratingSheet(true);
    try {
      await onGenerateCharacterSheet({
        blob: charFileBlob,
        previewUrl: charPreviewUrl,
        description: charDesc,
      });
    } finally {
      setGeneratingSheet(false);
    }
  };

  const handleSaveCharDesc = async () => {
    const trimmed = charDesc.trim();
    const current = (profile.character_prompt_desc ?? '').trim();
    if (trimmed === current) {
      onNotify('特徵備註目前沒有變更');
      return;
    }
    setSavingCharDesc(true);
    try {
      await onUpdateProfile({ character_prompt_desc: trimmed || null });
      onNotify(
        trimmed
          ? '已儲存角色特徵備註，後續每日生圖將優先遵循！'
          : '已清除角色特徵備註，將完全依角色設定圖繪製。',
      );
    } finally {
      setSavingCharDesc(false);
    }
  };

  const handleTogglePush = async () => {
    if (isDemoMode) {
      onNotify('登入 Google 帳號並加入主畫面後即可啟用真實推播通知！');
      return;
    }
    setPushBusy(true);
    try {
      if (pushStatus === 'subscribed') {
        await disableWebPush(profile.id);
        setPushStatus('unsubscribed');
        onNotify('已關閉此裝置的推播通知');
      } else {
        await enableWebPush(profile.id);
        setPushStatus('subscribed');
        onNotify('推播通知已啟用！對方互動時將即時提醒你');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err));
      const refreshed = await getWebPushStatus();
      setPushStatus(refreshed);
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    if (!onSendTestPush) return;
    setSendingTestPush(true);
    try {
      await onSendTestPush();
    } finally {
      setSendingTestPush(false);
    }
  };

  const handleToggleDailyReminder = async () => {
    const next = !reminderEnabled;
    await onUpdateProfile({ daily_reminder_enabled: next });
    onNotify(next ? `已開啟每日定時提醒（${reminderTimeDraft}）` : '已關閉每日定時提醒');
  };

  const handleSaveReminderTime = async (nextTime: string) => {
    setReminderTimeDraft(nextTime);
    if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(nextTime)) return;
    await onUpdateProfile({ daily_reminder_time: nextTime });
    onNotify(`每日提醒時間已更新為 ${nextTime}`);
  };

  const activeQuoteStyle: QuoteStyle = profile.quote_style === 'pun' ? 'pun' : 'motivation_warm';

  const { tomorrowLabel, dayAfterLabel, isAfter22Local } = useMemo(() => {
    const dTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const dAfter = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
    const fmt = (d: Date) =>
      `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    return {
      tomorrowLabel: fmt(dTomorrow),
      dayAfterLabel: fmt(dAfter),
      isAfter22Local: now.getHours() >= 22,
    };
  }, [now]);

  const tomorrowStyleMismatch = Boolean(
    tomorrowStatus?.exists &&
      !tomorrowStatus.holidayTag &&
      tomorrowStatus.quoteCategory &&
      tomorrowStatus.quoteCategory !== activeQuoteStyle,
  );

  const handleSelectQuoteStyle = async (style: QuoteStyle) => {
    if (style === activeQuoteStyle) return;
    await onUpdateProfile({ quote_style: style });
    const label = style === 'pun' ? '幹話語錄' : '暖心語錄';
    if (tomorrowStatus?.exists && !tomorrowStatus.holidayTag && tomorrowStatus.quoteCategory !== style) {
      onNotify(
        `已切換為「${label}」（明日 ${tomorrowLabel} 插畫已畫好，預設 ${dayAfterLabel} 生效；可點下方重繪套用到明天）`,
      );
    } else if (isAfter22Local && !tomorrowStatus?.exists) {
      onNotify(`已切換為「${label}」（今晚 22:00 排程後的新一日插畫將自動套用）`);
    } else {
      onNotify(`已切換為「${label}」（將於明天 ${tomorrowLabel} 起自動套用）`);
    }
  };

  const handleCopyWidgetSyncCode = async () => {
    const code = profile.widget_sync_code?.trim();
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      onNotify(`已複製小工具同步碼 ${code}`);
    } catch {
      onNotify(`小工具同步碼：${code}`);
    }
  };

  const handleCopyScriptableCode = async () => {
    const code = profile.widget_sync_code?.trim();
    if (!code) {
      onNotify('請先登入雲端帳號取得專屬小工具同步碼');
      return;
    }
    const supabaseUrl =
      (import.meta.env.VITE_SUPABASE_URL as string | undefined) ||
      'https://wggsuprukzeacbpguxjg.supabase.co';
    const appUrl =
      typeof window !== 'undefined' && window.location.origin.startsWith('http')
        ? window.location.origin
        : 'https://duo-calendar-two.vercel.app';
    const script = buildScriptableWidgetCode({ syncCode: code, supabaseUrl, appUrl });
    try {
      await navigator.clipboard.writeText(script);
      onNotify('已複製專屬 Scriptable 腳本！打開 Scriptable 新增腳本貼上即可');
    } catch {
      onNotify('瀏覽器阻擋自動複製，請再試一次或檢查剪貼簿權限');
    }
  };

  const handleRotateWidgetSyncCode = async () => {
    setRotatingWidgetCode(true);
    try {
      const nextCode = generateWidgetSyncCode();
      await onUpdateProfile({ widget_sync_code: nextCode });
      onNotify(`已重設小工具同步碼為 ${nextCode}（舊腳本需更新同步碼）`);
    } finally {
      setRotatingWidgetCode(false);
    }
  };

  const handleRerollTomorrow = async () => {
    if (rerollingTomorrow) return;
    if (isDemoMode) {
      setRerollingTomorrow(true);
      await new Promise((r) => setTimeout(r, 600));
      setTomorrowStatus((prev) =>
        prev
          ? {
              ...prev,
              quoteCategory: activeQuoteStyle,
              rerollCount: 1,
            }
          : prev,
      );
      setRerollingTomorrow(false);
      onNotify(`（單機示範）已重繪明日（${tomorrowLabel}）插畫並套用新風格！`);
      return;
    }

    setRerollingTomorrow(true);
    try {
      const res = await invokeRerollTomorrowIllustration();
      setTomorrowStatus({
        entryDate: res.entry_date,
        exists: true,
        rerollCount: res.reroll_count,
        holidayTag: res.holiday_tag,
        quoteCategory: res.quote_category,
        quoteText: res.quote_text,
      });
      onNotify(`已依新風格重新繪製明日（${tomorrowLabel}）插畫！`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : String(err));
      // Refresh latest status in case quota was already consumed on another device
      fetchTomorrowIllustrationStatus(profile.id).then(setTomorrowStatus).catch(() => {});
    } finally {
      setRerollingTomorrow(false);
    }
  };

  const handleSavePersonal = async () => {
    setSavingSettings(true);
    try {
      await onUpdateProfile({
        display_name: displayName.trim() || '新夥伴',
        birthday: birthday || null,
      });
      onNotify('已儲存個人資料設定');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSubmitAnniversary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annivTitle.trim() || !annivDate) {
      onNotify('請填寫紀念日名稱與日期');
      return;
    }
    setAddingAnniv(true);
    try {
      await onAddAnniversary(annivTitle.trim(), annivDate);
      setAnnivTitle('');
      setAnnivDate('');
    } finally {
      setAddingAnniv(false);
    }
  };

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
            <Settings size={20} />
            設定
          </h1>
          <p className="brand-subtitle">
            應用程式背景底色、雙人連動與斷開、專屬紀念日、角色與個人資料。
          </p>
        </div>
      </header>

      {/* Application Background Color Selector (Always expanded at top) */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <PaintBucket size={16} />
            應用程式背景底色
          </h2>
          <span className="section-hint">同步套用於全站與桌面小工具</span>
        </div>

        <div className="swatch-row">
          {PRESET_APP_BG_COLORS.map((preset) => {
            const active =
              (profile.app_bg_hex ?? '#F6F3EC').toUpperCase() === preset.hex.toUpperCase();
            return (
              <button
                key={preset.hex}
                type="button"
                className={`swatch-btn ${active ? 'active' : ''}`}
                style={{ backgroundColor: preset.hex }}
                title={preset.label}
                aria-label={`選擇應用程式底色：${preset.label}`}
                onClick={() => onUpdateProfile({ app_bg_hex: preset.hex })}
              />
            );
          })}
          <label className="color-input-wrap" title="自訂應用程式底色">
            <Plus size={16} />
            <input
              type="color"
              value={profile.app_bg_hex ?? '#F6F3EC'}
              onChange={(e) =>
                onUpdateProfile({ app_bg_hex: e.target.value.toUpperCase() })
              }
            />
          </label>
        </div>
      </section>

      {/* Push Notifications (Collapsible) */}
      <CollapsibleSection
        icon={pushStatus === 'subscribed' ? <Bell size={16} /> : <BellOff size={16} />}
        title="即時推播通知"
        summary={
          pushStatus === 'subscribed'
            ? reminderEnabled
              ? `已開啟 · ${reminderTimeDraft}`
              : '已開啟'
            : pushStatus === 'ios_needs_install'
              ? '需先加入主畫面'
              : pushStatus === 'denied'
                ? '權限已封鎖'
                : '尚未開啟'
        }
        isOpen={Boolean(openSections.push)}
        onToggle={() => toggleSection('push')}
      >
        <p className="section-hint">
          當對方戳一下、切換狀態、分享今日完成小事、記錄心情小記或傳送便利貼時，手機將即時收到帶應用程式圖示的通知。
        </p>

        {pushStatus === 'ios_needs_install' && (
          <div className="error-box" style={{ background: '#fff9ec', borderColor: '#f2d399', color: '#7a5418' }}>
            iOS 裝置需先點 Safari 底部「分享 → 加入主畫面」，並從主畫面圖示打開 App，才能啟用系統推播通知。
          </div>
        )}

        {pushStatus === 'denied' && (
          <div className="error-box">
            你先前封鎖了通知權限，請至手機「設定 → 通知 → 雙人年曆」重新開啟通知。
          </div>
        )}

        <div className="btn-row">
          <button
            id="btn-toggle-push"
            type="button"
            className={`btn ${pushStatus === 'subscribed' ? 'btn-secondary' : 'btn-primary'}`}
            disabled={pushBusy || pushStatus === 'unsupported' || pushStatus === 'ios_needs_install'}
            onClick={handleTogglePush}
          >
            {pushBusy ? (
              <Loader2 size={15} className="spin" />
            ) : pushStatus === 'subscribed' ? (
              <BellOff size={15} />
            ) : (
              <Bell size={15} />
            )}
            {pushStatus === 'subscribed' ? '關閉此裝置通知' : '開啟推播通知'}
          </button>

          {pushStatus === 'subscribed' && !isDemoMode && onSendTestPush && (
            <button
              type="button"
              className="btn btn-accent"
              disabled={sendingTestPush}
              onClick={handleTestPush}
            >
              {sendingTestPush ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
              發送測試通知
            </button>
          )}
        </div>

        {/* Custom Daily Reminder Time */}
        <div className="reminder-divider" />

        <div className="toggle-row">
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>系統每日定時提醒</div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              於指定時間推播每日新插畫、專屬紀念日／對方生日提醒與連動里程碑解鎖通知
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={reminderEnabled}
            className={`switch ${reminderEnabled ? 'on' : ''}`}
            onClick={handleToggleDailyReminder}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        {reminderEnabled && (
          <div className="reminder-time-row">
            <label htmlFor="daily-reminder-time" className="inline-icon-text field-label">
              <Clock size={14} />
              每日提醒時間（{profile.timezone || 'Asia/Taipei'}）
            </label>
            <input
              id="daily-reminder-time"
              type="time"
              className="input reminder-time-input"
              value={reminderTimeDraft}
              onChange={(e) => handleSaveReminderTime(e.target.value)}
            />
          </div>
        )}
      </CollapsibleSection>

      {/* Daily Quote Style Selector (Collapsible) */}
      <CollapsibleSection
        icon={<MessageSquareQuote size={16} />}
        title="每日語錄風格"
        summary={
          tomorrowStyleMismatch && tomorrowStatus && tomorrowStatus.rerollCount < 1
            ? `${activeQuoteStyle === 'pun' ? '幹話語錄' : '暖心語錄'} · 可重繪明日`
            : activeQuoteStyle === 'pun'
              ? '幹話語錄'
              : '暖心語錄'
        }
        isOpen={Boolean(openSections.quoteStyle)}
        onToggle={() => toggleSection('quoteStyle')}
      >
        <div className="quote-style-grid" role="radiogroup" aria-label="每日語錄風格">
          <button
            type="button"
            role="radio"
            aria-checked={activeQuoteStyle === 'motivation_warm'}
            className={`quote-style-option ${activeQuoteStyle === 'motivation_warm' ? 'active' : ''}`}
            onClick={() => handleSelectQuoteStyle('motivation_warm')}
          >
            <div className="quote-style-head">
              <Heart size={16} />
              <strong>暖心語錄</strong>
            </div>
            <span className="quote-style-desc">溫柔治癒、日常打氣（350 句）</span>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={activeQuoteStyle === 'pun'}
            className={`quote-style-option ${activeQuoteStyle === 'pun' ? 'active' : ''}`}
            onClick={() => handleSelectQuoteStyle('pun')}
          >
            <div className="quote-style-head">
              <Laugh size={16} />
              <strong>幹話語錄</strong>
            </div>
            <span className="quote-style-desc">職場吐槽、幽默厭世（400 句）</span>
          </button>
        </div>

        <p className="section-hint" style={{ marginTop: 6 }}>
          兩種風格皆保有特殊節日、生日與專屬紀念日限定語錄（70 句）與不重複輪播機制；系統會預先繪製隔日插畫。
        </p>

        {/* Cutoff Status & Optional 1x/day Manual Reroll */}
        {tomorrowStyleMismatch && tomorrowStatus ? (
          <div className="cutoff-notice-box">
            <div className="cutoff-notice-text">
              {tomorrowStatus.rerollCount < 1 ? (
                <>
                  明日（{tomorrowLabel}）插畫已預先依「
                  {tomorrowStatus.quoteCategory === 'pun' ? '幹話語錄' : '暖心語錄'}
                  」繪製完成，預設將於後天（{dayAfterLabel}）起切換為「
                  {activeQuoteStyle === 'pun' ? '幹話語錄' : '暖心語錄'}」。
                </>
              ) : (
                <>
                  今日的明日插畫重繪額度（1 次）已用完，本次切換將於後天（{dayAfterLabel}）起自動生效。
                </>
              )}
            </div>

            {tomorrowStatus.rerollCount < 1 && (
              <button
                type="button"
                className="btn btn-accent"
                style={{ marginTop: 8 }}
                disabled={rerollingTomorrow}
                onClick={handleRerollTomorrow}
              >
                {rerollingTomorrow ? (
                  <Loader2 size={15} className="spin" />
                ) : (
                  <RefreshCw size={15} />
                )}
                {rerollingTomorrow
                  ? '正在重新繪製明日插畫…'
                  : `立即重繪明日（${tomorrowLabel}）插畫（每日限 1 次）`}
              </button>
            )}
          </div>
        ) : (
          <div className="cutoff-status-line">
            <Clock size={13} />
            <span>
              {tomorrowStatus?.exists
                ? tomorrowStatus.holidayTag
                  ? `明日（${tomorrowLabel}）為特殊節日／紀念日，已依節日限定語錄繪製完成；平日將套用「${activeQuoteStyle === 'pun' ? '幹話語錄' : '暖心語錄'}」。`
                  : `明日（${tomorrowLabel}）插畫已繪製完成，已符合目前的「${activeQuoteStyle === 'pun' ? '幹話語錄' : '暖心語錄'}」風格。`
                : isAfter22Local
                  ? `若明日（${tomorrowLabel}）排程已完成，變更將於後天（${dayAfterLabel}）起生效。`
                  : `現在切換將於明天（${tomorrowLabel}）自動生效。`}
            </span>
          </div>
        )}
      </CollapsibleSection>

      {/* iOS Home Screen Widget (Scriptable) (Collapsible) */}
      <CollapsibleSection
        icon={<Smartphone size={16} />}
        title="iOS 桌面小工具（Scriptable）"
        summary={profile.widget_sync_code ? 'v2.3 · 已就緒' : '未產生'}
        isOpen={Boolean(openSections.widget)}
        onToggle={() => toggleSection('widget')}
      >
        <p className="section-hint">
          透過免費 App「Scriptable」在 iPhone 主畫面顯示每日插畫、語錄與農曆，底色自動連動上方設定的應用程式背景底色，並於跨日 00:00 自動重整。
        </p>

        <div className="invite-code-box">
          <div>
            <div style={{ fontSize: 11.5, color: '#8c3d1e', fontWeight: 600 }}>
              我的專屬小工具同步碼（唯讀鑰匙・請勿外流）
            </div>
            <div className="invite-code-value">
              {profile.widget_sync_code || '尚未產生'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="icon-btn"
              aria-label="複製小工具同步碼"
              disabled={!profile.widget_sync_code}
              onClick={handleCopyWidgetSyncCode}
            >
              <Copy size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="重設小工具同步碼"
              disabled={rotatingWidgetCode}
              onClick={handleRotateWidgetSyncCode}
            >
              <RefreshCw size={16} className={rotatingWidgetCode ? 'spin' : ''} />
            </button>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={!profile.widget_sync_code}
          onClick={handleCopyScriptableCode}
        >
          <Code2 size={16} />
          一鍵複製專屬 Scriptable 腳本（v2.3）
        </button>

        <div className="cutoff-status-line" style={{ flexDirection: 'column', gap: 4 }}>
          <strong>安裝步驟（約 1 分鐘）：</strong>
          <span>1. App Store 下載免費 App「Scriptable」</span>
          <span>2. 點上方按鈕複製 v2.3 腳本（已自動填入你的同步碼）</span>
          <span>3. 打開 Scriptable → 新增腳本（或覆蓋舊腳本）→ 貼上並命名「雙人年曆」</span>
          <span>4. 桌面新增「Scriptable」小工具 → 選取「雙人年曆」（Parameter 可選填 dual / me / partner）</span>
        </div>

        {/* Tap Widget to Refresh & Auto-Return to Home Screen */}
        <div className="reminder-divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
            一鍵安裝：點擊小工具重整並自動回主畫面
          </div>
          <p className="section-hint">
            v2.3 腳本已預設綁定「<strong>重整互動年曆</strong>」捷徑。點下方按鈕加入 iCloud 捷徑後，點擊桌面小工具就會背景刷新並自動退回主畫面：
          </p>
          <a
            href="https://www.icloud.com/shortcuts/cec0938fd81e4bfca25adcd5f144f771"
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
            style={{ textDecoration: 'none' }}
          >
            <ExternalLink size={15} />
            一鍵取得「重整互動年曆」捷徑
          </a>
        </div>

        {/* Quick launcher for optional 00:01 iOS Shortcuts Automation */}
        <div className="reminder-divider" />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ fontSize: 13.5, fontWeight: 600 }}>
            選配：00:01 零延遲跨日自動重整（iOS 捷徑）
          </div>
          <p className="section-hint">
            先一鍵取得「<strong>互動年曆每日更新</strong>」捷徑，再到捷徑「自動化」綁定每日 00:01 執行，跨日 1 分鐘內保證換上新圖與新語錄：
          </p>
          <div className="btn-row">
            <a
              href="https://www.icloud.com/shortcuts/260ed709a4b64800b7ed30c87dbc25ca"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              <ExternalLink size={15} />
              取得「互動年曆每日更新」
            </a>
            <a
              href="shortcuts://create-automation"
              className="btn btn-secondary"
              style={{ textDecoration: 'none' }}
            >
              <Clock size={15} />
              前往建立自動化
            </a>
          </div>
          <div className="cutoff-status-line" style={{ flexDirection: 'column', gap: 3 }}>
            <span>1. 先點左側按鈕加入「<strong>互動年曆每日更新</strong>」捷徑</span>
            <span>2. 點右側開啟自動化 → 選「特定時間」設 <strong>00:01</strong>、每天、勾選「立即執行」</span>
            <span>3. 動作直接選擇「<strong>互動年曆每日更新</strong>」→ 按「完成」</span>
          </div>
        </div>
      </CollapsibleSection>

      {/* Pairing, Unlink & Demo Link Simulator (Collapsible) */}
      <CollapsibleSection
        icon={<Flame size={16} />}
        title="雙人連動管理"
        summary={
          partner
            ? linkedDays > 0
              ? `${partner.display_name} · 第 ${linkedDays} 天`
              : `已與 ${partner.display_name} 連動`
            : room
              ? `等待加入 (${room.invite_code})`
              : '未連動'
        }
        isOpen={Boolean(openSections.pairing)}
        onToggle={() => toggleSection('pairing')}
      >

        {room ? (
          <>
            <div className="invite-code-box">
              <div>
                <div style={{ fontSize: 11.5, color: '#8c3d1e', fontWeight: 600 }}>
                  房間邀請碼（{room.status === 'active' && partner ? '已連動' : '等待夥伴加入'}）
                </div>
                <div className="invite-code-value">{room.invite_code}</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="複製邀請碼"
                  onClick={handleCopyInvite}
                >
                  <Copy size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="分享邀請連結"
                  onClick={handleShareInvite}
                >
                  <Share2 size={16} />
                </button>
              </div>
            </div>

            {partner ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>
                    連動夥伴：{partner.display_name}（各自保有獨立年曆與專屬角色插畫）
                  </span>
                  <span className="section-hint">
                    距離 {upcomingMilestone} 天里程碑還差{' '}
                    {Math.max(0, upcomingMilestone - linkedDays)} 天
                  </span>
                </div>
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${milestonePct}%` }} />
                </div>
                <p className="section-hint">
                  純累計連動天數（零斷簽懲罰），達 7 / 30 / 100 / 365 天自動解鎖限定紙感主題。
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p className="section-hint">
                  把上面的 6 碼邀請碼傳給對方，對方打開網址輸入後即開始同步雙方獨立年曆！
                </p>
                {isDemoMode && onSimulatePartnerJoin && (
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={onSimulatePartnerJoin}
                  >
                    <UserPlus size={16} />
                    模擬夥伴「兔兔」輸入邀請碼加入
                  </button>
                )}
              </div>
            )}

            {/* Unlink / Disconnect Room with 2-step Confirmation */}
            {!confirmUnlink ? (
              <button
                id="btn-unlink-room"
                type="button"
                className="btn btn-danger-outline"
                disabled={pairingBusy}
                onClick={() => setConfirmUnlink(true)}
              >
                <Link2Off size={15} />
                {partner ? '解除雙人連動' : '取消等待房間'}
              </button>
            ) : (
              <div className="danger-confirm-box">
                <p style={{ margin: 0, fontSize: 13, color: '#8f2525' }}>
                  {partner
                    ? `確定要解除與 ${partner.display_name} 的連動嗎？解除後將回到單人模式，你自己的個人年曆與回憶錄紀錄都會完整保留。`
                    : '確定要關閉這個等待中的房間並回到單人模式嗎？'}
                </p>
                <div className="btn-row" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={pairingBusy}
                    onClick={() => setConfirmUnlink(false)}
                  >
                    先不要
                  </button>
                  <button
                    id="btn-confirm-unlink"
                    type="button"
                    className="btn btn-danger"
                    disabled={pairingBusy}
                    onClick={handleConfirmLeave}
                  >
                    {pairingBusy ? <Loader2 size={15} className="spin" /> : <Link2Off size={15} />}
                    確認解除連動
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="section-hint">
              建立專屬房間取得 6 碼邀請碼，或輸入對方的邀請碼完成連動。
              {isDemoMode && '（單機預覽可直接建立房間模擬等待、或輸入任意 6 碼體驗加入連動！）'}
            </p>
            <button
              id="btn-create-room"
              type="button"
              className="btn btn-accent"
              disabled={pairingBusy}
              onClick={handleCreate}
            >
              {pairingBusy ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
              建立雙人房間（產生 6 碼邀請碼）
            </button>

            <form className="task-input-row" onSubmit={handleJoin}>
              <input
                type="text"
                className="input"
                maxLength={6}
                placeholder={isDemoMode ? '輸入任意 6 碼（例：DUO826）' : '輸入對方的 6 碼邀請碼…'}
                style={{ textTransform: 'uppercase', letterSpacing: '0.12em' }}
                value={inviteInput}
                onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={pairingBusy}
                style={{ whiteSpace: 'nowrap' }}
              >
                加入房間
              </button>
            </form>
          </>
        )}
      </CollapsibleSection>

      {/* Multiple Custom Anniversaries (Collapsible) */}
      <CollapsibleSection
        icon={<CalendarHeart size={16} />}
        title="專屬紀念日"
        summary={`${anniversaries.length} 個`}
        isOpen={Boolean(openSections.anniversaries)}
        onToggle={() => toggleSection('anniversaries')}
      >

        <form
          onSubmit={handleSubmitAnniversary}
          style={{ display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div className="date-grid">
            <input
              type="text"
              className="input"
              maxLength={30}
              placeholder="紀念日名稱（例：交往紀念日）"
              value={annivTitle}
              onChange={(e) => setAnnivTitle(e.target.value)}
            />
            <input
              type="date"
              className="input"
              aria-label="紀念日日期"
              value={annivDate}
              onChange={(e) => setAnnivDate(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-secondary"
            disabled={addingAnniv || !annivTitle.trim() || !annivDate}
          >
            {addingAnniv ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
            新增專屬紀念日
          </button>
        </form>

        {anniversaries.length > 0 ? (
          <ul className="task-list">
            {anniversaries.map((item) => {
              const { daysLeft, nextYearCount } = daysUntilNextAnniversary(
                item.anniversary_date,
                now,
              );
              return (
                <li key={item.id} className="anniv-item">
                  <div className="anniv-info">
                    <strong>{item.title}</strong>
                    <span className="section-hint">
                      {item.anniversary_date}
                      {daysLeft === 0
                        ? ' · 就是今天！'
                        : ` · 距離${nextYearCount > 0 ? `第 ${nextYearCount} 週年` : '下次'}還有 ${daysLeft} 天`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ padding: 6 }}
                    aria-label={`刪除紀念日 ${item.title}`}
                    onClick={() => onDeleteAnniversary(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="section-hint">
            尚未新增專屬紀念日，新增後每年當天都會換上專屬主題並反映在隔日自動繪圖中。
          </p>
        )}
      </CollapsibleSection>

      {/* Character Sheet Generator (Collapsible) */}
      <CollapsibleSection
        icon={<UserRound size={16} />}
        title="我的專屬手繪角色設定"
        summary={charPreviewUrl ? '已設定' : '尚未設定'}
        isOpen={Boolean(openSections.character)}
        onToggle={() => toggleSection('character')}
      >
        <p className="section-hint">
          上傳代表你（或毛孩／玩偶）的照片生成個人角色設定圖；系統會在每日夜間自動替你繪製隔天的透明去背個人插畫（每位使用者各自獨立生成）。
        </p>

        {charPreviewUrl && (
          <div className="studio-preview checkerboard" style={{ height: 190 }}>
            <img src={charPreviewUrl} alt="我的角色設定圖預覽" />
          </div>
        )}

        <div className="field">
          <label htmlFor="char-desc" className="field-label">
            角色特徵備註（選填，支援保留或排除配飾）
          </label>
          <div className="task-input-row">
            <input
              id="char-desc"
              type="text"
              className="input"
              maxLength={120}
              placeholder="例：保留藍色小睡帽；或「只要角色本體，拿掉原圖眼鏡」"
              value={charDesc}
              onChange={(e) => setCharDesc(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary"
              style={{ whiteSpace: 'nowrap' }}
              disabled={savingCharDesc || charDesc.trim() === (profile.character_prompt_desc ?? '').trim()}
              onClick={handleSaveCharDesc}
            >
              {savingCharDesc ? <Loader2 size={14} className="spin" /> : '儲存備註'}
            </button>
          </div>
          <span className="section-hint">
            免重傳照片即可單獨修改備註；備註內容會以最高優先權直通後續每日生圖提示詞。
          </span>
        </div>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handlePhotoSelected}
        />

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => photoInputRef.current?.click()}
          >
            <Camera size={16} />
            選擇參考照
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={generatingSheet || !charFileBlob}
            onClick={handleGenerateSheet}
          >
            {generatingSheet ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
            生成角色圖
          </button>
        </div>
      </CollapsibleSection>

      {/* Personal & Calendar Preferences (Collapsible) */}
      <CollapsibleSection
        icon={<Settings size={16} />}
        title="個人資料與年曆偏好"
        summary={profile.display_name}
        isOpen={Boolean(openSections.personal)}
        onToggle={() => toggleSection('personal')}
      >

        <div className="date-grid">
          <div className="field">
            <label htmlFor="display-name" className="field-label">
              我的暱稱
            </label>
            <input
              id="display-name"
              type="text"
              className="input"
              maxLength={20}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="my-birthday" className="field-label">
              我的生日（當日自動換膚）
            </label>
            <input
              id="my-birthday"
              type="date"
              className="input"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
            />
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={savingSettings}
          onClick={handleSavePersonal}
        >
          {savingSettings ? '儲存中…' : '儲存個人資料'}
        </button>

        <div className="toggle-row" style={{ marginTop: 4 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>顯示農曆日期</div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              於年曆卡右上角顯示傳統農曆（例：正月初一、八月十五）
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.show_lunar}
            className={`switch ${profile.show_lunar ? 'on' : ''}`}
            onClick={() => onUpdateProfile({ show_lunar: !profile.show_lunar })}
          >
            <span className="switch-thumb" />
          </button>
        </div>

        {isDemoMode && onResetDemo && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ marginTop: 6 }}
            onClick={onResetDemo}
          >
            <RotateCcw size={15} />
            重設單機示範資料（含初次設定）
          </button>
        )}
      </CollapsibleSection>
    </div>
  );
}
