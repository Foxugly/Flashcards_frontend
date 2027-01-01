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
  const written = (all: readonly Marker[]): string => JSON.stringify(all.map((m) => [m.ref, m.kind, m.x, m.y, m.z, m.size ?? null, m.text, m.color?.toLowerCase() ?? null, m.bounce ?? null, m.comes_from ?? null]));
  return a === b || written(a) === written(b);
}

export interface Trail {
  /** An arrow from whoever sent it, one to where it goes. */
  arrows: string[];
  /** Where it hit something: the burst, and where its foot is. */
  burst: string | null;
  at: { x: number; y: number; metre: number };
}

/** The way of something sent or that bounced, as the server draws it in the finished
 * image (`resize.py`); null when it has none. */
export function trail(view: DecorView, aspect: number, m: Marker, sender: Marker | null, sizes: (m: Marker) => number, land: Land, width: number): Trail | null {
  if (!m.bounce && !sender) return null;
  const foot = (at: Marker) => {
    const s = project(view, aspect, at, land);
    return { x: s.x * width, y: (s.y * width) / aspect, metre: s.metre * width };
  };
  const hit = m.bounce ? { ...m, x: m.bounce[0], y: m.bounce[1], z: m.bounce[2] } : m;
  const at = foot(hit);
  const radius = (at.metre * sizes(m)) / 2;
  const middle = { x: at.x, y: at.y - radius };
  const arrows: string[] = [];
  if (sender) {
    const from = foot(sender);
    const start = { x: from.x, y: from.y - 0.75 * from.metre * sizes(sender) };
    arrows.push(arrow(start, middle, 0.25, [from.metre * 0.3, 2.2 * radius], width));
  }
  if (!m.bounce) return { arrows: arrows.filter(Boolean), burst: null, at };
  const end = foot(m);
  arrows.push(arrow(middle, { x: end.x, y: end.y - (end.metre * sizes(m)) / 2 }, 0.15, [2.2 * radius, 0], width));
  const star = Array.from({ length: 20 }, (_, i) => {
    const r = radius * (i % 2 ? 1.3 : i % 4 ? 2.3 : 1.9);
    return { x: middle.x + r * Math.cos((Math.PI * i) / 10), y: middle.y + r * Math.sin((Math.PI * i) / 10) };
  });
  return { arrows: arrows.filter(Boolean), burst: outline(star), at };
}

interface Point {
  x: number;
  y: number;
}

const outline = (points: Point[]): string => `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`;
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** A curved arrow, thin where it starts; `gaps`: left free at both ends. Empty: too short. */
function arrow(a: Point, b: Point, rise: number, gaps: [number, number], width: number): string {
  const length = apart(a, b);
  const wide = Math.min(width / 190, length / 9);
  if (!(length - gaps[0] - gaps[1] >= 4 * wide) || wide < 0.5) return '';
  const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - rise * length };
  const line = Array.from({ length: 101 }, (_, i) => {
    const t = i / 100;
    const mix = (p: number, q: number, r: number) => (1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r;
    return { x: mix(a.x, c.x, b.x), y: mix(a.y, c.y, b.y) };
  }).filter((p) => apart(p, a) >= gaps[0] && apart(p, b) >= gaps[1]);
  const tip = line[line.length - 1];
  const shaft = line.filter((p) => apart(p, tip) >= 2.6 * wide);
  if (shaft.length < 3) return '';
  const beside = (p: Point, q: Point, half: number): [Point, Point] => {
    const turn = Math.atan2(q.y - p.y, q.x - p.x);
    const [nx, ny] = [-Math.sin(turn) * half, Math.cos(turn) * half];
    return [{ x: p.x + nx, y: p.y + ny }, { x: p.x - nx, y: p.y - ny }];
  };
  const sides = shaft.slice(0, -1).map((p, i) => beside(p, shaft[i + 1], wide * (0.15 + (0.35 * i) / (shaft.length - 2))));
  const neck = shaft[shaft.length - 1];
  const [left, right] = beside(neck, tip, 1.25 * wide);
  return outline([...sides.map((s) => s[0]), left, tip, right, ...sides.map((s) => s[1]).reverse()]);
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
