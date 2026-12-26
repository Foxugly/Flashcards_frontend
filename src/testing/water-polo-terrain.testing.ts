import type { Terrain } from '../app/api';

/** The server's `presets/water-polo.json`. */
export const WATER_POLO = {
 "locked": true,
 "size": [
  25,
  20
 ],
 "hall": {
  "low": [
   -14,
   -12
  ],
  "high": [
   39,
   34
  ],
  "height": 9
 },
 "ground": {
  "z": 0.3,
  "color": "#d9cfbd"
 },
 "pool": {
  "low": [
   -5,
   -1
  ],
  "high": [
   30,
   21
  ],
  "depth": 1.8
 },
 "zones": [],
 "lines": [
  {
   "name": "Ligne de touche côté table",
   "problem": "La ligne de touche côté table manque en partie ou n'a pas la bonne couleur.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      0,
      0
     ],
     "end": [
      2,
      0
     ],
     "color": "red"
    },
    {
     "start": [
      2,
      0
     ],
     "end": [
      6,
      0
     ],
     "color": "yellow"
    },
    {
     "start": [
      6,
      0
     ],
     "end": [
      19,
      0
     ],
     "color": "green"
    },
    {
     "start": [
      19,
      0
     ],
     "end": [
      23,
      0
     ],
     "color": "yellow"
    },
    {
     "start": [
      23,
      0
     ],
     "end": [
      25,
      0
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Ligne de touche côté bancs",
   "problem": "La ligne de touche côté bancs manque en partie ou n'a pas la bonne couleur.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      0,
      20
     ],
     "end": [
      2,
      20
     ],
     "color": "red"
    },
    {
     "start": [
      2,
      20
     ],
     "end": [
      6,
      20
     ],
     "color": "yellow"
    },
    {
     "start": [
      6,
      20
     ],
     "end": [
      19,
      20
     ],
     "color": "green"
    },
    {
     "start": [
      19,
      20
     ],
     "end": [
      23,
      20
     ],
     "color": "yellow"
    },
    {
     "start": [
      23,
      20
     ],
     "end": [
      25,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Ligne de but gauche",
   "problem": "Une partie de la ligne de but manque ou n'a pas la bonne couleur.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": true,
   "forbidden": false,
   "segments": [
    {
     "start": [
      0,
      0
     ],
     "end": [
      0,
      6.5
     ],
     "color": "white"
    },
    {
     "start": [
      0,
      6.5
     ],
     "end": [
      0,
      8.5
     ],
     "color": "red"
    },
    {
     "start": [
      0,
      11.5
     ],
     "end": [
      0,
      13.5
     ],
     "color": "red"
    },
    {
     "start": [
      0,
      13.5
     ],
     "end": [
      0,
      18
     ],
     "color": "white"
    },
    {
     "start": [
      0,
      18
     ],
     "end": [
      0,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Zone de rentrée gauche",
   "problem": "Une zone de rentrée est incomplète.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      0,
      18
     ],
     "end": [
      -1,
      18
     ],
     "color": "red"
    },
    {
     "start": [
      -1,
      18
     ],
     "end": [
      -1,
      20
     ],
     "color": "red"
    },
    {
     "start": [
      -1,
      20
     ],
     "end": [
      0,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Lignes extérieures gauches",
   "problem": "Hors du champ de jeu, une ligne de flotteurs blancs n'est pas complète jusqu'au bord du bassin.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": false,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      0,
      0
     ],
     "end": [
      -5,
      0
     ],
     "color": "white"
    },
    {
     "start": [
      -1,
      20
     ],
     "end": [
      -5,
      20
     ],
     "color": "white"
    },
    {
     "start": [
      0,
      -1
     ],
     "end": [
      0,
      0
     ],
     "color": "white"
    },
    {
     "start": [
      0,
      20
     ],
     "end": [
      0,
      21
     ],
     "color": "white"
    },
    {
     "start": [
      -1,
      -1
     ],
     "end": [
      -1,
      8.5
     ],
     "color": "white"
    },
    {
     "start": [
      -1,
      11.5
     ],
     "end": [
      -1,
      18
     ],
     "color": "white"
    },
    {
     "start": [
      -1,
      20
     ],
     "end": [
      -1,
      21
     ],
     "color": "white"
    }
   ]
  },
  {
   "name": "Ligne de but droite",
   "problem": "Une partie de la ligne de but manque ou n'a pas la bonne couleur.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": true,
   "forbidden": false,
   "segments": [
    {
     "start": [
      25,
      0
     ],
     "end": [
      25,
      6.5
     ],
     "color": "white"
    },
    {
     "start": [
      25,
      6.5
     ],
     "end": [
      25,
      8.5
     ],
     "color": "red"
    },
    {
     "start": [
      25,
      11.5
     ],
     "end": [
      25,
      13.5
     ],
     "color": "red"
    },
    {
     "start": [
      25,
      13.5
     ],
     "end": [
      25,
      18
     ],
     "color": "white"
    },
    {
     "start": [
      25,
      18
     ],
     "end": [
      25,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Zone de rentrée droite",
   "problem": "Une zone de rentrée est incomplète.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      25,
      18
     ],
     "end": [
      26,
      18
     ],
     "color": "red"
    },
    {
     "start": [
      26,
      18
     ],
     "end": [
      26,
      20
     ],
     "color": "red"
    },
    {
     "start": [
      26,
      20
     ],
     "end": [
      25,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Lignes extérieures droites",
   "problem": "Hors du champ de jeu, une ligne de flotteurs blancs n'est pas complète jusqu'au bord du bassin.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": false,
   "surface": false,
   "forbidden": false,
   "segments": [
    {
     "start": [
      25,
      0
     ],
     "end": [
      30,
      0
     ],
     "color": "white"
    },
    {
     "start": [
      26,
      20
     ],
     "end": [
      30,
      20
     ],
     "color": "white"
    },
    {
     "start": [
      25,
      -1
     ],
     "end": [
      25,
      0
     ],
     "color": "white"
    },
    {
     "start": [
      25,
      20
     ],
     "end": [
      25,
      21
     ],
     "color": "white"
    },
    {
     "start": [
      26,
      -1
     ],
     "end": [
      26,
      8.5
     ],
     "color": "white"
    },
    {
     "start": [
      26,
      11.5
     ],
     "end": [
      26,
      18
     ],
     "color": "white"
    },
    {
     "start": [
      26,
      20
     ],
     "end": [
      26,
      21
     ],
     "color": "white"
    }
   ]
  },
  {
   "name": "Zone de rentrée côté table gauche",
   "problem": "Une zone de rentrée est dessinée du côté de la table.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      0,
      2
     ],
     "end": [
      -1,
      2
     ],
     "color": "red"
    },
    {
     "start": [
      -1,
      2
     ],
     "end": [
      -1,
      0
     ],
     "color": "red"
    },
    {
     "start": [
      -1,
      0
     ],
     "end": [
      0,
      0
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Zone de rentrée côté table droite",
   "problem": "Une zone de rentrée est dessinée du côté de la table.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      25,
      2
     ],
     "end": [
      26,
      2
     ],
     "color": "red"
    },
    {
     "start": [
      26,
      2
     ],
     "end": [
      26,
      0
     ],
     "color": "red"
    },
    {
     "start": [
      26,
      0
     ],
     "end": [
      25,
      0
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Flotteurs rouges hors du champ, gauche côté table",
   "problem": "Hors du champ de jeu, des flotteurs sont rouges au lieu d'être blancs.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      -1.5,
      0
     ],
     "end": [
      -4.5,
      0
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Flotteurs rouges hors du champ, droite côté table",
   "problem": "Hors du champ de jeu, des flotteurs sont rouges au lieu d'être blancs.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      26.5,
      0
     ],
     "end": [
      29.5,
      0
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Flotteurs rouges hors du champ, gauche côté bancs",
   "problem": "Hors du champ de jeu, des flotteurs sont rouges au lieu d'être blancs.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      -1.5,
      20
     ],
     "end": [
      -4.5,
      20
     ],
     "color": "red"
    }
   ]
  },
  {
   "name": "Flotteurs rouges hors du champ, droite côté bancs",
   "problem": "Hors du champ de jeu, des flotteurs sont rouges au lieu d'être blancs.",
   "style": "floats",
   "width": 0.16,
   "checked": true,
   "framing": true,
   "surface": false,
   "forbidden": true,
   "segments": [
    {
     "start": [
      26.5,
      20
     ],
     "end": [
      29.5,
      20
     ],
     "color": "red"
    }
   ]
  }
 ],
 "objects": [
  {
   "kind": "goal",
   "name": "But gauche",
   "x": 0,
   "y": 10,
   "angle": 0,
   "width": 3,
   "depth": 1.1,
   "height": 0.9,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "goal",
   "name": "But droit",
   "x": 25,
   "y": 10,
   "angle": 180,
   "width": 3,
   "depth": 1.1,
   "height": 0.9,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 0 m côté table",
   "x": 0,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 2 m côté table",
   "x": 2,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 5 m côté table",
   "x": 5,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 6 m côté table",
   "x": 6,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#f4c20d"
  },
  {
   "kind": "cone",
   "name": "Plot 12.5 m côté table",
   "x": 12.5,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 19 m côté table",
   "x": 19,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#f4c20d"
  },
  {
   "kind": "cone",
   "name": "Plot 20 m côté table",
   "x": 20,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 23 m côté table",
   "x": 23,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 25 m côté table",
   "x": 25,
   "y": -1.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 0 m côté bancs",
   "x": 0,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 2 m côté bancs",
   "x": 2,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 5 m côté bancs",
   "x": 5,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 6 m côté bancs",
   "x": 6,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#f4c20d"
  },
  {
   "kind": "cone",
   "name": "Plot 12.5 m côté bancs",
   "x": 12.5,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "cone",
   "name": "Plot 19 m côté bancs",
   "x": 19,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#f4c20d"
  },
  {
   "kind": "cone",
   "name": "Plot 20 m côté bancs",
   "x": 20,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 23 m côté bancs",
   "x": 23,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#d62828"
  },
  {
   "kind": "cone",
   "name": "Plot 25 m côté bancs",
   "x": 25,
   "y": 21.6,
   "angle": 0,
   "width": 0.3,
   "depth": 0.3,
   "height": 0.35,
   "seats": 0,
   "color": "#ffffff"
  },
  {
   "kind": "table",
   "name": "Table des officiels",
   "x": 12.5,
   "y": -4,
   "angle": 90,
   "width": 6,
   "depth": 0.8,
   "height": 0.75,
   "seats": 4,
   "color": "#2d5fa6"
  },
  {
   "kind": "bench",
   "name": "Banc gauche",
   "x": -2,
   "y": 23.6,
   "angle": 315,
   "width": 3.8,
   "depth": 0.44,
   "height": 0.45,
   "seats": 5,
   "color": "#b98a58"
  },
  {
   "kind": "bench",
   "name": "Banc droit",
   "x": 27,
   "y": 23.6,
   "angle": 225,
   "width": 3.8,
   "depth": 0.44,
   "height": 0.45,
   "seats": 5,
   "color": "#b98a58"
  }
 ],
 "figures": [
  [
   1.0,
   10.0
  ],
  [
   2.5,
   14.5
  ],
  [
   3.5,
   6.5
  ],
  [
   5.5,
   11.0
  ],
  [
   8.5,
   15.5
  ],
  [
   9.5,
   8.0
  ],
  [
   13.0,
   11.5
  ],
  [
   16.5,
   6.0
  ],
  [
   18.0,
   14.0
  ],
  [
   21.5,
   9.0
  ],
  [
   24.0,
   10.0
  ]
 ]
} as unknown as Terrain;
