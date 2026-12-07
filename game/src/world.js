// world.js — the match itself: players, ball physics, AI, goals and clock.
// Pure logic, no DOM: main.js drives it and render.js draws it, and the
// deterministic ?shot= scenes in shots.js step it with a fixed seed.

// Small seeded RNG (mulberry32) so a scene replays exactly the same way.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

import { PITCH, MATCH, TEAMS, PLAYER, BALL, AI } from './config.js';

const TOP = PITCH.scoreboardHeight;
const FIELD = { left: 30, right: PITCH.width - 30, top: TOP + 24, bottom: TOP + PITCH.height - 24 };
const GOAL_Y = TOP + PITCH.height / 2;
const GOAL_HALF = PITCH.goalMouth / 2;

// 5v5 formation spots, in fractions of the pitch, for the team attacking right.
const FORMATION = [
  { role: 'GK', fx: 0.05, fy: 0.5 },
  { role: 'DF', fx: 0.26, fy: 0.24 },
  { role: 'DF', fx: 0.26, fy: 0.76 },
  { role: 'MF', fx: 0.48, fy: 0.32 },
  { role: 'FW', fx: 0.62, fy: 0.62 },
];

function makeTeam(side, teamKey, rng) {
  const team = TEAMS[teamKey];
  return FORMATION.map((spot, i) => {
    const hx = side < 0
      ? FIELD.left + spot.fx * (FIELD.right - FIELD.left)
      : FIELD.right - spot.fx * (FIELD.right - FIELD.left);
    const hy = FIELD.top + spot.fy * (FIELD.bottom - FIELD.top);
    return {
      id: `${teamKey}${i}`, team: teamKey, role: spot.role,
      x: hx, y: hy, homeX: hx, homeY: hy,
      vx: 0, vy: 0, dirX: side, dirY: 0,
      stamina: PLAYER.staminaMax,
      controlled: false, hasBall: false,
      kickCooldown: 0, reactTimer: rng() * AI.reaction,
    };
  });
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const world = {
    rng,
    seed,
    players: [...makeTeam(-1, 'home', rng), ...makeTeam(+1, 'away', rng)],
    ball: { x: (FIELD.left + FIELD.right) / 2, y: GOAL_Y, vx: 0, vy: 0, z: 0, vz: 0, owner: null },
    score: { home: 0, away: 0 },
    clock: MATCH.seconds,
    phase: 'title', // title | kickoff | play | goal | fulltime
    phaseTimer: 0,
    kickoffTeam: 'home',
    lastScorer: null,
    goalMessage: '',
    crowdExcite: 0.15,
    events: [], // {type:'goal'|'whistle'|'kick'|'pass', ...} consumed by main.js for sound
    controlledId: null,
  };
  resetKickoff(world, 'home');
  world.phase = 'title'; // the match waits on the title screen until a key/click
  return world;
}

export function resetKickoff(world, teamKey) {
  world.kickoffTeam = teamKey;
  for (const p of world.players) {
    p.x = p.homeX; p.y = p.homeY; p.vx = 0; p.vy = 0;
    p.hasBall = false; p.kickCooldown = 0;
  }
  const kicker = world.players.find((p) => p.team === teamKey && p.role === 'FW');
  world.ball.x = (FIELD.left + FIELD.right) / 2;
  world.ball.y = GOAL_Y;
  world.ball.vx = 0; world.ball.vy = 0; world.ball.z = 0; world.ball.vz = 0;
  world.ball.owner = kicker;
  kicker.hasBall = true;
  kicker.x = world.ball.x - (teamKey === 'home' ? 16 : -16);
  kicker.y = world.ball.y;
  world.phase = 'kickoff';
  world.phaseTimer = MATCH.kickoffPause;
}

export function startMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = MATCH.seconds;
  world.lastScorer = null;
  resetKickoff(world, 'home');
  world.events.push({ type: 'whistle', blasts: 1 });
}

function goalFor(world, teamKey) {
  return teamKey === 'home'
    ? { x: FIELD.right, y: GOAL_Y }
    : { x: FIELD.left, y: GOAL_Y };
}

function teamAttackDir(p) {
  return p.team === 'home' ? 1 : -1;
}

function nearestToBall(world, teamKey, outfieldOnly = true) {
  let best = null; let bestD = Infinity;
  for (const p of world.players) {
    if (p.team !== teamKey) continue;
    if (outfieldOnly && p.role === 'GK') continue;
    const d = Math.hypot(p.x - world.ball.x, p.y - world.ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

export function pickControlled(world) {
  // The human plays the Harbor Reds outfield player nearest the ball.
  const p = nearestToBall(world, 'home');
  for (const q of world.players) q.controlled = false;
  if (p) { p.controlled = true; world.controlledId = p.id; }
}

function clampToField(p) {
  p.x = Math.max(FIELD.left + PLAYER.radius, Math.min(FIELD.right - PLAYER.radius, p.x));
  p.y = Math.max(FIELD.top + PLAYER.radius, Math.min(FIELD.bottom - PLAYER.radius, p.y));
}

function movePlayer(world, p, dx, dy, sprint, dt) {
  const len = Math.hypot(dx, dy);
  if (len > 0.01) {
    const speed = sprint && p.stamina > PLAYER.staminaMinToSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    // Ease toward the target velocity so movement feels weighty, not instant.
    const tx = (dx / len) * speed;
    const ty = (dy / len) * speed;
    p.vx += (tx - p.vx) * Math.min(1, 12 * dt);
    p.vy += (ty - p.vy) * Math.min(1, 12 * dt);
    p.dirX = dx / len; p.dirY = dy / len;
    if (sprint && p.stamina > 0) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  } else {
    p.vx *= Math.pow(PLAYER.friction, dt * 60);
    p.vy *= Math.pow(PLAYER.friction, dt * 60);
  }
  if (!sprint) p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  clampToField(p);
}

// --- passing & shooting -------------------------------------------------

export function passBall(world, from, tx, ty) {
  // Pick the teammate best aligned with the (tx,ty) direction, else nearest.
  let best = null; let bestScore = -Infinity;
  const dx = tx - from.x; const dy = ty - from.y;
  const dLen = Math.hypot(dx, dy) || 1;
  const ux = dx / dLen; const uy = dy / dLen;
  for (const p of world.players) {
    if (p.team !== from.team || p === from) continue;
    const px = p.x - from.x; const py = p.y - from.y;
    const dist = Math.hypot(px, py) || 1;
    const align = (px * ux + py * uy) / dist;
    const score = align * 2 - dist / 600;
    if (score > bestScore) { bestScore = score; best = p; }
  }
  if (!best) return false;
  const dist = Math.hypot(best.x - from.x, best.y - from.y);
  const speed = Math.min(BALL.passSpeed + dist * 0.6, 720);
  const nx = (best.x - from.x) / (dist || 1);
  const ny = (best.y - from.y) / (dist || 1);
  launchBall(world, from, nx, ny, speed, 0);
  world.events.push({ type: 'pass' });
  return true;
}

export function shootBall(world, from, spread = 0.12, wild = false) {
  const goal = goalFor(world, from.team);
  // A wild (AI) shot sometimes misses the mouth entirely; a human shot
  // stays on target and relies on the keeper to save it.
  let aimY;
  if (wild && world.rng() < 0.30) {
    const sign = world.rng() < 0.5 ? -1 : 1;
    aimY = goal.y + sign * (GOAL_HALF + 12 + world.rng() * 42);
  } else {
    aimY = goal.y + (world.rng() * 2 - 1) * GOAL_HALF * 0.7 * (1 + spread);
  }
  const dx = goal.x - from.x; const dy = aimY - from.y;
  const len = Math.hypot(dx, dy) || 1;
  launchBall(world, from, dx / len, dy / len, BALL.shootSpeed, 90);
  world.events.push({ type: 'kick' });
}

function launchBall(world, from, nx, ny, speed, lift) {
  from.hasBall = false;
  from.kickCooldown = 0.35;
  world.ball.owner = null;
  world.ball.vx = nx * speed;
  world.ball.vy = ny * speed;
  world.ball.z = 0;
  world.ball.vz = lift;
  // Nudge the ball just ahead of the kicker so it does not re-stick.
  world.ball.x = from.x + nx * (PLAYER.radius + BALL.radius + 2);
  world.ball.y = from.y + ny * (PLAYER.radius + BALL.radius + 2);
}

// --- AI -----------------------------------------------------------------

function aiSteer(world, p, dt) {
  const ball = world.ball;
  const dir = teamAttackDir(p);
  const goal = goalFor(world, p.team);
  const ownGoal = goalFor(world, p.team === 'home' ? 'away' : 'home');
  const distBall = Math.hypot(p.x - ball.x, p.y - ball.y);
  const carrier = ball.owner;

  if (p.role === 'GK') {
    // Shuffle along the goal line, tracking the ball's height — but dive
    // to cut off a loose ball flying at our goal.
    const gx = ownGoal.x + (p.team === 'home' ? AI.keeperLine : -AI.keeperLine);
    const flyingAtUs = !ball.owner
      && Math.abs(ball.vx) > 150
      && Math.sign(ball.vx) === (p.team === 'home' ? -1 : 1);
    if (flyingAtUs) {
      const tHit = (ownGoal.x - ball.x) / (ball.vx || 1);
      const predictY = ball.y + ball.vy * Math.max(0, tHit);
      movePlayer(world, p, gx - p.x, predictY - p.y, true, dt);
      return;
    }
    const gy = GOAL_Y + (ball.y - GOAL_Y) * 0.42;
    const dx = gx - p.x; const dy = gy - p.y;
    if (Math.hypot(dx, dy) > 6) movePlayer(world, p, dx, dy, false, dt);
    else { p.vx *= 0.8; p.vy *= 0.8; }
    return;
  }

  // If I have the ball, drive at the goal and shoot in range.
  if (carrier === p) {
    const dGoal = Math.hypot(goal.x - p.x, goal.y - p.y);
    if (dGoal < AI.shootDistance && p.kickCooldown <= 0) { shootBall(world, p, 0.16, true); return; }
    // Dribble: toward goal, veering away from the nearest opponent.
    let dx = goal.x - p.x; let dy = (goal.y - p.y) * 0.55;
    let nearest = null; let nd = Infinity;
    for (const q of world.players) {
      if (q.team === p.team) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < nd) { nd = d; nearest = q; }
    }
    if (nearest && nd < 70) {
      const away = p.y < nearest.y ? -1 : 1;
      dy += away * 90;
    }
    movePlayer(world, p, dx, dy, nd < 130, dt);
    return;
  }

  // My team has the ball: spread out to support spots shifted up the pitch.
  if (carrier && carrier.team === p.team) {
    const shift = dir * Math.min(120, Math.abs(ball.x - (FIELD.left + FIELD.right) / 2) * 0.3);
    const tx = p.homeX + shift + (p.role === 'FW' ? dir * 60 : 0);
    const ty = p.homeY + (ball.y - GOAL_Y) * 0.25;
    const dx = tx - p.x; const dy = ty - p.y;
    if (Math.hypot(dx, dy) > 14) movePlayer(world, p, dx, dy, false, dt);
    return;
  }

  // Defending: nearest outfielder presses the carrier, the rest hold a
  // compact shape between the ball and our goal.
  const presser = nearestToBall(world, p.team);
  if (presser === p && carrier && distBall < 420) {
    movePlayer(world, p, ball.x - p.x, ball.y - p.y, distBall > 90, dt);
    return;
  }
  const midX = (ball.x + ownGoal.x) / 2;
  const tx = p.homeX * 0.55 + midX * 0.45;
  const ty = p.homeY * 0.6 + ball.y * 0.4;
  const dx = tx - p.x; const dy = ty - p.y;
  if (Math.hypot(dx, dy) > 14) movePlayer(world, p, dx, dy, false, dt);
}

// --- main step ------------------------------------------------------------

export function stepWorld(world, input, dt) {
  dt = Math.min(dt, 1 / 30);
  world.events.length = 0;

  if (world.phase === 'title' || world.phase === 'fulltime') {
    // Idle sway: players hold formation, ball rests at centre.
    return;
  }

  if (world.phase === 'kickoff') {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.phase = 'play';
      pickControlled(world);
    }
    return;
  }

  if (world.phase === 'goal') {
    world.phaseTimer -= dt;
    world.crowdExcite = Math.max(0.15, world.crowdExcite - dt * 0.25);
    // Celebration: players near the scorer jump (visual only, in render).
    if (world.phaseTimer <= 0) resetKickoff(world, world.lastScorer === 'home' ? 'away' : 'home');
    return;
  }

  // phase === 'play'
  world.clock -= dt;
  world.crowdExcite = Math.max(0.12, world.crowdExcite - dt * 0.05);

  // Human input on the controlled player.
  const controlled = world.players.find((p) => p.controlled);
  if (controlled) {
    movePlayer(world, controlled, input.moveX, input.moveY, input.sprint, dt);
    if (controlled.hasBall) {
      if (input.pass) passBall(world, controlled, input.passX, input.passY);
      else if (input.shoot) shootBall(world, controlled, 0.1);
    }
  }

  // AI for everyone else.
  for (const p of world.players) {
    if (p.controlled) continue;
    p.kickCooldown = Math.max(0, p.kickCooldown - dt);
    p.reactTimer = Math.max(0, p.reactTimer - dt);
    if (p.reactTimer > 0 && !p.hasBall) continue;
    aiSteer(world, p, dt);
  }
  if (controlled) controlled.kickCooldown = Math.max(0, controlled.kickCooldown - dt);

  // Ball physics.
  const ball = world.ball;
  if (ball.owner) {
    const o = ball.owner;
    ball.x = o.x + o.dirX * (PLAYER.radius + BALL.radius - 2);
    ball.y = o.y + o.dirY * (PLAYER.radius + BALL.radius - 2);
    ball.vx = o.vx * PLAYER.dribbleStick;
    ball.vy = o.vy * PLAYER.dribbleStick;
  } else {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.vx *= Math.pow(BALL.friction, dt * 60);
    ball.vy *= Math.pow(BALL.friction, dt * 60);
    if (Math.hypot(ball.vx, ball.vy) < 8) { ball.vx = 0; ball.vy = 0; }
    // Lifted (shot) ball arcs and lands.
    if (ball.z > 0 || ball.vz > 0) {
      ball.vz -= 420 * dt;
      ball.z += ball.vz * dt;
      if (ball.z <= 0) { ball.z = 0; ball.vz = 0; }
    }
  }

  // Ball out of bounds: bounce off the touchlines, goal mouth is open.
  const inMouth = Math.abs(ball.y - GOAL_Y) < GOAL_HALF;
  if (ball.y < FIELD.top + BALL.radius) { ball.y = FIELD.top + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.7; }
  if (ball.y > FIELD.bottom - BALL.radius) { ball.y = FIELD.bottom - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.7; }
  if (!inMouth) {
    if (ball.x < FIELD.left + BALL.radius) { ball.x = FIELD.left + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > FIELD.right - BALL.radius) { ball.x = FIELD.right - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.7; }
  }

  // Goal detection: ball crosses the goal line inside the mouth.
  if (inMouth && ball.z < 40) {
    if (ball.x <= FIELD.left - 4) scoreGoal(world, 'away');
    else if (ball.x >= FIELD.right + 4) scoreGoal(world, 'home');
  }

  // Pickups: a player touching a loose ball takes it (keeper included).
  if (!ball.owner && ball.z < 30) {
    let best = null; let bestD = Infinity;
    for (const p of world.players) {
      if (p.kickCooldown > 0) continue;
      const d = Math.hypot(p.x - ball.x, p.y - ball.y);
      if (d < PLAYER.radius + BALL.radius + 4 && d < bestD) { bestD = d; best = p; }
    }
    if (best) {
      ball.owner = best;
      best.hasBall = true;
      best.reactTimer = AI.reaction;
      if (best.team === 'home') pickControlled(world);
      else if (controlled) { /* keep control on nearest Red */ pickControlled(world); }
      if (Math.hypot(ball.vx, ball.vy) > 200) world.events.push({ type: 'kick' });
      ball.vx = 0; ball.vy = 0;
    }
  }

  // Tackles: a defender touching the carrier steals the ball.
  if (ball.owner) {
    const carrier = ball.owner;
    for (const p of world.players) {
      if (p.team === carrier.team || p === carrier) continue;
      if (p.kickCooldown > 0) continue;
      const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (d < PLAYER.radius * 2 - 2) {
        carrier.hasBall = false;
        ball.owner = p;
        p.hasBall = true;
        p.reactTimer = AI.reaction;
        world.events.push({ type: 'kick' });
        if (p.team === 'home' || carrier.team === 'home') pickControlled(world);
        break;
      }
    }
  }

  // Full time.
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = 'fulltime';
    world.events.push({ type: 'fulltime' });
  }
}

function scoreGoal(world, teamKey) {
  world.score[teamKey]++;
  world.lastScorer = teamKey;
  const scorer = world.ball.owner;
  world.goalMessage = `${TEAMS[teamKey].name} score! ${world.score.home} - ${world.score.away}`;
  world.ball.owner = null;
  if (scorer) scorer.hasBall = false;
  world.ball.vx = 0; world.ball.vy = 0; world.ball.z = 0; world.ball.vz = 0;
  world.crowdExcite = 1;
  world.phase = 'goal';
  world.phaseTimer = MATCH.goalCelebration;
  world.events.push({ type: 'goal', team: teamKey });
}

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export { FIELD, GOAL_Y, GOAL_HALF, TOP };
