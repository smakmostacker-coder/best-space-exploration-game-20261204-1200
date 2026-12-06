// EMBER BELT — tuning constants and the sector's fixed layout.
// One file, one job: every number the rest of the game balances against.
export const SEED = 20261204;

// Logical playfield the renderer fits to the window (screenshots are 1280x800).
export const VIEW_W = 1280;
export const VIEW_H = 800;

// The sector itself, in world units. The camera follows the ship inside it.
export const SECTOR_W = 4600;
export const SECTOR_H = 3200;

// Fixed timestep: the simulation advances in 1/60 s slices so a staged
// screenshot scene always renders the same frame from the same seed.
export const STEP = 1 / 60;

// Mission clock: 12 minutes of survey time, counted in real seconds.
export const MISSION_SECONDS = 12 * 60;

// Ship.
export const SHIP = {
  radius: 14,
  thrust: 260, // world units per second^2 at full burn
  turn: 3.4, // radians per second when steering with A/D (kept for feel; thrust is omnidirectional)
  drag: 0.55, // velocity damping per second
  maxSpeed: 420,
  fuelMax: 120,
  fuelBurn: 3.2, // fuel per second at full thrust
  hullMax: 100,
  surveyRange: 96, // world units from a site's edge to start a survey
  surveySpeed: 55, // must be slower than this to hold a survey lock
  surveySeconds: 3.0, // hold time to complete one survey
  dockRange: 110, // distance from the station to dock
  dockSpeed: 70,
  refuelRate: 30, // fuel per second while docked
  repairRate: 12, // hull per second while docked
};

// Asteroid belts.
export const ASTEROIDS = {
  count: 46,
  minRadius: 9,
  maxRadius: 26,
  maxSpeed: 26,
  hitDamage: 12,
  bounce: 0.6,
};

// What a completed survey pays, per site (rolled from the seeded table in sector.js).
export const YIELD = {
  helium3: { min: 10, max: 22 },
  xenocryst: { min: 8, max: 18 },
  ice: { min: 10, max: 20 },
  relic: { min: 2, max: 5 },
};

// Score: each surveyed site, each resource unit, and what is left of the clock and hull.
export const SCORE = {
  perSite: 120,
  perResource: 2,
  perSecondLeft: 1,
  perHull: 1,
};

// Colours, kept in one place so the fiction stays coherent.
export const PALETTE = {
  spaceTop: '#05070f',
  spaceBottom: '#0b1026',
  nebulaA: 'rgba(64, 38, 120, 0.55)',
  nebulaB: 'rgba(14, 90, 110, 0.45)',
  nebulaC: 'rgba(120, 52, 30, 0.35)',
  hudPanel: 'rgba(6, 12, 24, 0.82)',
  hudLine: 'rgba(120, 200, 255, 0.35)',
  hudText: '#cfe9ff',
  hudDim: '#7fa8c9',
  hudWarn: '#ffb454',
  hudBad: '#ff6b5e',
  hudGood: '#7dffa8',
  accent: '#ffd166',
  ship: '#e8f4ff',
  shipTrim: '#ff9f43',
  flameA: '#ffd166',
  flameB: '#ff6b35',
};
