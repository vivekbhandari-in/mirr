import { Eraser, Pen, Redo2, Trash2, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';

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
}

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

export function SketchPad({
  initialDataUrl,
  heightClass = 'min-h-[220px] max-h-[340px]',
  onChange,
}: SketchPadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const drawingRef = useRef(false);
  const strokeUsedEraserRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const snapshotRef = useRef<string | null>(initialDataUrl ?? null);
  const logicalSizeRef = useRef<{ width: number; height: number }>({ width: 0, height: 0 });
  const hasInkRef = useRef(Boolean(initialDataUrl));
  const undoStackRef = useRef<string[]>([]);
  const redoStackRef = useRef<string[]>([]);

  const [tool, setTool] = useState<ToolMode>('pen');
  const [ink, setInk] = useState<InkOption>(INK_OPTIONS[0]!);
  const [brushSize, setBrushSize] = useState<number>(BRUSH_SIZES[0].size);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hasInk, setHasInk] = useState(Boolean(initialDataUrl));
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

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
      // Only paint if this snapshot is still current
      if (snapshotRef.current !== dataUrl) return;
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.drawImage(img, 0, 0, width, height);
      ctx.restore();
    };
    img.src = dataUrl;
  }, []);

  const exportDataUrl = useCallback((checkBlank: boolean): string | null => {
    const canvas = canvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
    try {
      // Only run GPU->CPU getImageData readback after eraser strokes so pen
      // strokes stay snappy on mobile devices.
      if (checkBlank) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
          let hasVisible = false;
          for (let i = 3; i < data.length; i += 64) {
            if ((data[i] ?? 0) > 8) {
              hasVisible = true;
              break;
            }
          }
          if (!hasVisible) return null;
        }
      }
      return canvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }, []);

  // Size canvas accurately whenever container changes (handles sheet animation + orientation)
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const applySize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.floor(rect.width);
      const height = Math.floor(rect.height);
      if (width <= 0 || height <= 0) return;

      // Avoid wiping canvas when size hasn't actually changed!
      if (
        logicalSizeRef.current.width === width &&
        logicalSizeRef.current.height === height &&
        canvas.width > 0
      ) {
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const currentData = snapshotRef.current;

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

      if (currentData) {
        paintSnapshot(currentData);
      }
    };

    applySize();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(applySize);
      observer.observe(container);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', applySize);
    return () => window.removeEventListener('resize', applySize);
  }, [paintSnapshot]);

  // Sync external initialDataUrl ONLY when switching to a different saved sketch while idle
  useEffect(() => {
    if (drawingRef.current) return;
    if ((initialDataUrl ?? null) === snapshotRef.current) return;

    snapshotRef.current = initialDataUrl ?? null;
    const nonEmpty = Boolean(initialDataUrl);
    hasInkRef.current = nonEmpty;
    setHasInk(nonEmpty);
    undoStackRef.current = [];
    redoStackRef.current = [];
    setCanUndo(false);
    setCanRedo(false);
    paintSnapshot(snapshotRef.current);
  }, [initialDataUrl, paintSnapshot]);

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

    event.preventDefault();
    const before = snapshotRef.current ?? '';
    const nextUndo = undoStackRef.current.slice(-11);
    nextUndo.push(before);
    undoStackRef.current = nextUndo;
    redoStackRef.current = [];
    setCanUndo(true);
    setCanRedo((prev) => (prev ? false : prev));
    strokeUsedEraserRef.current = tool === 'eraser';

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // ignore on synthetic events
    }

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

    const nextUrl = exportDataUrl(strokeUsedEraserRef.current);
    strokeUsedEraserRef.current = false;
    snapshotRef.current = nextUrl;
    const nonEmpty = Boolean(nextUrl);
    hasInkRef.current = nonEmpty;
    setHasInk((prev) => (prev === nonEmpty ? prev : nonEmpty));
    onChange(nextUrl);
  };

  const handleUndo = () => {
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
    hasInkRef.current = Boolean(nextUrl);
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
    onChange(nextUrl);
  };

  const handleRedo = () => {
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
    hasInkRef.current = Boolean(nextUrl);
    setHasInk(Boolean(nextUrl));
    paintSnapshot(nextUrl);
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
    hasInkRef.current = false;
    setHasInk(false);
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

      {/* Compact minimal Notion-style drawing pill */}
      <div
        role="toolbar"
        aria-label="Drawing tools"
        className="flex flex-wrap items-center justify-between gap-1.5 rounded-[14px] border px-2 py-1"
        style={{
          borderColor: 'var(--line)',
          backgroundColor: 'var(--card-subtle)',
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
            style={{
              color: 'var(--ink)',
              opacity: canUndo ? 1 : 0.28,
            }}
          >
            <Undo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={!canRedo}
            aria-label="Redo stroke"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--ink)',
              opacity: canRedo ? 1 : 0.28,
            }}
          >
            <Redo2 size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={!hasInk}
            aria-label="Clear drawing"
            className="ghost-btn flex h-9 min-h-[36px] w-9 min-w-[36px] items-center justify-center rounded-full border-0 bg-transparent"
            style={{
              color: 'var(--muted)',
              opacity: hasInk ? 1 : 0.28,
            }}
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
