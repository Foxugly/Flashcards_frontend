import { MarkerLevel, MarkerShape } from '../../api';

/** The server's numbers (`apps/illustrations/shapes.py`). */
export const REACH = 10;
export const SHAPES_MAX = 30;
export const PARTS_MAX = 30;

/** In heights of the shape: `[x, y]`, y 0 = its foot (at the height of its level), 1 = its top. */
export type Point = number[];
export type Polygon = Point[];

const DIAMOND: MarkerShape = { key: '', name: '?', level: '', size: 0.3, parts: [[[0, 0], [0.5, 0.5], [0, 1], [-0.5, 0.5]]] };

/** A marker keeps the key of its shape. */
export function shapeOf(shapes: readonly MarkerShape[], key: string): MarkerShape {
  return shapes.find((s) => s.key === key) ?? DIAMOND;
}

/** Where a shape stands; the first level for one that is gone. */
export function levelOf(levels: readonly MarkerLevel[], shape: MarkerShape): MarkerLevel {
  return levels.find((l) => l.key === shape.level) ?? levels[0] ?? { key: '', name: '', z: 0, hides: true };
}

/** The part of a polygon that is not below `floor`: its level hides the rest. */
export function above(part: Polygon, floor: number): Polygon {
  const out: Polygon = [];
  part.forEach(([ax, ay], i) => {
    const [bx, by] = part[(i + 1) % part.length];
    if (ay >= floor) out.push([ax, ay]);
    if (ay >= floor !== by >= floor) out.push([ax + ((bx - ax) * (floor - ay)) / (by - ay), floor]);
  });
  return out;
}

/** One SVG path per visible part, y down, one unit = the height of the shape. */
export function paths(parts: readonly Polygon[], floor = -REACH): string[] {
  return parts
    .map((part) => above(part, floor))
    .filter((part) => part.length > 2)
    .map((part) => `M${part.map(([x, y]) => `${+x.toFixed(4)} ${+(-y).toFixed(4)}`).join('L')}Z`);
}

export interface Box {
  left: number;
  right: number;
  low: number;
  high: number;
}

export function boxOf(parts: readonly Polygon[]): Box {
  const xs = parts.flatMap((part) => part.map((p) => p[0]));
  const ys = parts.flatMap((part) => part.map((p) => p[1]));
  return { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
}

export function oval([ax, ay]: Point, [bx, by]: Point): Polygon {
  return Array.from({ length: 24 }, (_, i) => {
    const turn = (2 * Math.PI * i) / 24;
    return [(ax + bx) / 2 + (Math.abs(bx - ax) / 2) * Math.sin(turn), (ay + by) / 2 + (Math.abs(by - ay) / 2) * Math.cos(turn)];
  });
}

export function rectangle([ax, ay]: Point, [bx, by]: Point): Polygon {
  return [[ax, ay], [bx, ay], [bx, by], [ax, by]];
}

/** A hand-drawn line without the points that change nothing (Douglas–Peucker). */
export function simplified(line: Polygon, tolerance: number): Polygon {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  let far = 0;
  let index = 0;
  line.forEach((p, i) => {
    const off = length ? Math.abs(dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / length : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (off > far) [far, index] = [off, i];
  });
  if (far <= tolerance) return [a, b];
  return [...simplified(line.slice(0, index + 1), tolerance).slice(0, -1), ...simplified(line.slice(index), tolerance)];
}

/** A closed hand-drawn outline: its ends meet, so each half is simplified on its own. */
export function traced(line: Polygon, tolerance: number): Polygon {
  const from = (p: Point) => Math.hypot(p[0] - line[0][0], p[1] - line[0][1]);
  const far = line.reduce((best, p, i) => (from(p) > from(line[best]) ? i : best), 0);
  return [...simplified(line.slice(0, far + 1), tolerance).slice(0, -1), ...simplified(line.slice(far), tolerance)];
}
