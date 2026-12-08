// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle (inside the 1280x720 field) and the two goals. */
export const PITCH = { x: 70, y: 60, width: 1140, height: 600 };
export const GOAL = { mouth: 150, depth: 26, post: 5 };
export const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

/** Match length, in seconds. */
export const MATCH_SECONDS = 90;
/** Seconds the goal celebration banner shows before kickoff. */
export const GOAL_PAUSE = 1.8;

/** 5-a-side: one goalkeeper and four outfield players per team. */
export const TEAM_SIZE = 5;
export const PLAYER_R = 16;
export const BALL_R = 11;

export const PLAYER = {
  accel: 1900,
  maxSpeed: 265,
  sprintSpeed: 345,
  aiSpeed: 250,
  gkSpeed: 330,
  /** How far from the ball a kick still connects. */
  kickRange: 38,
  kickPower: 780,
  kickPowerSprint: 980,
  /** A pass to the nearest teammate, in the direction they are moving. */
  passPower: 560,
  kickCooldown: 0.35,
};

export const BALL = {
  /** Exponential damping per second: the ball loses speed like rolling on grass. */
  damping: 0.85,
  maxSpeed: 1000,
  /** Bounce off walls and posts keeps this much speed. */
  bounce: 0.62,
};

export const TEAMS = {
  red: { name: 'Merah', color: '#e63946', dark: '#a8232e', light: '#ff6b76', attack: 1 },
  blue: { name: 'Biru', color: '#2563eb', dark: '#173d8f', light: '#5b8cff', attack: -1 },
};

/** Home (formation) spots, as fractions of the pitch, from each team's own goal. */
export const FORMATION = [
  { role: 'gk', x: 0.04, y: 0.5 },
  { role: 'df', x: 0.22, y: 0.3 },
  { role: 'df', x: 0.22, y: 0.7 },
  { role: 'fw', x: 0.45, y: 0.35 },
  { role: 'fw', x: 0.45, y: 0.65 },
];

export const PALETTE = {
  backdrop: '#08170c',
  grassA: '#3cb54e',
  grassB: '#27963c',
  line: 'rgba(255,255,255,0.95)',
  lineSoft: 'rgba(255,255,255,0.55)',
  net: 'rgba(255,255,255,0.75)',
  ball: '#f8fafc',
  ballDark: '#1f2937',
  panel: '#12291a',
  panelEdge: '#2c5a3a',
  text: '#f2f7f2',
  muted: '#b9cdbd',
  gold: '#f2c94c',
  white: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only): most goals scored by Merah. */
export const BEST_KEY = 'team-soccer.best';
