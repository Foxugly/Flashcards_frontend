import type { MarkerLevel, MarkerShape } from '../app/api';

export const LEVELS: MarkerLevel[] = [
  { key: 'water', name: "Dans l'eau", z: 0, hides: true },
  { key: 'deck', name: 'Sur le bord', z: null, hides: true },
];

const BLOCK = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];

export const SHAPES: MarkerShape[] = [
  // Its body goes under the water.
  { key: 'water', name: "Dans l'eau", level: 'water', size: 0.38, parts: [[[-0.5, -4], [0.5, -4], [0.5, 0], [-0.5, 0]], BLOCK] },
  { key: 'standing', name: 'Debout', level: 'deck', size: 1.8, parts: [BLOCK] },
  { key: 'object', name: 'Objet', level: 'water', size: 0.22, parts: [BLOCK] },
];
