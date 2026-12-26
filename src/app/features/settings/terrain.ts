import { DecorView, Terrain, TerrainLine, TerrainObject } from '../../api';

/** What the plan and the forms of a terrain need; the server checks what is saved (`terrain.py`). */
export type Kind = TerrainObject['kind'];
export type LineColor = TerrainLine['segments'][number]['color'];
export type Point = readonly [number, number];
export type Limits = Record<keyof DecorView, readonly [number, number]>;

export const PALETTE: Record<LineColor, string> = {
  white: '#ffffff',
  red: '#d62828',
  yellow: '#f4c20d',
  green: '#2a9d3a',
  blue: '#1f5fc4',
  orange: '#ee7a1b',
  black: '#1c1c1c',
};
export const COLORS = Object.keys(PALETTE) as LineColor[];

/** The usual measures of an object, and those that count for it. */
export const OBJECTS: Record<Kind, { usual: Partial<TerrainObject>; asks: readonly ('angle' | 'width' | 'depth' | 'height' | 'seats' | 'color')[] }> = {
  goal: { usual: { width: 3, depth: 1, height: 2 }, asks: ['angle', 'width', 'depth', 'height', 'color'] },
  bench: { usual: { width: 4, depth: 0.44, height: 0.45, seats: 5, color: '#b98a58' }, asks: ['angle', 'width', 'depth', 'height', 'seats', 'color'] },
  table: { usual: { width: 3, depth: 0.8, height: 0.75, seats: 2, color: '#2d5fa6' }, asks: ['angle', 'width', 'depth', 'height', 'seats', 'color'] },
  cone: { usual: { width: 0.3, depth: 0.3, height: 0.35, color: '#ee7a1b' }, asks: ['width', 'height', 'color'] },
  box: { usual: { width: 1, depth: 1, height: 1, color: '#8a8f94' }, asks: ['angle', 'width', 'depth', 'height', 'color'] },
  post: { usual: { width: 0.1, height: 2.5 }, asks: ['width', 'height', 'color'] },
  net: { usual: { width: 10, height: 2.4, depth: 0.1 }, asks: ['angle', 'width', 'height', 'color'] },
};
export const KINDS = Object.keys(OBJECTS) as Kind[];

export function newObject(kind: Kind, name: string, [x, y]: Point): TerrainObject {
  return { kind, name, x, y, angle: 0, width: 1, depth: 1, height: 1, seats: 0, color: '#ffffff', ...OBJECTS[kind].usual };
}

/** The numbers a camera may take (`terrain.view_limits`). */
export function limitsOf({ hall, pool }: Terrain): Limits {
  const x = [hall.low[0], hall.high[0]] as const;
  const y = [hall.low[1], hall.high[1]] as const;
  return { x, y, z: [0.1, 60], target_x: x, target_y: y, target_z: [pool ? -pool.depth : 0, 3], zoom: [0.3, 3] };
}

export function viewBox({ hall }: Terrain): string {
  return `${hall.low[0] - 1} ${hall.low[1] - 1} ${hall.high[0] - hall.low[0] + 2} ${hall.high[1] - hall.low[1] + 2}`;
}

/** How big a text or a handle is on the plan: the same on screen whatever the hall. */
export function unitOf({ hall }: Terrain): number {
  return (hall.high[0] - hall.low[0] + 2) / 55;
}

/** The water, or the ground when there is none. */
export function groundAt({ pool, ground }: Terrain, x: number, y: number): number {
  if (!pool) return 0;
  const wet = x >= pool.low[0] && x <= pool.high[0] && y >= pool.low[1] && y <= pool.high[1];
  return wet ? 0 : ground.z;
}

/** What an object covers on the plan, as an SVG `points`. */
export function outline(o: TerrainObject): string {
  const turn = (o.angle * Math.PI) / 180;
  const [fx, fy] = [Math.cos(turn), Math.sin(turn)];
  // Thin things stay visible.
  const half = Math.max(o.width, 0.3) / 2;
  const deep = Math.max(o.kind === 'net' ? 0.15 : o.kind === 'post' || o.kind === 'cone' ? o.width : o.depth, o.kind === 'net' ? 0.15 : 0.3);
  // A goal is where its posts stand: its net hangs behind.
  const [front, back] = o.kind === 'goal' ? [0, -deep] : [deep / 2, -deep / 2];
  const corner = (along: number, ahead: number): string => `${round(o.x - along * fy + ahead * fx)},${round(o.y + along * fx + ahead * fy)}`;
  return [corner(-half, front), corner(half, front), corner(half, back), corner(-half, back)].join(' ');
}

/** A small arrow: where an object looks. */
export function gaze(o: TerrainObject, unit: number): string {
  if (!OBJECTS[o.kind].asks.includes('angle') || o.kind === 'net' || o.kind === 'box') return '';
  const turn = (o.angle * Math.PI) / 180;
  const at = (a: number, r: number): string => `${round(o.x + r * Math.cos(turn + a))},${round(o.y + r * Math.sin(turn + a))}`;
  const r = (o.kind === 'goal' ? 0 : o.depth / 2) + 1.4 * unit;
  return `${at(0, r)} ${at(0.45, r - 0.9 * unit)} ${at(-0.45, r - 0.9 * unit)}`;
}

export function round(n: number): number {
  return Math.round(n * 100) / 100;
}

export function movedLine(line: TerrainLine, dx: number, dy: number): TerrainLine {
  const go = ([x, y]: number[]): number[] => [round(x + dx), round(y + dy)];
  return { ...line, segments: line.segments.map((s) => ({ ...s, start: go(s.start), end: go(s.end) })) };
}

/** The ends of the parts of a line, each place once. */
export function pointsOf(line: TerrainLine): Point[] {
  const out: Point[] = [];
  for (const [x, y] of line.segments.flatMap((s) => [s.start, s.end])) {
    if (!out.some((p) => p[0] === x && p[1] === y)) out.push([x, y]);
  }
  return out;
}

/** Every end that is at `from` goes to `to`: the parts of a line stay joined. */
export function movedPoint(line: TerrainLine, from: Point, to: Point): TerrainLine {
  const go = (p: number[]): number[] => (p[0] === from[0] && p[1] === from[1] ? [...to] : p);
  return { ...line, segments: line.segments.map((s) => ({ ...s, start: go(s.start), end: go(s.end) })) };
}

/** A rectangle whose corner is dragged: it never turns inside out. */
export function movedCorner<T extends { low: number[]; high: number[] }>(box: T, corner: 'low' | 'high', to: Point, least = 0.5): T {
  const other = corner === 'low' ? box.high : box.low;
  const keep = (n: number, o: number): number => (corner === 'low' ? Math.min(n, o - least) : Math.max(n, o + least));
  return { ...box, [corner]: [keep(to[0], other[0]), keep(to[1], other[1])] };
}
