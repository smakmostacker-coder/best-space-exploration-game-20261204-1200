// EMBER BELT world: the whole game state and one fixed step of it.
// No drawing here, no input here — step(dt, controls) advances the ship,
// the survey, the clock and the log, and reports what happened as events.
import {
  ASTEROIDS, MISSION_SECONDS, SCORE, SECTOR_H, SECTOR_W, SHIP,
} from './config.js';
import { buildSector } from './sector.js';

export const EVENT_SURVEYED = 1;
export const EVENT_DOCKED = 2;
export const EVENT_HIT = 4;
export const EVENT_STRANDED = 8;
export const EVENT_WIN = 16;
export const EVENT_LOSE = 32;
export const EVENT_LOW_FUEL = 64;

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_WIN = 'win';
export const PHASE_LOSE = 'lose';

const LOG_CAP = 40;

/** Fresh world: ship parked at Hearthgate, clock full, log open. */
export function createWorld(seed) {
  const sector = buildSector(seed);
  return {
    seed,
    sector,
    phase: PHASE_TITLE,
    time: 0, // seconds since launch
    clock: MISSION_SECONDS, // seconds left on the mission
    ship: {
      x: sector.station.x,
      y: sector.station.y - sector.station.radius - 60,
      vx: 0, vy: 0,
      angle: -Math.PI / 2,
      thrusting: false,
      fuel: SHIP.fuelMax,
      hull: SHIP.hullMax,
      docked: false,
      invulnerable: 0,
    },
    cargo: { helium3: 0, xenocryst: 0, ice: 0, relic: 0 },
    surveyed: 0,
    targetId: null, // site id the player marked with a mouse click
    autopilot: false,
    log: [],
    score: 0,
    endReason: '',
    lowFuelWarned: false,
    timeScale: 1,
  };
}

export function cargoTotal(cargo) {
  return cargo.helium3 + cargo.xenocryst + cargo.ice + cargo.relic;
}

export function sitesLeft(world) {
  return world.sector.sites.filter((s) => !s.surveyed).length;
}

function log(world, text, kind = 'info') {
  world.log.push({ t: world.time, text, kind });
  if (world.log.length > LOG_CAP) world.log.shift();
}

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export { fmtClock };

/** Distance from the ship to a site's edge (negative when overlapping). */
function edgeDistance(ship, site) {
  return Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
}

export function nearestSite(world) {
  let best = null;
  let bestD = Infinity;
  for (const site of world.sector.sites) {
    const d = edgeDistance(world.ship, site);
    if (d < bestD) { bestD = d; best = site; }
  }
  return { site: best, distance: bestD };
}

/** The site currently in survey range, if the ship is slow enough to lock. */
export function surveyableSite(world) {
  const { site, distance } = nearestSite(world);
  if (!site || site.surveyed) return null;
  const speed = Math.hypot(world.ship.vx, world.ship.vy);
  if (distance > SHIP.surveyRange || speed > SHIP.surveySpeed) return null;
  return site;
}

/** Steer the ship toward a point: used by the autopilot and the screenshot pilot. */
export function steerToward(world, tx, ty) {
  const ship = world.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return { x: 0, y: 0 };
  // Slow down as we arrive so the survey lock can catch.
  const want = Math.min(SHIP.maxSpeed, dist * 0.9);
  let wvx = (dx / dist) * want;
  let wvy = (dy / dist) * want;
  // Push away from nearby asteroids so a straight lane through a belt
  // does not end in a battering: the rock's shove fades with distance,
  // and the ship sheds speed while rocks are close.
  let rockNear = false;
  for (const rock of world.sector.asteroids) {
    const rx = ship.x - rock.x;
    const ry = ship.y - rock.y;
    const rd = Math.hypot(rx, ry);
    if (rd < 230 && rd > 0.01) {
      rockNear = true;
      const push = (1 - rd / 230) * 420;
      wvx += (rx / rd) * push;
      wvy += (ry / rd) * push;
    }
  }
  if (rockNear) {
    // Ease off the throttle inside a belt: a slower ship turns in time.
    wvx *= 0.55;
    wvy *= 0.55;
  }
  const ax = (wvx - ship.vx) * 2.2;
  const ay = (wvy - ship.vy) * 2.2;
  const mag = Math.hypot(ax, ay) || 1;
  const clamp = SHIP.thrust;
  const scale = Math.min(1, clamp / mag);
  return { x: ax * scale / SHIP.thrust, y: ay * scale / SHIP.thrust };
}

/** Where the autopilot flies: the nearest uncharted site, or Hearthgate when the tank is low. */
export function autopilotTarget(world) {
  const ship = world.ship;
  if (ship.fuel < 38) return world.sector.station;
  return world.sector.sites.find((s) => s.id === world.targetId && !s.surveyed)
    ?? world.sector.sites.find((s) => !s.surveyed)
    ?? world.sector.station;
}

function applyThrust(world, cx, cy, dt) {
  const ship = world.ship;
  const mag = Math.hypot(cx, cy);
  if (mag < 0.05 || ship.fuel <= 0) { ship.thrusting = false; return; }
  const nx = cx / (mag || 1);
  const ny = cy / (mag || 1);
  ship.vx += nx * SHIP.thrust * Math.min(1, mag) * dt;
  ship.vy += ny * SHIP.thrust * Math.min(1, mag) * dt;
  ship.angle = Math.atan2(ny, nx);
  ship.thrusting = true;
  ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * Math.min(1, mag) * dt);
  if (ship.fuel <= 20 && !world.lowFuelWarned) {
    world.lowFuelWarned = true;
    log(world, 'FUEL LOW — burn carefully, or dock at Hearthgate to refuel.', 'warn');
  }
  if (ship.fuel > 25) world.lowFuelWarned = false;
}

function finishSurvey(world, site) {
  site.surveyed = true;
  site.surveyProgress = 0;
  world.surveyed += 1;
  const parts = [];
  for (const [kind, amount] of Object.entries(site.found)) {
    world.cargo[kind] += amount;
    parts.push(`+${amount} ${kind === 'helium3' ? 'He-3' : kind === 'xenocryst' ? 'Xenocryst' : kind === 'ice' ? 'Ice' : 'Relics'}`);
  }
  log(world, `SURVEYED ${site.name} — ${parts.join(' · ')}`, 'good');
  log(world, site.blurb, 'info');
  if (world.surveyed === world.sector.sites.length) {
    world.score = scoreWorld(world);
    world.phase = PHASE_WIN;
    world.endReason = 'Survey catalog complete — every site in the Ember Belt charted.';
    log(world, 'CATALOG COMPLETE. Mission accomplished — return to Hearthgate.', 'good');
    return EVENT_SURVEYED | EVENT_WIN;
  }
  return EVENT_SURVEYED;
}

export function scoreWorld(world) {
  return world.surveyed * SCORE.perSite
    + cargoTotal(world.cargo) * SCORE.perResource
    + Math.floor(world.clock) * SCORE.perSecondLeft
    + Math.floor(world.ship.hull) * SCORE.perHull;
}

function collideAsteroids(world, dt) {
  const ship = world.ship;
  if (ship.invulnerable > 0) return 0;
  for (const rock of world.sector.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const d = Math.hypot(dx, dy);
    const min = rock.radius + SHIP.radius;
    if (d >= min || d === 0) continue;
    ship.hull = Math.max(0, ship.hull - ASTEROIDS.hitDamage);
    ship.invulnerable = 2.0;
    const nx = dx / d;
    const ny = dy / d;
    ship.vx = nx * 220 * ASTEROIDS.bounce + rock.vx;
    ship.vy = ny * 220 * ASTEROIDS.bounce + rock.vy;
    ship.x = rock.x + nx * (min + 2);
    ship.y = rock.y + ny * (min + 2);
    log(world, `HULL HIT — asteroid strike, −${ASTEROIDS.hitDamage} hull.`, 'bad');
    if (ship.hull <= 0) {
      world.phase = PHASE_LOSE;
      world.endReason = 'Hull breached in the asteroid belt. The Kestrel-9 is lost.';
      world.score = scoreWorld(world);
      return EVENT_HIT | EVENT_LOSE;
    }
    return EVENT_HIT;
  }
  return 0;
}

/**
 * Advance the world one fixed step. `controls` is {x, y, survey, autopilot}
 * with x/y a thrust vector in [-1, 1]. Returns an event bitmask.
 */
export function stepWorld(world, controls, dt) {
  if (world.phase !== PHASE_PLAY) return 0;
  let events = 0;
  const ship = world.ship;

  world.time += dt;
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = PHASE_LOSE;
    world.endReason = `Mission clock ran out with ${sitesLeft(world)} site${sitesLeft(world) === 1 ? '' : 's'} uncharted.`;
    world.score = scoreWorld(world);
    log(world, 'MISSION CLOCK EXPIRED.', 'bad');
    return EVENT_LOSE;
  }

  // Autopilot flies toward the marked target (or the nearest unsurveyed site).
  let thrust = { x: controls.x, y: controls.y };
  if (controls.autopilot || world.autopilot) {
    const target = autopilotTarget(world);
    const tDist = target.id === 'hearthgate'
      ? Math.hypot(ship.x - target.x, ship.y - target.y) - target.radius
      : edgeDistance(ship, target);
    if (ship.docked && ship.fuel < 98) {
      thrust = { x: 0, y: 0 }; // hold at the station until the tank is full
    } else if (target.id !== 'hearthgate' && tDist < 90) {
      thrust = { x: 0, y: 0 }; // hover at the site's edge; the survey lock does the rest
    } else {
      thrust = steerToward(world, target.x, target.y);
    }
  }
  applyThrust(world, thrust.x, thrust.y, dt);

  // Drag and the sector's edge.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x = Math.min(SECTOR_W - 20, Math.max(20, ship.x + ship.vx * dt));
  ship.y = Math.min(SECTOR_H - 20, Math.max(20, ship.y + ship.vy * dt));
  if (ship.invulnerable > 0) ship.invulnerable -= dt;

  // Docking at Hearthgate: refuel and repair while slow and close.
  const st = world.sector.station;
  const stDist = Math.hypot(ship.x - st.x, ship.y - st.y) - st.radius;
  const stSpeed = Math.hypot(ship.vx, ship.vy);
  const wasDocked = ship.docked;
  ship.docked = stDist < SHIP.dockRange && stSpeed < SHIP.dockSpeed;
  if (ship.docked && !wasDocked) {
    events |= EVENT_DOCKED;
    log(world, 'DOCKED at Hearthgate — refuelling and repairing.', 'good');
  }
  if (ship.docked) {
    ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
    ship.hull = Math.min(SHIP.hullMax, ship.hull + SHIP.repairRate * dt);
  }

  // Survey: hold still near an uncharted site and the lock builds.
  const site = surveyableSite(world);
  for (const s of world.sector.sites) {
    if (s !== site) s.surveyProgress = Math.max(0, s.surveyProgress - dt * 0.5);
  }
  if (site && (controls.survey || world.autopilot || controls.autopilot)) {
    site.surveyProgress += dt / SHIP.surveySeconds;
    if (site.surveyProgress >= 1) events |= finishSurvey(world, site);
  }

  // Asteroids drift; a hit can end the run.
  for (const rock of world.sector.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < 0) rock.x += SECTOR_W;
    if (rock.x > SECTOR_W) rock.x -= SECTOR_W;
    if (rock.y < 0) rock.y += SECTOR_H;
    if (rock.y > SECTOR_H) rock.y -= SECTOR_H;
  }
  events |= collideAsteroids(world, dt);
  if (world.phase !== PHASE_PLAY) return events;

  // Stranded: out of fuel, drifting, too far from the station to dock.
  if (ship.fuel <= 0 && stDist > SHIP.dockRange + 40 && speed < 8) {
    world.phase = PHASE_LOSE;
    world.endReason = 'Out of fuel, adrift between the worlds. No rescue in range.';
    world.score = scoreWorld(world);
    log(world, 'FUEL EXHAUSTED — adrift.', 'bad');
    events |= EVENT_STRANDED | EVENT_LOSE;
  }
  return events;
}

/** Start a fresh run from the title screen. */
export function launchWorld(world) {
  const fresh = createWorld(world.seed);
  fresh.phase = PHASE_PLAY;
  fresh.log.push({ t: 0, text: 'KESTREL-9 launched from Hearthgate. Chart all 6 sites before the clock runs out.', kind: 'info' });
  fresh.log.push({ t: 0, text: 'Thrust: WASD / arrows · Survey: hold E near a site · Target: click a world · Autopilot: F', kind: 'info' });
  return fresh;
}
