// shots.js — deterministic screenshot scenes for ?shot=start|play|end.
// Each scene plays the real rules forward from a fresh world with a fixed
// seed and an all-AI autopilot (no human input), so every frame is a real
// game frame: start shows the title over kickoff formation, play shows a
// live mid-match moment, end shows the full-time screen.

import { createWorld, startMatch, stepWorld } from './world.js';
import { createCrowd } from './render.js';
import { MATCH } from './config.js';

const IDLE_INPUT = { moveX: 0, moveY: 0, sprint: false, pass: false, shoot: false, passX: 0, passY: 0 };

function runAutopilot(world, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i++) {
    // Nobody is human-controlled in a shot: the AI steers all ten players.
    for (const p of world.players) p.controlled = false;
    stepWorld(world, IDLE_INPUT, 1 / 60);
    if (world.phase === 'fulltime') break;
  }
  for (const p of world.players) p.controlled = false;
}

export function buildShotScene(shot, seed = 1) {
  const world = createWorld(seed);
  const fans = createCrowd(world.rng);
  const t = 12.5; // fixed render time so crowd and bobbing freeze identically
  if (shot === 'start') {
    // Title screen over the kickoff formation; nothing has been played yet.
    world.phase = 'title';
    return { world, fans, t };
  }
  if (shot === 'play') {
    startMatch(world);
    runAutopilot(world, 52); // about a minute of play, mid-match
    // Make sure the frame reads as live play, not a celebration freeze.
    if (world.phase !== 'play') runAutopilot(world, 3);
    return { world, fans, t };
  }
  if (shot === 'end') {
    startMatch(world);
    runAutopilot(world, MATCH.seconds + 10); // the whole match, to full time
    return { world, fans, t };
  }
  return { world, fans, t };
}
