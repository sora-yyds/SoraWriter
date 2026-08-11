import { describe, expect, it } from 'vitest';
import { defaultWindowBounds, resolveWindowPlacement } from './window-state.js';

describe('window placement', () => {
  it('centers a first-start window at 70% of the primary work area', () => {
    expect(defaultWindowBounds({ x: 0, y: 0, width: 2560, height: 1392 })).toEqual({
      x: 384,
      y: 209,
      width: 1792,
      height: 974,
    });
  });

  it('restores a saved window on the display where it remains visible', () => {
    expect(resolveWindowPlacement(
      [
        { x: 0, y: 0, width: 1920, height: 1040 },
        { x: 1920, y: 0, width: 1600, height: 900 },
      ],
      { x: 2100, y: 80, width: 1100, height: 720, maximized: true },
    )).toEqual({
      bounds: { x: 2100, y: 80, width: 1100, height: 720 },
      maximized: true,
    });
  });

  it('falls back to a centered primary window when a saved monitor is gone', () => {
    expect(resolveWindowPlacement(
      [{ x: 0, y: 0, width: 1920, height: 1040 }],
      { x: 3000, y: 100, width: 1100, height: 720, maximized: true },
    )).toEqual({
      bounds: { x: 288, y: 156, width: 1344, height: 728 },
      maximized: false,
    });
  });
});
