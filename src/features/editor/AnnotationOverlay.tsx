import { Eraser, Highlighter, Pen, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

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

function canvasHasInk(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return false;
  try {
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let i = 3; i < data.length; i += 64) {
      if ((data[i] ?? 0) > 8) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Transparent retina canvas overlay mounted directly ABOVE written text
 * so users can circle words, draw arrows, underline, or sweep highlighter
 * directly across their journal entry.
 */
export function AnnotationOverlay({
  active,
  initialDataUrl,
  onChange,
  onDone,
}: AnnotationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const snapshotRef = useRef<string | null>(initialDataUrl ?? null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });

  const [tool, setTool] = useState<AnnotateTool>('highlighter');
  const [penColor, setPenColor] = useState<string>(PEN_COLORS[0].color);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [hasInk, setHasInk] = useState(Boolean(initialDataUrl));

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
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const applySize = () => {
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
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }

      if (snapshotRef.current) {
        paintSnapshot(snapshotRef.current);
      }
    };

    applySize();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(applySize);
      observer.observe(parent);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', applySize);
    return () => window.removeEventListener('resize', applySize);
  }, [paintSnapshot]);

  useEffect(() => {
    if (drawingRef.current) return;
    if ((initialDataUrl ?? null) === snapshotRef.current) return;
    snapshotRef.current = initialDataUrl ?? null;
    setHasInk(Boolean(initialDataUrl));
    setUndoStack([]);
    setRedoStack([]);
    paintSnapshot(snapshotRef.current);
  }, [initialDataUrl, paintSnapshot]);

  const exportUrl = useCallback((): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || !canvasHasInk(canvas)) return null;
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

  const applyStrokeStyle = (ctx: CanvasRenderingContext2D) => {
    if (tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#000';
      ctx.fillStyle = '#000';
      ctx.lineWidth = 26;
    } else if (tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = HIGHLIGHTER_COLOR;
      ctx.fillStyle = HIGHLIGHTER_COLOR;
      ctx.lineWidth = 18;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.96;
      ctx.strokeStyle = penColor;
      ctx.fillStyle = penColor;
      ctx.lineWidth = 2.6;
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    const canvas = canvasRef.current;
    const pt = getPoint(event);
    if (!canvas || !pt) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    event.preventDefault();
    setUndoStack((prev) => [...prev.slice(-24), snapshotRef.current ?? '']);
    setRedoStack([]);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore synthetic events
    }

    drawingRef.current = true;
    lastPointRef.current = pt;

    ctx.save();
    applyStrokeStyle(ctx);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!active || !drawingRef.current) return;
    const canvas = canvasRef.current;
    const pt = getPoint(event);
    const prev = lastPointRef.current;
    if (!canvas || !pt || !prev) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const midX = (prev.x + pt.x) / 2;
    const midY = (prev.y + pt.y) / 2;

    ctx.save();
    applyStrokeStyle(ctx);
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    lastPointRef.current = pt;
  };

  const finishStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // ignore
    }
    const nextUrl = exportUrl();
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    onChange(nextUrl);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1] ?? '';
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, snapshotRef.current ?? '']);
    const nextUrl = previous || null;
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1] ?? '';
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, snapshotRef.current ?? '']);
    const nextUrl = next || null;
    snapshotRef.current = nextUrl;
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  };

  const handleClear = () => {
    if (snapshotRef.current) {
      setUndoStack((prev) => [...prev.slice(-24), snapshotRef.current!]);
    }
    setRedoStack([]);
    snapshotRef.current = null;
    setHasInk(false);
    paintSnapshot(null);
    onChange(null);
  };

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-label="Ink annotation layer over text"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        className={`annotation-canvas absolute inset-0 z-10 h-full w-full ${
          active
            ? 'pointer-events-auto cursor-crosshair touch-none'
            : 'pointer-events-none'
        }`}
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
            disabled={undoStack.length === 0}
            aria-label="Undo mark"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: undoStack.length > 0 ? 1 : 0.28 }}
          >
            <Undo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo mark"
            className="flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{ color: 'var(--ink)', opacity: redoStack.length > 0 ? 1 : 0.28 }}
          >
            <Redo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleClear}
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
