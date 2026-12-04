// Every tuning number and colour in one place. The game draws a fixed 1280x720 stage and
// letterboxes it to the window, so no rule here depends on the size of the screen.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const WORLD = { width: 4600, height: 3000 };

/** The top speed the hull can hold under its own thrust, in world pixels a second. */
export const SHIP = {
  accel: 235,
  retro: 150,
  boostAccel: 390,
  turnRate: 2.9,
  maxSpeed: 355,
  drag: 0.22,
  fuelBurn: 1.15,
  boostBurn: 3.4,
  scanRange: 330,
  scanSteadySpeed: 130,
  radius: 19,
};

export const MISSION = {
  windowSeconds: 420,
  dockCostSeconds: 20,
  dockRange: 165,
  repairAtDock: 16,
  chartGoal: 3,
  adriftGrace: 7,
  totalSites: 9,
};

export const DAMAGE = {
  stormPerSecond: 7.5,
  asteroid: 9,
  asteroidCooldown: 1.1,
  monolith: 12,
};

export const PALETTE = {
  void: '#05070f',
  voidDeep: '#03040a',
  panel: 'rgba(7, 13, 24, 0.82)',
  panelSolid: '#080f1b',
  panelEdge: 'rgba(120, 196, 190, 0.30)',
  panelEdgeSoft: 'rgba(120, 196, 190, 0.14)',
  ink: '#ece7d8',
  inkDim: '#a8b2bf',
  muted: '#717d8e',
  amber: '#f4b860',
  amberHot: '#ffd48a',
  teal: '#67e3cf',
  tealDeep: '#2b9d95',
  rose: '#e8799d',
  violet: '#a78bfa',
  danger: '#f2715f',
  hull: '#6fe0c4',
  grid: 'rgba(130, 190, 190, 0.10)',
  scan: '#8ff5e4',
};

export const FONTS = {
  display: 'Georgia, "Iowan Old Style", "Palatino Linotype", serif',
  hud: 'Menlo, "SF Mono", "Cascadia Mono", ui-monospace, monospace',
  body: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

/** Palette per kind of site, used by both the marker and the log. */
export const SITE_STYLE = {
  relay: { color: '#f4b860', icon: 'array' },
  cryo: { color: '#8fd8ff', icon: 'vent' },
  wreck: { color: '#e8896a', icon: 'wreck' },
  monolith: { color: '#c9a6ff', icon: 'monolith' },
  reef: { color: '#71f0c0', icon: 'reef' },
  cache: { color: '#ffd07a', icon: 'cache' },
  comet: { color: '#a9e7ff', icon: 'comet' },
  bloom: { color: '#ff9fc4', icon: 'bloom' },
  anomaly: { color: '#ff7d8f', icon: 'anomaly' },
};
