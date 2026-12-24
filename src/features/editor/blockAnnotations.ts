import type {
  BlockAnnotationRecord,
  BlockInkStroke,
  NormalizedPoint,
} from '../../services/db';

export interface AnchorableBlock {
  html: string;
  type: string;
  strokes?: BlockInkStroke[];
}

export function stripTagsForSnapshot(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/**
 * Generates a smooth SVG path string in 0..100 normalized coordinate space.
 */
export function strokeToSvgPath(points: readonly NormalizedPoint[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const x = (points[0]!.x * 100).toFixed(2);
    const y = (points[0]!.y * 100).toFixed(2);
    return `M ${x} ${y} L ${x} ${y}`;
  }
  const first = points[0]!;
  let d = `M ${(first.x * 100).toFixed(2)} ${(first.y * 100).toFixed(2)}`;
  for (let i = 1; i < points.length - 1; i += 1) {
    const cur = points[i]!;
    const next = points[i + 1]!;
    const midX = ((cur.x + next.x) / 2) * 100;
    const midY = ((cur.y + next.y) / 2) * 100;
    d += ` Q ${(cur.x * 100).toFixed(2)} ${(cur.y * 100).toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`;
  }
  const last = points[points.length - 1]!;
  d += ` L ${(last.x * 100).toFixed(2)} ${(last.y * 100).toFixed(2)}`;
  return d;
}

/**
 * Computes minimum squared distance from point (px, py) to segment (ax, ay)-(bx, by)
 * in pixel coordinates so vector eraser feels instant and pixel-accurate.
 */
function distanceToSegmentPx(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function isPointNearStroke(
  stroke: BlockInkStroke,
  normX: number,
  normY: number,
  boxWidth: number,
  boxHeight: number,
  eraserRadiusPx = 18,
): boolean {
  const pts = stroke.points;
  if (pts.length === 0) return false;
  const px = normX * boxWidth;
  const py = normY * boxHeight;
  const threshold = eraserRadiusPx + stroke.width * 0.5;

  if (pts.length === 1) {
    return (
      Math.hypot(px - pts[0]!.x * boxWidth, py - pts[0]!.y * boxHeight) <= threshold
    );
  }

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (
      distanceToSegmentPx(
        px,
        py,
        a.x * boxWidth,
        a.y * boxHeight,
        b.x * boxWidth,
        b.y * boxHeight,
      ) <= threshold
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Re-attaches saved text-anchored annotations onto freshly parsed blocks.
 * Prefers exact index + text match, then unique text snapshot match.
 */
export function attachBlockAnnotations<T extends AnchorableBlock>(
  blocks: T[],
  records?: readonly BlockAnnotationRecord[],
): T[] {
  if (!records || records.length === 0) return blocks;
  const next = blocks.map((b) => ({ ...b }));
  const used = new Set<number>();

  for (const rec of records) {
    if (!rec.strokes || rec.strokes.length === 0) continue;
    const snap = rec.textSnapshot.trim();
    if (!snap) continue;

    // 1. Exact index + matching non-empty text
    const direct = next[rec.blockIndex];
    if (
      direct &&
      !used.has(rec.blockIndex) &&
      direct.type !== 'divider' &&
      stripTagsForSnapshot(direct.html) === snap
    ) {
      direct.strokes = rec.strokes.map((s) => ({ ...s, points: [...s.points] }));
      used.add(rec.blockIndex);
      continue;
    }

    // 2. Fallback: find first unused block with matching text snapshot
    const fallbackIdx = next.findIndex(
      (b, idx) =>
        !used.has(idx) &&
        b.type !== 'divider' &&
        stripTagsForSnapshot(b.html) === snap,
    );
    if (fallbackIdx !== -1) {
      next[fallbackIdx]!.strokes = rec.strokes.map((s) => ({
        ...s,
        points: [...s.points],
      }));
      used.add(fallbackIdx);
    }
  }

  return next;
}

/**
 * Extracts only non-empty, text-anchored annotation records from live blocks.
 * Deleting or clearing a block automatically drops its circle/highlight strokes!
 */
export function extractBlockAnnotations(
  blocks: readonly AnchorableBlock[],
): BlockAnnotationRecord[] {
  const out: BlockAnnotationRecord[] = [];
  blocks.forEach((block, index) => {
    if (block.type === 'divider' || !block.strokes || block.strokes.length === 0) {
      return;
    }
    const textSnapshot = stripTagsForSnapshot(block.html);
    if (!textSnapshot) return;
    out.push({
      blockIndex: index,
      textSnapshot,
      strokes: block.strokes.map((s) => ({ ...s, points: [...s.points] })),
    });
  });
  return out;
}

/**
 * Builds a fast lookup map (lineIndex -> strokes) for read-only RichPreview lines.
 */
export function buildLineAnnotationMap(
  lines: readonly string[],
  records?: readonly BlockAnnotationRecord[],
): Map<number, BlockInkStroke[]> {
  const map = new Map<number, BlockInkStroke[]>();
  if (!records || records.length === 0) return map;

  const stripLine = (line: string) =>
    line
      .replace(/^#{1,4}\s+/, '')
      .replace(/^-\s+\[[ xX]\]\s*/, '')
      .replace(/^-\s+/, '')
      .replace(/^>\s+/, '')
      .replace(/<[^>]*>/g, '')
      .replace(/(\*\*|~~|==|`|\*)/g, '')
      .trim();

  const used = new Set<number>();
  for (const rec of records) {
    if (!rec.strokes || rec.strokes.length === 0) continue;
    const snap = rec.textSnapshot.trim();
    if (!snap) continue;

    const directLine = lines[rec.blockIndex];
    if (
      directLine !== undefined &&
      !used.has(rec.blockIndex) &&
      stripLine(directLine) === snap
    ) {
      map.set(rec.blockIndex, rec.strokes);
      used.add(rec.blockIndex);
      continue;
    }

    const fallbackIdx = lines.findIndex(
      (line, idx) => !used.has(idx) && stripLine(line) === snap,
    );
    if (fallbackIdx !== -1) {
      map.set(fallbackIdx, rec.strokes);
      used.add(fallbackIdx);
    }
  }

  return map;
}
