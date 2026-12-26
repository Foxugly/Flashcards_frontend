import { DecorView, KindEnum, ModelPart, Terrain, TerrainCorner, TerrainLine, TerrainModel, TerrainObject, TerrainSegment } from '../../api';

/** What the plan and the forms of a terrain need; the server checks what is saved (`terrain.py`). */
export type Point = readonly [number, number];
export type Limits = Record<keyof DecorView, readonly [number, number]>;
/** A straight or curved stretch: of a line, or between two corners. */
export type Side = Pick<TerrainSegment, 'start' | 'end' | 'bend'>;

export const KINDS = Object.values(KindEnum);
/** The names of the measures of a part, in the order of its `size` (`objects.PARTS`). */
export const SIZES: Record<KindEnum, readonly string[]> = {
  box: ['width', 'depth', 'height'],
  cylinder: ['bottom', 'top', 'height'],
  cone: ['diameter', 'height'],
  ball: ['diameter'],
  bar: ['thickness'],
  ring: ['diameter', 'thickness', 'tilt'],
  panel: ['opacity'],
  net: ['columns', 'rows'],
};
const UPRIGHT = [[-0.5, 0, 0], [0.5, 0, 0], [0.5, 0, 1], [-0.5, 0, 1]];
const USUAL: Record<KindEnum, Pick<ModelPart, 'points' | 'size'>> = {
  box: { points: [[0, 0, 0]], size: [1, 1, 1] },
  cylinder: { points: [[0, 0, 0]], size: [0.5, 0.5, 1] },
  cone: { points: [[0, 0, 0]], size: [0.3, 0.35] },
  ball: { points: [[0, 0, 0.5]], size: [0.3] },
  bar: { points: [[0, 0, 0], [0, 0, 2]], size: [0.1] },
  ring: { points: [[0, 0, 1]], size: [0.5, 0.04, 0] },
  panel: { points: UPRIGHT, size: [0.4] },
  net: { points: UPRIGHT, size: [10, 5] },
};

export function newPart(kind: KindEnum): ModelPart {
  return { kind, ...USUAL[kind], angle: 0, color: null, top: null, ghost: false };
}

export function newModel(name: string, taken: readonly TerrainModel[]): TerrainModel {
  let n = taken.length + 1;
  while (taken.some((m) => m.key === `m${n}`)) n++;
  return { key: `m${n}`, name, layered: false, parts: [newPart(KindEnum.Box)] };
}

export function modelOf(land: Terrain, o: TerrainObject): TerrainModel {
  return land.models.find((m) => m.key === o.model) ?? { key: o.model, name: '', layered: false, parts: [] };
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
  return pool && inside(pool.corners, x, y) ? 0 : ground.z;
}

// --- straight or curved (`curves.py`) ---

const middle = ({ start, end }: Side): Point => [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2];
/** To the left of who walks from start to end, on the plan; one metre long. */
function aside({ start, end }: Side): Point {
  const long = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1;
  return [(end[1] - start[1]) / long, -(end[0] - start[0]) / long];
}

/** The middle of a side: what is dragged to bend it. */
export function belly(s: Side): Point {
  const [[x, y], [lx, ly]] = [middle(s), aside(s)];
  return [round(x + lx * s.bend), round(y + ly * s.bend)];
}

/** How a side bends once its middle is at `to`; nearly straight is straight. */
export function bendTo(s: Side, to: Point): number {
  const [[x, y], [lx, ly]] = [middle(s), aside(s)];
  const bend = round((to[0] - x) * lx + (to[1] - y) * ly);
  return Math.abs(bend) < 0.15 ? 0 : bend;
}

function radius({ start, end, bend }: Side): number {
  const chord = Math.hypot(end[0] - start[0], end[1] - start[1]);
  return (chord * chord) / 8 / Math.abs(bend) + Math.abs(bend) / 2;
}

function step(s: Side): string {
  const to = `${s.end[0]} ${s.end[1]}`;
  if (!s.bend) return `L${to}`;
  const r = round(radius(s));
  return `A${r} ${r} 0 ${Math.abs(s.bend) > r ? 1 : 0} ${s.bend > 0 ? 1 : 0} ${to}`;
}

export function sidePath(s: Side): string {
  return `M${s.start[0]} ${s.start[1]}${step(s)}`;
}

export function sidesOf(corners: readonly TerrainCorner[]): Side[] {
  return corners.map(({ at, bend }, i) => ({ start: at, end: corners[(i + 1) % corners.length].at, bend }));
}

export function cornersPath(corners: readonly TerrainCorner[]): string {
  return `M${corners[0].at[0]} ${corners[0].at[1]}${sidesOf(corners).map(step).join('')}Z`;
}

function inside(corners: readonly TerrainCorner[], x: number, y: number): boolean {
  const points = sidesOf(corners).flatMap((s) => {
    if (!s.bend) return [s.start];
    const [m, [lx, ly]] = [middle(s), aside(s)];
    const [half, r] = [2 * Math.atan2(2 * s.bend, Math.hypot(s.end[0] - s.start[0], s.end[1] - s.start[1])), radius(s) * Math.sign(s.bend)];
    return Array.from({ length: 24 }, (_, i) => {
      const a = half * (i / 12 - 1);
      const [along, out] = [r * Math.sin(a), r * Math.cos(a) + s.bend - r];
      return [m[0] - ly * along + lx * out, m[1] + lx * along + ly * out];
    });
  });
  let within = false;
  points.forEach(([bx, by], i) => {
    const [ax, ay] = points.at(i - 1)!;
    // The edge counts as inside.
    const [lowX, highX, lowY, highY] = [Math.min(ax, bx), Math.max(ax, bx), Math.min(ay, by), Math.max(ay, by)];
    if (Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) < 1e-9 && x >= lowX && x <= highX && y >= lowY && y <= highY) within = true;
  });
  if (within) return true;
  points.forEach(([bx, by], i) => {
    const [ax, ay] = points.at(i - 1)!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) within = !within;
  });
  return within;
}

// --- the objects on the plan ---

/** From the axes of an object (along, ahead) to the plan. */
function placer(o: TerrainObject): (along: number, ahead: number) => Point {
  const turn = (o.angle * Math.PI) / 180;
  const [fx, fy] = [Math.cos(turn) * o.scale, Math.sin(turn) * o.scale];
  return (along, ahead) => [round(o.x - along * fy + ahead * fx), round(o.y + along * fx + ahead * fy)];
}

/** What a part covers, seen from above, in the axes of its object. */
function footprint({ kind, points, size, angle }: ModelPart): Point[] {
  const [a, b] = points[0];
  if (kind === 'panel' || kind === 'net') return points.map((p) => [p[0], p[1]]);
  if (kind === 'bar') {
    const [c, d] = points[1];
    const [long, half] = [Math.hypot(c - a, d - b), Math.max(size[0], 0.05) / 2];
    const [ux, uy] = long ? [((c - a) / long) * half, ((d - b) / long) * half] : [half, 0];
    return [[a - ux + uy, b - uy - ux], [a - ux - uy, b - uy + ux], [c + ux - uy, d + uy + ux], [c + ux + uy, d + uy - ux]];
  }
  if (kind === 'box') {
    const turn = (angle * Math.PI) / 180;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [a + (i * size[0] * c) / 2 - (j * size[1] * s) / 2, b + (i * size[0] * s) / 2 + (j * size[1] * c) / 2]);
  }
  const r = Math.max(size[0], kind === 'cylinder' ? size[1] : 0) / 2;
  const flat = kind === 'ring' ? Math.cos((size[2] * Math.PI) / 180) : 1;
  return Array.from({ length: 16 }, (_, i) => [a + r * Math.cos((i * Math.PI) / 8), b + r * flat * Math.sin((i * Math.PI) / 8)]);
}

const solid = (m: TerrainModel): ModelPart[] => m.parts.filter((p) => !p.ghost);
const joined = (points: readonly Point[]): string => points.map((p) => p.join(',')).join(' ');

/** What of an object is painted on the plan. */
export function drawnParts(m: TerrainModel, o: TerrainObject): { points: string; fill: string; opacity: number }[] {
  const place = placer(o);
  const opacity = (p: ModelPart): number => (p.kind === 'ring' ? 0 : p.kind === 'net' ? 0.3 : p.kind === 'panel' ? p.size[0] : 1);
  return solid(m).map((p) => ({ points: joined(footprint(p).map(([a, b]) => place(a, b))), fill: p.color ?? o.color, opacity: opacity(p) }));
}

/** The rectangle around a model, in its own axes. */
function around(m: TerrainModel): { left: number; right: number; back: number; front: number } {
  const all = (solid(m).length ? solid(m) : m.parts).flatMap(footprint);
  const xs = [...all.map((p) => p[0]), ...(all.length ? [] : [0])];
  const ys = [...all.map((p) => p[1]), ...(all.length ? [] : [0])];
  return { left: Math.min(...xs), right: Math.max(...xs), back: Math.min(...ys), front: Math.max(...ys) };
}

/** What an object covers, as an SVG `points`: thin things stay easy to grab. */
export function outline(m: TerrainModel, o: TerrainObject): string {
  const { left, right, back, front } = around(m);
  const least = (low: number, high: number): Point => {
    const more = Math.max(0, 0.3 / o.scale - (high - low)) / 2;
    return [low - more, high + more];
  };
  const [[a, b], [c, d]] = [least(left, right), least(back, front)];
  const place = placer(o);
  return joined([place(a, d), place(b, d), place(b, c), place(a, c)]);
}

/** A small arrow: where an object made of several parts looks. */
export function gaze(m: TerrainModel, o: TerrainObject, unit: number): string {
  if (solid(m).length < 2) return '';
  const turn = (o.angle * Math.PI) / 180;
  const at = (a: number, r: number): string => `${round(o.x + r * Math.cos(turn + a))},${round(o.y + r * Math.sin(turn + a))}`;
  const r = Math.max(0, around(m).front) * o.scale + 1.4 * unit;
  return `${at(0, r)} ${at(0.45, r - 0.9 * unit)} ${at(-0.45, r - 0.9 * unit)}`;
}

/** A camera near an object, and somebody of 1.80 m beside it. */
export function closeUp(land: Terrain, o: TerrainObject): { view: DecorView; figure: Point } {
  const m = modelOf(land, o);
  const { left, right, back, front } = around(m);
  const limits = limitsOf(land);
  const within = (n: number, [low, high]: readonly [number, number]): number => round(Math.min(high, Math.max(low, n)));
  const tops = m.parts.flatMap((p) => p.points.map((q) => q[2] + (['box', 'cylinder', 'cone'].includes(p.kind) ? p.size.at(-1)! : 0)));
  const base = groundAt(land, o.x, o.y);
  const high = Math.max(1.8, o.z + Math.max(0, ...tops) * o.scale);
  const wide = Math.max(right - left, front - back) * o.scale + 2;
  const far = Math.max(4, 2.4 * high, 1.25 * wide);
  const z = within(base + Math.max(1.7, high * 0.75), limits.z);
  // From the front if the hall leaves room, else from where there is some.
  const spots = [35, -35, 145, -145].map((turn) => {
    const a = ((o.angle + turn) * Math.PI) / 180;
    return [within(o.x + far * Math.cos(a), limits.x), within(o.y + far * Math.sin(a), limits.y)] as const;
  });
  const room = ([x, y]: Point): number => Math.hypot(x - o.x, y - o.y);
  const [x, y] = spots.reduce((best, s) => (room(s) > room(best) + 0.5 ? s : best));
  const beside = placer(o)(right + 0.7 / o.scale, 0);
  return {
    view: { x, y, z, target_x: within(o.x, limits.x), target_y: within(o.y, limits.y), target_z: within(base + high / 2, limits.target_z), zoom: 1 },
    figure: [within(beside[0], limits.x), within(beside[1], limits.y)],
  };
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

/** Four straight sides along the plan, one way then the other. */
function isRectangle(corners: readonly TerrainCorner[]): boolean {
  const flat = sidesOf(corners).map((s) => (s.bend || (s.start[0] !== s.end[0] && s.start[1] !== s.end[1]) ? null : s.start[1] === s.end[1]));
  return corners.length === 4 && flat.every((f, i) => f !== null && f !== flat.at(i - 1));
}

/** A corner is dragged: a rectangle stays one, and never turns inside out. */
export function movedCorner(corners: readonly TerrainCorner[], index: number, to: Point, least = 0.5): TerrainCorner[] {
  if (!isRectangle(corners)) return corners.map((c, i) => (i === index ? { ...c, at: [...to] } : c));
  const [old, other] = [corners[index].at, corners[(index + 2) % 4].at];
  const at = [0, 1].map((k) => (old[k] > other[k] ? Math.max(to[k], other[k] + least) : Math.min(to[k], other[k] - least)));
  return corners.map((c) => ({ ...c, at: c.at.map((n, k) => (n === old[k] ? at[k] : n)) }));
}

export function rectangle(x0: number, y0: number, x1: number, y1: number): TerrainCorner[] {
  return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((at) => ({ at, bend: 0 }));
}

export function shifted(corners: readonly TerrainCorner[], dx: number, dy: number): TerrainCorner[] {
  return corners.map((c) => ({ ...c, at: [round(c.at[0] + dx), round(c.at[1] + dy)] }));
}
