import { Eraser, Pen, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  createGestureState,
  resolveMultiTouchTap,
  trimCanvasToDataUrl,
} from './canvasTrim';

interface SketchPadProps {
  initialDataUrl?: string;
  heightClass?: string;
  onChange: (nextDataUrl: string | null) => void;
}

type ToolMode = 'pen' | 'eraser';

interface InkOption {
  id: string;
  label: string;
  color: string;
  alpha: number;
  widthBoost: number;
  isHighlighter?: boolean;
}

const INK_OPTIONS: readonly InkOption[] = [
  { id: 'blue', label: 'Blue pen', color: '#3457a8', alpha: 1, widthBoost: 1 },
  { id: 'ink', label: 'Charcoal pen', color: '#1f2120', alpha: 1, widthBoost: 1 },
  { id: 'sage', label: 'Sage pen', color: '#3f9177', alpha: 1, widthBoost: 1 },
  {
    id: 'highlighter',
    label: 'Highlighter',
    color: '#e9f56a',
    alpha: 0.42,
    widthBoost: 3.4,
    isHighlighter: true,
  },
];

const BRUSH_SIZES = [
  { id: 'fine', size: 2.2, label: 'Fine tip' },
  { id: 'medium', size: 4, label: 'Medium tip' },
  { id: 'bold', size: 7.5, label: 'Bold tip' },
] as const;

const ERASER_SIZE = 24;

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
  size: number,
  color: string,
  alpha: number,
  composite: GlobalCompositeOperation,
) {
  if (points.length === 0) return;
  ctx.save();
  ctx.globalCompositeOperation = composite;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    const p = points[0]!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length - 1; i += 1) {
    const cur = points[i]!;
    const next = points[i + 1]!;
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) / 2, (cur.y + next.y) / 2);
  }
  const last = points[points.length - 1]!;
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export function SketchPad({
  initialDataUrl,
  heightClass = 'h-[240px]',
  onChange,
}: SketchPadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const strokePointsRef = useRef<{ x: number; y: number }[]>([]);
  const preStrokeUrlRef = useRef<string | null>(null);
  const snapshotRef = useRef<string | null>(initialDataUrl ?? null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const gestureRef = useRef(createGestureState());

  const [tool, setTool] = useState<ToolMode>('pen');
  const [ink, setInk] = useState<InkOption>(INK_OPTIONS[0]!);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[0].size);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hasInk, setHasInk] = useState(Boolean(initialDataUrl));
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const clearLiveLayer = useCallback(() => {
    const live = liveCanvasRef.current;
    const ctx = live?.getContext('2d');
    if (!live || !ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, live.width, live.height);
    ctx.restore();
  }, []);

  const paintSnapshot = useCallback((dataUrl: string | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = logicalSizeRef.current;
    if (width <= 0 || height <= 0) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      if (snapshotRef.current !== dataUrl) return;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      // Fit cleanly inside the canvas while preserving aspect ratio across 1x/2x/3x screens
      const naturalW = Math.max(1, img.naturalWidth);
      const naturalH = Math.max(1, img.naturalHeight);
      const pad = 16;
      const maxW = Math.max(1, width - pad);
      const maxH = Math.max(1, height - pad);
      const dprScale = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      const desiredW = naturalW / dprScale;
      const desiredH = naturalH / dprScale;
      const scale = Math.min(1, maxW / desiredW, maxH / desiredH);
      const drawW = desiredW * scale;
      const drawH = desiredH * scale;
      const dx = Math.max(0, (width - drawW) / 2);
      const dy = Math.max(0, (height - drawH) / 2);
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
    };
    img.src = dataUrl;
  }, []);

  // Size both main and live-stroke canvases cleanly
  useEffect(() => {
    const canvas = canvasRef.current;
    const live = liveCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !live || !container) return;

    let rafId: number | null = null;
    const applySize = () => {
      rafId = null;
      const rect = container.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (width <= 0 || height <= 0) return;

      if (
        logicalSizeRef.current.width === width &&
        logicalSizeRef.current.height === height &&
        canvas.width > 0
      ) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      logicalSizeRef.current = { width, height };

      for (const target of [canvas, live]) {
        target.width = Math.round(width * dpr);
        target.height = Math.round(height * dpr);
        target.style.width = `${width}px`;
        target.style.height = `${height}px`;
        const ctx = target.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
        }
      }

      if (snapshotRef.current) {
        paintSnapshot(snapshotRef.current);
      }
    };

    const scheduleSize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(applySize);
    };

    applySize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(scheduleSize);
      observer.observe(container);
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }
    window.addEventListener('resize', scheduleSize);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleSize);
    };
  }, [paintSnapshot]);

  useEffect(() => {
    if (drawingRef.current) return;
    if ((initialDataUrl ?? null) === snapshotRef.current) return;

    snapshotRef.current = initialDataUrl ?? null;
    setHasInk(Boolean(initialDataUrl));
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    paintSnapshot(snapshotRef.current);
  }, [initialDataUrl, paintSnapshot]);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1] ?? '';
    const current = snapshotRef.current ?? '';
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current.slice(-11), current];
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(true);
    const nextUrl = previous || null;
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  }, [onChange, paintSnapshot]);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const next = stack[stack.length - 1] ?? '';
    const current = snapshotRef.current ?? '';
    redoStackRef.current = stack.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current.slice(-11), current];
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
    const nextUrl = next || null;
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  }, [onChange, paintSnapshot]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const cancelActiveStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    strokePointsRef.current = [];
    clearLiveLayer();
    // Restore clean pre-stroke canvas so multi-touch/pinch leaves zero stray ink
    if (preStrokeUrlRef.current !== null) {
      snapshotRef.current = preStrokeUrlRef.current || null;
      paintSnapshot(snapshotRef.current);
      preStrokeUrlRef.current = null;
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getPoint(event);
    if (!pt) return;

    const g = gestureRef.current;
    if (g.activePointers.size === 0) {
      g.startTime = Date.now();
      g.maxPointers = 0;
      g.movedTooFar = false;
      g.origins.clear();
    }
    g.activePointers.add(event.pointerId);
    g.origins.set(event.pointerId, { x: event.clientX, y: event.clientY });
    g.maxPointers = Math.max(g.maxPointers, g.activePointers.size);

    // 2nd or 3rd finger touched down → cancel any active single-finger stray mark!
    if (g.activePointers.size >= 2) {
      cancelActiveStroke();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    event.preventDefault();
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore synthetic events
    }

    drawingRef.current = true;
    activePointerIdRef.current = event.pointerId;
    preStrokeUrlRef.current = snapshotRef.current ?? '';
    strokePointsRef.current = [pt];

    if (tool === 'eraser') {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawSmoothStroke(ctx, [pt], ERASER_SIZE, '#000', 1, 'destination-out');
      }
    } else if (ink.isHighlighter) {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        drawSmoothStroke(liveCtx, [pt], brushSize * ink.widthBoost, ink.color, 1, 'source-over');
      }
    } else {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        drawSmoothStroke(ctx, [pt], brushSize * ink.widthBoost, ink.color, ink.alpha, 'source-over');
      }
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    const origin = g.origins.get(event.pointerId);
    if (origin) {
      const dist = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
      if (dist > 14) g.movedTooFar = true;
    }

    if (!drawingRef.current || activePointerIdRef.current !== event.pointerId) return;
    if (g.activePointers.size >= 2) return;

    const pt = getPoint(event);
    const pts = strokePointsRef.current;
    const prev = pts[pts.length - 1];
    if (!pt || !prev) return;

    pts.push(pt);

    if (tool === 'eraser') {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawSmoothStroke(ctx, [prev, pt], ERASER_SIZE, '#000', 1, 'destination-out');
      }
    } else if (ink.isHighlighter) {
      // Paint entire highlighter stroke at full opacity on live layer so overlapping
      // segments NEVER stack into opaque yellow, then composite once on pointerup.
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        drawSmoothStroke(liveCtx, pts, brushSize * ink.widthBoost, ink.color, 1, 'source-over');
      }
    } else {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        drawSmoothStroke(ctx, [prev, pt], brushSize * ink.widthBoost, ink.color, ink.alpha, 'source-over');
      }
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    g.activePointers.delete(event.pointerId);

    const gesture = resolveMultiTouchTap(g);
    if (gesture === 'undo') {
      cancelActiveStroke();
      handleUndo();
      return;
    }
    if (gesture === 'redo') {
      cancelActiveStroke();
      handleRedo();
      return;
    }

    if (!drawingRef.current || activePointerIdRef.current !== event.pointerId) return;
    drawingRef.current = false;
    activePointerIdRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore if already released
    }

    const canvas = canvasRef.current;
    const live = liveCanvasRef.current;
    if (canvas && live && ink.isHighlighter && tool === 'pen') {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = ink.alpha;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(live, 0, 0);
        ctx.restore();
      }
      clearLiveLayer();
    }

    strokePointsRef.current = [];
    const before = preStrokeUrlRef.current ?? '';
    preStrokeUrlRef.current = null;

    // Auto-trim excess transparent whitespace so saved doodles sit snugly near text!
    const nextUrl = canvas ? trimCanvasToDataUrl(canvas, 12) : null;
    if (before !== (nextUrl ?? '')) {
      undoStackRef.current = [...undoStackRef.current.slice(-11), before];
      redoStackRef.current = [];
      setCanUndo(true);
      setCanRedo(false);
    }

    snapshotRef.current = nextUrl;
    const nonEmpty = Boolean(nextUrl);
    setHasInk((prev) => (prev === nonEmpty ? prev : nonEmpty));
    onChange(nextUrl);
  };

  const handleConfirmClear = () => {
    setConfirmClearOpen(false);
    if (snapshotRef.current) {
      undoStackRef.current = [...undoStackRef.current.slice(-11), snapshotRef.current];
      setCanUndo(true);
    }
    redoStackRef.current = [];
    setCanRedo(false);
    snapshotRef.current = null;
    setHasInk(false);
    clearLiveLayer();
    paintSnapshot(null);
    onChange(null);
  };

  return (
    <div className="flex flex-none flex-col gap-2">
      <div
        ref={containerRef}
        className={`dot-grid-paper relative w-full overflow-hidden rounded-[18px] border ${heightClass}`}
        style={{ borderColor: 'var(--line)' }}
      >
        {!hasInk && (
          <span
            aria-hidden="true"
            className="font-serif-italic pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 select-none"
            style={{ fontSize: 'var(--text-base)', color: 'var(--muted)', opacity: 0.7 }}
          >
            Doodle · 2-finger tap undo
          </span>
        )}
        <canvas
          ref={canvasRef}
          aria-label="Drawing canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="sketch-ink-layer block h-full w-full cursor-crosshair touch-none"
        />
        <canvas
          ref={liveCanvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ opacity: ink.alpha }}
        />
      </div>

      {/* Compact minimal glassy drawing pill */}
      <div
        role="toolbar"
        aria-label="Drawing tools"
        className="flex flex-wrap items-center justify-between gap-1.5 rounded-[18px] border px-2 py-1"
        style={{
          borderColor: 'var(--glass-border)',
          backgroundColor: 'var(--card)',
          boxShadow: 'var(--glass-rim), var(--shadow-soft)',
        }}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          <button
            type="button"
            onClick={() => setTool('pen')}
            aria-label="Pen"
            aria-pressed={tool === 'pen'}
            className={`${tool === 'pen' ? '' : 'ghost-btn'} flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0`}
            style={{
              backgroundColor: tool === 'pen' ? 'var(--pen-blue)' : 'transparent',
              color: tool === 'pen' ? '#ffffff' : 'var(--ink)',
            }}
          >
            <Pen size={15} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Eraser"
            aria-pressed={tool === 'eraser'}
            className={`${tool === 'eraser' ? '' : 'ghost-btn'} flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0`}
            style={{
              backgroundColor: tool === 'eraser' ? 'var(--ink)' : 'transparent',
              color: tool === 'eraser' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <Eraser size={15} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-1 h-4 w-px" style={{ backgroundColor: 'var(--line)' }} />

          {INK_OPTIONS.map((swatch) => {
            const active = tool === 'pen' && ink.id === swatch.id;
            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={swatch.label}
                aria-pressed={active}
                onClick={() => {
                  setTool('pen');
                  setInk(swatch);
                }}
                className="ghost-btn flex h-9 min-h-[36px] w-8 min-w-[32px] items-center justify-center rounded-full border-0 bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className="block h-4 w-4 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: swatch.color,
                    boxShadow: active
                      ? '0 0 0 2px var(--card), 0 0 0 3.5px var(--ink)'
                      : 'inset 0 0 0 1px rgba(0,0,0,0.16)',
                    transform: active ? 'scale(1.08)' : 'scale(1)',
                  }}
                />
              </button>
            );
          })}

          <span aria-hidden="true" className="mx-1 hidden h-4 w-px sm:block" style={{ backgroundColor: 'var(--line)' }} />

          {BRUSH_SIZES.map((preset) => {
            const active = tool === 'pen' && brushSize === preset.size;
            return (
              <button
                key={preset.id}
                type="button"
                aria-label={preset.label}
                aria-pressed={active}
                onClick={() => {
                  setTool('pen');
                  setBrushSize(preset.size);
                }}
                className="ghost-btn hidden h-9 min-h-[36px] w-8 min-w-[32px] items-center justify-center rounded-full border-0 bg-transparent sm:flex"
              >
                <span
                  aria-hidden="true"
                  className="block rounded-full"
                  style={{
                    width: `${preset.size * 1.8 + 2}px`,
                    height: `${preset.size * 1.8 + 2}px`,
                    backgroundColor: active ? 'var(--ink)' : 'var(--muted)',
                  }}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo stroke"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: canUndo ? 1 : 0.28 }}
          >
            <Undo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo stroke"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: canRedo ? 1 : 0.28 }}
          >
            <Redo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={!hasInk}
            aria-label="Clear drawing"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--muted)', opacity: hasInk ? 1 : 0.28 }}
          >
            <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        message="Clear this sketch? You can also undo individual strokes."
        confirmLabel="Clear sketch"
        cancelLabel="Cancel"
        onConfirm={handleConfirmClear}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
