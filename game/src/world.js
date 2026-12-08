// The game's rules and state, with no drawing and no browser in it: two teams of five,
// the ball, goals, the match clock and kickoffs. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
import { BALL, BALL_R, CENTRE, FORMATION, GOAL, GOAL_PAUSE, MATCH_SECONDS, PITCH, PLAYER, PLAYER_R, TEAMS, TEAM_SIZE } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_OVER = 'over';

const MOUTH_TOP = CENTRE.y - GOAL.mouth / 2;
const MOUTH_BOTTOM = CENTRE.y + GOAL.mouth / 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const players = [];
  for (const team of ['red', 'blue']) {
    for (let index = 0; index < TEAM_SIZE; index += 1) {
      const spot = FORMATION[index];
      const attack = TEAMS[team].attack;
      const homeX = attack === 1
        ? PITCH.x + spot.x * PITCH.width
        : PITCH.x + (1 - spot.x) * PITCH.width;
      const homeY = PITCH.y + spot.y * PITCH.height;
      players.push({
        team,
        num: index + 1,
        role: spot.role,
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        homeX,
        homeY,
        faceX: attack,
        faceY: 0,
        controlled: false,
        kickCd: 0,
        /** Seconds left of the kick-swing animation (0 = not kicking). */
        kickAnim: 0,
        runPhase: random() * 6,
        speed: 0,
        /** Per-player gait, so no two players move like the same robot: run-cadence
            multiplier, arm-swing size, and idle phase. Visual only — no physics. */
        stride: 0.88 + random() * 0.27,
        armAmp: 0.9 + random() * 0.25,
        idlePhase: random() * Math.PI * 2,
      });
    }
  }

  const ball = { x: CENTRE.x, y: CENTRE.y, vx: 0, vy: 0 };
  const state = {
    players,
    ball,
    score: { red: 0, blue: 0 },
    clock: MATCH_SECONDS,
    phase: PHASE_PLAY,
    goalTimer: 0,
    goalTeam: null,
    kickoffTeam: 'red',
    controlledIndex: 4,
    switchTimer: 0,
    elapsed: 0,
    /** Goal-celebration confetti: {x, y, vx, vy, color, life, size}. */
    particles: [],
  };

  const CONFETTI_COLORS = ['#f2c94c', '#e63946', '#5b8cff', '#ffffff', '#3cb54e', '#ff8c42'];

  function spawnConfetti(x, y) {
    state.particles.length = 0;
    for (let i = 0; i < 90; i += 1) {
      const a = random() * Math.PI * 2;
      const sp = 60 + random() * 260;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 140,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 1.1 + random() * 0.7,
        size: 3 + random() * 4,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.vy += 520 * dt;
      pt.vx *= Math.max(0, 1 - 1.4 * dt);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
  }

  function goalX(team) {
    return team === 'red' ? PITCH.x : PITCH.x + PITCH.width;
  }

  function opponentGoal(team) {
    return team === 'red'
      ? { x: PITCH.x + PITCH.width, y: CENTRE.y }
      : { x: PITCH.x, y: CENTRE.y };
  }

  function resetPositions(kickoffTeam) {
    state.particles.length = 0;
    for (const p of players) {
      p.x = p.homeX + (random() - 0.5) * 12;
      p.y = p.homeY + (random() - 0.5) * 12;
      p.vx = 0;
      p.vy = 0;
      p.faceX = TEAMS[p.team].attack;
      p.faceY = 0;
      p.kickCd = 0;
    }
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.vx = 0;
    ball.vy = 0;
    // The kickoff team's nearest forward starts just behind the ball.
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.team !== kickoffTeam || p.role !== 'fw') continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best !== null) {
      const p = players[best];
      p.x = ball.x - TEAMS[kickoffTeam].attack * 26;
      p.y = ball.y;
    }
    setControlled(nearestRedToBall());
  }

  function reset() {
    state.score.red = 0;
    state.score.blue = 0;
    state.clock = MATCH_SECONDS;
    state.phase = PHASE_PLAY;
    state.goalTimer = 0;
    state.goalTeam = null;
    state.kickoffTeam = 'red';
    state.elapsed = 0;
    resetPositions('red');
  }

  function nearestRedToBall() {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.team !== 'red') continue;
      if (p.role === 'gk' && ball.x > PITCH.x + 200) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function setControlled(index) {
    for (let i = 0; i < players.length; i += 1) players[i].controlled = i === index;
    state.controlledIndex = index;
  }

  function nearestTeammateToBall(team) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return { player: best, dist: bestD };
  }

  function steer(p, tx, ty, maxSpeed, dt) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) {
      p.vx *= Math.max(0, 1 - 8 * dt);
      p.vy *= Math.max(0, 1 - 8 * dt);
      return;
    }
    const want = maxSpeed * Math.min(1, d / 40);
    p.vx += (dx / d) * PLAYER.accel * dt;
    p.vy += (dy / d) * PLAYER.accel * dt;
    const sp = Math.hypot(p.vx, p.vy);
    if (sp > want) {
      p.vx = (p.vx / sp) * want;
      p.vy = (p.vy / sp) * want;
    }
  }

  function aiMove(p, dt) {
    const goal = opponentGoal(p.team);
    const ownGoalX = goalX(p.team);
    const chase = nearestTeammateToBall(p.team);
    const hasBall = chase.player === p && chase.dist < PLAYER.kickRange;
    const ballDist = dist(p.x, p.y, ball.x, ball.y);

    if (p.role === 'gk') {
      const mouthY = clamp(ball.y, MOUTH_TOP + 14, MOUTH_BOTTOM - 14);
      const rush = ballDist < 200 && Math.abs(ball.x - ownGoalX) < 230;
      if (rush) steer(p, ball.x + ball.vx * 0.15, ball.y + ball.vy * 0.15, PLAYER.gkSpeed, dt);
      else steer(p, ownGoalX + TEAMS[p.team].attack * 26, mouthY, PLAYER.aiSpeed, dt);
      return;
    }

    if (chase.player === p) {
      // Chaser: go to the ball, slightly ahead of it. Blue presses harder: sprint when far.
      const chaseSpeed = p.team === 'blue' && ballDist > 120 ? PLAYER.aiSpeed * 1.12 : PLAYER.aiSpeed;
      if (hasBall) {
        const gd = dist(ball.x, ball.y, goal.x, goal.y);
        if (gd < 340) {
          // Shoot at the far corner.
          const aimY = CENTRE.y + (ball.y > CENTRE.y ? -1 : 1) * (GOAL.mouth / 2 - 18);
          kickBall(p, goal.x, aimY, 780);
          return;
        }
        // Dribble: get behind the ball relative to the goal, then push through it.
        const gdx = goal.x - ball.x;
        const gdy = goal.y - ball.y;
        const gl = Math.hypot(gdx, gdy) || 1;
        const behindX = ball.x - (gdx / gl) * 26;
        const behindY = ball.y - (gdy / gl) * 26;
        if (dist(p.x, p.y, behindX, behindY) > 12) steer(p, behindX, behindY, chaseSpeed, dt);
        else steer(p, goal.x, goal.y, chaseSpeed, dt);
        return;
      }
      steer(p, ball.x + ball.vx * 0.18, ball.y + ball.vy * 0.18, chaseSpeed, dt);
      return;
    }

    // Support: hold a shifted home spot — push up when we have the ball, drop when defending.
    // The nearest support player makes a forward run into open space when we have the ball.
    const weHaveIt = nearestTeammateToBall(p.team).dist < 60;
    const shift = weHaveIt ? 0.3 : -0.08;
    let tx = p.homeX + TEAMS[p.team].attack * shift * PITCH.width + (ball.x - CENTRE.x) * 0.12;
    let ty = p.homeY + (ball.y - CENTRE.y) * 0.28;
    let supportSpeed = PLAYER.aiSpeed * 0.85;
    if (weHaveIt && p.role !== 'gk') {
      let closest = null;
      let closestD = Infinity;
      for (const mate of players) {
        if (mate.team !== p.team || mate.role === 'gk' || mate === chase.player) continue;
        const d = dist(mate.x, mate.y, ball.x, ball.y);
        if (d < closestD) { closestD = d; closest = mate; }
      }
      if (closest === p) {
        tx = p.homeX + TEAMS[p.team].attack * 0.42 * PITCH.width;
        ty = p.homeY * 0.4 + ball.y * 0.6;
        supportSpeed = PLAYER.aiSpeed;
      }
    }
    steer(p, clamp(tx, PITCH.x + 20, PITCH.x + PITCH.width - 20), clamp(ty, PITCH.y + 20, PITCH.y + PITCH.height - 20), supportSpeed, dt);
  }

  function kickBall(p, aimX, aimY, power) {
    if (p.kickCd > 0) return false;
    if (dist(p.x, p.y, ball.x, ball.y) > PLAYER.kickRange) return false;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * power + p.vx * 0.4;
    ball.vy = (dy / d) * power + p.vy * 0.4;
    const bs = Math.hypot(ball.vx, ball.vy);
    if (bs > BALL.maxSpeed) {
      ball.vx = (ball.vx / bs) * BALL.maxSpeed;
      ball.vy = (ball.vy / bs) * BALL.maxSpeed;
    }
    p.kickCd = PLAYER.kickCooldown;
    p.kickAnim = 0.28;
    return true;
  }

  /** Pass to the nearest teammate, leading them by their motion. */
  function passBall(p) {
    if (p.kickCd > 0) return false;
    if (dist(p.x, p.y, ball.x, ball.y) > PLAYER.kickRange) return false;
    let best = null;
    let bestD = Infinity;
    for (const mate of players) {
      if (mate.team !== p.team || mate === p) continue;
      const d = dist(p.x, p.y, mate.x, mate.y);
      if (d < bestD) { bestD = d; best = mate; }
    }
    if (!best) return false;
    const aimX = best.x + best.vx * 0.28;
    const aimY = best.y + best.vy * 0.28;
    const dx = aimX - p.x;
    const dy = aimY - p.y;
    const d = Math.hypot(dx, dy) || 1;
    ball.vx = (dx / d) * PLAYER.passPower + p.vx * 0.3;
    ball.vy = (dy / d) * PLAYER.passPower + p.vy * 0.3;
    p.kickCd = PLAYER.kickCooldown;
    p.kickAnim = 0.28;
    return true;
  }

  function bounceBallOffPosts() {
    const posts = [
      { x: PITCH.x, y: MOUTH_TOP },
      { x: PITCH.x, y: MOUTH_BOTTOM },
      { x: PITCH.x + PITCH.width, y: MOUTH_TOP },
      { x: PITCH.x + PITCH.width, y: MOUTH_BOTTOM },
    ];
    for (const post of posts) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const d = Math.hypot(dx, dy);
      const min = BALL_R + GOAL.post;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = post.x + nx * min;
        ball.y = post.y + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= (1 + BALL.bounce) * dot * nx;
          ball.vy -= (1 + BALL.bounce) * dot * ny;
        }
      }
    }
  }

  function stepBall(dt) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    const damp = Math.exp(-BALL.damping * dt);
    ball.vx *= damp;
    ball.vy *= damp;

    // Goal mouths first: crossing the line inside the mouth is a goal.
    if (ball.x - BALL_R < PITCH.x && ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM) return 'blue';
    if (ball.x + BALL_R > PITCH.x + PITCH.width && ball.y > MOUTH_TOP && ball.y < MOUTH_BOTTOM) return 'red';
    // Walls everywhere else.
    if (ball.y - BALL_R < PITCH.y) { ball.y = PITCH.y + BALL_R; ball.vy = Math.abs(ball.vy) * BALL.bounce; }
    if (ball.y + BALL_R > PITCH.y + PITCH.height) { ball.y = PITCH.y + PITCH.height - BALL_R; ball.vy = -Math.abs(ball.vy) * BALL.bounce; }
    if (ball.x - BALL_R < PITCH.x) { ball.x = PITCH.x + BALL_R; ball.vx = Math.abs(ball.vx) * BALL.bounce; }
    if (ball.x + BALL_R > PITCH.x + PITCH.width) { ball.x = PITCH.x + PITCH.width - BALL_R; ball.vx = -Math.abs(ball.vx) * BALL.bounce; }
    bounceBallOffPosts();
    return null;
  }

  function collidePlayersBall() {
    for (const p of players) {
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R + BALL_R;
      if (d > 0 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        ball.x = p.x + nx * min;
        ball.y = p.y + ny * min;
        // Dribble: the ball takes most of the player's motion plus a nudge ahead.
        const along = p.vx * nx + p.vy * ny;
        if (along > 0) {
          ball.vx += nx * along * 0.7;
          ball.vy += ny * along * 0.7;
        }
        ball.vx += nx * 30;
        ball.vy += ny * 30;
        const bs = Math.hypot(ball.vx, ball.vy);
        if (bs > BALL.maxSpeed) {
          ball.vx = (ball.vx / bs) * BALL.maxSpeed;
          ball.vy = (ball.vy / bs) * BALL.maxSpeed;
        }
      }
    }
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER_R * 2 - 2;
        if (d > 0 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function clampPlayers() {
    for (const p of players) {
      p.x = clamp(p.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.width - PLAYER_R);
      p.y = clamp(p.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.height - PLAYER_R);
      if (p.role === 'gk') {
        // Keepers stay in their own third.
        if (p.team === 'red') p.x = Math.min(p.x, PITCH.x + PITCH.width * 0.3);
        else p.x = Math.max(p.x, PITCH.x + PITCH.width * 0.7);
      }
    }
  }

  /**
   * One fixed step. `input` is {mx, my, kick, sprint, aimX, aimY} for the controlled
   * (red) player; with `harmless` set (the title screen's backdrop) the clock never runs
   * and the goal mouths act as walls, so the demo never scores or ends.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;

    if (state.phase === PHASE_GOAL) {
      state.goalTimer -= dt;
      updateParticles(dt);
      for (const p of players) {
        if (p.team === state.goalTeam && dist(p.x, p.y, ball.x, ball.y) > 70) {
          // Celebration run: teammates hurry toward the goal to join the scorer,
          // then jump in place once they arrive. Positions reset at kickoff, so
          // this is a visual flourish with no effect on play.
          steer(p, ball.x, ball.y, PLAYER.aiSpeed, dt);
        } else {
          p.vx *= Math.max(0, 1 - 6 * dt);
          p.vy *= Math.max(0, 1 - 6 * dt);
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.x = clamp(p.x, PITCH.x + PLAYER_R, PITCH.x + PITCH.width - PLAYER_R);
        p.y = clamp(p.y, PITCH.y + PLAYER_R, PITCH.y + PITCH.height - PLAYER_R);
        p.speed = Math.hypot(p.vx, p.vy);
        if (p.speed > 20) {
          p.faceX = p.vx / p.speed;
          p.faceY = p.vy / p.speed;
          p.runPhase += p.speed * dt * 0.045 * p.stride;
        }
      }
      if (state.goalTimer <= 0) {
        state.kickoffTeam = state.goalTeam === 'red' ? 'blue' : 'red';
        state.phase = PHASE_PLAY;
        resetPositions(state.kickoffTeam);
      }
      return 0;
    }
    if (state.phase === PHASE_OVER) return 0;

    if (!harmless) {
      state.clock -= dt;
      if (state.clock <= 0) {
        state.clock = 0;
        state.phase = PHASE_OVER;
        return EVENT_OVER;
      }
    }

    // Auto-switch the controlled red player to the outfield player nearest the ball.
    state.switchTimer -= dt;
    if (state.switchTimer <= 0) {
      state.switchTimer = 0.25;
      const current = players[state.controlledIndex];
      if (dist(current.x, current.y, ball.x, ball.y) > 34) setControlled(nearestRedToBall());
    }

    for (const p of players) {
      if (p.kickCd > 0) p.kickCd -= dt;
      if (p.kickAnim > 0) p.kickAnim -= dt;
      if (p.controlled && !harmless) {
        const len = Math.hypot(input.mx, input.my);
        const max = input.sprint ? PLAYER.sprintSpeed : PLAYER.maxSpeed;
        if (len > 0.01) {
          p.vx += (input.mx / len) * PLAYER.accel * dt;
          p.vy += (input.my / len) * PLAYER.accel * dt;
          p.faceX = input.mx / len;
          p.faceY = input.my / len;
        } else {
          p.vx *= Math.max(0, 1 - 10 * dt);
          p.vy *= Math.max(0, 1 - 10 * dt);
        }
        const sp = Math.hypot(p.vx, p.vy);
        if (sp > max) {
          p.vx = (p.vx / sp) * max;
          p.vy = (p.vy / sp) * max;
        }
        if (input.kick) {
          const aim = input.aimX !== undefined
            ? { x: input.aimX, y: input.aimY }
            : { x: p.x + p.faceX * 100, y: p.y + p.faceY * 100 };
          if (kickBall(p, aim.x, aim.y, input.sprint ? PLAYER.kickPowerSprint : PLAYER.kickPower)) events |= EVENT_KICK;
        }
        if (input.pass) {
          if (passBall(p)) events |= EVENT_PASS;
        }
      } else {
        aiMove(p, dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.speed = Math.hypot(p.vx, p.vy);
      // Face the way the player is moving (visual only: kick aim is passed explicitly).
      if (p.speed > 20) {
        p.faceX = p.vx / p.speed;
        p.faceY = p.vy / p.speed;
      }
      if (p.speed > 20) p.runPhase += p.speed * dt * 0.045 * p.stride;
    }

    separatePlayers();
    clampPlayers();
    collidePlayersBall();

    if (harmless) {
      // Demo backdrop: goal mouths are walls, so nothing scores.
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const damp = Math.exp(-BALL.damping * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      if (ball.x - BALL_R < PITCH.x) { ball.x = PITCH.x + BALL_R; ball.vx = Math.abs(ball.vx) * BALL.bounce; }
      if (ball.x + BALL_R > PITCH.x + PITCH.width) { ball.x = PITCH.x + PITCH.width - BALL_R; ball.vx = -Math.abs(ball.vx) * BALL.bounce; }
      if (ball.y - BALL_R < PITCH.y) { ball.y = PITCH.y + BALL_R; ball.vy = Math.abs(ball.vy) * BALL.bounce; }
      if (ball.y + BALL_R > PITCH.y + PITCH.height) { ball.y = PITCH.y + PITCH.height - BALL_R; ball.vy = -Math.abs(ball.vy) * BALL.bounce; }
      return 0;
    }

    const scorer = stepBall(dt);
    if (scorer) {
      state.score[scorer] += 1;
      state.goalTeam = scorer;
      state.phase = PHASE_GOAL;
      state.goalTimer = GOAL_PAUSE;
      spawnConfetti(ball.x, ball.y);
      ball.vx = 0;
      ball.vy = 0;
      ball.x = scorer === 'red' ? PITCH.x + PITCH.width - 30 : PITCH.x + 30;
      ball.y = CENTRE.y;
      events |= EVENT_GOAL;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}

/**
 * Autopilot input for the controlled (red) player: chase the ball, dribble it toward the
 * blue goal from behind, and shoot at the far corner once in range. Used by the screenshot
 * scenes and the title backdrop.
 */
export function autopilotInput(state) {
  const me = state.players[state.controlledIndex];
  const ball = state.ball;
  const goal = { x: PITCH.x + PITCH.width, y: CENTRE.y };
  const gdx = goal.x - ball.x;
  const gdy = goal.y - ball.y;
  const gl = Math.hypot(gdx, gdy) || 1;
  const dMe = dist(me.x, me.y, ball.x, ball.y);
  const kick = dMe < PLAYER.kickRange * 0.85 && gl < 360;
  let tx;
  let ty;
  if (dMe < 46 && gl >= 360) {
    // Dribbling: get behind the ball, then push it toward the goal.
    const behindX = ball.x - (gdx / gl) * 26;
    const behindY = ball.y - (gdy / gl) * 26;
    if (dist(me.x, me.y, behindX, behindY) > 12) {
      tx = behindX;
      ty = behindY;
    } else {
      tx = goal.x;
      ty = goal.y;
    }
  } else {
    // Chase the ball with a lead.
    tx = ball.x + ball.vx * 0.22;
    ty = ball.y + ball.vy * 0.22;
  }
  const dx = tx - me.x;
  const dy = ty - me.y;
  const d = Math.hypot(dx, dy);
  const aimY = CENTRE.y + (ball.y > CENTRE.y ? -28 : 28);
  return {
    mx: d > 4 ? dx / d : 0,
    my: d > 4 ? dy / d : 0,
    kick,
    sprint: d > 140,
    aimX: goal.x,
    aimY,
  };
}
