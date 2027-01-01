import { Check, Download, Loader2, Share, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export interface IllustrationZoomTarget {
  imageUrl: string;
  ownerName: string;
  dateIso: string;
  quote: string;
  bgHex: string;
  bgGradientEndHex: string;
}

interface IllustrationLightboxProps {
  target: IllustrationZoomTarget;
  onClose: () => void;
}

type ExportBgMode = 'paper' | 'transparent';

function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('圖片載入失敗'));
    };
    img.src = objectUrl;
  });
}

async function renderIllustrationPngBlob(params: {
  imageUrl: string;
  bgMode: ExportBgMode;
  bgHex: string;
  bgGradientEndHex: string;
}): Promise<Blob> {
  const resp = await fetch(params.imageUrl, { mode: 'cors' });
  if (!resp.ok) throw new Error(`無法讀取插畫（${resp.status}）`);
  const sourceBlob = await resp.blob();

  // If user wants transparent PNG and source is already PNG, return exact bytes
  if (params.bgMode === 'transparent' && sourceBlob.type === 'image/png') {
    return sourceBlob;
  }

  const img = await loadImageFromBlob(sourceBlob);
  const size = Math.max(1024, img.naturalWidth || 1024, img.naturalHeight || 1024);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('瀏覽器不支援圖片匯出');

  if (params.bgMode === 'paper') {
    if (params.bgHex === params.bgGradientEndHex) {
      ctx.fillStyle = params.bgHex;
    } else {
      const grad = ctx.createLinearGradient(0, 0, size * 0.6, size);
      grad.addColorStop(0, params.bgHex);
      grad.addColorStop(1, params.bgGradientEndHex);
      ctx.fillStyle = grad;
    }
    ctx.fillRect(0, 0, size, size);
  }

  const padding = params.bgMode === 'paper' ? Math.round(size * 0.08) : 0;
  const maxDraw = size - padding * 2;
  const iw = img.naturalWidth || size;
  const ih = img.naturalHeight || size;
  const scale = Math.min(maxDraw / iw, maxDraw / ih);
  const dw = Math.round(iw * scale);
  const dh = Math.round(ih * scale);
  const dx = Math.round((size - dw) / 2);
  const dy = Math.round((size - dh) / 2);
  ctx.drawImage(img, dx, dy, dw, dh);

  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((out) => {
      if (out) resolve(out);
      else reject(new Error('PNG 轉換失敗'));
    }, 'image/png');
  });
}

export function IllustrationLightbox({ target, onClose }: IllustrationLightboxProps) {
  const [bgMode, setBgMode] = useState<ExportBgMode>('paper');
  const [preparing, setPreparing] = useState(true);
  const [preparedFile, setPreparedFile] = useState<File | null>(null);
  const [preparedPreviewUrl, setPreparedPreviewUrl] = useState<string | null>(null);
  const [prepareError, setPrepareError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'done'>('idle');

  const safeOwner = target.ownerName.replace(/[^\p{L}\p{N}_-]/gu, '') || 'calendar';
  const fileName = `calendar-${target.dateIso}-${safeOwner}${bgMode === 'transparent' ? '-transparent' : ''}.png`;

  // Close on Escape and lock body scroll while modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  // Pre-build PNG File immediately so iOS Safari navigator.share() preserves user-gesture activation
  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    setPreparing(true);
    setPrepareError(null);
    setSaveState('idle');

    renderIllustrationPngBlob({
      imageUrl: target.imageUrl,
      bgMode,
      bgHex: target.bgHex,
      bgGradientEndHex: target.bgGradientEndHex,
    })
      .then((blob) => {
        if (cancelled) return;
        const file = new File([blob], fileName, { type: 'image/png' });
        createdUrl = URL.createObjectURL(blob);
        setPreparedFile(file);
        setPreparedPreviewUrl(createdUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setPreparedFile(null);
        setPreparedPreviewUrl(null);
        setPrepareError(err instanceof Error ? err.message : '圖片準備失敗');
      })
      .finally(() => {
        if (!cancelled) setPreparing(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [target.imageUrl, target.bgHex, target.bgGradientEndHex, bgMode, fileName]);

  const supportsFileShare = (() => {
    if (!preparedFile || typeof navigator === 'undefined') return false;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      return navigator.canShare({ files: [preparedFile] });
    } catch {
      return false;
    }
  })();

  const handleSaveToAlbum = async () => {
    if (!preparedFile || !preparedPreviewUrl || saveState === 'saving') return;
    setSaveState('saving');
    try {
      if (supportsFileShare) {
        await navigator.share({
          files: [preparedFile],
          title: `${target.ownerName} 的 ${target.dateIso} 插畫`,
        });
        setSaveState('done');
        window.setTimeout(() => setSaveState('idle'), 2000);
        return;
      }

      // Desktop & non-WebShare fallback: direct PNG download
      const a = document.createElement('a');
      a.href = preparedPreviewUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setSaveState('done');
      window.setTimeout(() => setSaveState('idle'), 2000);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setSaveState('idle');
        return;
      }
      setSaveState('idle');
    }
  };

  const paperBgStyle =
    target.bgHex === target.bgGradientEndHex
      ? { background: target.bgHex }
      : {
          background: `linear-gradient(155deg, ${target.bgHex} 0%, ${target.bgGradientEndHex} 100%)`,
        };

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${target.ownerName} 的今日插畫放大檢視`}
      onClick={onClose}
    >
      <div className="lightbox-card" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-header">
          <div>
            <strong className="lightbox-title">{target.ownerName} 的今日插畫</strong>
            <span className="lightbox-date">{target.dateIso}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="關閉放大檢視"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div
          className={`lightbox-stage ${bgMode === 'transparent' ? 'lightbox-checkerboard' : ''}`}
          style={
            bgMode === 'paper'
              ? { ...paperBgStyle, padding: preparedPreviewUrl ? 0 : 16 }
              : undefined
          }
        >
          <img
            src={preparedPreviewUrl || target.imageUrl}
            alt={`${target.ownerName} 的今日專屬手繪插畫`}
            className="lightbox-img"
          />
        </div>

        {target.quote && <p className="lightbox-quote">{target.quote}</p>}

        <div className="lightbox-mode-row" role="tablist" aria-label="儲存背景格式">
          <button
            type="button"
            role="tab"
            aria-selected={bgMode === 'paper'}
            className={`seg-btn ${bgMode === 'paper' ? 'active' : ''}`}
            onClick={() => setBgMode('paper')}
          >
            含卡片底色
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bgMode === 'transparent'}
            className={`seg-btn ${bgMode === 'transparent' ? 'active' : ''}`}
            onClick={() => setBgMode('transparent')}
          >
            透明去背 PNG
          </button>
        </div>

        {prepareError && <div className="error-box">{prepareError}</div>}

        <button
          type="button"
          className="btn btn-primary"
          disabled={preparing || !preparedFile || saveState === 'saving'}
          onClick={handleSaveToAlbum}
        >
          {preparing || saveState === 'saving' ? (
            <>
              <Loader2 size={16} className="spin" />
              {preparing ? '準備高畫質圖片中…' : '開啟儲存中…'}
            </>
          ) : saveState === 'done' ? (
            <>
              <Check size={16} />
              {supportsFileShare ? '已開啟儲存選項' : '已下載插畫 PNG'}
            </>
          ) : supportsFileShare ? (
            <>
              <Share size={16} />
              存到相簿
            </>
          ) : (
            <>
              <Download size={16} />
              存到相簿／下載 PNG
            </>
          )}
        </button>

        <p className="lightbox-hint">
          iPhone 使用者點「存到相簿」後選「儲存影像」，或直接長按上方圖片「加入照片」。
        </p>
      </div>
    </div>
  );
}
