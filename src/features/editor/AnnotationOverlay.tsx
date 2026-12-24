import { Eraser, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  canvasHasVisibleInk,
  createGestureState,
  resolveMultiTouchTap,
} from './canvasTrim';

interface AnnotationOverlayProps {
  active: boolean;
  headerTitle?: string;
  initialDataUrl?: string;
  onChange: (nextDataUrl: string | null) => void;
  onDone: () => void;
}

type AnnotateTool = 'pen' | 'highlighter' | 'eraser';

const BLUE_INK = '#2f54c4';
const RED_INK = '#c9382c';
const HIGHLIGHTER_COLOR = '#e9f56a';
const HIGHLIGHTER_ALPHA = 0.36;
const ERASER_RADIUS = 32;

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

function InkSquiggle({ color }: { color: string }) {
  return (
    <svg width="20" height="14" viewBox="0 0 28 18" fill="none" aria-hidden="true">
      <path
        d="M3 13.5C5.2 6.5 8 4 9.5 11.5C11 17 13.8 5.2 15.8 11.2C17.4 15.6 20 8.5 22 10.5C23.5 12 24.5 11 25.5 9.5"
        stroke={color}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Transparent retina canvas overlay mounted directly ABOVE written text.
 * Matches the minimal reference dock:
 * - Top:    ( Undo | Redo )   Date   [ Done ]
 * - Bottom: ( Pen[Blue|Red] | Highlighter[A] | Eraser | Clear )
 *
 * Uses a live stroke layer so highlighter ink composites ONCE per stroke
 * (never stacking into opaque yellow that hides words!), a reliable
 * destination-out eraser, multi-touch palm rejection, and 2/3-finger Undo/Redo.
 */
export function AnnotationOverlay({
  active,
  headerTitle,
  initialDataUrl,
  onChange,
  onDone,
}: AnnotationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const eraserDotRef = useRef<HTMLDivElement | null>(null);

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

  const [tool, setTool] = useState<AnnotateTool>('pen');
  const [penColor, setPenColor] = useState<string>(BLUE_INK);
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

  const hideEraserDot = useCallback(() => {
    if (eraserDotRef.current) {
      eraserDotRef.current.style.opacity = '0';
    }
  }, []);

  const moveEraserDot = useCallback((x: number, y: number) => {
    const dot = eraserDotRef.current;
    if (!dot) return;
    dot.style.opacity = '1';
    dot.style.transform = `translate3d(${x - ERASER_RADIUS / 2}px, ${y - ERASER_RADIUS / 2}px, 0)`;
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
    ctx.globalCompositeOperation = 'source-over';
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
          ctx.globalCompositeOperation = 'source-over';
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

  useEffect(() => {
    if (!active || tool !== 'eraser') {
      hideEraserDot();
    }
  }, [active, tool, hideEraserDot]);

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
    hideEraserDot();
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
      moveEraserDot(pt.x, pt.y);
      const ctx = canvas.getContext('2d');
      if (ctx) paintPath(ctx, [pt], ERASER_RADIUS, '#000', 1, 'destination-out');
    } else if (tool === 'highlighter') {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        paintPath(liveCtx, [pt], 18, HIGHLIGHTER_COLOR, 1, 'source-over');
      }
    } else {
      const ctx = canvas.getContext('2d');
      if (ctx) paintPath(ctx, [pt], 2.6, penColor, 0.96, 'source-over');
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
      moveEraserDot(pt.x, pt.y);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) paintPath(ctx, [prev, pt], ERASER_RADIUS, '#000', 1, 'destination-out');
    } else if (tool === 'highlighter') {
      const liveCtx = liveCanvasRef.current?.getContext('2d');
      if (liveCtx) {
        clearLiveLayer();
        paintPath(liveCtx, pts, 18, HIGHLIGHTER_COLOR, 1, 'source-over');
      }
    } else {
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) paintPath(ctx, [prev, pt], 2.6, penColor, 0.96, 'source-over');
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const g = gestureRef.current;
    g.activePointers.delete(event.pointerId);
    hideEraserDot();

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
        ref={liveCanvasRef}
        aria-hidden="true"
        className="annotation-canvas pointer-events-none absolute inset-0 z-10 h-full w-full"
        style={{ opacity: HIGHLIGHTER_ALPHA }}
      />
      <canvas
        ref={canvasRef}
        aria-label="Ink annotation layer over text"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className={`annotation-canvas absolute inset-0 z-20 h-full w-full ${
          active
            ? 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
      />
      {/* Visual eraser ring while dragging */}
      <div
        ref={eraserDotRef}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 z-30 rounded-full border"
        style={{
          width: `${ERASER_RADIUS}px`,
          height: `${ERASER_RADIUS}px`,
          borderColor: 'var(--ink)',
          backgroundColor: 'rgba(255, 255, 255, 0.45)',
          opacity: 0,
        }}
      />

      {/* Minimal Top Bar matching reference screenshot: (Undo|Redo)  Date  [Done] */}
      {active && (
        <div
          className="doodle-drawer-enter fixed top-0 right-0 left-0 z-[60] mx-auto flex w-full max-w-[780px] items-center justify-between px-4 py-3 sm:px-6"
          style={{
            paddingTop: 'max(14px, env(safe-area-inset-top, 0px))',
          }}
        >
          <div className="glass-pill flex h-[44px] items-center rounded-full px-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              aria-label="Undo mark"
              className="ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)', opacity: canUndo ? 1 : 0.3 }}
            >
              <Undo2 size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              aria-label="Redo mark"
              className="ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)', opacity: canRedo ? 1 : 0.3 }}
            >
              <Redo2 size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>

          {headerTitle && (
            <span
              className="truncate px-3 font-medium"
              style={{ fontSize: 'var(--text-base)', color: 'var(--ink)' }}
            >
              {headerTitle}
            </span>
          )}

          <button
            type="button"
            onClick={onDone}
            className="flex h-[44px] min-h-[44px] items-center justify-center rounded-full border-0 px-5 font-semibold"
            style={{
              backgroundColor: 'var(--ink)',
              color: 'var(--card)',
              fontSize: 'var(--text-sm)',
              boxShadow: 'var(--shadow-soft)',
            }}
          >
            Done
          </button>
        </div>
      )}

      {/* Minimal Bottom Glass Dock matching reference screenshot: Pen[Blue|Red] · Highlighter · Eraser · Clear */}
      {active && (
        <div
          role="toolbar"
          aria-label="Draw over text tools"
          className="glass-pill editor-mode-enter fixed left-1/2 z-[60] flex w-[min(360px,calc(100%-24px))] -translate-x-1/2 items-center justify-between gap-1 rounded-[28px] px-3 py-2"
          style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
        >
          {/* Pen group: Blue & Red ink squiggles */}
          <div className="flex flex-col items-center gap-0.5">
            <div
              className="flex items-center gap-0.5 rounded-full p-0.5"
              style={{
                backgroundColor:
                  tool === 'pen' ? 'var(--surface-hover)' : 'transparent',
              }}
            >
              <button
                type="button"
                aria-label="Blue pen"
                aria-pressed={tool === 'pen' && penColor === BLUE_INK}
                onClick={() => {
                  setTool('pen');
                  setPenColor(BLUE_INK);
                }}
                className="flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
                style={{
                  boxShadow:
                    tool === 'pen' && penColor === BLUE_INK
                      ? '0 0 0 1.5px var(--ink), var(--shadow-soft)'
                      : 'none',
                  backgroundColor:
                    tool === 'pen' && penColor === BLUE_INK
                      ? 'var(--card)'
                      : 'transparent',
                }}
              >
                <InkSquiggle color={BLUE_INK} />
              </button>
              <button
                type="button"
                aria-label="Red pen"
                aria-pressed={tool === 'pen' && penColor === RED_INK}
                onClick={() => {
                  setTool('pen');
                  setPenColor(RED_INK);
                }}
                className="flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
                style={{
                  boxShadow:
                    tool === 'pen' && penColor === RED_INK
                      ? '0 0 0 1.5px var(--ink), var(--shadow-soft)'
                      : 'none',
                  backgroundColor:
                    tool === 'pen' && penColor === RED_INK
                      ? 'var(--card)'
                      : 'transparent',
                }}
              >
                <InkSquiggle color={RED_INK} />
              </button>
            </div>
            <span
              style={{ fontSize: '11px', color: tool === 'pen' ? 'var(--ink)' : 'var(--muted)' }}
            >
              Pen
            </span>
          </div>

          {/* Highlighter [A] */}
          <button
            type="button"
            onClick={() => setTool('highlighter')}
            aria-label="Highlighter marker"
            aria-pressed={tool === 'highlighter'}
            className="flex min-h-[54px] min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-[18px] border-0 px-2"
            style={{
              backgroundColor:
                tool === 'highlighter' ? 'var(--surface-hover)' : 'transparent',
            }}
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-[10px] font-bold"
              style={{
                backgroundColor: HIGHLIGHTER_COLOR,
                color: '#1f2120',
                fontSize: '15px',
              }}
            >
              A
            </span>
            <span
              style={{
                fontSize: '11px',
                color: tool === 'highlighter' ? 'var(--ink)' : 'var(--muted)',
              }}
            >
              Highlighter
            </span>
          </button>

          {/* Eraser */}
          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Annotation eraser"
            aria-pressed={tool === 'eraser'}
            className="flex min-h-[54px] min-w-[54px] flex-col items-center justify-center gap-0.5 rounded-[18px] border-0 px-2"
            style={{
              backgroundColor:
                tool === 'eraser' ? 'var(--surface-hover)' : 'transparent',
              color: tool === 'eraser' ? 'var(--ink)' : 'var(--muted)',
            }}
          >
            <span className="flex h-8 w-8 items-center justify-center">
              <Eraser size={19} strokeWidth={1.85} aria-hidden="true" />
            </span>
            <span style={{ fontSize: '11px' }}>Eraser</span>
          </button>

          {/* Clear */}
          <button
            type="button"
            onClick={handleClear}
            disabled={!hasInk}
            aria-label="Clear marks"
            className="flex min-h-[54px] min-w-[48px] flex-col items-center justify-center gap-0.5 rounded-[18px] border-0 bg-transparent px-1.5"
            style={{
              color: 'var(--muted)',
              opacity: hasInk ? 1 : 0.34,
            }}
          >
            <span className="flex h-8 w-8 items-center justify-center">
              <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span style={{ fontSize: '11px' }}>Clear</span>
          </button>
        </div>
      )}
    </>
  );
}
