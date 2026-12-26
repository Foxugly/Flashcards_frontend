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
  "corners": [
   {
    "at": [
     -5,
     -1
    ],
    "bend": 0
   },
   {
    "at": [
     30,
     -1
    ],
    "bend": 0
   },
   {
    "at": [
     30,
     21
    ],
    "bend": 0
   },
   {
    "at": [
     -5,
     21
    ],
    "bend": 0
   }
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#f4c20d"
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
     "bend": 0,
     "color": "#2a9d3a"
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
     "bend": 0,
     "color": "#f4c20d"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#f4c20d"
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
     "bend": 0,
     "color": "#2a9d3a"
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
     "bend": 0,
     "color": "#f4c20d"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
     "bend": 0,
     "color": "#ffffff"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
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
   "dash": 0,
   "gap": 0,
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
     "bend": 0,
     "color": "#d62828"
    }
   ]
  }
 ],
 "objects": [
  {
   "model": "goal",
   "name": "But gauche",
   "x": 0,
   "y": 10,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "goal",
   "name": "But droit",
   "x": 25,
   "y": 10,
   "z": 0,
   "angle": 180,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 0 m côté table",
   "x": 0,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 2 m côté table",
   "x": 2,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 5 m côté table",
   "x": 5,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 6 m côté table",
   "x": 6,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#f4c20d"
  },
  {
   "model": "cone",
   "name": "Plot 12.5 m côté table",
   "x": 12.5,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 19 m côté table",
   "x": 19,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#f4c20d"
  },
  {
   "model": "cone",
   "name": "Plot 20 m côté table",
   "x": 20,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 23 m côté table",
   "x": 23,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 25 m côté table",
   "x": 25,
   "y": -1.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 0 m côté bancs",
   "x": 0,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 2 m côté bancs",
   "x": 2,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 5 m côté bancs",
   "x": 5,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 6 m côté bancs",
   "x": 6,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#f4c20d"
  },
  {
   "model": "cone",
   "name": "Plot 12.5 m côté bancs",
   "x": 12.5,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "cone",
   "name": "Plot 19 m côté bancs",
   "x": 19,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#f4c20d"
  },
  {
   "model": "cone",
   "name": "Plot 20 m côté bancs",
   "x": 20,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 23 m côté bancs",
   "x": 23,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#d62828"
  },
  {
   "model": "cone",
   "name": "Plot 25 m côté bancs",
   "x": 25,
   "y": 21.6,
   "z": 0,
   "angle": 0,
   "scale": 1,
   "color": "#ffffff"
  },
  {
   "model": "table",
   "name": "Table des officiels",
   "x": 12.5,
   "y": -4,
   "z": 0,
   "angle": 90,
   "scale": 1,
   "color": "#2d5fa6"
  },
  {
   "model": "sitting",
   "name": "Table des officiels, place 1",
   "x": 10.4,
   "y": -5,
   "z": 0,
   "angle": 90,
   "scale": 1,
   "color": "#8a5a34"
  },
  {
   "model": "sitting",
   "name": "Table des officiels, place 2",
   "x": 11.8,
   "y": -5,
   "z": 0,
   "angle": 90,
   "scale": 1,
   "color": "#8a5a34"
  },
  {
   "model": "sitting",
   "name": "Table des officiels, place 3",
   "x": 13.2,
   "y": -5,
   "z": 0,
   "angle": 90,
   "scale": 1,
   "color": "#8a5a34"
  },
  {
   "model": "sitting",
   "name": "Table des officiels, place 4",
   "x": 14.6,
   "y": -5,
   "z": 0,
   "angle": 90,
   "scale": 1,
   "color": "#8a5a34"
  },
  {
   "model": "bench",
   "name": "Banc gauche",
   "x": -2,
   "y": 23.6,
   "z": 0,
   "angle": 315,
   "scale": 1,
   "color": "#b98a58"
  },
  {
   "model": "bench",
   "name": "Banc droit",
   "x": 27,
   "y": 23.6,
   "z": 0,
   "angle": 225,
   "scale": 1,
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
 ],
 "models": [
  {
   "key": "goal",
   "name": "But",
   "layered": true,
   "parts": [
    {
     "kind": "net",
     "points": [
      [
       -1.5,
       0,
       0.9
      ],
      [
       1.5,
       0,
       0.9
      ],
      [
       1.5,
       -1.1,
       0.05
      ],
      [
       -1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      16,
      16
     ],
     "angle": 0,
     "color": "#f4f8fa",
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.5,
       -1.1,
       0.05
      ],
      [
       1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.5,
       0,
       0.05
      ],
      [
       -1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       1.5,
       0,
       0.05
      ],
      [
       1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.5,
       0,
       0.9
      ],
      [
       -1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       1.5,
       0,
       0.9
      ],
      [
       1.5,
       -1.1,
       0.05
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.5,
       0,
       0
      ],
      [
       -1.5,
       0,
       0.9
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       1.5,
       0,
       0
      ],
      [
       1.5,
       0,
       0.9
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.5,
       0,
       0.9
      ],
      [
       1.5,
       0,
       0.9
      ]
     ],
     "size": [
      0.08
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    }
   ]
  },
  {
   "key": "cone",
   "name": "Plot",
   "layered": true,
   "parts": [
    {
     "kind": "cone",
     "points": [
      [
       0,
       0,
       0
      ]
     ],
     "size": [
      0.3,
      0.35
     ],
     "angle": 0,
     "color": null,
     "top": null,
     "ghost": false
    }
   ]
  },
  {
   "key": "table",
   "name": "Table",
   "layered": true,
   "parts": [
    {
     "kind": "box",
     "points": [
      [
       0,
       0,
       0
      ]
     ],
     "size": [
      6,
      0.8,
      0.75
     ],
     "angle": 0,
     "color": null,
     "top": "#4377c0",
     "ghost": false
    },
    {
     "kind": "box",
     "points": [
      [
       -0.7,
       -0.085,
       0.75
      ]
     ],
     "size": [
      0.36,
      0.03,
      0.24
     ],
     "angle": 0,
     "color": "#4b5358",
     "top": "#4b5358",
     "ghost": false
    }
   ]
  },
  {
   "key": "sitting",
   "name": "Personne assise à table",
   "layered": true,
   "parts": [
    {
     "kind": "box",
     "points": [
      [
       0,
       0,
       0
      ]
     ],
     "size": [
      0.44,
      0.4,
      0.95
     ],
     "angle": 0,
     "color": "#8a5a34",
     "top": "#a06a3f",
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       0,
       0.15,
       0.5
      ],
      [
       0,
       0.15,
       1.05
      ]
     ],
     "size": [
      0.4
     ],
     "angle": 0,
     "color": "#f4f6f7",
     "top": null,
     "ghost": false
    },
    {
     "kind": "ball",
     "points": [
      [
       0,
       0.15,
       1.28
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#d9a47c",
     "top": null,
     "ghost": false
    }
   ]
  },
  {
   "key": "bench",
   "name": "Banc",
   "layered": true,
   "parts": [
    {
     "kind": "bar",
     "points": [
      [
       -1.6,
       -0.15,
       0
      ],
      [
       -1.6,
       -0.15,
       0.45
      ]
     ],
     "size": [
      0.05
     ],
     "angle": 0,
     "color": "#6d4a2a",
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.6,
       0.15,
       0
      ],
      [
       -1.6,
       0.15,
       0.45
      ]
     ],
     "size": [
      0.05
     ],
     "angle": 0,
     "color": "#6d4a2a",
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       1.6,
       -0.15,
       0
      ],
      [
       1.6,
       -0.15,
       0.45
      ]
     ],
     "size": [
      0.05
     ],
     "angle": 0,
     "color": "#6d4a2a",
     "top": null,
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       1.6,
       0.15,
       0
      ],
      [
       1.6,
       0.15,
       0.45
      ]
     ],
     "size": [
      0.05
     ],
     "angle": 0,
     "color": "#6d4a2a",
     "top": null,
     "ghost": false
    },
    {
     "kind": "box",
     "points": [
      [
       0,
       0,
       0.37
      ]
     ],
     "size": [
      3.8,
      0.44,
      0.08
     ],
     "angle": 0,
     "color": "#9c6b3f",
     "top": "#b98a58",
     "ghost": false
    },
    {
     "kind": "bar",
     "points": [
      [
       -1.4,
       0,
       0.45
      ],
      [
       -1.4,
       0,
       1
      ]
     ],
     "size": [
      0.36
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "ball",
     "points": [
      [
       -1.4,
       0,
       1.23
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "bar",
     "points": [
      [
       -0.7,
       0,
       0.45
      ],
      [
       -0.7,
       0,
       1
      ]
     ],
     "size": [
      0.36
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "ball",
     "points": [
      [
       -0.7,
       0,
       1.23
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "bar",
     "points": [
      [
       0,
       0,
       0.45
      ],
      [
       0,
       0,
       1
      ]
     ],
     "size": [
      0.36
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "ball",
     "points": [
      [
       0,
       0,
       1.23
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "bar",
     "points": [
      [
       0.7,
       0,
       0.45
      ],
      [
       0.7,
       0,
       1
      ]
     ],
     "size": [
      0.36
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "ball",
     "points": [
      [
       0.7,
       0,
       1.23
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "bar",
     "points": [
      [
       1.4,
       0,
       0.45
      ],
      [
       1.4,
       0,
       1
      ]
     ],
     "size": [
      0.36
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    },
    {
     "kind": "ball",
     "points": [
      [
       1.4,
       0,
       1.23
      ]
     ],
     "size": [
      0.26
     ],
     "angle": 0,
     "color": "#8d9499",
     "top": null,
     "ghost": true
    }
   ]
  }
 ]
} as unknown as Terrain;
