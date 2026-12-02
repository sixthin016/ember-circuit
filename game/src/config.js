// EMBER CIRCUIT: Sunset Grand Prix — tuning, roster, track shape, palette.
// One file holds every number a tuner would reach for, so the rest of the
// code reads like the design instead of a pile of literals.

// ---- world ----
export const WORLD = { w: 2600, h: 2100 };
export const VIEW = { w: 1280, h: 720 };

// Track ribbon.
export const TRACK = {
  halfWidth: 56,          // asphalt half-width (ribbon is 112 wide)
  verge: 26,              // run-off you can slide on before the wall bites
  wallMargin: 20,         // how far past the verge the wall lets you go
};

// The circuit, as a closed loop of control points (y grows downwards).
// Bottom straight -> carousel bulge on the right -> top sweeper ->
// EMBER HAIRPIN, a 180-degree fold on the left -> middle straight ->
// inner right-hander -> lower straight -> left-hander onto the start.
// Parallel straights sit 300+ units apart so no wall ever captures a
// car that runs wide off a neighbouring straight. The start line sits
// 300 units past the left-hander, on a straight run-in, so the grid
// never parks in a turn's exit zone.
export const TRACK_POINTS = [
  [700, 1645], [1400, 1640], [2200, 1620], [2420, 1460], [2520, 1080],
  [2440, 720], [2200, 480], [1300, 370], [700, 390], [480, 470],
  [330, 700], [350, 820], [380, 900], [560, 950], [900, 960],
  [1700, 940], [2050, 970], [2160, 1040], [2180, 1115], [2160, 1190],
  [2050, 1230], [1500, 1260], [800, 1270], [560, 1310], [440, 1430],
  [380, 1560], [400, 1650],
];

// Named corners, as fractions of one lap (0 = start line). The banner
// system and the ground paint read this table.
export const CORNERS = [
  { at: 0.19, name: 'CAROUSEL', sub: 'hold it flat through the bulge' },
  { at: 0.33, name: 'TOP SWEEPER', sub: 'fastest corner on the lap' },
  { at: 0.52, name: 'EMBER HAIRPIN', sub: 'brake late, drift the fold' },
  { at: 0.73, name: 'INNER RIGHT', sub: 'short, sharp, back on the gas' },
];

// ---- cars ----
export const CAR = { length: 44, width: 22 };
export const LAPS = 3;

// The six-driver grid. The player is YOU, car #7, sunset red. Rivals
// carry the skill the results table is built from: the gaps at the flag
// in a clean race land within a few tenths, like a real photo finish.
export const DRIVERS = [
  { name: 'YOU',  number: 7,  color: '#e8392e', dark: '#8f130c', skill: 1.0,   player: true },
  { name: 'VEX',  number: 11, color: '#2e7de8', dark: '#123f7d', skill: 0.985 },
  { name: 'NOVA', number: 23, color: '#f5b81e', dark: '#8a6405', skill: 0.97 },
  { name: 'ORIN', number: 41, color: '#37c978', dark: '#14663a', skill: 0.955 },
  { name: 'JUNO', number: 55, color: '#a55eea', dark: '#4d2380', skill: 0.94 },
  { name: 'KITE', number: 88, color: '#e8e8ec', dark: '#7d7d88', skill: 0.925 },
];

// ---- physics (units: world units, seconds) ----
// 1 world unit of speed reads as 0.5 km/h on the speedo.
export const PHYSICS = {
  kmhPerUnit: 0.5,
  playerAccel: 305,      // throttle, on asphalt
  aiAccel: 298,          // before skill scaling
  topSpeed: 432,         // player flat-out (~216 km/h)
  aiTopSpeed: 424,       // before skill + rubber-band scaling
  brake: 520,            // braking decel
  reverseTop: 95,        // backing up
  drag: 0.16,            // aero drag, exponential per second
  rolling: 6,            // rolling resistance
  yawBase: 2.5,          // steering authority at standstill (rad/s)
  yawFalloff: 0.0035,    // authority lost per unit of speed
  grip: 9.0,             // lateral grip, normal driving
  driftGrip: 3.0,        // lateral grip while drifting
  driftSteer: 0.72,      // |steer| above this at speed starts a drift
  driftSpeed: 200,       // speed above which a drift can start
  grassDrag: 1.5,        // extra drag on the grass
  grassAccel: 0.45,      // throttle factor on the grass
  grassTop: 195,         // grass speed cap
  wallCreep: 330,        // push along the wall when beached on throttle
};

// Rubber-banding keeps the pack honest without staging the result:
// a rival behind the player runs a touch quicker, one ahead a touch
// slower. The spread stays inside a few tenths at the flag.
export const RUBBER = { behind: 1.045, ahead: 0.965 };

// ---- race flow ----
export const FLOW = {
  seed: 20261202,        // world + race seed: every run is reproducible
  countdownLights: 5,    // five lights, then GO
  lightMs: 480,          // ms between lights
  goHoldMs: 900,         // GO stays on screen this long
  simBudgetSeconds: 400, // a staged shot that cannot finish by now FAILS
  finishSettleSeconds: 1.4, // pause on the flag before the results shot
  bannerSeconds: 2.6,    // corner-name banner lifetime
};

// ---- cameras ----
export const CAMERA = {
  raceZoom: 0.9,         // follow cam while racing
  coverZoom: 1.04,       // staged cover: ~15% closer than the race cam
  titleZoom: 0.42,       // title screen fits the whole circuit
  lookAhead: 150,        // camera leads the car by this many units
};

// Staged cover moment: lap 2, out of the hairpin onto the middle
// straight. Tuned in the capture pass; the value that ships is the one
// whose contact sheet reads fastest and densest.
export const SHOTS = {
  coverSeconds: 51.0,    // race seconds at the cover freeze
  startSeconds: 0.5,     // GO + 0.5s for the start shot: GO! still up, cars moving
  coverCamX: 900,        // cover camera: fixed world point, so the
  coverCamY: 850,        // hairpin fold stays in frame with the pack
};

// ---- palette (sunset) ----
export const PALETTE = {
  grassA: '#4d8f3a',
  grassB: '#5d9c46',
  grassPatch: '#6aa84f',
  asphalt: '#3a3a40',
  asphaltEdge: '#2c2c31',
  kerbRed: '#d43a2f',
  kerbWhite: '#f2ede2',
  lineWhite: '#e8e8e8',
  sand: '#c9a86a',
  treeDark: '#2e6b2a',
  treeLight: '#4c9a3f',
  grandstand: '#e8b93c',
  boardInk: '#20222a',
  smoke: 'rgba(235,235,235,',
  spark: '#ffd76a',
};
