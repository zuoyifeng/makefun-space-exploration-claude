// The instrument panel and every screen around the flight: the resource bars, the survey log, the
// local chart, the target card, the mission cards, the chart overlay and the ending. It reads the
// world's state and paints over the stage the renderer has already drawn.

import { BRIEFING } from './catalog.js';
import { FONTS, MISSION, PALETTE, SITE_STYLE } from './config.js';
import { clamp, smoothstep } from './random.js';
import { dot, formatClock, formatStamp, label, line, panel, plain, truncate, wrap } from './text.js';

const LOG_X = 994;
const LOG_Y = 76;
const LOG_W = 270;
const LOG_H = 390;
const MAP_X = 994;
const MAP_Y = 478;
const MAP_W = 270;
const MAP_H = 184;

const TONE = {
  found: { color: PALETTE.teal, soft: 'rgba(103, 227, 207, 0.09)' },
  pale: { color: PALETTE.rose, soft: 'rgba(232, 121, 157, 0.10)' },
  danger: { color: PALETTE.danger, soft: 'rgba(242, 113, 95, 0.10)' },
  neutral: { color: PALETTE.amber, soft: 'rgba(244, 184, 96, 0.08)' },
};

function bar(context, x, y, width, value, max, color) {
  const ratio = clamp(value / max, 0, 1);
  context.fillStyle = 'rgba(180, 220, 220, 0.10)';
  context.fillRect(x, y, width, 7);
  const gradient = context.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color);
  context.fillStyle = gradient;
  context.globalAlpha = 0.9;
  context.fillRect(x, y, width * ratio, 7);
  context.globalAlpha = 1;
  for (let i = 1; i < 4; i += 1) {
    context.fillStyle = 'rgba(4, 8, 14, 0.55)';
    context.fillRect(x + (width / 4) * i, y, 1, 7);
  }
  context.strokeStyle = 'rgba(170, 220, 220, 0.18)';
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, 6);
}

function drawTopBar(context, state, time, ui) {
  const gradient = context.createLinearGradient(0, 0, 0, 66);
  gradient.addColorStop(0, 'rgba(3, 7, 13, 0.96)');
  gradient.addColorStop(1, 'rgba(3, 7, 13, 0.62)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1280, 66);
  const edge = context.createLinearGradient(0, 0, 1280, 0);
  edge.addColorStop(0, 'rgba(120, 200, 190, 0.05)');
  edge.addColorStop(0.5, 'rgba(120, 200, 190, 0.34)');
  edge.addColorStop(1, 'rgba(120, 200, 190, 0.05)');
  context.fillStyle = edge;
  context.fillRect(0, 65, 1280, 1);

  // Maker's mark.
  context.fillStyle = PALETTE.amber;
  context.fillRect(18, 18, 2, 30);
  label(context, 'VEIL SURVEYOR', 30, 31, { size: 14, color: PALETTE.ink, spacing: 3.2, family: FONTS.display });
  label(context, 'SURVEY CUTTER MERIDIAN · CINDER VEIL', 30, 45, { size: 6.6, color: PALETTE.muted, spacing: 1.9 });

  // Fuel and hull.
  label(context, 'FUEL', 264, 21, { size: 7, color: PALETTE.muted, spacing: 2.4 });
  bar(context, 264, 28, 150, state.ship.fuel, 100, state.ship.fuel < 22 ? PALETTE.danger : PALETTE.amber);
  plain(context, `${Math.round(state.ship.fuel)}`, 414, 46, { size: 13, color: state.ship.fuel < 22 ? PALETTE.danger : PALETTE.ink, align: 'right', family: FONTS.hud });
  plain(context, '/100', 438, 46, { size: 8, color: PALETTE.muted, align: 'right', family: FONTS.hud });

  label(context, 'HULL', 470, 21, { size: 7, color: PALETTE.muted, spacing: 2.4 });
  bar(context, 470, 28, 150, state.ship.hull, 100, state.ship.hull < 30 ? PALETTE.danger : PALETTE.hull);
  plain(context, `${Math.round(state.ship.hull)}`, 620, 46, { size: 13, color: state.ship.hull < 30 ? PALETTE.danger : PALETTE.ink, align: 'right', family: FONTS.hud });

  // Samples.
  context.save();
  context.translate(652, 33);
  context.rotate(Math.PI / 4);
  context.strokeStyle = PALETTE.amber;
  context.lineWidth = 1.2;
  context.strokeRect(-5, -5, 10, 10);
  context.restore();
  label(context, 'SAMPLES', 666, 21, { size: 7, color: PALETTE.muted, spacing: 2.4 });
  plain(context, `${state.samples}`, 666, 47, { size: 21, color: PALETTE.amberHot, family: FONTS.display });

  // Chart progress.
  label(context, 'CHARTED', 742, 21, { size: 7, color: PALETTE.muted, spacing: 2.4 });
  plain(context, `${state.charted}`, 742, 47, { size: 21, color: PALETTE.teal, family: FONTS.display });
  plain(context, `/${state.sites.length}`, 764, 47, { size: 10, color: PALETTE.muted, family: FONTS.hud });
  for (let i = 0; i < state.sites.length; i += 1) {
    context.fillStyle = i < state.charted ? PALETTE.teal : 'rgba(150, 200, 200, 0.16)';
    context.fillRect(800 + i * 10, 38, 6, 8);
  }

  // The survey window is the clock that matters.
  const low = state.windowRemaining < 75;
  const pulse = low ? 0.7 + 0.3 * Math.sin(time * 4) : 1;
  label(context, 'VEIL WINDOW', 1262, 21, { size: 7, color: PALETTE.muted, spacing: 2.4, align: 'right' });
  plain(context, formatClock(state.windowRemaining), 1262, 49, {
    size: 24,
    color: low ? PALETTE.danger : PALETTE.ink,
    align: 'right',
    family: FONTS.hud,
    alpha: pulse,
  });
  context.fillStyle = low ? 'rgba(242, 113, 95, 0.18)' : 'rgba(244, 184, 96, 0.16)';
  context.fillRect(1136, 56, 126, 2);
  context.fillStyle = low ? PALETTE.danger : PALETTE.amber;
  context.fillRect(1136, 56, (126 * state.windowRemaining) / MISSION.windowSeconds, 2);

  if (ui.muted) {
    label(context, 'SOUND OFF', 916, 45, { size: 6.5, color: PALETTE.muted, spacing: 1.6, align: 'right' });
  }
  // A small survey flag for the artifact once it is aboard.
  if (state.artifact) {
    label(context, 'VEIL SEED ABOARD', 916, 30, { size: 6.5, color: PALETTE.rose, spacing: 1.8, align: 'right', alpha: 0.9 });
  }
}

function logEntry(context, entry, x, y, width, expanded) {
  const tone = TONE[entry.tone] ?? TONE.found;
  if (expanded) {
    context.fillStyle = tone.soft;
    context.fillRect(x, y, width, 104);
    context.fillStyle = tone.color;
    context.fillRect(x, y, 2, 104);
  } else {
    context.fillStyle = 'rgba(160, 210, 210, 0.045)';
    context.fillRect(x, y, width, 1);
  }
  const left = x + 12;
  label(context, formatStamp(entry.stamp), left, y + 15, { size: 6.8, color: tone.color, spacing: 1.4, alpha: 0.9 });
  const title = truncate(context, entry.title.toUpperCase(), expanded ? width - 24 : width - 100, expanded ? 9.5 : 8.8, FONTS.hud);
  label(context, title, left, y + (expanded ? 31 : 29), { size: expanded ? 9.5 : 8.8, color: PALETTE.ink, spacing: 1.1 });
  if (expanded) {
    label(context, `${truncate(context, entry.className, width - 24, 6.4, FONTS.hud)}`, left, y + 43, { size: 6.4, color: tone.color, spacing: 1.4 });
    if (entry.yieldLine) {
      label(context, entry.yieldLine, left, y + 55, { size: 7.2, color: PALETTE.amber, spacing: 1.1 });
    }
    const lines = wrap(context, entry.text, width - 26, 9.2, FONTS.body);
    lines.slice(0, 2).forEach((text, index) => {
      plain(context, text, left, y + 72 + index * 12, { size: 9.2, color: PALETTE.inkDim, alpha: 0.9 });
    });
  } else {
    label(context, truncate(context, entry.className, 92, 6.2, FONTS.hud), left, y + 41, { size: 6.2, color: PALETTE.muted, spacing: 1.1 });
    if (entry.yieldLine) {
      label(context, truncate(context, entry.yieldLine, width - 116, 6.2, FONTS.hud), x + width - 10, y + 41, {
        size: 6.2,
        color: tone.color,
        spacing: 0.7,
        align: 'right',
      });
    }
  }
}

function drawLog(context, state) {
  panel(context, LOG_X, LOG_Y, LOG_W, LOG_H, { fill: 'rgba(5, 10, 18, 0.94)', edge: 'rgba(120, 196, 190, 0.20)', cut: 14, cuts: ['tl', 'br'] });
  label(context, 'SURVEY LOG', LOG_X + 14, LOG_Y + 22, { size: 8.4, color: PALETTE.teal, spacing: 2.8 });
  label(context, 'RECENT FIRST', LOG_X + LOG_W - 14, LOG_Y + 22, { size: 6, color: PALETTE.muted, spacing: 1.3, align: 'right' });
  line(context, LOG_X + 14, LOG_Y + 31, LOG_X + LOG_W - 14, LOG_Y + 31, 'rgba(120, 196, 190, 0.22)', 1);
  let y = LOG_Y + 36;
  const entries = state.log.slice(0, 5);
  entries.forEach((entry, index) => {
    if (index === 0) {
      logEntry(context, entry, LOG_X + 10, y, LOG_W - 20, true);
      y += 108;
    } else {
      logEntry(context, entry, LOG_X + 10, y, LOG_W - 20, false);
      y += 48;
    }
  });
  if (entries.length === 0) {
    plain(context, 'No surveys filed yet.', LOG_X + 14, y + 20, { size: 10, color: PALETTE.muted });
  }
  label(context, `${state.log.length} ${state.log.length === 1 ? 'ENTRY' : 'ENTRIES'} · ${state.charted} OF ${state.sites.length} SITES CHARTED`, LOG_X + 14, LOG_Y + LOG_H - 12, {
    size: 5.6,
    color: PALETTE.muted,
    spacing: 1.1,
  });
}

function drawMinimap(context, state, time) {
  panel(context, MAP_X, MAP_Y, MAP_W, MAP_H, { fill: 'rgba(5, 10, 18, 0.94)', edge: 'rgba(120, 196, 190, 0.20)', cut: 14, cuts: ['tl', 'br'] });
  label(context, 'LOCAL CHART', MAP_X + 14, MAP_Y + 20, { size: 8, color: PALETTE.teal, spacing: 2.6 });
  label(context, 'N', MAP_X + MAP_W - 18, MAP_Y + 20, { size: 7, color: PALETTE.muted, align: 'center' });
  const x0 = MAP_X + 12;
  const y0 = MAP_Y + 30;
  const width = MAP_W - 24;
  const height = MAP_H - 48;
  const scale = Math.min(width / 4600, height / 3000);
  const ox = x0 + (width - 4600 * scale) / 2;
  const oy = y0 + (height - 3000 * scale) / 2;
  const px = (wx) => ox + wx * scale;
  const py = (wy) => oy + wy * scale;

  context.save();
  context.strokeStyle = 'rgba(130, 200, 200, 0.08)';
  context.lineWidth = 1;
  for (let gx = 0; gx <= 4600; gx += 1000) {
    context.beginPath();
    context.moveTo(px(gx), oy);
    context.lineTo(px(gx), oy + 3000 * scale);
    context.stroke();
  }
  for (let gy = 0; gy <= 3000; gy += 1000) {
    context.beginPath();
    context.moveTo(ox, py(gy));
    context.lineTo(ox + 4600 * scale, py(gy));
    context.stroke();
  }
  // The Veil's one star.
  const sunGlow = context.createRadialGradient(px(740), py(780), 0, px(740), py(780), 12);
  sunGlow.addColorStop(0, 'rgba(255, 214, 150, 0.8)');
  sunGlow.addColorStop(1, 'rgba(255, 160, 90, 0)');
  context.fillStyle = sunGlow;
  context.beginPath();
  context.arc(px(740), py(780), 12, 0, Math.PI * 2);
  context.fill();
  for (const planet of state.planets) {
    dot(context, px(planet.x), py(planet.y), Math.max(1.6, planet.radius * scale * 0.9), planet.tone[0], 0.85);
  }
  for (const storm of state.storms) {
    context.fillStyle = storm.tone;
    context.globalAlpha = 0.12;
    context.beginPath();
    context.arc(px(storm.x), py(storm.y), storm.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
  }
  dot(context, px(state.station.x), py(state.station.y), 3, PALETTE.teal, 0.95);
  for (const site of state.sites) {
    const style = SITE_STYLE[site.kind] ?? SITE_STYLE.relay;
    const sx = px(site.x);
    const sy = py(site.y);
    if (site.scanned) {
      dot(context, sx, sy, 2, PALETTE.teal, 0.9);
    } else if (site.locked) {
      context.strokeStyle = PALETTE.rose;
      context.lineWidth = 1;
      context.strokeRect(sx - 2.4, sy - 2.4, 4.8, 4.8);
    } else {
      context.fillStyle = style.color;
      context.fillRect(sx - 1.8, sy - 1.8, 3.6, 3.6);
    }
  }
  if (state.waypoint) {
    context.strokeStyle = 'rgba(244, 184, 96, 0.6)';
    context.setLineDash([2, 3]);
    context.beginPath();
    context.moveTo(px(state.ship.x), py(state.ship.y));
    context.lineTo(px(state.waypoint.x), py(state.waypoint.y));
    context.stroke();
    context.setLineDash([]);
  }
  // Ship as a small arrow, with its scan circle.
  context.save();
  context.translate(px(state.ship.x), py(state.ship.y));
  context.rotate(state.ship.angle);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.moveTo(5, 0);
  context.lineTo(-3.4, 2.6);
  context.lineTo(-2, 0);
  context.lineTo(-3.4, -2.6);
  context.closePath();
  context.fill();
  context.restore();
  context.strokeStyle = 'rgba(143, 245, 228, 0.24)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(px(state.ship.x), py(state.ship.y), 330 * scale, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = 'rgba(120, 196, 190, 0.16)';
  context.strokeRect(ox, oy, 4600 * scale, 3000 * scale);
  context.restore();
  label(context, '4600 × 3000 KM SURVEY AREA', MAP_X + 14, MAP_Y + MAP_H - 9, { size: 5.4, color: PALETTE.muted, spacing: 1.1 });
}

function drawTargetCard(context, state, time) {
  const target = state.sites.find((site) => site.id === state.targetId);
  if (!target || target.scanned) return;
  const width = 470;
  const height = 116;
  const x = 640 - width / 2;
  const y = 552;
  const style = SITE_STYLE[target.kind] ?? SITE_STYLE.relay;
  const tone = target.locked ? PALETTE.rose : style.color;
  panel(context, x, y, width, height, { fill: 'rgba(5, 11, 20, 0.95)', edge: target.locked ? 'rgba(232,121,157,0.5)' : 'rgba(120, 240, 220, 0.36)', cut: 16, cuts: ['tl', 'br'] });
  context.fillStyle = tone;
  context.fillRect(x, y, 3, height);

  context.save();
  context.translate(x + 34, y + 38);
  context.strokeStyle = tone;
  context.fillStyle = 'rgba(7, 14, 24, 0.9)';
  context.lineWidth = 1.2;
  context.beginPath();
  context.arc(0, 0, 19, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.restore();
  // A second art draw is cheap and keeps the card's icon identical to the marker's.
  const art = drawTargetCard.art;
  if (art) {
    context.save();
    context.translate(x + 34, y + 38);
    art.drawIcon(context, style.icon, 22, tone);
    context.restore();
  }

  label(context, target.locked ? 'SIGNAL MASKED' : 'SITE IN RANGE', x + 64, y + 20, { size: 6.6, color: tone, spacing: 2.2 });
  label(context, target.name.toUpperCase(), x + 64, y + 39, { size: 12, color: PALETTE.ink, spacing: 1.6 });
  label(context, `${target.className} · ${Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y))} KM`, x + 64, y + 53, {
    size: 6.8,
    color: PALETTE.muted,
    spacing: 1.2,
  });

  const progress = target.scanProgress;
  plain(context, `${Math.round(progress * 100)}%`, x + width - 18, y + 42, {
    size: 24,
    color: target.locked ? PALETTE.rose : PALETTE.scan,
    align: 'right',
    family: FONTS.hud,
  });
  plain(context, target.locked ? 'LOCKED' : 'SURVEYED', x + width - 18, y + 55, {
    size: 6,
    color: PALETTE.muted,
    align: 'right',
    family: FONTS.hud,
  });
  // Scan rail.
  context.fillStyle = 'rgba(150, 220, 210, 0.14)';
  context.fillRect(x + 64, y + 66, width - 82, 3);
  context.fillStyle = target.locked ? PALETTE.rose : PALETTE.scan;
  context.fillRect(x + 64, y + 66, (width - 82) * progress, 3);

  let hint;
  if (target.locked) {
    const need = Math.max(0, MISSION.chartGoal - state.charted);
    hint = `TRIANGULATION INCOMPLETE — CHART ${need} MORE ${need === 1 ? 'SITE' : 'SITES'}`;
  } else if (state.scanActive) {
    hint = `SCANNING · DRIFT ${state.scanSpeedFactor.toFixed(2)}×${state.scanSpeedFactor < 0.7 ? ' — STEADY THE HULL' : ''}`;
  } else {
    hint = 'HOLD SPACE OR LEFT MOUSE TO RUN THE SCANNER';
  }
  label(context, hint, x + 64, y + 90, { size: 7.2, color: target.locked ? PALETTE.rose : PALETTE.amber, spacing: 1.4 });
  const lore = truncate(context, target.locked ? 'The signal will not resolve until three charts agree.' : target.lore, width - 82, 9.2, FONTS.body);
  plain(context, lore, x + 64, y + 105, { size: 9.2, color: PALETTE.inkDim, alpha: 0.82 });

  const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.6));
  context.strokeStyle = `rgba(143, 245, 228, ${0.1 + pulse * 0.16})`;
  context.lineWidth = 1;
  context.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

function drawDockHint(context, state, time) {
  const distance = Math.hypot(state.ship.x - state.station.x, state.ship.y - state.station.y);
  if (distance > MISSION.dockRange) return;
  const width = 330;
  const x = 640 - width / 2;
  const y = 508;
  const artifact = state.artifact;
  panel(context, x, y, width, 32, { fill: 'rgba(5, 11, 20, 0.96)', edge: artifact ? 'rgba(232,121,157,0.55)' : 'rgba(103,227,207,0.45)', cut: 10, cuts: ['tl', 'br'] });
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  dot(context, x + 16, y + 16, 3, artifact ? PALETTE.rose : PALETTE.teal, pulse);
  label(context, artifact ? 'VEIL SEED ABOARD — PRESS E TO COMPLETE THE FLIGHT' : 'WAYFARER RELAY — PRESS E TO DOCK AND REFUEL', x + 28, y + 20, {
    size: 7.4,
    color: artifact ? PALETTE.rose : PALETTE.amber,
    spacing: 1.3,
  });
}

function drawToast(context, state, time) {
  const toast = state.toast;
  if (!toast) return;
  const tone = TONE[toast.tone] ?? TONE.found;
  const fadeIn = smoothstep(toast.time / 0.4);
  const fadeOut = smoothstep((toast.life - toast.time) / 0.8);
  const alpha = Math.min(fadeIn, fadeOut);
  if (alpha <= 0) return;
  const width = 600;
  const x = 640 - width / 2;
  const y = 82 - (1 - fadeIn) * 18;
  const height = 116;
  context.save();
  context.globalAlpha = alpha;
  panel(context, x, y, width, height, { fill: 'rgba(4, 9, 16, 0.93)', edge: tone.color, cut: 18, cuts: ['tl', 'br'] });
  context.fillStyle = tone.color;
  context.fillRect(x, y, 3, height);
  // Corner ticks, instrument style.
  context.strokeStyle = tone.color;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + width - 34, y + height);
  context.lineTo(x + width, y + height - 34);
  context.stroke();
  label(context, toast.title, x + 24, y + 26, { size: 7, color: tone.color, spacing: 3 });
  label(context, toast.subtitle, x + 24, y + 50, { size: 17, color: PALETTE.ink, spacing: 2.2, family: FONTS.display });
  toast.lines.forEach((text, index) => {
    const lines = wrap(context, text, width - 48, 10.4, FONTS.body);
    lines.slice(0, 1).forEach((wrapped) => {
      plain(context, wrapped, x + 24, y + 72 + index * 15, { size: 10.4, color: index === 0 ? PALETTE.amber : PALETTE.inkDim });
    });
  });
  // A little progress hairline showing how long the card will stay.
  const remaining = 1 - toast.time / toast.life;
  context.fillStyle = tone.color;
  context.globalAlpha = alpha * 0.5;
  context.fillRect(x + 3, y + height - 2, (width - 3) * remaining, 1);
  context.restore();
}

function drawBottomBar(context, state, time) {
  const gradient = context.createLinearGradient(0, 676, 0, 720);
  gradient.addColorStop(0, 'rgba(3, 7, 13, 0.45)');
  gradient.addColorStop(1, 'rgba(3, 7, 13, 0.94)');
  context.fillStyle = gradient;
  context.fillRect(0, 676, 1280, 44);
  context.fillStyle = 'rgba(120, 200, 190, 0.24)';
  context.fillRect(0, 676, 1280, 1);
  label(context, 'W/S THRUST · A/D TURN · SHIFT BURN · SPACE/LMB SCAN', 18, 694, { size: 6.6, color: PALETTE.inkDim, spacing: 1.1 });
  label(context, 'E DOCK · M CHART · P PAUSE · N SOUND', 18, 708, { size: 6.6, color: PALETTE.muted, spacing: 1.1 });

  const objective = state.artifact
    ? 'RETURN TO WAYFARER RELAY — DOCK WITH E'
    : state.paleOpen
      ? 'THE PALE SIGNAL IS OPEN — RECOVER THE VEIL SEED'
      : `CHART ${Math.min(state.charted, MISSION.chartGoal)}/${MISSION.chartGoal} SITES TO TRIANGULATE THE PALE SIGNAL`;
  label(context, 'OBJECTIVE', 640, 692, { size: 6.2, color: PALETTE.muted, spacing: 2.6, align: 'center' });
  label(context, objective, 640, 709, {
    size: 8.2,
    color: state.artifact ? PALETTE.rose : state.paleOpen ? PALETTE.amberHot : PALETTE.teal,
    spacing: 1.5,
    align: 'center',
  });

  const speed = Math.round(Math.hypot(state.ship.vx, state.ship.vy));
  const heading = ((Math.atan2(state.ship.vy, state.ship.vx) * 180) / Math.PI + 450) % 360;
  plain(context, `VEL ${speed} KM/S`, 1262, 694, { size: 7.2, color: PALETTE.inkDim, align: 'right', family: FONTS.hud });
  plain(context, `HDG ${String(Math.round(heading)).padStart(3, '0')}°`, 1262, 708, { size: 7.2, color: PALETTE.muted, align: 'right', family: FONTS.hud });
}

export function drawTitle(context, state, time) {
  const shade = context.createLinearGradient(0, 0, 980, 0);
  shade.addColorStop(0, 'rgba(3, 6, 12, 0.94)');
  shade.addColorStop(0.55, 'rgba(3, 6, 12, 0.72)');
  shade.addColorStop(1, 'rgba(3, 6, 12, 0.05)');
  context.fillStyle = shade;
  context.fillRect(0, 0, 1280, 720);
  const bottom = context.createLinearGradient(0, 500, 0, 720);
  bottom.addColorStop(0, 'rgba(3, 6, 12, 0)');
  bottom.addColorStop(1, 'rgba(3, 6, 12, 0.9)');
  context.fillStyle = bottom;
  context.fillRect(0, 500, 1280, 220);

  label(context, 'AN ORIGINAL SURVEY FLIGHT · MAKE.FUN BOUNTY', 70, 132, { size: 7, color: PALETTE.teal, spacing: 3 });
  context.fillStyle = PALETTE.amber;
  context.fillRect(70, 148, 44, 2);
  label(context, 'VEIL', 66, 246, { size: 86, color: PALETTE.ink, spacing: 10, family: FONTS.display });
  label(context, 'SURVEYOR', 66, 330, { size: 86, color: PALETTE.ink, spacing: 7, family: FONTS.display });
  context.save();
  context.globalAlpha = 0.9;
  plain(context, BRIEFING.subtitle, 72, 368, { size: 17, color: PALETTE.amberHot, family: FONTS.display });
  context.restore();
  BRIEFING.body.forEach((text, index) => {
    plain(context, text, 72, 402 + index * 18, { size: 12.4, color: PALETTE.inkDim });
  });

  // Controls laid out as a compact two-row instrument legend.
  const items = BRIEFING.controls;
  const startX = 72;
  const startY = 476;
  const columnWidth = 146;
  items.forEach(([key, action], index) => {
    const column = index % 4;
    const row = Math.floor(index / 4);
    const x = startX + column * columnWidth;
    const y = startY + row * 34;
    context.fillStyle = 'rgba(120, 196, 190, 0.08)';
    context.fillRect(x, y - 13, 52, 19);
    context.strokeStyle = 'rgba(120, 196, 190, 0.22)';
    context.lineWidth = 1;
    context.strokeRect(x + 0.5, y - 12.5, 51, 18);
    label(context, key, x + 26, y + 1, { size: 6.4, color: PALETTE.amber, spacing: 0.7, align: 'center' });
    label(context, action, x + 60, y + 1, { size: 6.2, color: PALETTE.inkDim, spacing: 0.9 });
  });

  const pulse = 0.55 + 0.45 * Math.sin(time * 2.2);
  label(context, BRIEFING.launch, 72, 604, { size: 10, color: PALETTE.amberHot, spacing: 3.4, alpha: pulse });
  label(context, 'A 3–6 MINUTE FLIGHT · KEYBOARD + MOUSE', 72, 628, { size: 6.4, color: PALETTE.muted, spacing: 1.8 });
  label(context, 'CHART THREE SITES · FIND THE PALE SIGNAL · BRING IT HOME', 72, 646, { size: 6.4, color: PALETTE.muted, spacing: 1.4 });

  // A small live telemetry line, so the title screen is the same machine as the flight.
  const blink = Math.sin(time * 3) > 0;
  dot(context, 72, 680, 2.4, blink ? PALETTE.teal : PALETTE.tealDeep, 0.9);
  label(context, 'TENDER LINK NOMINAL · VEIL WINDOW ARMED', 82, 683, { size: 6, color: PALETTE.muted, spacing: 1.3 });
}

export function drawPaused(context, state, time) {
  context.fillStyle = 'rgba(2, 4, 9, 0.62)';
  context.fillRect(0, 0, 1280, 720);
  const width = 440;
  const height = 240;
  const x = 640 - width / 2;
  const y = 240;
  panel(context, x, y, width, height, { fill: 'rgba(4, 9, 16, 0.96)', edge: 'rgba(120, 240, 220, 0.4)', cut: 20 });
  label(context, 'FLIGHT PAUSED', x + 28, y + 44, { size: 18, color: PALETTE.ink, spacing: 4, family: FONTS.display });
  label(context, 'THE VEIL WINDOW HOLDS ITS BREATH', x + 28, y + 66, { size: 6.6, color: PALETTE.teal, spacing: 2 });
  line(context, x + 28, y + 82, x + width - 28, y + 82, 'rgba(120, 196, 190, 0.22)', 1);
  const rows = [
    ['WINDOW LEFT', formatClock(state.windowRemaining)],
    ['FUEL / HULL', `${Math.round(state.ship.fuel)} / ${Math.round(state.ship.hull)}`],
    ['SITES CHARTED', `${state.charted} / ${state.sites.length}`],
    ['SAMPLES', `${state.samples}`],
  ];
  rows.forEach(([name, value], index) => {
    label(context, name, x + 28, y + 108 + index * 20, { size: 7, color: PALETTE.muted, spacing: 1.6 });
    plain(context, value, x + width - 28, y + 109 + index * 20, { size: 9, color: PALETTE.ink, align: 'right', family: FONTS.hud });
  });
  label(context, 'PRESS P OR ENTER TO RESUME', x + width / 2, y + height - 26, { size: 7.4, color: PALETTE.amber, spacing: 2, align: 'center' });
}

export function drawDocked(context, state, time, ui) {
  context.fillStyle = 'rgba(2, 4, 9, 0.55)';
  context.fillRect(0, 0, 1280, 720);
  const width = 720;
  const height = 430;
  const x = 640 - width / 2;
  const y = 150;
  panel(context, x, y, width, height, { fill: 'rgba(4, 9, 16, 0.96)', edge: 'rgba(103, 227, 207, 0.5)', cut: 26 });
  label(context, 'WAYFARER RELAY · SURVEY TENDER 04', x + 32, y + 36, { size: 7, color: PALETTE.teal, spacing: 2.8 });
  label(context, 'DOCKING CLAMP ENGAGED', x + 32, y + 74, { size: 26, color: PALETTE.ink, spacing: 3.4, family: FONTS.display });
  label(context, 'FUEL TOPPED · HULL PATCHED · SURVEY LOG FILED', x + 32, y + 98, { size: 7, color: PALETTE.muted, spacing: 1.8 });
  line(context, x + 32, y + 116, x + width - 32, y + 116, 'rgba(120, 196, 190, 0.24)', 1);

  const services = [
    ['FUEL', `+${state.dockedFuel}`, 'TO 100'],
    ['HULL', `+${state.dockedRepair}`, `TO ${Math.round(state.ship.hull)}`],
    ['WINDOW', `−${MISSION.dockCostSeconds}s`, formatClock(state.windowRemaining)],
    ['SAMPLES', `${state.samples}`, 'ON FILE'],
  ];
  services.forEach(([name, value, sub], index) => {
    const cx = x + 32 + index * 166;
    label(context, name, cx, y + 148, { size: 7, color: PALETTE.muted, spacing: 2.2 });
    plain(context, value, cx, y + 182, { size: 24, color: PALETTE.amberHot, family: FONTS.display });
    label(context, sub, cx, y + 198, { size: 6, color: PALETTE.muted, spacing: 1.2 });
  });
  line(context, x + 32, y + 218, x + width - 32, y + 218, 'rgba(120, 196, 190, 0.16)', 1);
  label(context, 'NEXT SURVEY TASK', x + 32, y + 244, { size: 6.6, color: PALETTE.teal, spacing: 2.2 });
  const objective = state.artifact
    ? 'DELIVER THE VEIL SEED TO THE RELAY'
    : state.paleOpen
      ? 'RECOVER THE VEIL SEED FROM THE PALE SIGNAL'
      : `CHART ${Math.max(0, MISSION.chartGoal - state.charted)} MORE SITES, THEN FIND THE PALE SIGNAL`;
  plain(context, objective, x + 32, y + 264, { size: 13, color: PALETTE.ink });
  plain(context, 'The tender can top the tanks, but it cannot give the window back. Every docking spends twenty seconds.', x + 32, y + 292, { size: 10.5, color: PALETTE.inkDim });
  plain(context, 'Once the Veil Seed is aboard, dock here to close the survey.', x + 32, y + 308, { size: 10.5, color: PALETTE.inkDim });

  const pulse = 0.6 + 0.4 * Math.sin(time * 2.6);
  panel(context, x + 32, y + 338, width - 64, 46, { fill: 'rgba(103, 227, 207, 0.08)', edge: `rgba(103, 227, 207, ${0.3 + pulse * 0.3})`, cut: 12, cuts: ['tl', 'br'] });
  label(context, 'PRESS E OR CLICK TO CAST OFF', x + width / 2, y + 366, { size: 8.4, color: PALETTE.amberHot, spacing: 3, align: 'center', alpha: pulse });
  if (ui.muted) label(context, 'SOUND OFF', x + width - 32, y + 36, { size: 6, color: PALETTE.muted, align: 'right' });
}

function siteListColumns(context, state, x, y, width, limit = 9) {
  const sites = state.sites.slice(0, limit);
  sites.forEach((site, index) => {
    const column = index < 5 ? 0 : 1;
    const row = index < 5 ? index : index - 5;
    const cx = x + column * (width / 2 + 8);
    const cy = y + row * 25;
    const style = SITE_STYLE[site.kind] ?? SITE_STYLE.relay;
    const color = site.scanned ? PALETTE.teal : site.locked ? PALETTE.rose : style.color;
    dot(context, cx + 4, cy - 3, 2.4, color, 0.9);
    label(context, truncate(context, site.name.toUpperCase(), width / 2 - 46, 7.4, FONTS.hud), cx + 14, cy, {
      size: 7.4,
      color: site.scanned ? PALETTE.inkDim : PALETTE.ink,
      spacing: 1.1,
    });
    label(context, site.scanned ? 'CHARTED' : site.locked ? 'MASKED' : 'OPEN', cx + width / 2 - 30, cy, {
      size: 5.8,
      color,
      spacing: 1,
      align: 'right',
    });
  });
}

export function drawVictory(context, state, time) {
  context.fillStyle = 'rgba(2, 4, 9, 0.72)';
  context.fillRect(0, 0, 1280, 720);
  const glow = context.createRadialGradient(640, 320, 40, 640, 340, 600);
  glow.addColorStop(0, 'rgba(244, 184, 96, 0.12)');
  glow.addColorStop(1, 'rgba(244, 184, 96, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, 1280, 720);
  const width = 860;
  const height = 580;
  const x = 640 - width / 2;
  const y = 70;
  panel(context, x, y, width, height, { fill: 'rgba(4, 9, 16, 0.95)', edge: 'rgba(244, 184, 96, 0.55)', cut: 30 });
  label(context, 'MISSION COMPLETE · VEIL SEED DELIVERED', x + 40, y + 42, { size: 7.4, color: PALETTE.teal, spacing: 3 });
  label(context, 'VEIL CHARTED', x + 38, y + 112, { size: 54, color: PALETTE.ink, spacing: 6, family: FONTS.display });
  label(context, state.rank, x + 42, y + 146, { size: 10, color: PALETTE.amberHot, spacing: 4 });
  plain(context, 'The tender has the seed. The chart has a new edge. Somewhere past it, something is still listening.', x + 42, y + 174, { size: 11.4, color: PALETTE.inkDim });

  const stats = [
    ['SCORE', `${state.score}`, PALETTE.amberHot],
    ['SAMPLES', `${state.samples}`, PALETTE.amber],
    ['SITES', `${state.charted}/${state.sites.length}`, PALETTE.teal],
    ['WINDOW LEFT', formatClock(state.windowRemaining), PALETTE.ink],
    ['HULL', `${Math.round(state.ship.hull)}%`, PALETTE.hull],
  ];
  stats.forEach(([name, value, color], index) => {
    const cx = x + 42 + index * 162;
    label(context, name, cx, y + 214, { size: 6.6, color: PALETTE.muted, spacing: 2.2 });
    plain(context, value, cx, y + 244, { size: index === 0 ? 24 : 22, color, family: FONTS.display });
  });
  line(context, x + 40, y + 262, x + width - 40, y + 262, 'rgba(244, 184, 96, 0.22)', 1);

  label(context, 'SURVEY RECORD', x + 42, y + 290, { size: 7, color: PALETTE.teal, spacing: 2.8 });
  siteListColumns(context, state, x + 42, y + 316, width - 84);
  label(context, `${state.log.length} LOG ENTRIES · ${Math.round(state.flightDistance)} KM FLOWN · ${state.artifact ? 'VEIL SEED ABOARD' : ''}`, x + 42, y + 478, {
    size: 6.2,
    color: PALETTE.muted,
    spacing: 1.2,
  });
  const pulse = 0.55 + 0.45 * Math.sin(time * 2.2);
  panel(context, x + 40, y + 500, width - 80, 46, { fill: 'rgba(244, 184, 96, 0.07)', edge: 'rgba(244, 184, 96, 0.4)', cut: 12, cuts: ['tl', 'br'] });
  label(context, 'PRESS ENTER OR CLICK TO FLY AGAIN', x + width / 2, y + 528, { size: 8.4, color: PALETTE.amberHot, spacing: 3, align: 'center', alpha: pulse });
}

export function drawLost(context, state, time) {
  context.fillStyle = 'rgba(2, 4, 9, 0.74)';
  context.fillRect(0, 0, 1280, 720);
  const width = 820;
  const height = 540;
  const x = 640 - width / 2;
  const y = 92;
  panel(context, x, y, width, height, { fill: 'rgba(4, 9, 16, 0.95)', edge: 'rgba(242, 113, 95, 0.5)', cut: 30 });
  label(context, 'SURVEY FLIGHT TERMINATED', x + 40, y + 42, { size: 7.4, color: PALETTE.danger, spacing: 3 });
  label(context, 'SIGNAL LOST', x + 38, y + 112, { size: 54, color: PALETTE.ink, spacing: 6, family: FONTS.display });
  const reasons = {
    hull: 'Hull integrity reached zero. Meridian is off the chart, and the Veil keeps what it caught.',
    window: 'The window closed. The Pale Signal folded away, and the long way home began without you.',
    adrift: 'Fuel gone, hull cold. The tug will find the ship in four hours, and the chart in a drawer.',
  };
  plain(context, reasons[state.lostReason] ?? 'The survey ended early.', x + 42, y + 146, { size: 11.6, color: PALETTE.inkDim });
  const stats = [
    ['SITES CHARTED', `${state.charted}/${state.sites.length}`],
    ['SAMPLES', `${state.samples}`],
    ['WINDOW LEFT', formatClock(state.windowRemaining)],
    ['FLOWN', `${Math.round(state.flightDistance)} KM`],
  ];
  stats.forEach(([name, value], index) => {
    const cx = x + 42 + index * 190;
    label(context, name, cx, y + 192, { size: 6.6, color: PALETTE.muted, spacing: 2.2 });
    plain(context, value, cx, y + 220, { size: 20, color: PALETTE.ink, family: FONTS.display });
  });
  line(context, x + 40, y + 240, x + width - 40, y + 240, 'rgba(242, 113, 95, 0.2)', 1);
  label(context, 'WHAT THE LOG KEEPS', x + 42, y + 268, { size: 7, color: PALETTE.danger, spacing: 2.8 });
  siteListColumns(context, state, x + 42, y + 294, width - 84);
  const pulse = 0.55 + 0.45 * Math.sin(time * 2.2);
  panel(context, x + 40, y + 456, width - 80, 46, { fill: 'rgba(242, 113, 95, 0.08)', edge: 'rgba(242, 113, 95, 0.4)', cut: 12, cuts: ['tl', 'br'] });
  label(context, 'PRESS ENTER OR CLICK TO TRY AGAIN', x + width / 2, y + 484, { size: 8.4, color: PALETTE.amberHot, spacing: 3, align: 'center', alpha: pulse });
}

export function drawMap(context, state, time) {
  context.fillStyle = 'rgba(2, 4, 9, 0.975)';
  context.fillRect(0, 0, 1280, 720);
  panel(context, 24, 76, 1232, 620, { fill: 'rgba(4, 9, 16, 0.92)', edge: 'rgba(120, 196, 190, 0.35)', cut: 22 });
  label(context, 'CINDER VEIL · SURVEY CHART', 48, 106, { size: 9, color: PALETTE.teal, spacing: 3.4 });
  label(context, 'M TO RETURN TO THE COCKPIT', 1232, 106, { size: 6.4, color: PALETTE.muted, spacing: 1.4, align: 'right' });

  const viewX = 48;
  const viewY = 122;
  const viewW = 830;
  const viewH = 550;
  const scale = Math.min(viewW / 4600, viewH / 3000);
  const ox = viewX + (viewW - 4600 * scale) / 2;
  const oy = viewY + (viewH - 3000 * scale) / 2;
  const px = (wx) => ox + wx * scale;
  const py = (wy) => oy + wy * scale;
  context.save();
  context.fillStyle = 'rgba(6, 12, 22, 0.85)';
  context.fillRect(viewX, viewY, viewW, viewH);
  context.strokeStyle = 'rgba(120, 196, 190, 0.16)';
  context.strokeRect(viewX + 0.5, viewY + 0.5, viewW - 1, viewH - 1);
  context.strokeStyle = 'rgba(130, 200, 200, 0.07)';
  context.lineWidth = 1;
  for (let gx = 0; gx <= 4600; gx += 500) {
    context.beginPath();
    context.moveTo(px(gx), oy);
    context.lineTo(px(gx), oy + 3000 * scale);
    context.stroke();
  }
  for (let gy = 0; gy <= 3000; gy += 500) {
    context.beginPath();
    context.moveTo(ox, py(gy));
    context.lineTo(ox + 4600 * scale, py(gy));
    context.stroke();
  }

  const sunGlow = context.createRadialGradient(px(740), py(780), 0, px(740), py(780), 46);
  sunGlow.addColorStop(0, 'rgba(255, 214, 150, 0.8)');
  sunGlow.addColorStop(1, 'rgba(255, 160, 90, 0)');
  context.fillStyle = sunGlow;
  context.beginPath();
  context.arc(px(740), py(780), 46, 0, Math.PI * 2);
  context.fill();
  for (const planet of state.planets) {
    dot(context, px(planet.x), py(planet.y), Math.max(3, planet.radius * scale), planet.tone[0], 0.85);
    if (planet.radius < 60) continue;
    label(context, planet.name.toUpperCase(), px(planet.x), py(planet.y) - Math.max(3, planet.radius * scale) - 8, {
      size: 7,
      color: PALETTE.inkDim,
      align: 'center',
      spacing: 1.6,
      alpha: 0.8,
    });
  }
  for (const belt of state.belts) {
    context.strokeStyle = 'rgba(160, 160, 140, 0.18)';
    context.setLineDash([2, 4]);
    context.beginPath();
    context.ellipse(px(belt.x), py(belt.y), belt.rx * scale, belt.ry * scale, belt.angle, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }
  for (const storm of state.storms) {
    context.fillStyle = storm.tone;
    context.globalAlpha = 0.07;
    context.beginPath();
    context.arc(px(storm.x), py(storm.y), storm.radius * scale, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.strokeStyle = `${storm.tone}88`;
    context.setLineDash([2, 4]);
    context.beginPath();
    context.arc(px(storm.x), py(storm.y), storm.radius * scale, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    label(context, storm.name.toUpperCase(), px(storm.x), py(storm.y) + storm.radius * scale + 11, {
      size: 5.6,
      color: storm.tone,
      align: 'center',
      spacing: 1,
      alpha: 0.65,
    });
  }
  // Station and its dock ring.
  dot(context, px(state.station.x), py(state.station.y), 5, PALETTE.teal, 1);
  context.strokeStyle = 'rgba(103, 227, 207, 0.5)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(px(state.station.x), py(state.station.y), 10, 0, Math.PI * 2);
  context.stroke();
  label(context, 'WAYFARER RELAY', px(state.station.x), py(state.station.y) + 22, { size: 6.4, color: PALETTE.teal, align: 'center', spacing: 1.4 });

  for (const site of state.sites) {
    const style = SITE_STYLE[site.kind] ?? SITE_STYLE.relay;
    const sx = px(site.x);
    const sy = py(site.y);
    const color = site.scanned ? PALETTE.teal : site.locked ? PALETTE.rose : style.color;
    if (site.scanned) {
      dot(context, sx, sy, 3.4, color, 0.95);
      context.strokeStyle = 'rgba(103, 227, 207, 0.5)';
      context.beginPath();
      context.arc(sx, sy, 6.4, 0, Math.PI * 2);
      context.stroke();
    } else {
      context.save();
      context.translate(sx, sy);
      context.rotate(Math.PI / 4);
      context.strokeStyle = color;
      context.lineWidth = 1.1;
      context.strokeRect(-3.6, -3.6, 7.2, 7.2);
      context.restore();
    }
    let labelX = sx;
    let labelY = sy + (site.scanned ? 17 : 16);
    let labelAlign = 'center';
    if (site.id === 'pale') labelY = sy - 13;
    else if (site.id === 'saffron') {
      labelX = sx + 12;
      labelY = sy + 3;
      labelAlign = 'left';
    } else if (site.id === 'rustfall') {
      labelX = sx - 12;
      labelY = sy + 3;
      labelAlign = 'right';
    }
    label(context, site.name.toUpperCase(), labelX, labelY, {
      size: 6.2,
      color: site.scanned ? PALETTE.inkDim : site.locked ? PALETTE.rose : PALETTE.ink,
      align: labelAlign,
      spacing: 1.1,
      alpha: site.scanned ? 0.7 : 0.95,
    });
  }

  if (state.waypoint) {
    context.strokeStyle = 'rgba(244, 184, 96, 0.7)';
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(px(state.ship.x), py(state.ship.y));
    context.lineTo(px(state.waypoint.x), py(state.waypoint.y));
    context.stroke();
    context.setLineDash([]);
  }

  context.save();
  context.translate(px(state.ship.x), py(state.ship.y));
  context.rotate(state.ship.angle);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.moveTo(9, 0);
  context.lineTo(-6, 4.4);
  context.lineTo(-3, 0);
  context.lineTo(-6, -4.4);
  context.closePath();
  context.fill();
  context.restore();
  label(context, 'MERIDIAN', px(state.ship.x), py(state.ship.y) + 20, { size: 6, color: PALETTE.amber, align: 'center', spacing: 1.4 });
  context.strokeStyle = 'rgba(143, 245, 228, 0.18)';
  context.beginPath();
  context.arc(px(state.ship.x), py(state.ship.y), 330 * scale, 0, Math.PI * 2);
  context.stroke();
  context.restore();

  label(context, '◇ OPEN SITE   ● CHARTED   ▲ MERIDIAN', viewX + 12, viewY + viewH - 10, {
    size: 5.8,
    color: PALETTE.muted,
    spacing: 1.2,
    alpha: 0.8,
  });

  // Right-hand mission card.
  const rx = 906;
  const ry = 122;
  const rw = 326;
  panel(context, rx, ry, rw, 550, { fill: 'rgba(5, 11, 20, 0.86)', edge: 'rgba(120, 196, 190, 0.20)', cut: 14, cuts: ['tl', 'br'] });
  label(context, 'MISSION CLOCK', rx + 18, ry + 28, { size: 6.8, color: PALETTE.muted, spacing: 2.4 });
  plain(context, formatClock(state.windowRemaining), rx + 18, ry + 66, {
    size: 34,
    color: state.windowRemaining < 75 ? PALETTE.danger : PALETTE.ink,
    family: FONTS.hud,
  });
  context.fillStyle = 'rgba(244, 184, 96, 0.14)';
  context.fillRect(rx + 18, ry + 78, rw - 36, 2);
  context.fillStyle = state.windowRemaining < 75 ? PALETTE.danger : PALETTE.amber;
  context.fillRect(rx + 18, ry + 78, ((rw - 36) * state.windowRemaining) / MISSION.windowSeconds, 2);
  const mini = [
    ['FUEL', `${Math.round(state.ship.fuel)}`],
    ['HULL', `${Math.round(state.ship.hull)}`],
    ['SAMPLES', `${state.samples}`],
    ['CHARTED', `${state.charted}/${state.sites.length}`],
  ];
  mini.forEach(([name, value], index) => {
    const cx = rx + 18 + (index % 2) * 150;
    const cy = ry + 108 + Math.floor(index / 2) * 38;
    label(context, name, cx, cy, { size: 6, color: PALETTE.muted, spacing: 1.8 });
    plain(context, value, cx, cy + 16, { size: 14, color: PALETTE.ink, family: FONTS.hud });
  });
  line(context, rx + 18, ry + 182, rx + rw - 18, ry + 182, 'rgba(120, 196, 190, 0.2)', 1);
  label(context, 'SITES', rx + 18, ry + 204, { size: 6.8, color: PALETTE.teal, spacing: 2.6 });
  state.sites.forEach((site, index) => {
    const style = SITE_STYLE[site.kind] ?? SITE_STYLE.relay;
    const color = site.scanned ? PALETTE.teal : site.locked ? PALETTE.rose : style.color;
    const cy = ry + 224 + index * 25;
    dot(context, rx + 22, cy - 3, 2.4, color, 0.9);
    label(context, truncate(context, site.name.toUpperCase(), 190, 7, FONTS.hud), rx + 32, cy, {
      size: 7,
      color: site.scanned ? PALETTE.inkDim : PALETTE.ink,
      spacing: 0.9,
    });
    const distance = Math.round(Math.hypot(site.x - state.ship.x, site.y - state.ship.y));
    label(context, site.scanned ? 'CHARTED' : `${distance} KM`, rx + rw - 18, cy, {
      size: 6,
      color: site.scanned ? PALETTE.tealDeep : PALETTE.muted,
      spacing: 0.8,
      align: 'right',
    });
  });
  const noteY = ry + 224 + state.sites.length * 25 + 10;
  line(context, rx + 18, noteY, rx + rw - 18, noteY, 'rgba(120, 196, 190, 0.16)', 1);
  label(context, 'SURVEY OBJECTIVE', rx + 18, noteY + 24, { size: 6.4, color: PALETTE.teal, spacing: 2 });
  const objective = state.artifact
    ? 'DOCK AT WAYFARER RELAY'
    : state.paleOpen
      ? 'RECOVER THE VEIL SEED'
      : `CHART ${Math.max(0, MISSION.chartGoal - state.charted)} MORE SITES`;
  plain(context, objective, rx + 18, noteY + 42, { size: 10.5, color: PALETTE.amberHot, family: FONTS.hud });
}

export function mapPointToWorld(screenX, screenY) {
  const viewX = 48;
  const viewY = 122;
  const viewW = 830;
  const viewH = 550;
  const scale = Math.min(viewW / 4600, viewH / 3000);
  const ox = viewX + (viewW - 4600 * scale) / 2;
  const oy = viewY + (viewH - 3000 * scale) / 2;
  if (screenX < ox || screenY < oy) return null;
  const x = (screenX - ox) / scale;
  const y = (screenY - oy) / scale;
  if (x < 0 || y < 0 || x > 4600 || y > 3000) return null;
  return { x, y };
}

export function drawHud(context, state, time, ui, art) {
  drawTargetCard.art = art;
  if (ui.screen === 'title') {
    drawTitle(context, state, time);
    return;
  }
  if (ui.screen === 'won') {
    drawVictory(context, state, time);
    drawTopBar(context, state, time, ui);
    return;
  }
  if (ui.screen === 'lost') {
    drawLost(context, state, time);
    drawTopBar(context, state, time, ui);
    return;
  }
  if (ui.mapOpen) {
    drawMap(context, state, time);
    drawTopBar(context, state, time, ui);
    return;
  }
  drawTopBar(context, state, time, ui);
  drawLog(context, state);
  drawMinimap(context, state, time);
  drawBottomBar(context, state, time);
  if (ui.screen === 'play') {
    drawTargetCard(context, state, time);
    drawDockHint(context, state, time);
    drawToast(context, state, time);
  }
  if (ui.screen === 'paused') {
    drawTargetCard(context, state, time);
    drawDockHint(context, state, time);
    drawPaused(context, state, time);
  }
  if (ui.screen === 'docked') {
    drawDocked(context, state, time, ui);
  }
}
