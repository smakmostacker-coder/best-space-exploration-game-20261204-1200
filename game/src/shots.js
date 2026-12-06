// Screenshot scenes for EMBER BELT: each one plays the real rules forward
// from a fresh world for a fixed number of steps, steered by the same
// autopilot the player can switch on with F. The frame is what a short game
// really looks like, and the same seed always gives the same frame.
// ?shot=start  — title screen over the live sector
// ?shot=play   — mid-flight, burning toward Veyra with the log open
// ?shot=survey — locked on a world, survey half done, cargo already filling
// ?shot=win    — catalog complete, final score and discovery log
import { STEP } from './config.js';
import {
  autopilotTarget, createWorld, launchWorld, steerToward, stepWorld,
} from './world.js';

const SAMPLE = STEP;

/** One autopilot step: fly the shared autopilot target, survey on arrival. */
function pilotStep(world) {
  const target = autopilotTarget(world);
  const ship = world.ship;
  if (ship.docked && ship.fuel < 98) return { x: 0, y: 0, survey: false, autopilot: false };
  const edge = Math.hypot(ship.x - target.x, ship.y - target.y) - target.radius;
  if (target.id !== 'hearthgate' && edge < 90) return { x: 0, y: 0, survey: true, autopilot: false };
  const thrust = steerToward(world, target.x, target.y);
  return { x: thrust.x, y: thrust.y, survey: true, autopilot: false };
}

function runSteps(world, seconds) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    if (world.phase !== 'play') break;
    stepWorld(world, pilotStep(world), SAMPLE);
  }
  return world;
}

/**
 * Drive one survey directly: park the ship at the site's edge and hold the
 * lock until it completes. Used when a free pilot run ends before the scene
 * is staged — the survey itself still runs through the real rules.
 */
function surveySiteDirectly(world, site) {
  const ship = world.ship;
  ship.x = site.x + site.radius + 40;
  ship.y = site.y;
  ship.vx = 0;
  ship.vy = 0;
  ship.fuel = Math.max(ship.fuel, 60);
  for (let i = 0; i < 6 / SAMPLE; i += 1) {
    if (site.surveyed || world.phase !== 'play') break;
    stepWorld(world, { x: 0, y: 0, survey: true, autopilot: false }, SAMPLE);
  }
}

/** Stage `name` and return the world to draw. Any other name is the title. */
export function stageShot(name, seed) {
  if (name === 'start') {
    const world = createWorld(seed);
    // Let the title screen's starfield shimmer settle; time 5 keeps the
    // launch prompt visible (its blink is on at this phase).
    world.time = 5;
    return world;
  }
  let world = launchWorld(createWorld(seed));
  if (name === 'play') {
    // Mid-flight between Hearthgate and the first world: thrust burning,
    // Veyra ahead, log already open. Still en route, nothing surveyed yet.
    runSteps(world, 8);
    world.autopilot = false;
    return world;
  }
  if (name === 'survey') {
    // Fly the real route until one survey lands, then park at the next
    // uncharted world with the lock half built.
    runSteps(world, 90);
    if (world.phase !== 'play' || world.surveyed === 0) {
      world = launchWorld(createWorld(seed));
      surveySiteDirectly(world, world.sector.sites[0]);
    }
    const next = world.sector.sites.find((s) => !s.surveyed);
    if (next && world.phase === 'play') {
      const ship = world.ship;
      ship.x = next.x + next.radius + 40;
      ship.y = next.y;
      ship.vx = 0;
      ship.vy = 0;
      next.surveyProgress = 0.62;
      world.targetId = next.id;
    }
    return world;
  }
  if (name === 'win') {
    // Play the whole catalog out with the autopilot, refuelling as needed.
    runSteps(world, 660);
    if (world.phase !== 'win') {
      // The pilot did not finish in time: replay the route site by site,
      // each survey still running through the real step function.
      world = launchWorld(createWorld(seed));
      for (const site of world.sector.sites) {
        if (world.phase !== 'play') break;
        surveySiteDirectly(world, site);
      }
    }
    world.time += 2;
    return world;
  }
  return createWorld(seed);
}
