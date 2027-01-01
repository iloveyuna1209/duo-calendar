import { ArrowLeft, Loader2, PenTool, Plus, Send, Trash2, Undo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ReactionCode, ReactionTargetType } from '../core/models';
import type { DuoWorkspaceState } from '../services/duoService';
import { ReactionBar } from './ReactionBar';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  color: string;
  width: number;
}

const INK_PALETTE = [
  { hex: '#1F1F1F', label: '炭黑墨水' },
  { hex: '#D95D7E', label: '玫瑰粉' },
  { hex: '#E07A5F', label: '陶土橘' },
  { hex: '#4A8B5C', label: '森林綠' },
  { hex: '#3D5A80', label: '靜謐藍' },
] as const;

const STROKE_WIDTHS = [3, 5, 8] as const;

interface DoodleCheerViewProps {
  workspace: DuoWorkspaceState;
  onBack: () => void;
  onSendCheer: (params: {
    cheerText: string;
    doodleBlob: Blob | null;
    doodleDataUrl: string | null;
  }) => Promise<void>;
  onToggleReaction: (
    targetType: ReactionTargetType,
    targetId: string,
    code: ReactionCode,
  ) => Promise<void>;
}

function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: Stroke[],
  scaleX = 1,
  scaleY = 1,
) {
  for (const s of strokes) {
    if (s.points.length === 0) continue;
    ctx.strokeStyle = s.color;
    ctx.fillStyle = s.color;
    ctx.lineWidth = s.width * ((scaleX + scaleY) / 2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (s.points.length === 1) {
      ctx.beginPath();
      ctx.arc(
        s.points[0].x * scaleX,
        s.points[0].y * scaleY,
        (s.width * ((scaleX + scaleY) / 2)) / 2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      continue;
    }

    ctx.beginPath();
    ctx.moveTo(s.points[0].x * scaleX, s.points[0].y * scaleY);
    for (let i = 1; i < s.points.length - 1; i += 1) {
      const midX = ((s.points[i].x + s.points[i + 1].x) / 2) * scaleX;
      const midY = ((s.points[i].y + s.points[i + 1].y) / 2) * scaleY;
      ctx.quadraticCurveTo(s.points[i].x * scaleX, s.points[i].y * scaleY, midX, midY);
    }
    const last = s.points[s.points.length - 1];
    ctx.lineTo(last.x * scaleX, last.y * scaleY);
    ctx.stroke();
  }
}

export function DoodleCheerView({
  workspace,
  onBack,
  onSendCheer,
  onToggleReaction,
}: DoodleCheerViewProps) {
  const [cheerText, setCheerText] = useState('');
  const [activeColor, setActiveColor] = useState<string>(INK_PALETTE[0].hex);
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [sending, setSending] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const strokesRef = useRef<Stroke[]>([]);
  strokesRef.current = strokes;

  const redraw = (list: Stroke[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    drawStrokesOnContext(ctx, list);
  };

  useEffect(() => {
    redraw(strokes);
  }, [strokes]);

  useEffect(() => {
    const onResize = () => redraw(strokesRef.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getLocalPoint(e);
    setStrokes((prev) => [...prev, { points: [pt], color: activeColor, width: strokeWidth }]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getLocalPoint(e);
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const copy = [...prev];
      const last = copy[copy.length - 1];
      copy[copy.length - 1] = { ...last, points: [...last.points, pt] };
      return copy;
    });
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const exportTransparentPng = async (): Promise<{ blob: Blob; dataUrl: string } | null> => {
    if (strokes.length === 0 || !canvasRef.current) return null;
    const rect = canvasRef.current.getBoundingClientRect();
    const outW = 600;
    const outH = 360;
    const off = document.createElement('canvas');
    off.width = outW;
    off.height = outH;
    const ctx = off.getContext('2d');
    if (!ctx) return null;

    const sx = rect.width > 0 ? outW / rect.width : 1;
    const sy = rect.height > 0 ? outH / rect.height : 1;
    drawStrokesOnContext(ctx, strokes, sx, sy);

    const dataUrl = off.toDataURL('image/png');
    const blob = await new Promise<Blob | null>((resolve) =>
      off.toBlob((b) => resolve(b), 'image/png'),
    );
    if (!blob) return null;
    return { blob, dataUrl };
  };

  const handleSubmit = async () => {
    if (!cheerText.trim() && strokes.length === 0) return;
    setSending(true);
    try {
      const exported = await exportTransparentPng();
      await onSendCheer({
        cheerText: cheerText.trim(),
        doodleBlob: exported?.blob ?? null,
        doodleDataUrl: exported?.dataUrl ?? null,
      });
      setCheerText('');
      setStrokes([]);
    } finally {
      setSending(false);
    }
  };

  const todayCheers = workspace.interactions.filter(
    (i) => i.kind === 'cheer_text' || i.kind === 'cheer_doodle',
  );
  const canSendCheer = Boolean(workspace.partner);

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
            <PenTool size={20} />
            打氣 & 手繪便利貼
          </h1>
          <p className="brand-subtitle">
            寫一句話或隨手塗鴉一張透明便利貼，直接貼在對方的今日年曆上。
          </p>
        </div>
      </header>

      {!canSendCheer && (
        <div className="error-box">
          目前為單人模式，請先返回主畫面進入「設定」完成雙人連動，即可傳送手繪便利貼給對方。
        </div>
      )}

      <section className="section-card">
        <div className="field">
          <div className="section-header">
            <label htmlFor="cheer-text-input" className="field-label">
              今日打氣話語
            </label>
            <span className="section-hint">{cheerText.length} / 60</span>
          </div>
          <input
            id="cheer-text-input"
            type="text"
            className="input"
            maxLength={60}
            placeholder="寫一句今日打氣話語給對方…"
            value={cheerText}
            onChange={(e) => setCheerText(e.target.value)}
          />
        </div>

        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            className="doodle-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          {strokes.length === 0 && (
            <span
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                color: 'var(--ink-tertiary)',
                fontSize: 13.5,
              }}
            >
              在這裡自由塗鴉，會匯出成透明手繪便利貼
            </span>
          )}
        </div>

        <div className="palette-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {INK_PALETTE.map((ink) => (
              <button
                key={ink.hex}
                type="button"
                className={`ink-dot ${activeColor.toUpperCase() === ink.hex.toUpperCase() ? 'active' : ''}`}
                style={{ backgroundColor: ink.hex }}
                title={ink.label}
                aria-label={ink.label}
                onClick={() => setActiveColor(ink.hex)}
              />
            ))}
            {(() => {
              const isCustomInk = !INK_PALETTE.some(
                (p) => p.hex.toUpperCase() === activeColor.toUpperCase(),
              );
              return (
                <label
                  className={`color-input-wrap ${isCustomInk ? 'active' : ''}`}
                  style={{
                    width: 28,
                    height: 28,
                    background: isCustomInk ? activeColor : undefined,
                    borderColor: isCustomInk ? 'var(--ink-primary)' : undefined,
                    color: isCustomInk ? '#ffffff' : undefined,
                    boxShadow: isCustomInk
                      ? '0 0 0 2px #ffffff, 0 0 0 3.5px var(--ink-primary)'
                      : undefined,
                  }}
                  title="自訂畫筆顏色"
                  aria-label="自訂畫筆顏色"
                >
                  <Plus size={14} />
                  <input
                    type="color"
                    value={activeColor}
                    onChange={(e) => setActiveColor(e.target.value.toUpperCase())}
                  />
                </label>
              );
            })()}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {STROKE_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                className="icon-btn"
                style={{
                  width: 30,
                  height: 30,
                  borderColor: strokeWidth === w ? 'var(--accent)' : undefined,
                  background: strokeWidth === w ? 'var(--accent-soft)' : undefined,
                }}
                aria-label={`筆刷粗細 ${w}`}
                onClick={() => setStrokeWidth(w)}
              >
                <span
                  style={{
                    width: w + 3,
                    height: w + 3,
                    borderRadius: '50%',
                    background: activeColor,
                  }}
                />
              </button>
            ))}
            <button
              type="button"
              className="icon-btn"
              disabled={strokes.length === 0}
              aria-label="復原上一筆"
              title="復原"
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={strokes.length === 0}
              aria-label="清除畫布"
              title="清除"
              onClick={() => setStrokes([])}
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>

        <button
          id="btn-send-doodle"
          type="button"
          className="btn btn-primary"
          disabled={!canSendCheer || sending || (!cheerText.trim() && strokes.length === 0)}
          onClick={handleSubmit}
        >
          {sending ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
          傳送便利貼到雙方年曆
        </button>
      </section>

      <section className="section-card">
        <h2 className="section-title">今日便利貼紀錄（{todayCheers.length}）</h2>
        {todayCheers.length === 0 ? (
          <p className="section-hint">今天還沒有留下便利貼，當第一個傳送溫暖的人吧！</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {todayCheers.map((item) => {
              const isMe = item.sender_id === workspace.profile.id;
              return (
                <article key={item.id} className="cheer-history-item">
                  <div className="cheer-meta">
                    <strong>
                      {isMe
                        ? workspace.profile.display_name
                        : workspace.partner?.display_name ?? '夥伴'}
                    </strong>
                    <span>
                      {new Date(item.created_at).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  {item.content && (
                    <p style={{ margin: 0, fontFamily: 'var(--font-hand)', fontSize: 19 }}>
                      {item.content}
                    </p>
                  )}
                  {item.signed_asset_url && (
                    <img
                      src={item.signed_asset_url}
                      alt="手繪便利貼"
                      className="sticky-doodle-img"
                    />
                  )}
                  <div className="item-reaction-corner">
                    <ReactionBar
                      targetType="interaction"
                      targetId={item.id}
                      reactions={workspace.reactions}
                      myUserId={workspace.profile.id}
                      userNames={{
                        [workspace.profile.id]: workspace.profile.display_name,
                        ...(workspace.partner
                          ? { [workspace.partner.id]: workspace.partner.display_name }
                          : {}),
                      }}
                      canReact={!isMe && Boolean(workspace.partner)}
                      onToggleReaction={onToggleReaction}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
