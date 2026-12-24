import { memo } from 'react';
import type { BlockInkStroke } from '../../services/db';
import { strokeToSvgPath } from './blockAnnotations';

interface BlockStrokeLayerProps {
  strokes: readonly BlockInkStroke[];
  className?: string;
}

/**
 * Renders text-anchored vector circles & translucent highlights directly inside
 * the target text block's box so annotations NEVER drift when spacing changes
 * and vanish cleanly the instant that line is deleted or emptied.
 */
export const BlockStrokeLayer = memo(function BlockStrokeLayer({
  strokes,
  className = '',
}: BlockStrokeLayerProps) {
  if (strokes.length === 0) return null;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`annotation-canvas pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible ${className}`}
    >
      {strokes.map((stroke) => {
        const d = strokeToSvgPath(stroke.points);
        if (!d) return null;
        return (
          <path
            key={stroke.id}
            d={d}
            fill="none"
            stroke={stroke.color}
            strokeWidth={stroke.width}
            strokeOpacity={stroke.alpha}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
    </svg>
  );
});
