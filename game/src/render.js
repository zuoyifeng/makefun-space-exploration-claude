// The camera and the frame. It paints the star field, the worlds, the station, the sites, the
// Meridian and every effect between them, then hands the same stage to the HUD. All coordinates in
// this file are the 1280x720 stage's; world objects are shifted by the camera only here.

import { PALETTE } from './config.js';
import { clamp, lerp } from './random.js';
import { label } from './text.js';
import { createSpaceArt } from './space-art.js';

const SHIP_SCALE = 1.5;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d', { alpha: false });
  const art = createSpaceArt(20261204);
  const view = { scale: 1, ox: 0, oy: 0, dpr: 1, width: 1280, height: 720 };

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);
    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    view.scale = Math.min(cssWidth / 1280, cssHeight / 720);
    view.ox = (cssWidth - 1280 * view.scale) / 2;
    view.oy = (cssHeight - 720 * view.scale) / 2;
    view.dpr = dpr;
    view.width = cssWidth;
    view.height = cssHeight;
  }

  window.addEventListener('resize', resize);
  resize();

  function toStage(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.ox) / view.scale,
      y: (clientY - rect.top - view.oy) / view.scale,
    };
  }

  function visible(x, y, margin = 120, camera = null) {
    if (camera === null) return true;
    const sx = x - camera.x + 640;
    const sy = y - camera.y + 360;
    return sx > -margin && sx < 1280 + margin && sy > -margin && sy < 720 + margin;
  }

  function shakeOffset(state, time) {
    const strength = state.camera.shake;
    return {
      x: (Math.sin(time * 71.3) + Math.sin(time * 43.7)) * strength * 4.2,
      y: (Math.cos(time * 61.1) + Math.sin(time * 37.3)) * strength * 3.6,
    };
  }

  function drawTrail(context, state) {
    const trail = state.trail;
    if (trail.length < 2) return;
    for (let i = 1; i < trail.length; i += 1) {
      const a = trail[i - 1];
      const b = trail[i];
      const alpha = (b.life / 1.6) * 0.32;
      context.strokeStyle = `rgba(110, 235, 215, ${alpha})`;
      context.lineWidth = 1 + (b.life / 1.6) * 2.4;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
  }

  function drawEngine(context, ship, time) {
    const flicker = 0.8 + 0.2 * Math.sin(time * 37) + 0.08 * Math.sin(time * 91);
    const power = ship.engine * flicker;
    if (power <= 0.03) return;
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      const y = side * 6.4;
      const glow = context.createRadialGradient(-21, y, 1, -21, y, 15 + power * 10);
      glow.addColorStop(0, `rgba(180, 255, 245, ${0.6 * power})`);
      glow.addColorStop(0.35, `rgba(90, 230, 220, ${0.3 * power})`);
      glow.addColorStop(1, 'rgba(40, 130, 160, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(-21, y, 15 + power * 10, 0, Math.PI * 2);
      context.fill();
      const length = 22 + power * 36;
      const flame = context.createLinearGradient(-20, 0, -20 - length, 0);
      flame.addColorStop(0, `rgba(225, 255, 250, ${0.85 * power})`);
      flame.addColorStop(0.3, `rgba(115, 240, 225, ${0.55 * power})`);
      flame.addColorStop(1, 'rgba(80, 150, 200, 0)');
      context.fillStyle = flame;
      context.beginPath();
      context.moveTo(-20, y - 3.2);
      context.quadraticCurveTo(-20 - length * 0.55, y - 2.4, -20 - length, y);
      context.quadraticCurveTo(-20 - length * 0.55, y + 2.4, -20, y + 3.2);
      context.closePath();
      context.fill();
    }
    context.restore();
  }

  function drawShip(context, state, time) {
    const ship = state.ship;
    drawTrail(context, state);
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle);
    context.scale(SHIP_SCALE, SHIP_SCALE);

    drawEngine(context, ship, time);

    // RCS puffs: small and off the nose and tail when the stick is in.
    if (ship.rcs > 0.08) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      const puff = 0.4 + 0.35 * Math.sin(time * 30);
      for (const [x, y, size] of [[16, 12, 2.6], [16, -12, 2.6], [-14, 15, 2], [-14, -15, 2]]) {
        context.fillStyle = `rgba(210, 240, 255, ${0.18 * ship.rcs * puff})`;
        context.beginPath();
        context.arc(x, y, size, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    // Survey booms with solar panels.
    context.fillStyle = '#1c3542';
    context.strokeStyle = '#0a1620';
    context.lineWidth = 0.8;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(-2, side * 8);
      context.lineTo(-16, side * 19);
      context.lineTo(-4, side * 21);
      context.lineTo(4, side * 10);
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = '#2b6170';
      context.fillRect(-15, side * 18.5, 12, 2.2);
      context.fillStyle = 'rgba(130, 235, 220, 0.28)';
      context.fillRect(-14, side * 18.8, 3, 1.4);
      context.fillRect(-9, side * 18.8, 3, 1.4);
      context.fillStyle = '#1c3542';
    }

    // Hull, cream over a dark keel.
    const hullGradient = context.createLinearGradient(0, -14, 0, 14);
    hullGradient.addColorStop(0, '#f2eee0');
    hullGradient.addColorStop(0.42, '#ddd6c4');
    hullGradient.addColorStop(0.7, '#a9a798');
    hullGradient.addColorStop(1, '#666d6c');
    context.beginPath();
    context.moveTo(29, 0);
    context.quadraticCurveTo(19, -5, 10, -8);
    context.lineTo(2, -12.5);
    context.lineTo(-11, -11.2);
    context.lineTo(-18, -5.6);
    context.lineTo(-19, 5.6);
    context.lineTo(-11, 11.2);
    context.lineTo(2, 12.5);
    context.lineTo(10, 8);
    context.quadraticCurveTo(19, 5, 29, 0);
    context.closePath();
    context.fillStyle = hullGradient;
    context.fill();
    context.strokeStyle = '#101820';
    context.lineWidth = 0.9;
    context.stroke();

    // Warm identification stripe down the spine.
    context.beginPath();
    context.moveTo(26, 0);
    context.lineTo(10, -4.2);
    context.lineTo(10, 4.2);
    context.closePath();
    context.fillStyle = '#e8873f';
    context.fill();
    context.fillStyle = 'rgba(255, 230, 190, 0.55)';
    context.fillRect(12, -0.6, 11, 1.2);

    // Cockpit glass, lit from the nose.
    const glass = context.createLinearGradient(8, -4, 8, 4);
    glass.addColorStop(0, '#14283a');
    glass.addColorStop(0.6, '#2d6d7a');
    glass.addColorStop(1, '#10202c');
    context.beginPath();
    context.ellipse(5.5, 0, 6.8, 3.7, 0, 0, Math.PI * 2);
    context.fillStyle = glass;
    context.fill();
    context.strokeStyle = 'rgba(180, 240, 240, 0.5)';
    context.lineWidth = 0.6;
    context.stroke();
    context.fillStyle = 'rgba(220, 255, 250, 0.7)';
    context.beginPath();
    context.ellipse(7.2, -1.1, 2.4, 0.9, -0.3, 0, Math.PI * 2);
    context.fill();

    // Panel lines along the flank.
    context.strokeStyle = 'rgba(30, 42, 48, 0.55)';
    context.lineWidth = 0.5;
    context.beginPath();
    context.moveTo(-12, -9);
    context.lineTo(7, -7.5);
    context.moveTo(-12, 9);
    context.lineTo(7, 7.5);
    context.stroke();

    // The survey dish and its pale feed horn.
    context.fillStyle = '#cdd3c8';
    context.beginPath();
    context.arc(-5, 0, 4.2, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#101820';
    context.lineWidth = 0.7;
    context.stroke();
    context.strokeStyle = 'rgba(120, 240, 225, 0.8)';
    context.beginPath();
    context.arc(-5, 0, 2.2, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = '#f4b860';
    context.beginPath();
    context.arc(-5, 0, 0.9, 0, Math.PI * 2);
    context.fill();

    // Engine nozzles.
    context.fillStyle = '#242d33';
    context.fillRect(-21, -8.2, 4, 3.6);
    context.fillRect(-21, 4.6, 4, 3.6);
    context.strokeStyle = 'rgba(140, 240, 225, 0.5)';
    context.lineWidth = 0.6;
    context.strokeRect(-21, -8.2, 4, 3.6);
    context.strokeRect(-21, 4.6, 4, 3.6);

    // Navigation lights: red to port, green to starboard.
    const blink = 0.55 + 0.45 * Math.sin(time * 3.2);
    context.fillStyle = `rgba(255, 100, 92, ${blink})`;
    context.beginPath();
    context.arc(-10, -11.6, 1.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = `rgba(110, 255, 190, ${0.55 + 0.45 * Math.sin(time * 3.2 + Math.PI)})`;
    context.beginPath();
    context.arc(-10, 11.6, 1.4, 0, Math.PI * 2);
    context.fill();

    context.restore();
  }

  function drawScan(context, state, time) {
    const target = state.sites.find((site) => site.id === state.targetId && !site.scanned);
    if (!target) return;
    const progress = target.scanProgress;
    const active = state.scanActive;
    const sx = state.ship.x;
    const sy = state.ship.y;
    const dx = target.x - sx;
    const dy = target.y - sy;
    const distance = Math.hypot(dx, dy) || 1;

    if (progress > 0.001 || active) {
      context.save();
      const pulse = 0.6 + 0.4 * Math.sin(time * 12);
      const beam = context.createLinearGradient(sx, sy, target.x, target.y);
      beam.addColorStop(0, 'rgba(130, 250, 235, 0.04)');
      beam.addColorStop(0.55, `rgba(130, 250, 235, ${0.26 + progress * 0.24})`);
      beam.addColorStop(1, 'rgba(220, 255, 250, 0.9)');
      // A wide soft pass under the dashes makes the beam readable across a lit planet.
      context.strokeStyle = 'rgba(130, 250, 235, 0.14)';
      context.lineWidth = 5 + progress * 5;
      context.beginPath();
      context.moveTo(sx + (dx / distance) * 24, sy + (dy / distance) * 24);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.strokeStyle = beam;
      context.lineWidth = 1.4 + progress * 2;
      context.setLineDash([5, 9]);
      context.lineDashOffset = -time * 60;
      context.beginPath();
      context.moveTo(sx + (dx / distance) * 24, sy + (dy / distance) * 24);
      context.lineTo(target.x, target.y);
      context.stroke();
      context.setLineDash([]);
      context.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i += 1) {
        const t = ((time * 1.5 + i / 3) % 1);
        const px = lerp(sx, target.x, t);
        const py = lerp(sy, target.y, t);
        context.fillStyle = `rgba(190, 255, 245, ${0.55 * (1 - t) * pulse})`;
        context.beginPath();
        context.arc(px, py, 2.4 - t * 1.2, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    // Progress arc and a soft ring at the target.
    if (progress > 0.001) {
      context.save();
      context.strokeStyle = 'rgba(143, 245, 228, 0.16)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(target.x, target.y, 32, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(target.x, target.y, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      context.stroke();
      context.restore();
    }
  }

  function drawWaypoint(context, state, time) {
    const waypoint = state.waypoint;
    if (!waypoint) return;
    const sx = state.ship.x;
    const sy = state.ship.y;
    const dx = waypoint.x - sx;
    const dy = waypoint.y - sy;
    const distance = Math.hypot(dx, dy);
    if (distance < 40) return;
    context.save();
    context.strokeStyle = 'rgba(244, 184, 96, 0.36)';
    context.lineWidth = 1;
    context.setLineDash([3, 7]);
    context.lineDashOffset = -time * 18;
    context.beginPath();
    context.moveTo(sx, sy);
    context.lineTo(waypoint.x, waypoint.y);
    context.stroke();
    context.setLineDash([]);
    context.save();
    context.translate(waypoint.x, waypoint.y);
    context.rotate(Math.PI / 4 + time * 0.4);
    context.strokeStyle = 'rgba(244, 184, 96, 0.9)';
    context.lineWidth = 1.4;
    context.strokeRect(-7, -7, 14, 14);
    context.restore();
    // A small range tag a third of the way along the line.
    const mx = lerp(sx, waypoint.x, 0.35);
    const my = lerp(sy, waypoint.y, 0.35);
    label(context, `${Math.round(distance)} KM`, mx, my - 7, {
      size: 7.5,
      color: PALETTE.amber,
      align: 'center',
      spacing: 1.2,
      alpha: 0.8,
    });
    context.restore();
  }

  function drawStationGuide(context, state, time) {
    const station = state.station;
    const distance = Math.hypot(state.ship.x - station.x, state.ship.y - station.y);
    if (distance > 520) return;
    context.save();
    const alpha = clamp(1 - distance / 520, 0, 1);
    context.strokeStyle = `rgba(120, 240, 215, ${0.10 + alpha * 0.22})`;
    context.lineWidth = 1;
    context.setLineDash([2, 8]);
    context.lineDashOffset = time * 8;
    context.beginPath();
    context.arc(station.x, station.y, 165, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    if (distance < 165) {
      label(context, 'DOCK RANGE', station.x, station.y - 190, {
        size: 7,
        color: PALETTE.teal,
        align: 'center',
        spacing: 2,
        alpha: 0.8,
      });
    }
    context.restore();
  }

  function drawWorld(context, state, time) {
    const camera = state.camera;
    const shake = shakeOffset(state, time);
    context.save();
    context.translate(640 - camera.x + shake.x, 360 - camera.y + shake.y);

    if (visible(state.station.x, state.station.y, 400, camera)) {
      drawStationGuide(context, state, time);
    }

    // Worlds, biggest first so small moons sit over giants.
    if (visible(740, 780, 500, camera)) art.drawSun(context, { x: 740, y: 780, radius: 178 }, time);
    const planets = [...state.planets].sort((a, b) => b.radius - a.radius);
    for (const planet of planets) {
      if (visible(planet.x, planet.y, planet.radius * 2.4, camera)) art.drawPlanet(context, planet, time);
    }
    if (visible(665, 2530, 700, camera)) art.drawComet(context, time);
    for (const belt of state.belts) {
      if (visible(belt.x, belt.y, belt.rx + 80, camera)) art.drawBelt(context, belt);
    }
    for (const storm of state.storms) {
      if (visible(storm.x, storm.y, storm.radius + 60, camera)) art.drawStorm(context, storm, time);
    }
    if (visible(state.station.x, state.station.y, 20, camera)) art.drawStation(context, state.station, time);

    const sortedSites = [...state.sites].sort((a, b) => a.y - b.y);
    for (const site of sortedSites) {
      if (!visible(site.x, site.y, 130, camera)) continue;
      art.drawSite(context, site, time, {
        targeted: site.id === state.targetId && !site.scanned,
        waypoint: state.waypoint?.id === site.id,
      });
    }

    drawWaypoint(context, state, time);
    drawScan(context, state, time);
    drawShip(context, state, time);

    // Engine sparks and scan motes live in world space, over everything.
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const particle of state.particles) {
      const life = particle.life / particle.maxLife;
      context.globalAlpha = clamp(life, 0, 1) * 0.85;
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size * (0.45 + life * 0.8), 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    context.restore();
  }

  function drawVignette(context, time) {
    const vignette = context.createRadialGradient(640, 360, 250, 640, 360, 790);
    vignette.addColorStop(0, 'rgba(0,0,0,0)');
    vignette.addColorStop(0.72, 'rgba(0,0,0,0.16)');
    vignette.addColorStop(1, 'rgba(0,0,0,0.52)');
    context.fillStyle = vignette;
    context.fillRect(0, 0, 1280, 720);
    // Two scanline passes, barely there, to bind the canvas and the HUD together.
    context.globalAlpha = 0.028;
    context.fillStyle = '#8fe4d8';
    for (let y = 0; y < 720; y += 4) context.fillRect(0, y, 1280, 1);
    context.globalAlpha = 1;
  }

  function frame(state, time, drawHud) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.voidDeep;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    context.translate(view.ox, view.oy);
    context.scale(view.scale, view.scale);
    context.save();
    context.beginPath();
    context.rect(0, 0, 1280, 720);
    context.clip();
    art.drawBackdrop(context, state.camera, time);
    drawWorld(context, state, time);
    drawVignette(context, time);
    drawHud(context, state, time);
    context.restore();
    // Letterbox bars are the page background; no need to paint them over.
  }

  return { frame, resize, toStage, art, context, view };
}
