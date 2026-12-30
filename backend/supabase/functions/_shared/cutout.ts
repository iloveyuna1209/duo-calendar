import { decode as decodePng, encode as encodePng } from "npm:fast-png@6.2.0";
import jpeg from "npm:jpeg-js@0.4.4";

function decodeToRgba(bytes: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  // Check JPEG magic bytes (FF D8 FF)
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    const decoded = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
    return {
      width: decoded.width,
      height: decoded.height,
      rgba: new Uint8Array(decoded.data),
    };
  }

  // Default: PNG decode via fast-png
  const decoded = decodePng(bytes);
  const w = decoded.width;
  const h = decoded.height;
  const channels = decoded.channels;
  const total = w * h;
  const rgba = new Uint8Array(total * 4);
  const srcData = decoded.data;
  const is16Bit = decoded.depth === 16;

  for (let i = 0; i < total; i += 1) {
    const p = i * 4;
    if (channels === 4) {
      const s = i * 4;
      rgba[p] = is16Bit ? srcData[s] >> 8 : srcData[s];
      rgba[p + 1] = is16Bit ? srcData[s + 1] >> 8 : srcData[s + 1];
      rgba[p + 2] = is16Bit ? srcData[s + 2] >> 8 : srcData[s + 2];
      rgba[p + 3] = is16Bit ? srcData[s + 3] >> 8 : srcData[s + 3];
    } else if (channels === 3) {
      const s = i * 3;
      rgba[p] = is16Bit ? srcData[s] >> 8 : srcData[s];
      rgba[p + 1] = is16Bit ? srcData[s + 1] >> 8 : srcData[s + 1];
      rgba[p + 2] = is16Bit ? srcData[s + 2] >> 8 : srcData[s + 2];
      rgba[p + 3] = 255;
    } else if (channels === 2) {
      const s = i * 2;
      const v = is16Bit ? srcData[s] >> 8 : srcData[s];
      rgba[p] = v;
      rgba[p + 1] = v;
      rgba[p + 2] = v;
      rgba[p + 3] = is16Bit ? srcData[s + 1] >> 8 : srcData[s + 1];
    } else {
      const v = is16Bit ? srcData[i] >> 8 : srcData[i];
      rgba[p] = v;
      rgba[p + 1] = v;
      rgba[p + 2] = v;
      rgba[p + 3] = 255;
    }
  }

  return { width: w, height: h, rgba };
}

/**
 * Server-side 4-edge BFS exterior white background removal for Deno Edge Functions.
 * Supports BOTH JPEG and PNG input (Gemini often returns image/jpeg), keeps enclosed
 * white mascot bodies 100% opaque, outputs a trimmed RGBA transparent PNG.
 */
export function removeOuterWhiteFromImage(
  imageBytes: Uint8Array,
  options: {
    whiteThreshold?: number;
    softFeatherRange?: number;
    cropPadding?: number;
  } = {},
): Uint8Array {
  const {
    whiteThreshold = 232,
    softFeatherRange = 20,
    cropPadding = 12,
  } = options;

  const { width: w, height: h, rgba } = decodeToRgba(imageBytes);
  const total = w * h;

  const visited = new Uint8Array(total);
  const isExteriorBg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isNearWhite = (idx: number): boolean => {
    const p = idx * 4;
    if (rgba[p + 3] < 20) return true;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const minC = Math.min(r, g, b);
    const maxC = Math.max(r, g, b);
    return minC >= whiteThreshold && maxC - minC <= 26;
  };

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
        rgba[p] = 0;
        rgba[p + 1] = 0;
        rgba[p + 2] = 0;
        rgba[p + 3] = 0;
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
        const lum = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
        if (lum > whiteThreshold - softFeatherRange) {
          const t = Math.max(0, Math.min(1, (whiteThreshold - lum) / softFeatherRange));
          rgba[p + 3] = Math.round(rgba[p + 3] * t);
        }
      }

      if (rgba[p + 3] > 12) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return encodePng({ width: w, height: h, data: rgba, channels: 4, depth: 8 });
  }

  const cx = Math.max(0, minX - cropPadding);
  const cy = Math.max(0, minY - cropPadding);
  const cw = Math.min(w - cx, maxX - minX + 1 + cropPadding * 2);
  const ch = Math.min(h - cy, maxY - minY + 1 + cropPadding * 2);

  const cropped = new Uint8Array(cw * ch * 4);
  for (let row = 0; row < ch; row += 1) {
    const srcStart = ((cy + row) * w + cx) * 4;
    const dstStart = row * cw * 4;
    cropped.set(rgba.subarray(srcStart, srcStart + cw * 4), dstStart);
  }

  return encodePng({ width: cw, height: ch, data: cropped, channels: 4, depth: 8 });
}

// Keep legacy export name alias
export const removeOuterWhiteFromPng = removeOuterWhiteFromImage;
