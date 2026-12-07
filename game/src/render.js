// render.js — draws everything on the canvas: pitch, crowd, players,
// ball, scoreboard, and the title / goal / full-time overlays.
// It only reads the world; it never changes it.

import { PITCH, TEAMS, PLAYER, BALL, CROWD } from './config.js';
import { FIELD, GOAL_Y, GOAL_HALF, TOP, formatClock } from './world.js';

const STRIPES = 12;

export function createCrowd(rng) {
  const fans = [];
  for (let i = 0; i < CROWD.perRow * CROWD.rows; i++) {
    fans.push({
      x: rng(), y: rng(),
      hue: rng(),
      phase: rng() * Math.PI * 2,
    });
  }
  return fans;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPitch(ctx, t) {
  const { left, right, top, bottom } = FIELD;
  const w = right - left; const h = bottom - top;
  // Mowing stripes.
  for (let i = 0; i < STRIPES; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
    ctx.fillRect(left + (w / STRIPES) * i, top, w / STRIPES + 1, h);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(left, top, w, h);
  // Halfway line + centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(left + w / 2, top); ctx.lineTo(left + w / 2, bottom);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(left + w / 2, GOAL_Y, 62, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(left + w / 2, GOAL_Y, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? left : right;
    const dir = side < 0 ? 1 : -1;
    ctx.strokeRect(x0, GOAL_Y - 110, dir * 118, 220);
    ctx.strokeRect(x0, GOAL_Y - 62, dir * 56, 124);
    ctx.beginPath(); ctx.arc(x0 + dir * 82, GOAL_Y, 4, 0, Math.PI * 2); ctx.fill();
    // Corner arcs.
    const cy = side < 0 ? top : top;
    ctx.beginPath();
    ctx.arc(left, top, 14, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath();
    ctx.arc(left, bottom, 14, -Math.PI / 2, 0); ctx.stroke();
    ctx.beginPath();
    ctx.arc(right, top, 14, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath();
    ctx.arc(right, bottom, 14, Math.PI, Math.PI * 1.5); ctx.stroke();
    void cy;
  }
  // Goals: white posts and a net hatch, just outside the line.
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? left : right;
    const nx = side < 0 ? x0 - PITCH.goalDepth : x0;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(nx, x0), GOAL_Y - GOAL_HALF, PITCH.goalDepth, GOAL_HALF * 2);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.strokeRect(Math.min(nx, x0), GOAL_Y - GOAL_HALF, PITCH.goalDepth, GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.min(nx, x0) + (PITCH.goalDepth / 5) * i, GOAL_Y - GOAL_HALF);
      ctx.lineTo(Math.min(nx, x0) + (PITCH.goalDepth / 5) * i, GOAL_Y + GOAL_HALF);
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x0, GOAL_Y - GOAL_HALF, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x0, GOAL_Y + GOAL_HALF, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  void t;
}

function drawCrowd(ctx, fans, excite, t) {
  const { left, right, top, bottom } = FIELD;
  for (let i = 0; i < fans.length; i++) {
    const f = fans[i];
    // Two bands: above and below the pitch.
    const band = i % 2 === 0;
    const x = left - 16 + f.x * (right - left + 32);
    const y = band ? top - 16 + f.y * 10 : bottom + 6 + f.y * 10;
    const jump = Math.abs(Math.sin(t * 3 + f.phase)) * excite * 7;
    const shades = ['#ffd43b', '#ff8787', '#74c0fc', '#b197fc', '#ffa94d', '#e9ecef', '#69db7c'];
    ctx.fillStyle = shades[Math.floor(f.hue * shades.length)];
    ctx.beginPath();
    ctx.arc(x, y - jump, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // Noise meter: how loud the crowd is right now.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, PITCH.width - 190, 8, 176, 28, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd43b';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('CROWD', PITCH.width - 182, 23);
  ctx.fillStyle = '#495057';
  roundRect(ctx, PITCH.width - 128, 15, 106, 12, 6); ctx.fill();
  ctx.fillStyle = excite > 0.6 ? '#ff922b' : '#69db7c';
  roundRect(ctx, PITCH.width - 128, 15, 106 * Math.min(1, excite), 12, 6); ctx.fill();
}

function drawScoreboard(ctx, world) {
  ctx.fillStyle = '#14181f';
  ctx.fillRect(0, 0, PITCH.width, PITCH.scoreboardHeight);
  ctx.fillStyle = '#e5484d';
  ctx.fillRect(14, 10, 14, 24);
  ctx.fillStyle = '#3e7bfa';
  ctx.fillRect(PITCH.width - 28, 10, 14, 24);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(TEAMS.home.short, 36, 23);
  ctx.textAlign = 'right';
  ctx.fillText(TEAMS.away.short, PITCH.width - 36, 23);
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`${world.score.home}  -  ${world.score.away}`, PITCH.width / 2 - 40, 23);
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = world.clock <= 30 && world.phase === 'play' ? '#ff6b6b' : '#ffd43b';
  ctx.fillText(formatClock(world.clock), PITCH.width / 2 + 78, 23);
  ctx.fillStyle = '#868e96';
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('HARBOR CUP 5s', PITCH.width / 2 + 78, 40);
}

function drawPlayers(ctx, world, t) {
  for (const p of world.players) {
    const team = TEAMS[p.team];
    const speed = Math.hypot(p.vx, p.vy);
    const bob = speed > 40 ? Math.sin(t * 14 + p.x) * 1.5 : 0;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + PLAYER.radius - 2, PLAYER.radius * 0.9, 4, 0, 0, Math.PI * 2); ctx.fill();
    // Kit circle + trim ring.
    ctx.fillStyle = team.kit;
    ctx.beginPath(); ctx.arc(p.x, p.y + bob * 0.4, PLAYER.radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Shirt number = role.
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(p.role === 'GK' ? '1' : String(world.players.indexOf(p) % 5 + 2), p.x, p.y + bob * 0.4 + 0.5);
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.dirX * (PLAYER.radius + 5), p.y + p.dirY * (PLAYER.radius + 5));
    ctx.stroke();
    // Controlled player: gold ring + stamina bar.
    if (p.controlled) {
      ctx.strokeStyle = '#ffd43b';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 5, 0, Math.PI * 2); ctx.stroke();
      const bw = 40;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, p.x - bw / 2, p.y + PLAYER.radius + 9, bw, 6, 3); ctx.fill();
      ctx.fillStyle = p.stamina > 30 ? '#69db7c' : '#ff6b6b';
      roundRect(ctx, p.x - bw / 2, p.y + PLAYER.radius + 9, bw * (p.stamina / 100), 6, 3); ctx.fill();
    }
    // Ball carrier: small white ring.
    if (p.hasBall) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, PLAYER.radius + 2, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function drawBall(ctx, world) {
  const b = world.ball;
  const lift = b.z * 0.45;
  const scale = 1 + b.z / 300;
  // Shadow stays on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + BALL.radius, BALL.radius * 0.9, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(b.x, b.y - lift, BALL.radius * scale, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#212529';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#212529';
  ctx.beginPath(); ctx.arc(b.x - 2, b.y - lift - 1, 2, 0, Math.PI * 2); ctx.fill();
}

function overlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10,14,20,0.72)';
  ctx.fillRect(0, 0, PITCH.width, PITCH.scoreboardHeight + PITCH.height);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(title, PITCH.width / 2, 200);
  ctx.fillStyle = '#f1f3f5';
  ctx.font = '19px system-ui, sans-serif';
  lines.forEach((line, i) => ctx.fillText(line, PITCH.width / 2, 258 + i * 30));
}

export function renderWorld(ctx, world, fans, t) {
  ctx.clearRect(0, 0, PITCH.width, PITCH.scoreboardHeight + PITCH.height);
  drawPitch(ctx, t);
  drawCrowd(ctx, fans, world.crowdExcite, t);
  drawPlayers(ctx, world, t);
  drawBall(ctx, world);
  drawScoreboard(ctx, world);

  if (world.phase === 'title') {
    overlay(ctx, 'HARBOR CUP 5s', [
      'Harbor Reds vs Azure Blues  ·  3-minute match',
      'Move: WASD / arrows   ·   Pass: X or click   ·   Shoot: C   ·   Sprint: Shift',
      'First to the final whistle wins. Click or press any key to kick off.',
    ], '#ffd43b');
  } else if (world.phase === 'goal') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(10,14,20,0.35)';
    ctx.fillRect(0, 250, PITCH.width, 90);
    ctx.fillStyle = '#ffd43b';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.fillText('GOAL!', PITCH.width / 2, 282);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(world.goalMessage, PITCH.width / 2, 320);
  } else if (world.phase === 'fulltime') {
    const winner = world.score.home > world.score.away ? TEAMS.home.name
      : world.score.away > world.score.home ? TEAMS.away.name : null;
    overlay(ctx, 'FULL TIME', [
      `${TEAMS.home.name} ${world.score.home} - ${world.score.away} ${TEAMS.away.name}`,
      winner ? `${winner} take the Harbor Cup!` : 'Honours even — a draw at the Harbor!',
      'Click or press any key to play again.',
    ], '#74c0fc');
  } else if (world.phase === 'kickoff') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText('KICKOFF', PITCH.width / 2, PITCH.scoreboardHeight + 60);
  }
}
