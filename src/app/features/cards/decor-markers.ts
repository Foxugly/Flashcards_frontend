import { DecorView, Marker, MarkerElement, MarkerLevel, MarkerShape, Terrain } from '../../api';
import { levelOf, shapeOf } from './shapes';

/** The server's numbers (`apps/illustrations/markers.py`, `field.py`). */
export const TEXT_MAX = 300;
const NEAR = 0.4;
export const HEIGHT = [-1.8, 3] as const;
/** Metres from the foot (or the water) to the top. */
export const SIZE = [0.05, 20] as const;
export const NAME_MAX = 60;
export const ELEMENTS_MAX = 40;
/** A figure without a colour of its own, like those Gemini receives. */
export const PINK = '#ff2fd0';
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Below this height above its plane, up and down in the picture say too little about the distance. */
const FLAT = 1;

type Vec = readonly [number, number, number];

/** In the picture: `x`, `y` from 0 to 1, one metre as a part of its width, metres from the camera. */
export interface Spot {
  x: number;
  y: number;
  metre: number;
  depth: number;
}

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => {
  const n = Math.sqrt(dot(a, a));
  return [a[0] / n, a[1] / n, a[2] / n];
};
const clamp = (n: number, [low, high]: readonly [number, number]): number => Math.min(high, Math.max(low, n));
const round = (n: number): number => Math.round(n * 100) / 100;

function axes(view: DecorView): { forward: Vec; right: Vec; up: Vec } {
  const forward = unit([view.target_x - view.x, view.target_y - view.y, view.target_z - view.z]);
  const right = unit(cross([0, 0, 1], forward));
  const up = cross(right, forward);
  return { forward, right, up: up[2] >= 0 ? up : [-up[0], -up[1], -up[2]] };
}

type Shapes = readonly MarkerShape[];
/** Where the markers are: the terrain of the picture, the outlines they take and the levels where these stand. */
export interface Land {
  terrain: Terrain;
  shapes: Shapes;
  levels: readonly MarkerLevel[];
}

function plane(m: Marker, land: Land): number {
  return m.z + (levelOf(land.levels, shapeOf(land.shapes, m.kind)).z ?? land.terrain.ground.z);
}

/** Where a marker's foot is in the picture; `aspect` = its width / its height. */
export function project(view: DecorView, aspect: number, m: Marker, land: Land): Spot {
  const { forward, right, up } = axes(view);
  const v: Vec = [m.x - view.x, m.y - view.y, plane(m, land) - view.z];
  const depth = dot(v, forward);
  const metre = view.zoom / Math.max(depth, 1e-3);
  return { x: 0.5 + metre * dot(v, right), y: 0.5 - metre * dot(v, up) * aspect, metre, depth };
}

/** The marker moved by a part of the picture's width and height; unchanged towards the sky. */
export function dragged(view: DecorView, aspect: number, m: Marker, dx: number, dy: number, land: Land): Marker {
  const { forward, right, up } = axes(view);
  const from = project(view, aspect, m, land);
  const drop = plane(m, land) - view.z;
  const across = (from.x + dx - 0.5) / view.zoom;
  let depth: number;
  if (Math.abs(drop) < FLAT) {
    // The camera is nearly on the water: down brings nearer, up sends farther.
    depth = clamp(Math.max(from.depth, 1) * Math.exp(-4 * dy), [1, 40]);
  } else {
    const climb = (0.5 - (from.y + dy)) / aspect / view.zoom;
    depth = drop / (forward[2] + up[2] * climb);
    if (!(depth > NEAR && depth < farthest(land.terrain))) return m;
  }
  // `right` is level: only `forward` and `up` bring it to the height of its plane.
  const climbed = (drop - forward[2] * depth) / up[2];
  const { low, high } = land.terrain.hall;
  const at = (i: 0 | 1): number => [view.x, view.y][i] + forward[i] * depth + right[i] * across * depth + up[i] * climbed;
  return { ...m, x: round(clamp(at(0), [low[0], high[0]])), y: round(clamp(at(1), [low[1], high[1]])) };
}

/** A new marker near the middle of the picture, with the first free letter; null after Z. */
export function added(view: DecorView, aspect: number, markers: readonly Marker[], element: Omit<MarkerElement, 'name'>, land: Land): Marker | null {
  const ref = [...LETTERS].find((l) => !markers.some((m) => m.ref === l));
  if (!ref) return null;
  // Each next one a little aside: they do not hide each other.
  const n = markers.length;
  const x = 0.5 + (((n * 3) % 7) - 3) * 0.08;
  const y = 0.6 + ((n % 3) - 1) * 0.08;
  const start: Marker = { ref, kind: element.kind, x: view.target_x, y: view.target_y, z: 0, size: element.size, text: element.text, ...(element.color ? { color: element.color } : {}) };
  const from = project(view, aspect, start, land);
  const flat = Math.abs(plane(start, land) - view.z) < FLAT;
  return dragged(view, aspect, start, x - from.x, flat ? 0 : y - from.y, land);
}

export function sizeOf(m: Marker, shapes: Shapes): number {
  return m.size ?? shapeOf(shapes, m.kind).size;
}

/** On the screen only. A marker placed before there were colours takes that of the element its text comes from. */
export function colorOf(m: Marker, elements: readonly MarkerElement[]): string {
  if (m.color) return m.color;
  const from = elements.filter((e) => e.color && e.text && e.kind === m.kind && m.text.startsWith(e.text));
  return from.sort((a, b) => b.text.length - a.text.length)[0]?.color ?? PINK;
}

/** The same once saved: the server writes the keys in its own order. */
export function sameMarkers(a: readonly Marker[], b: readonly Marker[]): boolean {
  const written = (all: readonly Marker[]): string => JSON.stringify(all.map((m) => [m.ref, m.kind, m.x, m.y, m.z, m.size ?? null, m.text, m.color?.toLowerCase() ?? null, m.bounce ?? null]));
  return a === b || written(a) === written(b);
}

/** Where something bounced and where it is now: the curve between the two, and the
 * strokes of the impact (same drawing as the server's `resize.py`), or null when too near. */
export function bounceArc(view: DecorView, aspect: number, m: Marker, size: number, land: Land, width: number): { curve: string; strokes: string } | null {
  if (!m.bounce) return null;
  const [x, y, z] = m.bounce;
  const middle = (at: Marker) => {
    const s = project(view, aspect, at, land);
    const radius = (s.metre * width * size) / 2;
    return { x: s.x * width, y: (s.y * width) / aspect - radius, radius };
  };
  const [a, b] = [middle({ ...m, x, y, z }), middle(m)];
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (!(length >= 1.5 * b.radius)) return null;
  const top = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - Math.max(0.7 * Math.abs(b.x - a.x), 0.25 * length) };
  const n = (v: number) => v.toFixed(1);
  const towards = Math.atan2(top.y - a.y, top.x - a.x);
  const ray = (turn: number) =>
    [0.9, 1.9].map((r) => `${n(a.x + r * b.radius * Math.cos(towards + turn))} ${n(a.y + r * b.radius * Math.sin(towards + turn))}`).join('L');
  return {
    curve: `M${n(a.x)} ${n(a.y)}Q${n(top.x)} ${n(top.y)} ${n(b.x)} ${n(b.y)}`,
    strokes: [1.2, 2, -1.2, -2, Math.PI].map((turn) => `M${ray(turn)}`).join(''),
  };
}

export function inRange(size: number | null): number | null {
  return size !== null && size >= SIZE[0] && size <= SIZE[1] ? size : null;
}

export function outside(view: DecorView, aspect: number, m: Marker, land: Land): boolean {
  const s = project(view, aspect, m, land);
  return !(s.depth > NEAR && s.x >= 0 && s.x < 1 && s.y >= 0 && s.y < 1);
}

/** The part of the hall's floor (at the height of the water) the picture shows, as corners on the plan. */
export function framed(view: DecorView, aspect: number, { hall: { low, high } }: Terrain): [number, number][] {
  const { forward, right, up } = axes(view);
  // Each edge of the picture is a plane through the camera: what is kept is on its side.
  const edge = (axis: Vec, side: number, half: number): Vec => [0, 1, 2].map((i) => forward[i] * half + side * axis[i] * view.zoom) as unknown as Vec;
  const sides = [edge(right, 1, 0.5), edge(right, -1, 0.5), edge(up, 1, 0.5 / aspect), edge(up, -1, 0.5 / aspect)];
  let shown: [number, number][] = [[low[0], low[1]], [high[0], low[1]], [high[0], high[1]], [low[0], high[1]]];
  for (const [side, least] of [...sides.map((s) => [s, 0] as const), [forward, NEAR] as const]) {
    const inner = ([x, y]: [number, number]): number => dot(side, [x - view.x, y - view.y, -view.z]) - least;
    shown = shown.flatMap((a, i) => {
      const b = shown[(i + 1) % shown.length];
      const [from, to] = [inner(a), inner(b)];
      const kept: [number, number][] = from >= 0 ? [a] : [];
      if (from >= 0 !== to >= 0) {
        const t = from / (from - to);
        kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
      return kept;
    });
  }
  return shown;
}

/** Quarter turns (degrees) that put the camera at the bottom of the plan, looking up. */
export function turnOf(view: DecorView): number {
  const looks = (Math.atan2(view.target_y - view.y, view.target_x - view.x) * 180) / Math.PI;
  return ((Math.round((-90 - looks) / 90) * 90) % 360) + 0;
}

/** What the server would refuse to draw. */
export function incomplete(view: DecorView, aspect: number, markers: readonly Marker[], land: Land): boolean {
  return markers.some((m) => !m.text.trim() || outside(view, aspect, m, land));
}

/** Beyond, up in the picture no longer says how far. */
function farthest({ hall: { low, high } }: Terrain): number {
  return Math.max(90, 2 * Math.hypot(high[0] - low[0], high[1] - low[1]));
}

/** Seen straight from above: a flat picture, where a height above the ground does not show. */
export function isFlat(view: DecorView): boolean {
  return view.z - view.target_z > 100 * Math.hypot(view.target_x - view.x, view.target_y - view.y);
}

/** Half under water: the whole body of a swimmer shows. */
export function isSplit(view: DecorView, terrain: Terrain): boolean {
  return view.z < 0.5 && terrain.pool !== null;
}
