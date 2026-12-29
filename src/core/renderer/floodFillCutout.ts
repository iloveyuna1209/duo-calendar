/**
 * Removes ONLY the exterior white/near-white background via 4-edge BFS flood fill.
 *
 * Crucial for minimalist white doodle characters:
 * enclosed white bodies inside black ink outlines remain 100% opaque while the outer
 * white margin becomes cleanly transparent so any custom or holiday calendar background
 * shows through seamlessly.
 */
export interface RgbaBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export interface FloodFillOptions {
  whiteThreshold?: number;
  softFeatherRange?: number;
  cropPadding?: number;
  maxWidth?: number;
  maxHeight?: number;
}

export function removeOuterWhiteBackgroundRgba(
  src: RgbaBuffer,
  options: FloodFillOptions = {},
): RgbaBuffer {
  const {
    whiteThreshold = 236,
    softFeatherRange = 18,
    cropPadding = 12,
  } = options;

  const { width: w, height: h } = src;
  const out = new Uint8ClampedArray(src.data);
  const total = w * h;
  const visited = new Uint8Array(total);
  const isExteriorBg = new Uint8Array(total);

  const isNearWhite = (idx: number): boolean => {
    const p = idx * 4;
    const a = out[p + 3];
    if (a < 20) return true;
    const r = out[p];
    const g = out[p + 1];
    const b = out[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= whiteThreshold && maxC - minC <= 22;
  };

  // Ring-buffer queue using Int32Array for high-speed zero-GC BFS
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx] === 0 && isNearWhite(idx)) {
      visited[idx] = 1;
      isExteriorBg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x += 1) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  const dx = [1, -1, 0, 0];
  const dy = [0, 0, 1, -1];

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = Math.floor(curr / w);

    for (let dir = 0; dir < 4; dir += 1) {
      const nx = cx + dx[dir];
      const ny = cy + dy[dir];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const nIdx = ny * w + nx;
      if (visited[nIdx] !== 0) continue;
      visited[nIdx] = 1;
      if (isNearWhite(nIdx)) {
        isExteriorBg[nIdx] = 1;
        queue[tail++] = nIdx;
      }
    }
  }

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = y * w + x;
      const p = idx * 4;

      if (isExteriorBg[idx] === 1) {
        out[p] = 0;
        out[p + 1] = 0;
        out[p + 2] = 0;
        out[p + 3] = 0;
        continue;
      }

      let touchesBg = false;
      for (let dir = 0; dir < 4; dir += 1) {
        const nx = x + dx[dir];
        const ny = y + dy[dir];
        if (nx >= 0 && nx < w && ny >= 0 && ny < h && isExteriorBg[ny * w + nx] === 1) {
          touchesBg = true;
          break;
        }
      }

      if (touchesBg && softFeatherRange > 0) {
        const lum = Math.round(0.299 * out[p] + 0.587 * out[p + 1] + 0.114 * out[p + 2]);
        if (lum > whiteThreshold - softFeatherRange) {
          const t = Math.max(0, Math.min(1, (whiteThreshold - lum) / softFeatherRange));
          out[p + 3] = Math.round(out[p + 3] * t);
        }
      }

      if (out[p + 3] > 12) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { data: out, width: w, height: h };
  }

  const cx = Math.max(0, minX - cropPadding);
  const cy = Math.max(0, minY - cropPadding);
  const cw = Math.min(w - cx, maxX - minX + 1 + cropPadding * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + cropPadding * 2);

  const cropped = new Uint8ClampedArray(cw * ch * 4);
  for (let row = 0; row < ch; row += 1) {
    const srcStart = ((cy + row) * w + cx) * 4;
    const dstStart = row * cw * 4;
    cropped.set(out.subarray(srcStart, srcStart + cw * 4), dstStart);
  }

  return { data: cropped, width: cw, height: ch };
}

/**
 * Browser helper: decodes an image Blob / File / URL on HTML5 Canvas, runs
 * exterior-white Flood-Fill cutout, downscales to maxWidth x maxHeight, and returns a PNG Blob.
 */
export async function processIllustrationCutoutBlob(
  source: Blob | string,
  options: FloodFillOptions = {},
): Promise<Blob> {
  const { maxWidth = 800, maxHeight = 600 } = options;

  const imgUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('無法載入圖片進行去背'));
      el.src = imgUrl;
    });

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = img.naturalWidth || img.width;
    srcCanvas.height = img.naturalHeight || img.height;
    const srcCtx = srcCanvas.getContext('2d');
    if (!srcCtx) throw new Error('無法取得 2D 畫布環境');
    srcCtx.drawImage(img, 0, 0);

    const imgData = srcCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const processed = removeOuterWhiteBackgroundRgba(
      { data: imgData.data, width: imgData.width, height: imgData.height },
      options,
    );

    const croppedCanvas = document.createElement('canvas');
    croppedCanvas.width = processed.width;
    croppedCanvas.height = processed.height;
    const croppedCtx = croppedCanvas.getContext('2d');
    if (!croppedCtx) throw new Error('無法建立裁切畫布');
    croppedCtx.putImageData(
      new ImageData(
        new Uint8ClampedArray(processed.data),
        processed.width,
        processed.height,
      ),
      0,
      0,
    );

    let finalCanvas = croppedCanvas;
    if (processed.width > maxWidth || processed.height > maxHeight) {
      const scale = Math.min(maxWidth / processed.width, maxHeight / processed.height);
      const targetW = Math.max(1, Math.round(processed.width * scale));
      const targetH = Math.max(1, Math.round(processed.height * scale));
      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = targetW;
      scaledCanvas.height = targetH;
      const scaledCtx = scaledCanvas.getContext('2d');
      if (scaledCtx) {
        scaledCtx.imageSmoothingEnabled = true;
        scaledCtx.imageSmoothingQuality = 'high';
        scaledCtx.drawImage(croppedCanvas, 0, 0, targetW, targetH);
        finalCanvas = scaledCanvas;
      }
    }

    return await new Promise<Blob>((resolve, reject) => {
      finalCanvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG 匯出失敗'))),
        'image/png',
      );
    });
  } finally {
    if (typeof source !== 'string') {
      URL.revokeObjectURL(imgUrl);
    }
  }
}
