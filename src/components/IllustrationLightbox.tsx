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

interface PreparedAsset {
  file: File;
  objectUrl: string;
}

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

async function buildPngBlobs(params: {
  imageUrl: string;
  bgHex: string;
  bgGradientEndHex: string;
}): Promise<{ paper: Blob; transparent: Blob }> {
  const resp = await fetch(params.imageUrl, { mode: 'cors' });
  if (!resp.ok) throw new Error(`無法讀取插畫（${resp.status}）`);
  const sourceBlob = await resp.blob();
  const img = await loadImageFromBlob(sourceBlob);
  const size = Math.max(1024, img.naturalWidth || 1024, img.naturalHeight || 1024);

  const renderCanvas = async (withPaperBg: boolean): Promise<Blob> => {
    if (!withPaperBg && sourceBlob.type === 'image/png') {
      return sourceBlob;
    }
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('瀏覽器不支援圖片匯出');

    if (withPaperBg) {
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

    const padding = withPaperBg ? Math.round(size * 0.08) : 0;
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
  };

  const [paper, transparent] = await Promise.all([renderCanvas(true), renderCanvas(false)]);
  return { paper, transparent };
}

export function IllustrationLightbox({ target, onClose }: IllustrationLightboxProps) {
  const [preparing, setPreparing] = useState(true);
  const [assets, setAssets] = useState<{
    paper: PreparedAsset;
    transparent: PreparedAsset;
  } | null>(null);
  const [busyMode, setBusyMode] = useState<ExportBgMode | null>(null);
  const [doneMode, setDoneMode] = useState<ExportBgMode | null>(null);

  const safeOwner = target.ownerName.replace(/[^\p{L}\p{N}_-]/gu, '') || 'calendar';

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

  // Pre-build BOTH paper & transparent PNG Files immediately so tapping either button invokes
  // navigator.share({ files }) synchronously within the iOS Safari user-gesture window.
  useEffect(() => {
    let cancelled = false;
    let paperUrl: string | null = null;
    let transparentUrl: string | null = null;
    setPreparing(true);
    setAssets(null);

    buildPngBlobs({
      imageUrl: target.imageUrl,
      bgHex: target.bgHex,
      bgGradientEndHex: target.bgGradientEndHex,
    })
      .then(({ paper, transparent }) => {
        if (cancelled) return;
        const paperFile = new File([paper], `calendar-${target.dateIso}-${safeOwner}.png`, {
          type: 'image/png',
        });
        const transparentFile = new File(
          [transparent],
          `calendar-${target.dateIso}-${safeOwner}-transparent.png`,
          { type: 'image/png' },
        );
        paperUrl = URL.createObjectURL(paper);
        transparentUrl = URL.createObjectURL(transparent);
        setAssets({
          paper: { file: paperFile, objectUrl: paperUrl },
          transparent: { file: transparentFile, objectUrl: transparentUrl },
        });
      })
      .catch(() => {
        if (!cancelled) setAssets(null);
      })
      .finally(() => {
        if (!cancelled) setPreparing(false);
      });

    return () => {
      cancelled = true;
      if (paperUrl) URL.revokeObjectURL(paperUrl);
      if (transparentUrl) URL.revokeObjectURL(transparentUrl);
    };
  }, [target.imageUrl, target.bgHex, target.bgGradientEndHex, target.dateIso, safeOwner]);

  const canShareFiles = (file: File): boolean => {
    if (typeof navigator === 'undefined') return false;
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
      return false;
    }
    try {
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  };

  const handleShareMode = async (mode: ExportBgMode) => {
    const asset = assets?.[mode];
    if (!asset || busyMode) return;
    setBusyMode(mode);
    try {
      if (canShareFiles(asset.file)) {
        await navigator.share({
          files: [asset.file],
          title: `${target.ownerName} 的 ${target.dateIso} 插畫`,
        });
      } else {
        const a = document.createElement('a');
        a.href = asset.objectUrl;
        a.download = asset.file.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      setDoneMode(mode);
      window.setTimeout(() => setDoneMode((cur) => (cur === mode ? null : cur)), 1800);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    } finally {
      setBusyMode(null);
    }
  };

  const useShareIcon = assets ? canShareFiles(assets.paper.file) : true;

  return (
    <div
      className="lightbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`${target.ownerName} 的今日插畫預覽`}
      onClick={onClose}
    >
      <button
        type="button"
        className="lightbox-close-btn"
        aria-label="關閉預覽"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <X size={20} />
      </button>

      <div className="lightbox-frameless-body" onClick={(e) => e.stopPropagation()}>
        <img
          src={assets?.transparent.objectUrl || target.imageUrl}
          alt={`${target.ownerName} 的今日專屬手繪插畫`}
          className="lightbox-frameless-img"
        />

        <div className="lightbox-action-bar">
          <button
            type="button"
            className="lightbox-share-btn"
            disabled={preparing || !assets || busyMode !== null}
            onClick={() => handleShareMode('paper')}
          >
            {preparing || busyMode === 'paper' ? (
              <Loader2 size={15} className="spin" />
            ) : doneMode === 'paper' ? (
              <Check size={15} />
            ) : useShareIcon ? (
              <Share size={15} />
            ) : (
              <Download size={15} />
            )}
            含卡片底色
          </button>

          <button
            type="button"
            className="lightbox-share-btn"
            disabled={preparing || !assets || busyMode !== null}
            onClick={() => handleShareMode('transparent')}
          >
            {preparing || busyMode === 'transparent' ? (
              <Loader2 size={15} className="spin" />
            ) : doneMode === 'transparent' ? (
              <Check size={15} />
            ) : useShareIcon ? (
              <Share size={15} />
            ) : (
              <Download size={15} />
            )}
            透明去背
          </button>
        </div>
      </div>
    </div>
  );
}
