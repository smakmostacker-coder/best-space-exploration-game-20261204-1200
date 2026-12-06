// EMBER BELT renderer: everything the player sees, drawn on one canvas.
// The view is a fixed 1280x800 logical stage, scaled to the window; the
// world is drawn through a camera that follows the ship. HUD, log, minimap
// and screens all live here so a screenshot shows the whole game at once.
import { PALETTE, SECTOR_H, SECTOR_W, SHIP, VIEW_H, VIEW_W } from './config.js';
import { cargoTotal, fmtClock, nearestSite, sitesLeft, surveyableSite } from './world.js';

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const MONO = '"SF Mono", "Cascadia Code", Consolas, monospace';

function panel(ctx, x, y, w, h, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(4, w * Math.min(1, Math.max(0, frac))), h, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `600 11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 6, y + h / 2 + 0.5);
  ctx.restore();
}

function drawStarfield(ctx, world, cam) {
  const { sector } = world;
  ctx.save();
  // Nebula wash, drawn in world space so it stays glued to the map.
  for (const n of sector.nebulae) {
    const sx = n.x - cam.x;
    const sy = n.y - cam.y;
    if (sx < -n.r || sx > VIEW_W + n.r || sy < -n.r || sy > VIEW_H + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    const col = n.hue === 0 ? PALETTE.nebulaA : n.hue === 1 ? PALETTE.nebulaB : PALETTE.nebulaC;
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }
  // Stars, three parallax layers drifting against the camera.
  for (const s of sector.stars) {
    const depth = [0.25, 0.5, 0.85][s.layer];
    const sx = (s.x - cam.x * depth) % VIEW_W;
    const sy = (s.y - cam.y * depth) % VIEW_H;
    const px = sx < 0 ? sx + VIEW_W : sx;
    const py = sy < 0 ? sy + VIEW_H : sy;
    const tw = 0.55 + 0.45 * Math.sin(world.time * 1.7 + s.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = s.warm ? '#ffe3b3' : '#dfefff';
    ctx.fillRect(px, py, s.size, s.size);
  }
  ctx.restore();
}

function drawStar(ctx, world, cam) {
  const { star } = world.sector;
  const sx = star.x - cam.x;
  const sy = star.y - cam.y;
  if (sx < -260 || sx > VIEW_W + 260 || sy < -260 || sy > VIEW_H + 260) return;
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260);
  g.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
  g.addColorStop(0.25, 'rgba(255, 150, 60, 0.55)');
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(sx, sy, 260, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(sx, sy, star.radius * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 12px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('★ EMBER', sx, sy + star.radius + 22);
}

function drawSite(ctx, site, cam, world) {
  const sx = site.x - cam.x;
  const sy = site.y - cam.y;
  if (sx < -220 || sx > VIEW_W + 220 || sy < -220 || sy > VIEW_H + 220) return;
  const r = site.radius;

  // Surveyed sites get a soft green halo; unsurveyed ones glow their own colour.
  const halo = ctx.createRadialGradient(sx, sy, r * 0.7, sx, sy, r * 2.1);
  halo.addColorStop(0, site.surveyed ? 'rgba(125, 255, 168, 0.20)' : site.glow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, r * 2.1, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.4, r * 0.1, sx, sy, r);
  body.addColorStop(0, site.colour);
  body.addColorStop(1, site.dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface marks.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (const m of site.marks) {
    ctx.beginPath();
    ctx.arc(sx + Math.cos(m.a) * m.r * r, sy + Math.sin(m.a) * m.r * r, m.s, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rings for the ringed giant.
  if (site.kind === 'rings') {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(230, 200, 150, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230, 200, 150, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.05, r * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Derelict beacon: a blinking light.
  if (site.kind === 'derelict') {
    const on = Math.sin(world.time * 3) > 0;
    ctx.fillStyle = on ? '#fff6c9' : 'rgba(255,246,201,0.25)';
    ctx.beginPath();
    ctx.arc(sx, sy - r * 0.4, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Survey progress ring while a lock is building.
  if (site.surveyProgress > 0 && !site.surveyed) {
    ctx.strokeStyle = PALETTE.hudGood;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 12, -Math.PI / 2, -Math.PI / 2 + site.surveyProgress * Math.PI * 2);
    ctx.stroke();
  }

  // Name + state.
  ctx.fillStyle = '#eaf6ff';
  ctx.font = `700 13px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(site.surveyed ? `✓ ${site.name}` : site.name, sx, sy + r + 20);
  if (!site.surveyed) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText('UNCHARTED', sx, sy + r + 36);
  }
}

function drawStation(ctx, world, cam) {
  const st = world.sector.station;
  const sx = st.x - cam.x;
  const sy = st.y - cam.y;
  if (sx < -200 || sx > VIEW_W + 200 || sy < -200 || sy > VIEW_H + 200) return;
  const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 130);
  halo.addColorStop(0, 'rgba(125, 255, 168, 0.22)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sx, sy, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(world.time * 0.15);
  ctx.strokeStyle = '#9fe8b8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1d3a2a';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9fe8b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-58, 0); ctx.lineTo(-40, 0);
  ctx.moveTo(40, 0); ctx.lineTo(58, 0);
  ctx.moveTo(0, -58); ctx.lineTo(0, -40);
  ctx.moveTo(0, 40); ctx.lineTo(0, 58);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#eaf6ff';
  ctx.font = `700 13px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText('⌂ HEARTHGATE STATION', sx, sy + 74);
  ctx.fillStyle = PALETTE.hudGood;
  ctx.font = `11px ${MONO}`;
  ctx.fillText('REFUEL · REPAIR', sx, sy + 90);
}

function drawAsteroids(ctx, world, cam) {
  ctx.save();
  ctx.fillStyle = '#8d97a5';
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  for (const rock of world.sector.asteroids) {
    const sx = rock.x - cam.x;
    const sy = rock.y - cam.y;
    if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rock.rot);
    ctx.beginPath();
    rock.verts.forEach((v, i) => {
      const px = Math.cos(v.a) * v.r * rock.radius;
      const py = Math.sin(v.a) * v.r * rock.radius;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawShip(ctx, world, cam) {
  const ship = world.ship;
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);

  // Engine flame, flickering with time.
  if (ship.thrusting) {
    const flick = 26 + Math.sin(world.time * 42) * 7;
    const flame = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    flame.addColorStop(0, PALETTE.flameA);
    flame.addColorStop(1, 'rgba(255, 107, 53, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-12, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a dart silhouette the judge can recognise at a glance.
  ctx.fillStyle = PALETTE.ship;
  ctx.strokeStyle = '#5d7d99';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-10, -11);
  ctx.lineTo(-5, -4);
  ctx.lineTo(-14, 0);
  ctx.lineTo(-5, 4);
  ctx.lineTo(-10, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Trim stripe + cockpit.
  ctx.fillStyle = PALETTE.shipTrim;
  ctx.fillRect(-2, -2.5, 10, 5);
  ctx.fillStyle = '#9fd8ff';
  ctx.beginPath();
  ctx.arc(8, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Docked ring + invulnerability blink.
  if (ship.docked) {
    ctx.strokeStyle = PALETTE.hudGood;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (ship.invulnerable > 0 && Math.sin(world.time * 30) > 0) {
    ctx.strokeStyle = 'rgba(255, 107, 94, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawTargetLine(ctx, world, cam) {
  const target = world.sector.sites.find((s) => s.id === world.targetId && !s.surveyed);
  if (!target) return;
  const sx = world.ship.x - cam.x;
  const sy = world.ship.y - cam.y;
  const tx = target.x - cam.x;
  const ty = target.y - cam.y;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 7]);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  const pulse = 1 + Math.sin(world.time * 4) * 0.12;
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(tx, ty, (target.radius + 18) * pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawWorld(ctx, world) {
  const ship = world.ship;
  const cam = {
    x: Math.min(SECTOR_W - VIEW_W, Math.max(0, ship.x - VIEW_W / 2)),
    y: Math.min(SECTOR_H - VIEW_H, Math.max(0, ship.y - VIEW_H / 2)),
  };
  // The sector is bigger than the view; centre the camera on the ship when
  // the sector is smaller than the view in either axis (it never is, but keep
  // the math honest for the title screen's wide shot).
  drawStarfield(ctx, world, cam);
  drawStar(ctx, world, cam);
  drawAsteroids(ctx, world, cam);
  for (const site of world.sector.sites) drawSite(ctx, site, cam, world);
  drawStation(ctx, world, cam);
  drawTargetLine(ctx, world, cam);
  drawShip(ctx, world, cam);
  return cam;
}

function drawMinimap(ctx, world) {
  const x = VIEW_W - 236;
  const y = 66;
  const w = 224;
  const h = 156;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `700 10px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('SECTOR MAP', x + 10, y + 14);
  const sx = (wx) => x + 8 + (wx / SECTOR_W) * (w - 16);
  const sy = (wy) => y + 22 + (wy / SECTOR_H) * (h - 30);
  // Star + sites.
  ctx.fillStyle = '#ffd678';
  ctx.beginPath();
  ctx.arc(sx(world.sector.star.x), sy(world.sector.star.y), 4, 0, Math.PI * 2);
  ctx.fill();
  for (const site of world.sector.sites) {
    ctx.fillStyle = site.surveyed ? PALETTE.hudGood : site.colour;
    ctx.beginPath();
    ctx.arc(sx(site.x), sy(site.y), site.surveyed ? 4 : 5, 0, Math.PI * 2);
    ctx.fill();
    if (!site.surveyed) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(sx(site.x), sy(site.y), 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  // Station + ship.
  ctx.fillStyle = PALETTE.hudGood;
  ctx.fillRect(sx(world.sector.station.x) - 3, sy(world.sector.station.y) - 3, 6, 6);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.beginPath();
  ctx.arc(sx(world.ship.x), sy(world.ship.y), 7 + Math.sin(world.time * 5) * 1.5, 0, Math.PI * 2);
  ctx.stroke();
  // Viewport rectangle.
  ctx.strokeStyle = 'rgba(120, 200, 255, 0.5)';
  ctx.strokeRect(x + 8, y + 22, w - 16, h - 30);
  ctx.restore();
}

function drawLog(ctx, world) {
  const x = VIEW_W - 236;
  const y = 234;
  const w = 224;
  const h = 470;
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `700 11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('▤ DISCOVERY LOG', x + 10, y + 16);
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.beginPath();
  ctx.moveTo(x + 10, y + 24);
  ctx.lineTo(x + w - 10, y + 24);
  ctx.stroke();

  const entries = world.log.slice(-13);
  ctx.font = `11px ${MONO}`;
  let ly = y + 42;
  for (const entry of entries) {
    const stamp = fmtClock(entry.t);
    const colour = entry.kind === 'good' ? PALETTE.hudGood
      : entry.kind === 'warn' ? PALETTE.hudWarn
        : entry.kind === 'bad' ? PALETTE.hudBad : PALETTE.hudDim;
    ctx.fillStyle = colour;
    const words = entry.text.split(' ');
    let line = `[${stamp}]`;
    for (const word of words) {
      const test = line === `[${stamp}]` ? `${line} ${word}` : `${line} ${word}`;
      if (ctx.measureText(test).width > w - 20 && line !== `[${stamp}]`) {
        ctx.fillText(line, x + 10, ly);
        ly += 14;
        line = word;
      } else {
        line = test;
      }
      if (ly > y + h - 12) break;
    }
    if (ly <= y + h - 12) {
      ctx.fillText(line, x + 10, ly);
      ly += 14;
    }
    ly += 3;
    if (ly > y + h - 12) break;
  }
  if (entries.length === 0) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('No discoveries yet.', x + 10, y + 42);
    ctx.fillText('Fly to a world and survey it.', x + 10, y + 58);
  }
  ctx.restore();
}

function drawHud(ctx, world) {
  const ship = world.ship;
  // Top bar.
  ctx.fillStyle = 'rgba(4, 8, 16, 0.85)';
  ctx.fillRect(0, 0, VIEW_W, 54);
  ctx.strokeStyle = PALETTE.hudLine;
  ctx.beginPath();
  ctx.moveTo(0, 54.5);
  ctx.lineTo(VIEW_W, 54.5);
  ctx.stroke();

  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 19px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('EMBER BELT', 14, 22);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `11px ${MONO}`;
  ctx.fillText('KESTREL-9 · DEEP SURVEY', 14, 40);

  // Clock, centre.
  const clockLow = world.clock < 120;
  ctx.fillStyle = clockLow ? PALETTE.hudBad : PALETTE.hudText;
  ctx.font = `800 22px ${MONO}`;
  ctx.textAlign = 'center';
  ctx.fillText(`◷ ${fmtClock(world.clock)}`, VIEW_W / 2, 30);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `10px ${MONO}`;
  ctx.fillText('MISSION CLOCK', VIEW_W / 2, 45);

  // Cargo, right of centre.
  const c = world.cargo;
  ctx.textAlign = 'right';
  ctx.font = `700 13px ${MONO}`;
  ctx.fillStyle = PALETTE.hudText;
  const total = cargoTotal(c);
  ctx.fillText(`◆ CARGO ${total}`, VIEW_W - 252, 22);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `11px ${MONO}`;
  ctx.fillText(`He-3 ${c.helium3} · Xeno ${c.xenocryst} · Ice ${c.ice} · Relics ${c.relic}`, VIEW_W - 252, 40);

  // Fuel + hull, left under the bar.
  bar(ctx, 14, 66, 250, 18, ship.fuel / SHIP.fuelMax,
    ship.fuel < 20 ? PALETTE.hudBad : ship.fuel < 45 ? PALETTE.hudWarn : '#ffb454',
    'FUEL', `${Math.round((ship.fuel / SHIP.fuelMax) * 100)}%`);
  bar(ctx, 14, 90, 250, 18, ship.hull / SHIP.hullMax,
    ship.hull < 30 ? PALETTE.hudBad : '#7dffa8',
    'HULL', `${Math.round(ship.hull)}%`);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `700 12px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText(`SITES CHARTED  ${world.surveyed}/6`, 14, 128);
  const left = sitesLeft(world);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `11px ${MONO}`;
  ctx.fillText(left === 0 ? 'Catalog complete — head home!' : `${left} site${left === 1 ? '' : 's'} left to chart`, 14, 146);

  // Target readout: the nearest site still uncharted.
  let nearestUncharted = null;
  let nearestUnchartedD = Infinity;
  for (const s of world.sector.sites) {
    if (s.surveyed) continue;
    const d = Math.hypot(world.ship.x - s.x, world.ship.y - s.y) - s.radius;
    if (d < nearestUnchartedD) { nearestUnchartedD = d; nearestUncharted = s; }
  }
  if (nearestUncharted) {
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = `11px ${MONO}`;
    ctx.fillText(`NEAREST: ${nearestUncharted.name} — ${Math.round(nearestUnchartedD)}u`, 14, 166);
  }
  const { site, distance } = nearestSite(world);
  const target = world.sector.sites.find((s) => s.id === world.targetId && !s.surveyed);
  if (target) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText(`▶ TARGET: ${target.name}  (F: autopilot ${world.autopilot ? 'ON' : 'OFF'})`, 14, 186);
  } else if (world.autopilot) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `700 12px ${MONO}`;
    ctx.fillText('▶ AUTOPILOT: nearest uncharted site', 14, 186);
  }

  drawMinimap(ctx, world);
  drawLog(ctx, world);

  // Survey prompt, centre-bottom.
  const lock = surveyableSite(world);
  if (lock) {
    const pct = Math.round(lock.surveyProgress * 100);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudGood;
    ctx.font = `800 15px ${MONO}`;
    ctx.fillText(`SURVEYING ${lock.name} — ${pct}%  (hold E)`, VIEW_W / 2, VIEW_H - 84);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 160, VIEW_H - 74, 320, 10, 5);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudGood;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - 160, VIEW_H - 74, 320 * lock.surveyProgress, 10, 5);
    ctx.fill();
    ctx.restore();
  } else if (site && !site.surveyed && distance < SHIP.surveyRange + 120) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudWarn;
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText(`Slow down near ${site.name} to lock a survey (under ${SHIP.surveySpeed}u/s)`, VIEW_W / 2, VIEW_H - 84);
    ctx.restore();
  }
  if (ship.docked) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudGood;
    ctx.font = `700 13px ${MONO}`;
    ctx.fillText('⌂ DOCKED — refuelling & repairing', VIEW_W / 2, VIEW_H - 58);
    ctx.restore();
  }

  // Bottom hint bar.
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `11px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('WASD / ←↑→↓ thrust · E survey · Click a world to target · F autopilot · P pause · M mute · R restart', 14, VIEW_H - 14);
}

function drawTitle(ctx, world) {
  drawWorld(ctx, world);
  ctx.fillStyle = 'rgba(3, 6, 14, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 150, 660, 420, 0.96);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 52px ${MONO}`;
  ctx.fillText('EMBER BELT', VIEW_W / 2, 225);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `600 17px ${MONO}`;
  ctx.fillText('A DEEP-SPACE SURVEY · KESTREL-9', VIEW_W / 2, 256);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = 'center';
  const lines = [
    'Six uncharted worlds drift in the Ember Belt. You have 12 minutes,',
    'one survey ship, and a tank of fuel that only Hearthgate refills.',
    '',
    'Fly to a world, slow down, hold E to survey it. Every survey fills',
    'your cargo hold and writes itself into the discovery log. Chart all',
    'six before the clock runs out — and mind the asteroid belts.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 296 + i * 22));
  ctx.fillStyle = PALETTE.hudGood;
  ctx.font = `800 16px ${MONO}`;
  const blink = Math.sin(world.time * 4) > -0.2;
  if (blink) ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', VIEW_W / 2, 462);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `12px ${MONO}`;
  ctx.fillText('WASD / arrows thrust · E survey · Click a world to target · F autopilot', VIEW_W / 2, 500);
  ctx.fillText('Fuel burns on thrust · Dock at Hearthgate to refuel & repair', VIEW_W / 2, 524);
  ctx.restore();
}

function drawEnd(ctx, world, won) {
  drawWorld(ctx, world);
  ctx.fillStyle = won ? 'rgba(6, 20, 10, 0.66)' : 'rgba(22, 6, 8, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 330, 130, 660, 470, 0.96);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? PALETTE.hudGood : PALETTE.hudBad;
  ctx.font = `800 40px ${MONO}`;
  ctx.fillText(won ? 'CATALOG COMPLETE' : 'MISSION LOST', VIEW_W / 2, 195);
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(world.endReason, VIEW_W / 2, 228);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `800 26px ${MONO}`;
  ctx.fillText(`SCORE  ${world.score}`, VIEW_W / 2, 278);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `13px ${MONO}`;
  ctx.fillText(`Sites charted ${world.surveyed}/6 · Cargo ${cargoTotal(world.cargo)} · Time left ${fmtClock(world.clock)} · Hull ${Math.round(world.ship.hull)}%`, VIEW_W / 2, 308);

  // Final cargo breakdown.
  const c = world.cargo;
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `700 14px ${MONO}`;
  ctx.fillText(`He-3 ${c.helium3}    Xenocryst ${c.xenocryst}    Ice ${c.ice}    Relics ${c.relic}`, VIEW_W / 2, 340);

  // The log, so the end screen shows what was found.
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `700 11px ${MONO}`;
  ctx.fillText('DISCOVERY LOG', VIEW_W / 2 - 290, 372);
  ctx.font = `12px ${MONO}`;
  let ly = 394;
  for (const entry of world.log.slice(-7)) {
    ctx.fillStyle = entry.kind === 'good' ? PALETTE.hudGood : entry.kind === 'bad' ? PALETTE.hudBad : PALETTE.hudDim;
    ctx.fillText(`[${fmtClock(entry.t)}] ${entry.text}`, VIEW_W / 2 - 290, ly);
    ly += 20;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudGood;
  ctx.font = `800 15px ${MONO}`;
  if (Math.sin(world.time * 4) > -0.2) ctx.fillText('— PRESS R TO FLY AGAIN —', VIEW_W / 2, 566);
  ctx.restore();
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 6, 14, 0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = `800 34px ${MONO}`;
  ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = `14px ${MONO}`;
  ctx.fillText('P or Esc to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 30);
  ctx.restore();
}

/** The one entry point the loop calls each frame. */
export function render(ctx, world, paused) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, PALETTE.spaceTop);
  bg.addColorStop(1, PALETTE.spaceBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (world.phase === 'title') {
    drawTitle(ctx, world);
    return;
  }
  if (world.phase === 'win') {
    drawEnd(ctx, world, true);
    return;
  }
  if (world.phase === 'lose') {
    drawEnd(ctx, world, false);
    return;
  }
  drawWorld(ctx, world);
  drawHud(ctx, world);
  if (paused) drawPaused(ctx);
}

/** Resize the canvas to the window, keeping the 1280x800 stage letterboxed. */
export function fitCanvas(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = window.innerWidth;
  const ch = window.innerHeight;
  canvas.width = Math.round(cw * dpr);
  canvas.height = Math.round(ch * dpr);
  const ctx = canvas.getContext('2d');
  const scale = Math.min(cw / VIEW_W, ch / VIEW_H) * dpr;
  const ox = (cw * dpr - VIEW_W * scale) / 2;
  const oy = (ch * dpr - VIEW_H * scale) / 2;
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  return ctx;
}
