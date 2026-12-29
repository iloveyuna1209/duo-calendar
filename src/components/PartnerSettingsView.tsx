import {
  Camera,
  Copy,
  Flame,
  HeartHandshake,
  Loader2,
  RotateCcw,
  Share2,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { computeLinkedDays, nextMilestone } from '../core/engines/linkedDaysCalculator';
import { parseIsoDateLocal, type QuoteStyle } from '../core/models';
import { processIllustrationCutoutBlob } from '../core/renderer/floodFillCutout';
import type { DuoWorkspaceState } from '../services/duoService';

interface PartnerSettingsViewProps {
  workspace: DuoWorkspaceState;
  isDemoMode: boolean;
  onCreateRoom: () => Promise<void>;
  onJoinRoom: (inviteCode: string) => Promise<void>;
  onUpdateProfile: (fields: {
    display_name?: string;
    birthday?: string | null;
    quote_style?: QuoteStyle;
    show_lunar?: boolean;
  }) => Promise<void>;
  onUpdateAnniversary: (date: string | null) => Promise<void>;
  onGenerateCharacterSheet: (params: {
    blob: Blob;
    previewUrl: string;
    description: string;
  }) => Promise<void>;
  onResetDemo?: () => void;
  onNotify: (msg: string) => void;
}

export function PartnerSettingsView({
  workspace,
  isDemoMode,
  onCreateRoom,
  onJoinRoom,
  onUpdateProfile,
  onUpdateAnniversary,
  onGenerateCharacterSheet,
  onResetDemo,
  onNotify,
}: PartnerSettingsViewProps) {
  const { profile, partner, room } = workspace;

  const [inviteInput, setInviteInput] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);

  const [displayName, setDisplayName] = useState(profile.display_name);
  const [birthday, setBirthday] = useState(profile.birthday ?? '');
  const [anniversary, setAnniversary] = useState(room?.anniversary_date ?? '');
  const [savingSettings, setSavingSettings] = useState(false);

  // Character sheet creation
  const [charDesc, setCharDesc] = useState(profile.character_prompt_desc ?? '');
  const [charPreviewUrl, setCharPreviewUrl] = useState<string | null>(
    workspace.characterSheetSignedUrl,
  );
  const [charFileBlob, setCharFileBlob] = useState<Blob | null>(null);
  const [generatingSheet, setGeneratingSheet] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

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

  const handlePhotoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      // Optional clean PNG conversion & downscale before uploading to avatars bucket
      const processed = await processIllustrationCutoutBlob(file, {
        whiteThreshold: 248,
        cropPadding: 8,
        maxWidth: 768,
        maxHeight: 768,
      });
      setCharFileBlob(processed);
      setCharPreviewUrl(URL.createObjectURL(processed));
      onNotify('已載入角色參考照片，點下方按鈕即可請 Gemini 生成手繪設定圖');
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

  const handleSavePersonal = async () => {
    setSavingSettings(true);
    try {
      await onUpdateProfile({
        display_name: displayName.trim() || '新夥伴',
        birthday: birthday || null,
      });
      if (room) {
        await onUpdateAnniversary(anniversary || null);
      }
      onNotify('已儲存個人與紀念日設定');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="page-scroll">
      <header className="top-bar">
        <div>
          <h1 className="brand-title">
            <HeartHandshake size={20} />
            雙人連動 & 角色設定
          </h1>
          <p className="brand-subtitle">配對房間、角色形象、紀念日與個人偏好設定。</p>
        </div>
      </header>

      {/* Pairing & Linked Days Milestone */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <Flame size={16} />
            雙人配對狀態
          </h2>
          {linkedDays > 0 && <span className="linked-pill">第 {linkedDays} 天</span>}
        </div>

        {room ? (
          <>
            <div className="invite-code-box">
              <div>
                <div style={{ fontSize: 11.5, color: '#8c3d1e', fontWeight: 600 }}>
                  房間邀請碼（{room.status === 'active' ? '已連動' : '等待夥伴加入'}）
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
                    連動夥伴：{partner.display_name}
                  </span>
                  <span className="section-hint">
                    距離 {upcomingMilestone} 天里程碑還差 {Math.max(0, upcomingMilestone - linkedDays)} 天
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
              <p className="section-hint">
                把上面的 6 碼邀請碼傳給對方，對方在手機瀏覽器打開此網址並輸入後即自動開始同步！
              </p>
            )}
          </>
        ) : (
          <>
            <p className="section-hint">
              建立專屬房間取得 6 碼邀請碼，或直接輸入對方給你的邀請碼完成連動。
            </p>
            <button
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
                placeholder="輸入對方的 6 碼邀請碼…"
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
      </section>

      {/* Character Sheet Generator */}
      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">
            <UserRound size={16} />
            我的專屬手繪角色設定
          </h2>
        </div>
        <p className="section-hint">
          上傳一張代表你（或毛孩／玩偶）的照片，AI 會生成固定風格的雙視角設定圖，讓每天的劇情插畫角色長相一致。
        </p>

        {charPreviewUrl && (
          <div className="studio-preview checkerboard" style={{ height: 190 }}>
            <img src={charPreviewUrl} alt="我的角色設定圖預覽" />
          </div>
        )}

        <div className="field">
          <label htmlFor="char-desc" className="field-label">
            保留特徵備註（選填）
          </label>
          <input
            id="char-desc"
            type="text"
            className="input"
            maxLength={80}
            placeholder="例如：圓框眼鏡、橘白毛色、常戴米色圍巾"
            value={charDesc}
            onChange={(e) => setCharDesc(e.target.value)}
          />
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
      </section>

      {/* Personal & Calendar Preferences */}
      <section className="section-card">
        <h2 className="section-title">個人資料與年曆偏好</h2>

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

        <div className="date-grid">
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
          <div className="field">
            <label htmlFor="pair-anniversary" className="field-label">
              專屬紀念日
            </label>
            <input
              id="pair-anniversary"
              type="date"
              className="input"
              disabled={!room}
              value={anniversary}
              onChange={(e) => setAnniversary(e.target.value)}
            />
          </div>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          disabled={savingSettings}
          onClick={handleSavePersonal}
        >
          {savingSettings ? '儲存中…' : '儲存個人與紀念日'}
        </button>

        <div className="field" style={{ marginTop: 4 }}>
          <span className="field-label">每日語錄風格</span>
          <div className="chip-group">
            {(
              [
                { code: 'motivation_warm', label: '☀️ 溫暖激勵' },
                { code: 'pun', label: '🍓 可愛諧音梗' },
                { code: 'mixed', label: '🎲 混合隨機' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                className={`chip ${profile.quote_style === opt.code ? 'active' : ''}`}
                onClick={() => onUpdateProfile({ quote_style: opt.code })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="toggle-row">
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
            重設單機示範資料
          </button>
        )}
      </section>
    </div>
  );
}
