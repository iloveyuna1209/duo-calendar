import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  formatLocalIsoDate,
  HOLIDAY_TAG_OPTIONS,
  type QuoteEntry,
} from '../core/models';
import { processIllustrationCutoutBlob } from '../core/renderer/floodFillCutout';
import quotesWarmJson from '../data/quotes_warm.json';
import {
  invokeGenerateDailyScene,
  type DuoWorkspaceState,
} from '../services/duoService';
import { supabase } from '../services/supabaseClient';

const WARM_QUOTES = quotesWarmJson as QuoteEntry[];

interface AiStudioViewProps {
  workspace: DuoWorkspaceState;
  isDemoMode: boolean;
  onApproveIllustration: (params: {
    blob: Blob;
    previewUrl: string;
    quoteText: string;
    holidayTag: string | null;
    illustrationId?: string;
  }) => Promise<void>;
}

export function AiStudioView({
  workspace,
  isDemoMode,
  onApproveIllustration,
}: AiStudioViewProps) {
  const [quoteText, setQuoteText] = useState(
    workspace.illustration?.quote_text_snapshot ||
      workspace.profile.latest_quote_text ||
      '今天的你已經很努力了，記得拍拍自己。',
  );
  const [holidayTag, setHolidayTag] = useState<string>('');
  const [applyOuterCutout, setApplyOuterCutout] = useState(true);
  const [previewOnCardBg, setPreviewOnCardBg] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [rawBlob, setRawBlob] = useState<Blob | null>(null);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | undefined>(undefined);
  const [rerollsRemaining, setRerollsRemaining] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const runCutoutAndPreview = async (sourceBlob: Blob, shouldCutout: boolean) => {
    const outBlob = shouldCutout
      ? await processIllustrationCutoutBlob(sourceBlob)
      : sourceBlob;
    setProcessedBlob(outBlob);
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(outBlob);
    });
  };

  const handleToggleCutout = async () => {
    const next = !applyOuterCutout;
    setApplyOuterCutout(next);
    if (rawBlob) {
      await runCutoutAndPreview(rawBlob, next);
    }
  };

  const handleGenerateDraft = async (isReroll = false) => {
    if (!quoteText.trim()) {
      setErrorMessage('請先輸入今日語錄。');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);

    if (isDemoMode || !supabase) {
      // Demo fallback: load bundled illustration and run real browser Flood-Fill cutout
      try {
        setStatusMessage('單機預覽模式：載入範例手繪插畫並執行外圍 Flood-Fill 去背…');
        const res = await fetch('/images/default-vignette.png');
        const blob = await res.blob();
        setRawBlob(blob);
        setDraftId(undefined);
        await runCutoutAndPreview(blob, applyOuterCutout);
        setStatusMessage(
          '示範圖去背完成！你也可以點「匯入本機圖片」測試任何白底手繪圖的透明去背效果，登入 Supabase 後即可直連 Gemini 生圖。',
        );
      } catch (e) {
        setErrorMessage(`預覽載入失敗：${String(e)}`);
      } finally {
        setIsGenerating(false);
      }
      return;
    }

    try {
      setStatusMessage('正在呼叫 Gemini 編排場景並繪製今日專屬插畫…');
      const todayIso = formatLocalIsoDate();
      const data = await invokeGenerateDailyScene({
        entry_date: todayIso,
        quote_text: quoteText.trim(),
        holiday_tag: holidayTag || null,
        room_id: workspace.room?.id ?? null,
        is_reroll: isReroll,
      });

      const { data: downloaded, error: dlErr } = await supabase.storage
        .from('illustrations')
        .download(data.raw_image_path);
      if (dlErr || !downloaded) {
        throw new Error(dlErr?.message || '無法下載剛生成的原始圖片');
      }

      setRawBlob(downloaded);
      setDraftId(data.id);
      setRerollsRemaining(data.rerolls_remaining);
      await runCutoutAndPreview(downloaded, applyOuterCutout);
      setStatusMessage(
        `生成完成（剩餘重抽 ${data.rerolls_remaining} 次）— 確認無誤即可套用至今日年曆！`,
      );
    } catch (e) {
      setErrorMessage(`生圖失敗，請確認已設定 Supabase Secrets 與 GEMINI_API_KEY：${String(e)}`);
      setStatusMessage(null);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleLocalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setStatusMessage('正在於瀏覽器端執行外圍白底 Flood-Fill 透明去背…');
    try {
      setRawBlob(file);
      setDraftId(undefined);
      await runCutoutAndPreview(file, applyOuterCutout);
      setStatusMessage('本機圖片去背預覽完成！確認沒問題可直接套用至今日年曆。');
    } catch (err) {
      setErrorMessage(`圖片處理失敗：${String(err)}`);
      setStatusMessage(null);
    } finally {
      e.target.value = '';
    }
  };

  const handlePickRandomQuote = () => {
    const pick = WARM_QUOTES[Math.floor(Math.random() * WARM_QUOTES.length)];
    if (pick) setQuoteText(pick.text);
  };

  const handleApprove = async () => {
    if (!processedBlob || !previewUrl) return;
    setIsApplying(true);
    setErrorMessage(null);
    try {
      await onApproveIllustration({
        blob: processedBlob,
        previewUrl,
        quoteText: quoteText.trim(),
        holidayTag: holidayTag || null,
        illustrationId: draftId,
      });
      setStatusMessage('已套用並同步至今日年曆！');
    } catch (e) {
      setErrorMessage(`套用失敗：${String(e)}`);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="page-scroll">
      <header className="top-bar">
        <div>
          <h1 className="brand-title">
            <Wand2 size={20} />
            AI 劇情前處理工作室
          </h1>
          <p className="brand-subtitle">
            依今日語錄與雙人角色生成插畫，外圍透明去背後同步到年曆。
          </p>
        </div>
      </header>

      <section className="section-card">
        <div className="field">
          <div className="section-header">
            <label htmlFor="studio-quote" className="field-label">
              今日語錄（純畫面參考，AI 嚴格禁字）
            </label>
            <button
              type="button"
              className="privacy-pill"
              onClick={handlePickRandomQuote}
            >
              隨機抽一句
            </button>
          </div>
          <textarea
            id="studio-quote"
            className="textarea"
            rows={2}
            value={quoteText}
            onChange={(e) => setQuoteText(e.target.value)}
            placeholder="輸入想轉成手繪劇情畫面的今日語錄…"
          />
        </div>

        <div className="field">
          <label htmlFor="studio-holiday" className="field-label">
            節日標籤（選配）
          </label>
          <select
            id="studio-holiday"
            className="select"
            value={holidayTag}
            onChange={(e) => setHolidayTag(e.target.value)}
          >
            {HOLIDAY_TAG_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="toggle-row">
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>
              外圍白底透明去背（保留角色內部白填色）
            </div>
            <div style={{ fontSize: 12, color: 'var(--ink-secondary)' }}>
              讓插畫自然融入任意自訂底色與節日漸層
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={applyOuterCutout}
            className={`switch ${applyOuterCutout ? 'on' : ''}`}
            onClick={handleToggleCutout}
          >
            <span className="switch-thumb" />
          </button>
        </div>
      </section>

      <section className="section-card">
        <div className="section-header">
          <h2 className="section-title">預覽畫布</h2>
          <button
            type="button"
            className="privacy-pill"
            onClick={() => setPreviewOnCardBg((v) => !v)}
          >
            {previewOnCardBg ? '切換透明棋盤格' : '預覽於目前年曆底色'}
          </button>
        </div>

        <div
          className={`studio-preview ${previewOnCardBg ? '' : 'checkerboard'}`}
          style={
            previewOnCardBg
              ? { backgroundColor: workspace.profile.custom_bg_hex || '#FFF5E8' }
              : undefined
          }
        >
          {isGenerating ? (
            <div style={{ textAlign: 'center', color: 'var(--ink-secondary)' }}>
              <Loader2 size={28} className="spin" />
              <div style={{ marginTop: 8, fontSize: 13 }}>繪製與去背處理中…</div>
            </div>
          ) : previewUrl ? (
            <img src={previewUrl} alt="AI 劇情預覽圖" />
          ) : (
            <span style={{ fontSize: 13.5, color: 'var(--ink-tertiary)' }}>
              尚未生成預覽圖，點下方按鈕開始創作
            </span>
          )}
        </div>

        {statusMessage && <p className="section-hint">{statusMessage}</p>}
        {errorMessage && <div className="error-box">{errorMessage}</div>}

        <div className="btn-row">
          <button
            id="btn-generate-scene"
            type="button"
            className="btn btn-primary"
            disabled={isGenerating || (rerollsRemaining !== null && rerollsRemaining <= 0 && Boolean(rawBlob))}
            onClick={() => handleGenerateDraft(Boolean(rawBlob))}
          >
            {rawBlob ? <RefreshCw size={16} /> : <Sparkles size={16} />}
            {rawBlob ? '重抽一張' : '生成今日插畫'}
          </button>

          <button
            id="btn-approve-scene"
            type="button"
            className="btn btn-accent"
            disabled={!processedBlob || isApplying}
            onClick={handleApprove}
          >
            {isApplying ? <Loader2 size={16} className="spin" /> : <CheckCircle2 size={16} />}
            套用至年曆
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleLocalFileUpload}
        />
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => fileInputRef.current?.click()}
        >
          <ImagePlus size={16} />
          從相簿匯入圖片去背並套用
        </button>
      </section>
    </div>
  );
}
