import { above, boxOf, oval, paths, shapeOf, traced } from './shapes';

const SQUARE = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];

describe('shapes', () => {
  it('hides what is under the water, like the server', () => {
    expect(above(SQUARE, 0.5)).toEqual([[0.5, 0.5], [0.5, 1], [-0.5, 1], [-0.5, 0.5]]);
    expect(paths([SQUARE], 2)).toEqual([]);
    expect(paths([SQUARE])).toEqual(['M-0.5 0L0.5 0L0.5 -1L-0.5 -1Z']);
  });

  it('keeps the outline of a hand-drawn part with few points', () => {
    const circle = Array.from({ length: 400 }, (_, i) => [Math.sin((i * Math.PI) / 200), Math.cos((i * Math.PI) / 200)]);
    const kept = traced(circle, 0.01);
    expect(kept.length).toBeGreaterThan(8);
    expect(kept.length).toBeLessThan(60);
    const box = boxOf([kept]);
    for (const [got, want] of [[box.left, -1], [box.right, 1], [box.low, -1], [box.high, 1]]) expect(got).toBeCloseTo(want, 1);
  });

  it('draws an oval in its frame, and something for a shape that is gone', () => {
    const box = boxOf([oval([1, 1], [0, 3])]);
    expect([box.left, box.right, box.low, box.high].map((n) => +n.toFixed(3))).toEqual([0, 1, 1, 3]);
    expect(shapeOf([], 'gone').parts.length).toBe(1);
  });
});
