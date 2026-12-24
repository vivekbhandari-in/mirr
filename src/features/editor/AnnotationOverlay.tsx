import { Eraser, Highlighter, Pen, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  canvasHasVisibleInk,
  createGestureState,
  resolveMultiTouchTap,
} from './canvasTrim';

interface AnnotationOverlayProps {
  active: boolean;
  initialDataUrl?: string;
  onChange: (nextDataUrl: string | null) => void;
  onDone: () => void;
}

type AnnotateTool = 'pen' | 'highlighter' | 'eraser';

const PEN_COLORS = [
  { id: 'blue', label: 'Blue pen', color: '#3457a8' },
  { id: 'ink', label: 'Charcoal pen', color: '#1f2120' },
  { id: 'sage', label: 'Sage pen', color: '#3f9177' },
] as const;

const HIGHLIGHTER_COLOR = '#e9f56a';
const HIGHLIGHTER_ALPHA = 0.36;

function paintPath(
  ctx: CanvasRenderingContext2D,
  points: readonly { x: number; y: number }[],
  width: number,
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
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (points.length === 1) {
    const p = points[0]!;
    ctx.beginPath();
    ctx.arc(p.x, p.y, width / 2, 0, Math.PI * 2);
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

/**
 * Transparent retina canvas overlay mounted directly ABOVE written text.
 * Uses a live stroke layer so highlighter ink composites ONCE per stroke
 * (never stacking into opaque yellow that hides words!), plus multi-touch
 * palm rejection and 2-finger Undo / 3-finger Redo gestures.
 */
export function AnnotationOverlay({
  active,
  initialDataUrl,
  onChange,
  onDone,
}: AnnotationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const strokePointsRef = useRef<{ x: number; y: number }[]>([]);
  const strokeUsedEraserRef = useRef(false);
  const preStrokeUrlRef = useRef<string | null>(null);
  const snapshotRef = useRef<string | null>(initialDataUrl ?? null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);
  const gestureRef = useRef(createGestureState());

  const [tool, setTool] = useState<AnnotateTool>('highlighter');
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].color);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hasInk, setHasInk] = useState(Boolean(initialDataUrl));

  const shouldMountCanvas = active || hasInk || Boolean(initialDataUrl);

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
      ctx.drawImage(img, 0, 0, width, height);
      ctx.restore();
    };
    img.src = dataUrl;
  }, []);

  useEffect(() => {
    if (!shouldMountCanvas) return;
    const canvas = canvasRef.current;
    const live = liveCanvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !live || !parent) return;

    let rafId: number | null = null;
    const applySize = () => {
      rafId = null;
      const rect = parent.getBoundingClientRect();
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
      observer.observe(parent);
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
  }, [paintSnapshot, shouldMountCanvas]);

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
    undoStackRef.current = stack.slice(0, -1);
    redoStackRef.current = [...redoStackRef.current.slice(-11), snapshotRef.current ?? ''];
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
    redoStackRef.current = stack.slice(0, -1);
    undoStackRef.current = [...undoStackRef.current.slice(-11), snapshotRef.current ?? ''];
    setCanUndo(true);
    setCanRedo(redoStackRef.current.length > 0);
    const nextUrl = next || null;
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  }, [onChange, paintSnapshot]);

  const exportUrl = useCallback((checkBlank: boolean): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || (checkBlank && !canvasHasVisibleInk(canvas))) return null;
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }, []);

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
    if (preStrokeUrlRef.current !== null) {
      snapshotRef.current = preStrokeUrlRef.current || null;
      paintSnapshot(snapshotRef.current);
      preStrokeUrlRef.current = null;
    }
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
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
    strokeUsedEraserRef.current = tool === 'eraser';
    strokePointsRef.current = [pt];

    if (tool === 'eraser') {
      const ctx = canvas.getContext('2d');
      if (ctx) paintPath(ctx, [pt], 26, '#000', 1, 'destination-out');
    } else if (tool === 'highlighter') {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        paintPath(liveCtx, [pt], 18, HIGHLIGHTER_COLOR, 1, 'source-over');
      }
    } else {
      const ctx = canvas.getContext('2d');
      if (ctx) paintPath(ctx, [pt], 2.5, penColor, 0.94, 'source-over');
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    const origin = g.origins.get(event.pointerId);
    if (origin) {
      const dist = Math.hypot(event.clientX - origin.x, event.clientY - origin.y);
      if (dist > 14) g.movedTooFar = true;
    }

    if (!active || !drawingRef.current || activePointerIdRef.current !== event.pointerId) {
      return;
    }
    if (g.activePointers.size >= 2) return;

    const pt = getPoint(event);
    const pts = strokePointsRef.current;
    const prev = pts[pts.length - 1];
    if (!pt || !prev) return;
    pts.push(pt);

    if (tool === 'eraser') {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) paintPath(ctx, [prev, pt], 26, '#000', 1, 'destination-out');
    } else if (tool === 'highlighter') {
      // Single clean highlighter ribbon at full opacity on live layer; composited
      // ONCE at HIGHLIGHTER_ALPHA on pointerup so text ALWAYS stays crystal clear!
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        paintPath(liveCtx, pts, 18, HIGHLIGHTER_COLOR, 1, 'source-over');
      }
    } else {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) paintPath(ctx, [prev, pt], 2.5, penColor, 0.94, 'source-over');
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
      // ignore
    }

    const canvas = canvasRef.current;
    const live = liveCanvasRef.current;
    if (canvas && live && tool === 'highlighter') {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = HIGHLIGHTER_ALPHA;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(live, 0, 0);
        ctx.restore();
      }
      clearLiveLayer();
    }

    strokePointsRef.current = [];
    const before = preStrokeUrlRef.current ?? '';
    preStrokeUrlRef.current = null;

    const nextUrl = exportUrl(strokeUsedEraserRef.current);
    strokeUsedEraserRef.current = false;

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

  const handleClear = () => {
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

  if (!shouldMountCanvas) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-label="Ink annotation layer over text"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`annotation-canvas absolute inset-0 z-10 h-full w-full ${
          active
            ? 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
      />
      <canvas
        ref={liveCanvasRef}
        aria-hidden="true"
        className="annotation-canvas pointer-events-none absolute inset-0 z-10 h-full w-full"
        style={{ opacity: HIGHLIGHTER_ALPHA }}
      />

      {active && (
        <div
          role="toolbar"
          aria-label="Draw over text tools"
          className="glass-pill editor-mode-enter fixed bottom-5 left-1/2 z-[60] flex max-w-[calc(100%-24px)] -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1.5"
          style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={() => setTool('highlighter')}
            aria-label="Highlighter marker"
            aria-pressed={tool === 'highlighter'}
            className="flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0"
            style={{
              backgroundColor: tool === 'highlighter' ? 'var(--highlighter)' : 'transparent',
              color: 'var(--ink)',
            }}
          >
            <Highlighter size={16} strokeWidth={1.9} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setTool('pen')}
            aria-label="Annotation pen"
            aria-pressed={tool === 'pen'}
            className="flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0"
            style={{
              backgroundColor: tool === 'pen' ? penColor : 'transparent',
              color: tool === 'pen' ? '#ffffff' : 'var(--ink)',
            }}
          >
            <Pen size={15} strokeWidth={1.9} aria-hidden="true" />
          </button>

          {PEN_COLORS.map((swatch) => {
            const selected = tool === 'pen' && penColor === swatch.color;
            return (
              <button
                key={swatch.id}
                type="button"
                aria-label={swatch.label}
                aria-pressed={selected}
                onClick={() => {
                  setTool('pen');
                  setPenColor(swatch.color);
                }}
                className="flex h-9 min-h-[36px] w-8 min-w-[32px] items-center justify-center rounded-full border-0 bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 rounded-full"
                  style={{
                    backgroundColor: swatch.color,
                    boxShadow: selected
                      ? '0 0 0 2px var(--card), 0 0 0 3.5px var(--ink)'
                      : 'none',
                  }}
                />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Annotation eraser"
            aria-pressed={tool === 'eraser'}
            className="flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0"
            style={{
              backgroundColor: tool === 'eraser' ? 'var(--ink)' : 'transparent',
              color: tool === 'eraser' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <Eraser size={16} strokeWidth={1.85} aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-0.5 h-5 w-px" style={{ backgroundColor: 'var(--line)' }} />

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndo}
            aria-label="Undo mark"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: canUndo ? 1 : 0.28 }}
          >
            <Undo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo mark"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: canRedo ? 1 : 0.28 }}
          >
            <Redo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleClear()}
            disabled={!hasInk}
            aria-label="Clear marks"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--muted)', opacity: hasInk ? 1 : 0.28 }}
          >
            <Trash2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onDone}
            className="ml-0.5 h-9 min-h-[36px] rounded-full border-0 px-3.5 font-medium whitespace-nowrap"
            style={{
              backgroundColor: 'var(--ink)',
              color: 'var(--card)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Done
          </button>
        </div>
      )}
    </>
  );
}
