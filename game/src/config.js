// config.js — every tunable number for Harbor Cup 5s, in one place.
// Teams, pitch, match length, speeds, stamina and shooting all live here
// so the feel can be tuned without touching the rules in world.js.

export const PITCH = {
  width: 960,
  height: 596, // play area below the scoreboard strip
  scoreboardHeight: 44,
  goalMouth: 150, // height of each goal mouth, centred
  goalDepth: 26,
};

export const MATCH = {
  seconds: 180, // 3-minute match, clock counts down to full time
  kickoffPause: 1.2, // seconds the kickoff whistle holds before play
  goalCelebration: 2.6, // seconds the goal celebration lasts
};

export const TEAMS = {
  home: { name: 'Harbor Reds', short: 'RED', kit: '#e5484d', trim: '#ffffff', side: -1 },
  away: { name: 'Azure Blues', short: 'BLU', kit: '#3e7bfa', trim: '#ffffff', side: +1 },
};

export const PLAYER = {
  radius: 13,
  walkSpeed: 205, // pixels per second
  sprintSpeed: 330,
  accel: 1500,
  friction: 0.86, // velocity kept per step at 60fps
  staminaMax: 100,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 14, // per second while not sprinting
  staminaMinToSprint: 12,
  kickPower: 560, // ball speed when a controlled player kicks
  dribbleStick: 0.92, // how much of the carrier's velocity the ball keeps
};

export const BALL = {
  radius: 7,
  friction: 0.985, // velocity kept per step at 60fps
  passSpeed: 520,
  shootSpeed: 780,
  maxSpeed: 900,
};

export const AI = {
  pressDistance: 150, // opponent chases the carrier inside this range
  supportDistance: 190, // teammates hold this far off the carrier
  shootDistance: 300, // AI shoots inside this range of the goal
  keeperLine: 46, // how far off the goal line the keeper stands
  reaction: 0.12, // seconds of lag before AI reacts to a loose ball
};

export const CROWD = {
  rows: 2, // rows of spectators around the pitch
  perRow: 64,
};
