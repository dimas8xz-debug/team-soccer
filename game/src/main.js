// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { autopilotInput, createWorld, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS } from './world.js';
import { ACTION_CONFIRM, ACTION_KICK, ACTION_PASS, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { playClick, playGoal, playKick, playPass } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // For automated play-tests: the live state and screen, read from the page.
  window.__game = {
    state: world.state,
    screen() { return screen; },
    best() { return best; },
  };

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    playClick();
    announce('Pertandingan dimulai. Cetak gol ke gawang Biru!');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score.red > best) {
      best = world.state.score.red;
      saveBest(best);
    }
    const result = world.state.score.red > world.state.score.blue ? 'Menang' : world.state.score.red < world.state.score.blue ? 'Kalah' : 'Seri';
    announce(`Pertandingan berakhir. ${result}, Merah ${world.state.score.red} - ${world.state.score.blue} Biru. Gol terbanyak ${best}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Lanjut.');
    }
  }

  function step(kick, pass) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, autopilotInput(world.state), true);
      return;
    }
    const move = input.move();
    const events = world.step(STEP, { mx: move.x, my: move.y, kick, pass, sprint: input.sprint() }, false);
    if (events & EVENT_GOAL) {
      playGoal();
      const team = world.state.goalTeam === 'red' ? 'Merah' : 'Biru';
      announce(`Gol! ${team} mencetak gol. Merah ${world.state.score.red} - ${world.state.score.blue} Biru.`);
    } else if (events & EVENT_KICK) {
      playKick();
    } else if (events & EVENT_PASS) {
      playPass();
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      const kick = (actions & ACTION_KICK) !== 0;
      const pass = (actions & ACTION_PASS) !== 0;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(kick, pass);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });

  announce('Team Soccer. Tekan Spasi atau klik untuk mulai.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
