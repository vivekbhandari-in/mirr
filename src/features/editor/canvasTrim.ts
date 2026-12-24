export interface InkBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Computes the tight bounding box of non-transparent pixels inside an RGBA
 * ImageData buffer. Returns null when the canvas is completely blank.
 */
export function findInkBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 8,
): InkBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x += 1) {
      const alpha = data[rowOffset + x * 4 + 3] ?? 0;
      if (alpha > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX, maxY };
}

/**
 * Crops excess transparent whitespace around drawn ink before exporting to PNG
 * so saved doodles don't create huge empty gaps above/below journal text.
 */
export function trimCanvasToDataUrl(
  canvas: HTMLCanvasElement,
  paddingPx = 14,
): string | null {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;

  try {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bounds = findInkBounds(imgData.data, canvas.width, canvas.height);
    if (!bounds) return null;

    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
    const pad = Math.round(paddingPx * dpr);
    const sx = Math.max(0, bounds.minX - pad);
    const sy = Math.max(0, bounds.minY - pad);
    const ex = Math.min(canvas.width, bounds.maxX + 1 + pad);
    const ey = Math.min(canvas.height, bounds.maxY + 1 + pad);
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw <= 0 || sh <= 0) return null;

    const cropped = document.createElement('canvas');
    cropped.width = sw;
    cropped.height = sh;
    const outCtx = cropped.getContext('2d');
    if (!outCtx) return canvas.toDataURL('image/png');
    outCtx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
    return cropped.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function canvasHasVisibleInk(canvas: HTMLCanvasElement): boolean {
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

export interface MultiTouchGestureState {
  maxPointers: number;
  startTime: number;
  movedTooFar: boolean;
  origins: Map<number, { x: number; y: number }>;
  activePointers: Set<number>;
}

export function createGestureState(): MultiTouchGestureState {
  return {
    maxPointers: 0,
    startTime: 0,
    movedTooFar: false,
    origins: new Map(),
    activePointers: new Set(),
  };
}

/**
 * Returns 'undo' on a crisp 2-finger tap, 'redo' on a crisp 3-finger tap, or null.
 */
export function resolveMultiTouchTap(
  state: MultiTouchGestureState,
  now = Date.now(),
): 'undo' | 'redo' | null {
  if (state.activePointers.size > 0) return null;
  const elapsed = now - state.startTime;
  const result =
    !state.movedTooFar && elapsed <= 320
      ? state.maxPointers === 2
        ? 'undo'
        : state.maxPointers === 3
          ? 'redo'
          : null
      : null;

  state.maxPointers = 0;
  state.startTime = 0;
  state.movedTooFar = false;
  state.origins.clear();
  return result;
}
