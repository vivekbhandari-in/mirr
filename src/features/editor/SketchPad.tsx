import { Eraser, Pen, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';

interface SketchPadProps {
  initialDataUrl?: string;
  onChange: (nextDataUrl: string | null) => void;
}

type ToolMode = 'pen' | 'eraser';

interface InkOption {
  id: string;
  label: string;
  color: string;
  alpha: number;
  widthBoost: number;
}

// Authentic pen & highlighter inks directly matching the reference journal
const INK_OPTIONS: readonly InkOption[] = [
  { id: 'blue', label: 'Blue pen', color: '#3457a8', alpha: 1, widthBoost: 1 },
  { id: 'ink', label: 'Charcoal pen', color: '#1f2120', alpha: 1, widthBoost: 1 },
  { id: 'sage', label: 'Sage pen', color: '#3f9177', alpha: 1, widthBoost: 1 },
  { id: 'highlighter', label: 'Highlighter', color: '#e9f56a', alpha: 0.62, widthBoost: 3.4 },
];

const BRUSH_SIZES = [
  { id: 'fine', size: 2.2, label: 'Fine tip' },
  { id: 'medium', size: 4, label: 'Medium tip' },
  { id: 'bold', size: 7.5, label: 'Bold tip' },
] as const;

const ERASER_SIZE = 24;

export function SketchPad({ initialDataUrl, onChange }: SketchPadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const hasInkRef = useRef(Boolean(initialDataUrl));

  const [tool, setTool] = useState<ToolMode>('pen');
  const [ink, setInk] = useState<InkOption>(INK_OPTIONS[0]!);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[0].size);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const [hasInk, setHasInk] = useState(Boolean(initialDataUrl));
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const loadSnapshot = useCallback((dataUrl: string | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();

    if (!dataUrl) return;
    const img = new Image();
    img.onload = () => {
      const rect = canvas.getBoundingClientRect();
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
      ctx.restore();
    };
    img.src = dataUrl;
  }, []);

  const exportDataUrl = useCallback((): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const snapshot = hasInkRef.current
        ? exportDataUrl() ?? initialDataUrl ?? null
        : initialDataUrl ?? null;

      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
      }

      if (snapshot) {
        loadSnapshot(snapshot);
      }
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const pt = getPoint(event);
    if (!canvas || !pt) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const before = exportDataUrl() ?? '';
    setUndoStack((prev) => [...prev.slice(-24), before]);
    setRedoStack([]);

    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    lastPointRef.current = pt;

    ctx.save();
    ctx.globalCompositeOperation =
      tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = tool === 'eraser' ? 1 : ink.alpha;
    ctx.strokeStyle = ink.color;
    ctx.fillStyle = ink.color;
    const size = tool === 'eraser' ? ERASER_SIZE : brushSize * ink.widthBoost;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.arc(pt.x, pt.y, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const pt = getPoint(event);
    const prev = lastPointRef.current;
    if (!canvas || !pt || !prev) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const midX = (prev.x + pt.x) / 2;
    const midY = (prev.y + pt.y) / 2;

    ctx.save();
    ctx.globalCompositeOperation =
      tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.globalAlpha = tool === 'eraser' ? 1 : ink.alpha;
    ctx.strokeStyle = ink.color;
    ctx.lineWidth = tool === 'eraser' ? ERASER_SIZE : brushSize * ink.widthBoost;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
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
      // ignore if already released
    }

    hasInkRef.current = true;
    setHasInk(true);
    const nextUrl = exportDataUrl();
    onChange(nextUrl);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1] ?? '';
    const current = exportDataUrl() ?? '';
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, current]);
    loadSnapshot(previous || null);
    const nonEmpty = Boolean(previous);
    hasInkRef.current = nonEmpty;
    setHasInk(nonEmpty);
    onChange(previous || null);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1] ?? '';
    const current = exportDataUrl() ?? '';
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, current]);
    loadSnapshot(next || null);
    const nonEmpty = Boolean(next);
    hasInkRef.current = nonEmpty;
    setHasInk(nonEmpty);
    onChange(next || null);
  };

  const handleConfirmClear = () => {
    setConfirmClearOpen(false);
    const current = exportDataUrl();
    if (current) {
      setUndoStack((prev) => [...prev.slice(-24), current]);
    }
    setRedoStack([]);
    loadSnapshot(null);
    hasInkRef.current = false;
    setHasInk(false);
    onChange(null);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div
        ref={containerRef}
        className="dot-grid-paper relative flex min-h-[260px] flex-1 overflow-hidden rounded-[22px] border"
        style={{ borderColor: 'var(--line)' }}
      >
        {!hasInk && (
          <span
            aria-hidden="true"
            className="font-serif-italic pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 select-none"
            style={{ fontSize: 'var(--text-base)', color: 'var(--muted)', opacity: 0.7 }}
          >
            Doodle on the dot grid…
          </span>
        )}
        <canvas
          ref={canvasRef}
          aria-label="Drawing canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          className="sketch-ink-layer block h-full w-full cursor-crosshair touch-none"
        />
      </div>

      {/* Floating glass-style journal ink toolbar */}
      <div
        role="toolbar"
        aria-label="Drawing tools"
        className="flex flex-none flex-wrap items-center justify-between gap-2 rounded-[22px] border px-2.5 py-1.5"
        style={{
          borderColor: 'var(--line)',
          backgroundColor: 'var(--card-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setTool('pen')}
            aria-label="Pen"
            aria-pressed={tool === 'pen'}
            className={`${tool === 'pen' ? '' : 'ghost-btn'} flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-0`}
            style={{
              backgroundColor: tool === 'pen' ? 'var(--pen-blue)' : 'transparent',
              color: tool === 'pen' ? '#ffffff' : 'var(--ink)',
            }}
          >
            <Pen size={16} strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setTool('eraser')}
            aria-label="Eraser"
            aria-pressed={tool === 'eraser'}
            className={`${tool === 'eraser' ? '' : 'ghost-btn'} flex h-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-full border-0`}
            style={{
              backgroundColor: tool === 'eraser' ? 'var(--ink)' : 'transparent',
              color: tool === 'eraser' ? 'var(--card)' : 'var(--ink)',
            }}
          >
            <Eraser size={17} strokeWidth={1.8} aria-hidden="true" />
          </button>

          <span aria-hidden="true" className="mx-0.5 h-5 w-px" style={{ backgroundColor: 'var(--line)' }} />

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
                className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
              >
                <span
                  aria-hidden="true"
                  className="block h-5 w-5 rounded-full transition-transform duration-150"
                  style={{
                    backgroundColor: swatch.color,
                    boxShadow: active
                      ? '0 0 0 2px var(--card), 0 0 0 4px var(--ink)'
                      : 'inset 0 0 0 1px rgba(0,0,0,0.14)',
                    transform: active ? 'scale(1.06)' : 'scale(1)',
                  }}
                />
              </button>
            );
          })}

          <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px sm:block" style={{ backgroundColor: 'var(--line)' }} />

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
                className="ghost-btn hidden h-11 min-h-[44px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent sm:flex"
              >
                <span
                  aria-hidden="true"
                  className="block rounded-full"
                  style={{
                    width: `${preset.size * 2 + 2}px`,
                    height: `${preset.size * 2 + 2}px`,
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
            disabled={undoStack.length === 0}
            aria-label="Undo stroke"
            className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--ink)',
              opacity: undoStack.length > 0 ? 1 : 0.28,
            }}
          >
            <Undo2 size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            aria-label="Redo stroke"
            className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--ink)',
              opacity: redoStack.length > 0 ? 1 : 0.28,
            }}
          >
            <Redo2 size={17} strokeWidth={1.75} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={!hasInk}
            aria-label="Clear drawing"
            className="ghost-btn flex h-11 min-h-[44px] w-10 min-w-[40px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--muted)',
              opacity: hasInk ? 1 : 0.28,
            }}
          >
            <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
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
