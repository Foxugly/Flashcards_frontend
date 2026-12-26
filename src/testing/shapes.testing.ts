import type { MarkerShape } from '../app/api';

const BLOCK = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];

export const SHAPES: MarkerShape[] = [
  // Its body goes under the water.
  { key: 'water', name: "Dans l'eau", deck: false, size: 0.38, parts: [[[-0.5, -4], [0.5, -4], [0.5, 0], [-0.5, 0]], BLOCK] },
  { key: 'standing', name: 'Debout', deck: true, size: 1.8, parts: [BLOCK] },
  { key: 'object', name: 'Objet', deck: false, size: 0.22, parts: [BLOCK] },
];
