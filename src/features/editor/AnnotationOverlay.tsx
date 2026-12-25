import { Eraser, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BlockInkStroke, NormalizedPoint } from '../../services/db';
import { strokeToSvgPath } from './blockAnnotations';
import { canvasHasVisibleInk, createGestureState, resolveMultiTouchTap } from './canvasTrim';
import type { BlockHitTarget } from './NotionEditor';

interface AnnotationOverlayProps {
  active: boolean;
  headerTitle?: string;
  legacyDataUrl?: string;
  hasAnyStrokes: boolean;
  canUndo: boolean;
  hitTestBlockAt: (clientX: number, clientY: number) => BlockHitTarget | null;
  onCommitStroke: (blockId: string, stroke: BlockInkStroke) => void;
  onEraseNearPoint: (clientX: number, clientY: number) => boolean;
  onLegacyChange?: (nextDataUrl: string | null) => void;
  onClearAll: () => void;
  onUndo: () => void;
  onRedo?: () => void;
  onDone: () => void;
}

type AnnotateTool = 'pen' | 'highlighter' | 'eraser';

const BLUE_INK = '#2f54c4';
const RED_INK = '#c9382c';
const HIGHLIGHTER_COLOR = '#e9f56a';
const HIGHLIGHTER_ALPHA = 0.42;
const HIGHLIGHTER_WIDTH = 18;
const PEN_WIDTH = 2.6;
const ERASER_RADIUS = 30;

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
 * Minimal vector annotation dock matching the reference screenshot:
 * - Top:    ( Undo | Redo )   Date   [ Done ]
 * - Bottom: ( Pen[Blue|Red] | Highlighter[A] | Eraser | Clear )
 *
 * Every stroke is anchored in normalized coordinates (0..1) directly onto the
 * target text block so circles & highlights NEVER drift when spacing changes
 * and vanish cleanly the instant that line is deleted or emptied.
 */
export function AnnotationOverlay({
  active,
  headerTitle,
  legacyDataUrl,
  hasAnyStrokes,
  canUndo,
  hitTestBlockAt,
  onCommitStroke,
  onEraseNearPoint,
  onLegacyChange,
  onClearAll,
  onUndo,
  onRedo,
  onDone,
}: AnnotationOverlayProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const legacyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const legacyErasedRef = useRef(false);
  const eraserDotRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef<BlockHitTarget | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const pointsRef = useRef<NormalizedPoint[]>([]);
  const gestureRef = useRef(createGestureState());

  const [tool, setTool] = useState<AnnotateTool>('pen');
  const [penColor, setPenColor] = useState<string>(BLUE_INK);
  const [preview, setPreview] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    d: string;
    color: string;
    widthPx: number;
    alpha: number;
  } | null>(null);

  const hideEraserDot = useCallback(() => {
    if (eraserDotRef.current) {
      eraserDotRef.current.style.opacity = '0';
    }
  }, []);

  const moveEraserDot = useCallback((clientX: number, clientY: number) => {
    const dot = eraserDotRef.current;
    const host = overlayRef.current;
    if (!dot || !host) return;
    const hostRect = host.getBoundingClientRect();
    dot.style.opacity = '1';
    dot.style.transform = `translate3d(${clientX - hostRect.left - ERASER_RADIUS / 2}px, ${clientY - hostRect.top - ERASER_RADIUS / 2}px, 0)`;
  }, []);

  useEffect(() => {
    if (!active && legacyErasedRef.current && legacyCanvasRef.current && onLegacyChange) {
      legacyErasedRef.current = false;
      const nextUrl = canvasHasVisibleInk(legacyCanvasRef.current)
        ? legacyCanvasRef.current.toDataURL('image/png')
        : null;
      onLegacyChange(nextUrl);
    }
    if (!active || tool !== 'eraser') {
      hideEraserDot();
    }
  }, [active, tool, hideEraserDot, onLegacyChange]);

  // Paint legacy PNG annotations onto an erasable canvas while editing so even
  // older saved highlights/markers erase smoothly right under your finger.
  useEffect(() => {
    if (!active || !legacyDataUrl) return;
    const canvas = legacyCanvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const rect = parent.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const img = new Image();
    img.onload = () => {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(img, 0, 0, width, height);
      ctx.restore();
    };
    img.src = legacyDataUrl;
  }, [active, legacyDataUrl]);

  const eraseLegacyAt = useCallback((clientX: number, clientY: number) => {
    const canvas = legacyCanvasRef.current;
    if (!canvas || !legacyDataUrl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, ERASER_RADIUS / 2 + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    legacyErasedRef.current = true;
  }, [legacyDataUrl]);

  const toNormalized = (rect: DOMRect, clientX: number, clientY: number): NormalizedPoint => ({
    x: (clientX - rect.left) / Math.max(1, rect.width),
    y: (clientY - rect.top) / Math.max(1, rect.height),
  });

  const updatePreview = (rect: DOMRect, pts: readonly NormalizedPoint[]) => {
    const host = overlayRef.current;
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    setPreview({
      left: rect.left - hostRect.left,
      top: rect.top - hostRect.top,
      width: rect.width,
      height: rect.height,
      d: strokeToSvgPath(pts),
      color: tool === 'highlighter' ? HIGHLIGHTER_COLOR : penColor,
      widthPx: tool === 'highlighter' ? HIGHLIGHTER_WIDTH : PEN_WIDTH,
      alpha: tool === 'highlighter' ? HIGHLIGHTER_ALPHA : 0.96,
    });
  };

  const cancelStroke = () => {
    activePointerIdRef.current = null;
    targetRef.current = null;
    pointsRef.current = [];
    setPreview(null);
    hideEraserDot();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!active) return;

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
      cancelStroke();
      return;
    }

    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // ignore synthetic events
    }

    activePointerIdRef.current = event.pointerId;

    if (tool === 'eraser') {
      moveEraserDot(event.clientX, event.clientY);
      onEraseNearPoint(event.clientX, event.clientY);
      eraseLegacyAt(event.clientX, event.clientY);
      return;
    }

    const hit = hitTestBlockAt(event.clientX, event.clientY);
    if (!hit) {
      targetRef.current = null;
      return;
    }

    targetRef.current = hit;
    const pt = toNormalized(hit.rect, event.clientX, event.clientY);
    pointsRef.current = [pt];
    updatePreview(hit.rect, pointsRef.current);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    const origin = g.origins.get(event.pointerId);
    if (origin) {
      if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 14) {
        g.movedTooFar = true;
      }
    }

    if (!active || activePointerIdRef.current !== event.pointerId) return;
    if (g.activePointers.size >= 2) return;

    if (tool === 'eraser') {
      moveEraserDot(event.clientX, event.clientY);
      onEraseNearPoint(event.clientX, event.clientY);
      eraseLegacyAt(event.clientX, event.clientY);
      return;
    }

    const target = targetRef.current;
    if (!target) return;
    const pt = toNormalized(target.rect, event.clientX, event.clientY);
    pointsRef.current.push(pt);
    updatePreview(target.rect, pointsRef.current);
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    g.activePointers.delete(event.pointerId);
    hideEraserDot();

    const gesture = resolveMultiTouchTap(g);
    if (gesture === 'undo') {
      cancelStroke();
      onUndo();
      return;
    }
    if (gesture === 'redo') {
      cancelStroke();
      onRedo?.();
      return;
    }

    if (activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }

    if (tool === 'eraser') {
      if (legacyErasedRef.current && legacyCanvasRef.current && onLegacyChange) {
        legacyErasedRef.current = false;
        const nextUrl = canvasHasVisibleInk(legacyCanvasRef.current)
          ? legacyCanvasRef.current.toDataURL('image/png')
          : null;
        onLegacyChange(nextUrl);
      }
      return;
    }

    const target = targetRef.current;
    const pts = pointsRef.current;
    targetRef.current = null;
    pointsRef.current = [];
    setPreview(null);

    if (!target || pts.length === 0) return;

    const stroke: BlockInkStroke = {
      id: `stk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      tool: tool === 'highlighter' ? 'highlighter' : 'pen',
      color: tool === 'highlighter' ? HIGHLIGHTER_COLOR : penColor,
      width: tool === 'highlighter' ? HIGHLIGHTER_WIDTH : PEN_WIDTH,
      alpha: tool === 'highlighter' ? HIGHLIGHTER_ALPHA : 0.96,
      points: pts,
    };
    onCommitStroke(target.blockId, stroke);
  };

  return (
    <>
      {/* Legacy PNG annotations: erasable canvas while annotating, static img otherwise */}
      {legacyDataUrl &&
        (active ? (
          <canvas
            ref={legacyCanvasRef}
            aria-hidden="true"
            className="annotation-canvas pointer-events-none absolute inset-0 z-10 h-full w-full"
          />
        ) : (
          <img
            src={legacyDataUrl}
            alt=""
            aria-hidden="true"
            className="annotation-canvas pointer-events-none absolute inset-0 z-10 h-full w-full object-contain"
          />
        ))}

      {/* Active hit-testing overlay covering the text canvas */}
      {active && (
        <div
          ref={overlayRef}
          aria-label="Ink annotation layer over text"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="absolute inset-0 z-20 cursor-crosshair touch-none"
        >
          {preview && (
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="annotation-canvas pointer-events-none absolute overflow-visible"
              style={{
                left: `${preview.left}px`,
                top: `${preview.top}px`,
                width: `${preview.width}px`,
                height: `${preview.height}px`,
              }}
            >
              <path
                d={preview.d}
                fill="none"
                stroke={preview.color}
                strokeWidth={preview.widthPx}
                strokeOpacity={preview.alpha}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          )}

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
        </div>
      )}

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
              onClick={onUndo}
              disabled={!canUndo}
              aria-label="Undo mark"
              className="ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)', opacity: canUndo ? 1 : 0.3 }}
            >
              <Undo2 size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRedo?.()}
              disabled={!onRedo}
              aria-label="Redo mark"
              className="ghost-btn flex h-10 min-h-[40px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
              style={{ color: 'var(--ink)', opacity: onRedo ? 1 : 0.3 }}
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
            className="primary-pill-btn flex h-[44px] min-h-[44px] items-center justify-center rounded-full px-5 font-semibold"
            style={{ fontSize: 'var(--text-sm)' }}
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
          className="glass-pill editor-mode-enter fixed left-1/2 z-[60] grid w-[min(360px,calc(100%-24px))] -translate-x-1/2 grid-cols-[auto_1fr_1fr_1fr] items-end gap-1 rounded-[28px] px-3 py-2.5"
          style={{ bottom: 'calc(18px + env(safe-area-inset-bottom, 0px))' }}
        >
          {/* Pen group: Blue & Red ink squiggles */}
          <div className="flex flex-col items-center gap-1">
            <div
              className="flex h-10 items-center gap-0.5 rounded-full p-0.5"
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
                className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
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
                className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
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
              className="leading-none"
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
            className="flex min-h-[56px] w-full flex-col items-center justify-end gap-1 rounded-[18px] border-0 px-1 py-0.5"
            style={{
              backgroundColor:
                tool === 'highlighter' ? 'var(--surface-hover)' : 'transparent',
            }}
          >
            <span className="flex h-10 w-10 items-center justify-center">
              <span
                aria-hidden="true"
                className="flex h-8 w-8 items-center justify-center rounded-[10px] font-bold leading-none"
                style={{
                  backgroundColor: HIGHLIGHTER_COLOR,
                  color: '#1f2120',
                  fontSize: '15px',
                }}
              >
                A
              </span>
            </span>
            <span
              className="leading-none"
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
            className="flex min-h-[56px] w-full flex-col items-center justify-end gap-1 rounded-[18px] border-0 px-1 py-0.5"
            style={{
              backgroundColor:
                tool === 'eraser' ? 'var(--surface-hover)' : 'transparent',
              color: tool === 'eraser' ? 'var(--ink)' : 'var(--muted)',
            }}
          >
            <span className="flex h-10 w-10 items-center justify-center">
              <Eraser size={19} strokeWidth={1.85} aria-hidden="true" />
            </span>
            <span className="leading-none" style={{ fontSize: '11px' }}>
              Eraser
            </span>
          </button>

          {/* Clear */}
          <button
            type="button"
            onClick={onClearAll}
            disabled={!hasAnyStrokes}
            aria-label="Clear marks"
            className="flex min-h-[56px] w-full flex-col items-center justify-end gap-1 rounded-[18px] border-0 bg-transparent px-1 py-0.5"
            style={{
              color: 'var(--muted)',
              opacity: hasAnyStrokes ? 1 : 0.34,
            }}
          >
            <span className="flex h-10 w-10 items-center justify-center">
              <Trash2 size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="leading-none" style={{ fontSize: '11px' }}>
              Clear
            </span>
          </button>
        </div>
      )}
    </>
  );
}
