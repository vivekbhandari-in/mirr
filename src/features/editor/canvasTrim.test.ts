import { describe, expect, it } from 'vitest';
import {
  createGestureState,
  findInkBounds,
  resolveMultiTouchTap,
} from './canvasTrim';

describe('canvasTrim & multi-touch gesture helpers', () => {
  it('returns null for completely transparent buffers', () => {
    const data = new Uint8ClampedArray(4 * 4 * 4);
    expect(findInkBounds(data, 4, 4)).toBeNull();
  });

  it('finds tight bounding box around visible ink pixels', () => {
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    // Mark (2, 3) and (6, 7) as opaque ink
    const p1 = (3 * w + 2) * 4 + 3;
    const p2 = (7 * w + 6) * 4 + 3;
    data[p1] = 255;
    data[p2] = 200;

    expect(findInkBounds(data, w, h)).toEqual({
      minX: 2,
      minY: 3,
      maxX: 6,
      maxY: 7,
    });
  });

  it('resolves quick 2-finger tap as undo and 3-finger tap as redo', () => {
    const state = createGestureState();
    state.startTime = 1000;
    state.maxPointers = 2;
    expect(resolveMultiTouchTap(state, 1180)).toBe('undo');

    state.startTime = 2000;
    state.maxPointers = 3;
    expect(resolveMultiTouchTap(state, 2210)).toBe('redo');

    // Too slow or moved too far -> ignored
    state.startTime = 3000;
    state.maxPointers = 2;
    expect(resolveMultiTouchTap(state, 3600)).toBeNull();

    state.startTime = 4000;
    state.maxPointers = 2;
    state.movedTooFar = true;
    expect(resolveMultiTouchTap(state, 4120)).toBeNull();
  });
});
