// EMBER BELT entry point: the loop, the screens, and the wiring between
// input, world, sound and renderer. Runs on a fixed 1/60 s step with an
// accumulator, so play speed never depends on the frame rate.
import { SEED, STEP, VIEW_H, VIEW_W } from './config.js';
import { createWorld, launchWorld, stepWorld } from './world.js';
import { createInput, takeClick, takePresses, thrustVector } from './input.js';
import { fitCanvas, render } from './render.js';
import { stageShot } from './shots.js';
import {
  isMuted, setMuted, setThrustHum, soundClick, soundDock, soundHit,
  soundLose, soundSurveyDone, soundSurveyTick, soundWin, unlockAudio,
} from './audio.js';
import { EVENT_DOCKED, EVENT_HIT, EVENT_LOSE, EVENT_SURVEYED, EVENT_WIN } from './world.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const errorsBox = document.getElementById('errors');

// Any runtime error is reported here as well as to the console, so a
// headless play-test can see it in the dumped DOM.
window.addEventListener('error', (event) => {
  if (errorsBox) errorsBox.textContent += `ERROR: ${event.message}\n`;
});
window.addEventListener('unhandledrejection', (event) => {
  if (errorsBox) errorsBox.textContent += `REJECTION: ${event.reason}\n`;
});

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : SEED;

let world = shotName ? stageShot(shotName, seed) : createWorld(seed);
let paused = false;
let lastSurveyTick = 0;
let ctx = fitCanvas(canvas);

window.addEventListener('resize', () => {
  ctx = fitCanvas(canvas);
});

const input = createInput(canvas);

function announce(text) {
  if (status) status.textContent = text;
}

/** Which site, if any, a view-space click lands on (generous radius). */
function siteAtClick(world, vx, vy) {
  // Convert the view click back into world coordinates through the camera.
  const ship = world.ship;
  const camX = Math.min(4600 - VIEW_W, Math.max(0, ship.x - VIEW_W / 2));
  const camY = Math.min(3200 - VIEW_H, Math.max(0, ship.y - VIEW_H / 2));
  const wx = vx + camX;
  const wy = vy + camY;
  let best = null;
  let bestD = Infinity;
  const targets = [...world.sector.sites, world.sector.station];
  for (const t of targets) {
    const d = Math.hypot(wx - t.x, wy - t.y) - t.radius;
    if (d < bestD) { bestD = d; best = t; }
  }
  return bestD < 40 ? best : null;
}

function handlePresses() {
  const presses = takePresses(input);
  if (presses.has('mute')) {
    setMuted(!isMuted());
    announce(isMuted() ? 'Sound off.' : 'Sound on.');
  }
  if (presses.has('pause') && world.phase === 'play') {
    paused = !paused;
    announce(paused ? 'Paused.' : 'Resumed.');
  }
  if (presses.has('restart') && world.phase !== 'title') {
    world = launchWorld(createWorld(seed));
    paused = false;
    announce('New run launched.');
  }
  if (world.phase === 'title' && (presses.has('confirm') || input.clicked)) {
    input.clicked = null;
    unlockAudio();
    soundClick();
    world = launchWorld(world);
    announce('Launched. Chart all six sites before the clock runs out.');
  }
  if ((world.phase === 'win' || world.phase === 'lose') && presses.has('restart')) {
    world = launchWorld(createWorld(seed));
    paused = false;
  }
  if (world.phase === 'play' && presses.has('autopilot')) {
    world.autopilot = !world.autopilot;
    if (world.autopilot && !world.targetId) {
      const next = world.sector.sites.find((s) => !s.surveyed);
      if (next) world.targetId = next.id;
    }
    soundClick();
    announce(world.autopilot ? 'Autopilot on.' : 'Autopilot off.');
  }
}

function handleClick() {
  const click = takeClick(input);
  if (!click || world.phase !== 'play') return;
  unlockAudio();
  const hit = siteAtClick(world, click.x, click.y);
  if (hit) {
    if (hit.id === 'hearthgate') {
      world.targetId = null;
      world.autopilot = true;
      announce('Autopilot: returning to Hearthgate to refuel.');
    } else {
      world.targetId = hit.id;
      announce(`Target set: ${hit.name}. Press F for autopilot.`);
    }
    soundClick();
  }
}

function reactToEvents(events) {
  if (events & EVENT_SURVEYED) {
    soundSurveyDone();
    announce('Survey complete.');
  }
  if (events & EVENT_DOCKED) soundDock();
  if (events & EVENT_HIT) {
    soundHit();
    setThrustHum(false);
  }
  if (events & EVENT_WIN) {
    soundWin();
    setThrustHum(false);
    announce(`Catalog complete. Score ${world.score}.`);
  }
  if (events & EVENT_LOSE) {
    soundLose();
    setThrustHum(false);
    announce(`Mission lost. ${world.endReason}`);
  }
}

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25; // tab was away; never spiral

  // A staged screenshot scene (?shot=...) is a frozen frame of the real
  // rules: render it exactly as staged, never let the live loop drift it.
  if (shotName) {
    render(ctx, world, false);
    return;
  }

  handlePresses();
  handleClick();

  if (world.phase === 'play' && !paused) {
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 8) {
      const controls = {
        ...thrustVector(input),
        survey: input.keys.has('survey'),
        autopilot: false,
      };
      const events = stepWorld(world, controls, STEP);
      reactToEvents(events);
      acc -= STEP;
      guard += 1;
    }
    if (guard >= 8) acc = 0;
    // Survey tick sound while a lock is building.
    const lockSite = world.sector.sites.find((s) => s.surveyProgress > 0 && !s.surveyed);
    if (lockSite && world.time - lastSurveyTick > 0.5) {
      lastSurveyTick = world.time;
      soundSurveyTick();
    }
    setThrustHum(world.ship.thrusting && !paused);
  } else if (world.phase === 'title') {
    // The title screen's sky keeps shimmering.
    world.time += dt;
    setThrustHum(false);
  } else {
    setThrustHum(false);
  }

  render(ctx, world, paused);
}

requestAnimationFrame(frame);
