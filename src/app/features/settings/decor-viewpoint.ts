import { DecorView, Terrain } from '../../api';
import { Limits, round } from './terrain';

/** The server refuses a camera right above its target (0.5 m). */
const MIN_DISTANCE = 1;
const KEYS: readonly (keyof DecorView)[] = ['x', 'y', 'z', 'target_x', 'target_y', 'target_z', 'zoom'];

export type Handle = 'camera' | 'target';

export interface Preset {
  key: string;
  view: DecorView;
}

/** On the water-polo field. */
export const PRESETS: readonly Preset[] = [
  { key: 'all', view: { x: 12.5, y: 33.9, z: 17.5, target_x: 12.5, target_y: 12.2, target_z: 0, zoom: 0.6 } },
  { key: 'above', view: { x: 12.5, y: 12, z: 30, target_x: 12.5, target_y: 10.4, target_z: 0, zoom: 0.6 } },
  { key: 'play', view: { x: 16.2, y: 16.5, z: 2.2, target_x: 10.2, target_y: 8.6, target_z: 0.1, zoom: 0.75 } },
  { key: 'goal', view: { x: 9.5, y: 7.2, z: 3, target_x: 0, target_y: 12.6, target_z: -0.2, zoom: 0.65 } },
  { key: 'box', view: { x: 13.5, y: 10, z: 11, target_x: 2.6, target_y: 10, target_z: 0, zoom: 0.6 } },
  { key: 'surface', view: { x: 8.2, y: 8, z: 0.1, target_x: 0, target_y: 10.8, target_z: -0.1, zoom: 0.6 } },
  { key: 'bench', view: { x: -7.6, y: 26.2, z: 3.9, target_x: 3.4, target_y: 17.6, target_z: 0, zoom: 0.6 } },
  { key: 'table', view: { x: 18.2, y: -6.2, z: 2.7, target_x: 9, target_y: -0.6, target_z: 0.2, zoom: 0.6 } },
];

/** The ready-made views of a terrain: water polo has its own. */
export function presetsOf(terrain: Terrain, limits: Limits): readonly Preset[] {
  const [long, wide] = terrain.size;
  if (terrain.pool && long === 25 && wide === 20) return PRESETS;
  const reach = Math.max(long, wide * 1.25);
  const middle = { target_x: long / 2, target_z: 0, zoom: 0.6 };
  const views: Record<string, DecorView> = {
    all: { ...middle, x: long / 2, y: wide + 0.556 * reach, z: 0.7 * reach, target_y: 0.61 * wide },
    above: { ...middle, x: long / 2, y: wide * 0.6, z: 1.2 * reach, target_y: wide * 0.52 },
    corner: { ...middle, x: -0.2 * reach, y: wide + 0.2 * reach, z: 0.35 * reach, target_y: wide / 2 },
    level: { ...middle, x: long / 2, y: wide + 0.35 * reach, z: 1.7, target_y: wide / 2, target_z: 1 },
  };
  return Object.entries(views).map(([key, v]) => ({ key, view: Object.fromEntries(KEYS.map((k) => [k, clamp(k, v[k], limits)])) as unknown as DecorView }));
}

export function clamp(key: keyof DecorView, value: number, limits: Limits): number {
  const [low, high] = limits[key];
  return round(Math.min(high, Math.max(low, value)));
}

/** The camera or the point it looks at, moved on the plan; unchanged when the two would meet. */
export function moved(view: DecorView, handle: Handle, x: number, y: number, limits: Limits): DecorView {
  const next =
    handle === 'camera'
      ? { ...view, x: clamp('x', x, limits), y: clamp('y', y, limits) }
      : { ...view, target_x: clamp('target_x', x, limits), target_y: clamp('target_y', y, limits) };
  return Math.hypot(next.x - next.target_x, next.y - next.target_y) < MIN_DISTANCE ? view : next;
}

/** The same view at the other goal. */
export function mirrored(view: DecorView, length: number): DecorView {
  return { ...view, x: round(length - view.x), target_x: round(length - view.target_x) };
}

/** What the camera sees on the plan: a triangle, as an SVG `points`. */
export function sight(view: DecorView, reach = 70): string {
  const angle = Math.atan2(view.target_y - view.y, view.target_x - view.x);
  const half = Math.atan(0.5 / view.zoom); // `field.View`: zoom 1 = 53 degrees wide
  const far = reach / Math.cos(half);
  const corner = (a: number): string => `${round(view.x + far * Math.cos(a))},${round(view.y + far * Math.sin(a))}`;
  return `${view.x},${view.y} ${corner(angle - half)} ${corner(angle + half)}`;
}

/** The height slider (0-100) is fine near the water, where 20 cm change everything. */
export function heightAt(position: number, limits: Limits): number {
  const [low, high] = limits.z;
  return clamp('z', low + (high - low) * (position / 100) ** 3, limits);
}

export function heightPosition(z: number, limits: Limits): number {
  const [low, high] = limits.z;
  return Math.cbrt((z - low) / (high - low)) * 100;
}

export function sameView(a: DecorView | null, b: DecorView | null): boolean {
  if (!a || !b) return a === b;
  return KEYS.every((key) => a[key] === b[key]);
}
