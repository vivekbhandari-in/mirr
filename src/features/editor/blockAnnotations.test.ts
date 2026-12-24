import { describe, expect, it } from 'vitest';
import type { BlockInkStroke } from '../../services/db';
import {
  attachBlockAnnotations,
  buildLineAnnotationMap,
  extractBlockAnnotations,
  isPointNearStroke,
  strokeToSvgPath,
  type AnchorableBlock,
} from './blockAnnotations';

const sampleStroke: BlockInkStroke = {
  id: 'stk-1',
  tool: 'pen',
  color: '#2f54c4',
  width: 2.6,
  alpha: 0.96,
  points: [
    { x: 0.1, y: 0.5 },
    { x: 0.5, y: 0.5 },
  ],
};

describe('blockAnnotations text-anchored vector helpers', () => {
  it('converts normalized points into smooth SVG path coordinates', () => {
    expect(strokeToSvgPath(sampleStroke.points)).toBe('M 10.00 50.00 L 50.00 50.00');
    expect(strokeToSvgPath([])).toBe('');
  });

  it('detects vector eraser hits accurately in pixel space', () => {
    expect(isPointNearStroke(sampleStroke, 0.3, 0.5, 200, 40, 12)).toBe(true);
    expect(isPointNearStroke(sampleStroke, 0.9, 0.9, 200, 40, 10)).toBe(false);
  });

  it('keeps circle/highlight attached to its text even after blank lines shift its index', () => {
    const records = [
      {
        blockIndex: 0,
        textSnapshot: 'Maya liked the calm colors',
        strokes: [sampleStroke],
      },
    ];

    const shiftedBlocks: AnchorableBlock[] = [
      { type: 'p', html: '' },
      { type: 'p', html: '' },
      { type: 'p', html: 'Maya liked the calm colors' },
    ];

    const attached = attachBlockAnnotations(shiftedBlocks, records);
    expect(attached[0]?.strokes).toBeUndefined();
    expect(attached[2]?.strokes).toHaveLength(1);
    expect(attached[2]?.strokes?.[0]?.id).toBe('stk-1');

    // RichPreview lookup also follows the text!
    const lineMap = buildLineAnnotationMap(
      ['', '', 'Maya liked the calm colors'],
      records,
    );
    expect(lineMap.get(2)?.[0]?.id).toBe('stk-1');
  });

  it('drops annotations automatically when their anchored line is cleared or deleted', () => {
    const blocks = [
      { type: 'p', html: 'First line' },
      { type: 'p', html: '', strokes: [sampleStroke] }, // emptied!
      { type: 'p', html: '<strong>Kept</strong> line', strokes: [sampleStroke] },
    ];

    const extracted = extractBlockAnnotations(blocks);
    expect(extracted).toHaveLength(1);
    expect(extracted[0]?.blockIndex).toBe(2);
    expect(extracted[0]?.textSnapshot).toBe('Kept line');
  });
});
