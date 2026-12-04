// The painterly half of the game: stars, nebulae, planets, the comet, the relay and the site
// markers. Nothing here simulates; it is handed a camera, a clock and objects, and draws them.
// All shapes are procedural, so the game ships no image files at all.

import { ATLAS } from './catalog.js';
import { PALETTE, SITE_STYLE } from './config.js';
import { createRandom, range } from './random.js';
import { label, plain } from './text.js';

const STAR_LAYERS = [
  { count: 150, parallax: 0.16, size: [0.5, 1.05], alpha: 0.42, tint: ['#cfd9ef', '#9fb4cc'] },
  { count: 110, parallax: 0.34, size: [0.8, 1.5], alpha: 0.65, tint: ['#f1ead8', '#bcd5df'] },
  { count: 54, parallax: 0.58, size: [1.2, 2.2], alpha: 0.95, tint: ['#ffffff', '#ffe6b8', '#bfe9ff'] },
];

const NEBULAE = [
  { x: 900, y: 700, r: 900, color: '91, 210, 200', p: 0.20 },
  { x: 2900, y: 460, r: 760, color: '176, 120, 180', p: 0.26 },
  { x: 3350, y: 2300, r: 860, color: '72, 150, 170', p: 0.22 },
  { x: 1200, y: 2450, r: 700, color: '180, 108, 110', p: 0.30 },
  { x: 2200, y: 1500, r: 1100, color: '70, 110, 160', p: 0.16 },
  { x: 4300, y: 900, r: 640, color: '150, 90, 140', p: 0.34 },
];

const GALAXIES = [
  { x: 3600, y: 280, rx: 300, ry: 58, angle: 0.5, p: 0.12, color: 'rgba(210, 190, 230, 0.05)' },
  { x: 500, y: 2350, rx: 240, ry: 44, angle: -0.8, p: 0.1, color: 'rgba(180, 220, 225, 0.04)' },
];

function hashSeed(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeStars(seed) {
  const random = createRandom(seed);
  return STAR_LAYERS.map((layer) => {
    const stars = [];
    for (let i = 0; i < layer.count; i += 1) {
      stars.push({
        x: random() * 1280,
        y: random() * 720,
        size: range(random, layer.size[0], layer.size[1]),
        alpha: range(random, 0.45, 1) * layer.alpha,
        phase: random() * Math.PI * 2,
        speed: range(random, 0.4, 1.9),
        tint: layer.tint[Math.floor(random() * layer.tint.length)],
        flare: random() < 0.09,
      });
    }
    return { ...layer, stars };
  });
}

export function createSpaceArt(seed) {
  const layers = makeStars(seed);
  const dustRandom = createRandom(seed ^ 0x9e3779b9);
  const dust = [];
  for (let i = 0; i < 260; i += 1) {
    dust.push({
      x: dustRandom() * ATLAS.sun.x * 6.2,
      y: dustRandom() * 3000,
      size: range(dustRandom, 0.4, 1.3),
      alpha: range(dustRandom, 0.08, 0.3),
      phase: dustRandom() * Math.PI * 2,
    });
  }

  function drawBackdrop(context, camera, time) {
    const width = 1280;
    const height = 720;
    const sky = context.createLinearGradient(0, 0, width * 0.65, height);
    sky.addColorStop(0, '#04060d');
    sky.addColorStop(0.45, '#060b16');
    sky.addColorStop(1, '#02040a');
    context.fillStyle = sky;
    context.fillRect(0, 0, width, height);

    // Two distant galaxies lie under everything, moving almost with the void.
    for (const galaxy of GALAXIES) {
      const gx = (galaxy.x - camera.x) * galaxy.p + width / 2;
      const gy = (galaxy.y - camera.y) * galaxy.p + height / 2;
      context.save();
      context.translate(gx, gy);
      context.rotate(galaxy.angle);
      const glow = context.createRadialGradient(0, 0, 0, 0, 0, galaxy.rx);
      glow.addColorStop(0, galaxy.color);
      glow.addColorStop(0.5, galaxy.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.fillStyle = glow;
      context.beginPath();
      context.ellipse(0, 0, galaxy.rx, galaxy.ry, 0, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Nebulae: soft additive colour, one cloud of three overlapping lobes each.
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const nebula of NEBULAE) {
      const nx = (nebula.x - camera.x) * nebula.p + width / 2;
      const ny = (nebula.y - camera.y) * nebula.p + height / 2;
      const radius = nebula.r;
      if (nx < -radius || nx > width + radius || ny < -radius || ny > height + radius) continue;
      for (let lobe = 0; lobe < 3; lobe += 1) {
        const ox = Math.cos(lobe * 2.2 + nebula.x * 0.01) * radius * 0.28;
        const oy = Math.sin(lobe * 1.7 + nebula.y * 0.01) * radius * 0.2;
        const gradient = context.createRadialGradient(nx + ox, ny + oy, 0, nx + ox, ny + oy, radius * 0.72);
        gradient.addColorStop(0, `rgba(${nebula.color}, 0.115)`);
        gradient.addColorStop(0.42, `rgba(${nebula.color}, 0.055)`);
        gradient.addColorStop(1, 'rgba(0,0,0,0)');
        context.fillStyle = gradient;
        context.beginPath();
        context.ellipse(nx + ox, ny + oy, radius * 0.72, radius * 0.5, lobe * 0.8, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.restore();

    // Stars, in three parallax layers that wrap around the stage.
    for (const layer of layers) {
      const offsetX = camera.x * layer.parallax;
      const offsetY = camera.y * layer.parallax;
      for (const star of layer.stars) {
        let x = star.x - offsetX;
        let y = star.y - offsetY;
        x = ((x % width) + width) % width;
        y = ((y % height) + height) % height;
        const twinkle = 0.72 + 0.28 * Math.sin(time * star.speed + star.phase);
        const alpha = star.alpha * twinkle;
        context.globalAlpha = alpha;
        context.fillStyle = star.tint;
        if (star.size > 1.55) {
          context.beginPath();
          context.arc(x, y, star.size * 0.7, 0, Math.PI * 2);
          context.fill();
          context.globalAlpha = alpha * 0.45;
          context.fillRect(x - star.size * 2.6, y - 0.4, star.size * 5.2, 0.8);
          context.fillRect(x - 0.4, y - star.size * 2.6, 0.8, star.size * 5.2);
        } else {
          context.fillRect(x, y, star.size, star.size);
        }
      }
    }
    context.globalAlpha = 1;

    // Slow dust close to the camera gives the drift a visible grain.
    for (const mote of dust) {
      const x = ((mote.x - camera.x) % (width + 80) + width + 80) % (width + 80) - 40;
      const y = ((mote.y - camera.y) % (height + 80) + height + 80) % (height + 80) - 40;
      const alpha = mote.alpha * (0.6 + 0.4 * Math.sin(time * 0.9 + mote.phase));
      context.globalAlpha = alpha;
      context.fillStyle = '#a9c8d8';
      context.fillRect(x, y, mote.size, mote.size);
    }
    context.globalAlpha = 1;
  }

  function drawSun(context, sun, time) {
    const { x, y, radius: r } = sun;
    context.save();
    context.globalCompositeOperation = 'lighter';
    const outer = context.createRadialGradient(x, y, r * 0.3, x, y, r * 4.4);
    outer.addColorStop(0, 'rgba(255, 214, 148, 0.50)');
    outer.addColorStop(0.18, 'rgba(255, 168, 92, 0.20)');
    outer.addColorStop(0.55, 'rgba(220, 118, 70, 0.06)');
    outer.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = outer;
    context.beginPath();
    context.arc(x, y, r * 4.4, 0, Math.PI * 2);
    context.fill();

    // Corona: a slowly turning ring of uneven rays.
    context.translate(x, y);
    context.rotate(time * 0.012);
    for (let i = 0; i < 34; i += 1) {
      const angle = (i / 34) * Math.PI * 2;
      const length = r * (1.12 + 0.28 * Math.sin(i * 5.3 + time * 0.35) + 0.14 * Math.sin(i * 2.2));
      context.strokeStyle = i % 3 === 0 ? 'rgba(255, 226, 170, 0.22)' : 'rgba(255, 170, 100, 0.10)';
      context.lineWidth = i % 3 === 0 ? 2.2 : 1.1;
      context.beginPath();
      context.moveTo(Math.cos(angle) * r * 0.96, Math.sin(angle) * r * 0.96);
      context.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
      context.stroke();
    }
    context.rotate(-time * 0.012);

    const body = context.createRadialGradient(-r * 0.18, -r * 0.2, r * 0.08, 0, 0, r);
    body.addColorStop(0, '#fffdf2');
    body.addColorStop(0.55, '#ffe5a8');
    body.addColorStop(0.86, '#f6b464');
    body.addColorStop(1, '#dc7a42');
    context.fillStyle = body;
    context.beginPath();
    context.arc(0, 0, r, 0, Math.PI * 2);
    context.fill();
    context.restore();

    // A faint horizontal lens streak, once.
    context.save();
    context.globalCompositeOperation = 'lighter';
    const streak = context.createLinearGradient(x - r * 6, y, x + r * 6, y);
    streak.addColorStop(0, 'rgba(255, 180, 110, 0)');
    streak.addColorStop(0.5, 'rgba(255, 208, 150, 0.12)');
    streak.addColorStop(1, 'rgba(255, 180, 110, 0)');
    context.fillStyle = streak;
    context.fillRect(x - r * 6, y - 1.5, r * 12, 3);
    context.restore();
  }

  function planetFeatures(context, planet, random, time) {
    const { radius: r, kind } = planet;
    if (kind === 'gas') {
      for (let i = 0; i < 16; i += 1) {
        const bandY = -r + (i / 16) * r * 2 + Math.sin(i * 1.7) * 6;
        const thickness = 3 + ((i * 7) % 5) * 3;
        context.strokeStyle = i % 2 === 0 ? 'rgba(255, 226, 180, 0.16)' : 'rgba(60, 26, 24, 0.14)';
        context.lineWidth = thickness;
        context.beginPath();
        context.ellipse(0, bandY, r * 1.06, r * 0.115, 0, -0.35, Math.PI + 0.35);
        context.stroke();
      }
      // One storm oval, so the giant reads as weather rather than a marble.
      context.fillStyle = 'rgba(120, 46, 42, 0.30)';
      context.beginPath();
      context.ellipse(r * 0.18, r * 0.12, r * 0.24, r * 0.10, -0.1, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(255, 196, 140, 0.22)';
      context.lineWidth = 2;
      context.stroke();
    } else if (kind === 'ice') {
      context.fillStyle = 'rgba(255, 255, 255, 0.16)';
      for (let i = 0; i < 9; i += 1) {
        const cx = range(random, -r * 0.82, r * 0.82);
        const cy = range(random, -r * 0.82, r * 0.82);
        const cr = range(random, r * 0.05, r * 0.2);
        context.beginPath();
        context.arc(cx, cy, cr, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = 'rgba(90, 120, 140, 0.18)';
        context.lineWidth = 1.4;
        context.stroke();
      }
    } else if (kind === 'rock') {
      context.fillStyle = 'rgba(70, 32, 24, 0.20)';
      for (let i = 0; i < 14; i += 1) {
        const cx = range(random, -r * 0.8, r * 0.8);
        const cy = range(random, -r * 0.8, r * 0.8);
        const cr = range(random, r * 0.04, r * 0.16);
        context.beginPath();
        context.ellipse(cx, cy, cr, cr * 0.6, range(random, 0, 3), 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = 'rgba(240, 214, 180, 0.08)';
      for (let i = 0; i < 8; i += 1) {
        const cx = range(random, -r * 0.7, r * 0.7);
        const cy = range(random, -r * 0.7, r * 0.7);
        context.beginPath();
        context.arc(cx, cy, range(random, r * 0.05, r * 0.12), 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'ocean') {
      context.fillStyle = 'rgba(21, 58, 62, 0.55)';
      for (let i = 0; i < 7; i += 1) {
        const cx = range(random, -r * 0.7, r * 0.7);
        const cy = range(random, -r * 0.7, r * 0.7);
        const size = range(random, r * 0.12, r * 0.3);
        context.beginPath();
        for (let p = 0; p < 7; p += 1) {
          const angle = (p / 7) * Math.PI * 2;
          const rad = size * (0.7 + random() * 0.5);
          const px = cx + Math.cos(angle) * rad;
          const py = cy + Math.sin(angle) * rad * 0.7;
          if (p === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
      }
      context.fillStyle = 'rgba(220, 255, 250, 0.20)';
      for (let i = 0; i < 16; i += 1) {
        context.beginPath();
        context.arc(range(random, -r * 0.8, r * 0.8), range(random, -r * 0.8, r * 0.8), range(random, 1, r * 0.08), 0, Math.PI * 2);
        context.fill();
      }
    } else if (kind === 'dark') {
      context.strokeStyle = 'rgba(150, 168, 220, 0.13)';
      context.lineWidth = 1.4;
      for (let i = 0; i < 6; i += 1) {
        const y = -r + (i / 6) * r * 2;
        context.beginPath();
        context.ellipse(0, y, r * 0.9, r * 0.06, 0.2, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // A soft mottling shared by every world, broken into highlights and shadow.
    context.globalAlpha = 0.05 + 0.02 * Math.sin(time * 0.05);
    context.fillStyle = '#ffffff';
    for (let i = 0; i < 26; i += 1) {
      context.beginPath();
      context.arc(range(random, -r, r), range(random, -r, r), range(random, 1, 5), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawRing(context, planet, time, front) {
    const { radius: r, rings } = planet;
    const outer = r * rings.outer;
    const outerY = outer * 0.30;
    context.save();
    context.translate(planet.x, planet.y);
    context.rotate(rings.tilt);
    if (front) {
      context.beginPath();
      context.rect(-outer, 0, outer * 2, outerY * 1.1);
      context.clip();
    }
    for (let i = 0; i < 26; i += 1) {
      const mix = i / 26;
      const rr = r * (rings.inner + (rings.outer - rings.inner) * mix);
      const alpha = 0.05 + 0.13 * Math.abs(Math.sin(i * 1.7 + 0.6)) + (i % 7 === 3 ? 0.08 : 0);
      context.strokeStyle = i % 5 === 0 ? 'rgba(255, 236, 205, 0.24)' : `rgba(214, 178, 140, ${alpha})`;
      context.lineWidth = r * 0.035;
      context.beginPath();
      context.ellipse(0, 0, rr, rr * 0.30, 0, 0, Math.PI * 2);
      context.stroke();
    }
    // The planet's shadow across the far side of the ring.
    if (!front) {
      context.fillStyle = 'rgba(4, 6, 12, 0.35)';
      context.beginPath();
      context.ellipse(-r * 0.4, 0, r * 0.72, r * 0.20, 0, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawPlanet(context, planet, time) {
    const { x, y, radius: r } = planet;
    const sun = ATLAS.sun;
    const dx = sun.x - x;
    const dy = sun.y - y;
    const length = Math.hypot(dx, dy) || 1;
    const lx = dx / length;
    const ly = dy / length;
    const random = createRandom(hashSeed(planet.id));
    const tone = planet.tone;

    context.save();
    // Atmosphere and the light spilled into space around the world.
    const halo = context.createRadialGradient(x, y, r * 0.82, x, y, r * 1.6);
    halo.addColorStop(0, `rgba(255, 255, 255, 0.10)`);
    halo.addColorStop(0.45, `rgba(160, 220, 230, 0.045)`);
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(x, y, r * 1.6, 0, Math.PI * 2);
    context.fill();

    if (planet.rings) drawRing(context, planet, time, false);

    context.save();
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.clip();
    context.translate(x, y);
    const shade = context.createRadialGradient(lx * r * 0.52, ly * r * 0.52, r * 0.1, 0, 0, r * 1.22);
    shade.addColorStop(0, tone[2]);
    shade.addColorStop(0.42, tone[0]);
    shade.addColorStop(0.82, tone[1]);
    shade.addColorStop(1, '#0a0d16');
    context.fillStyle = shade;
    context.fillRect(-r, -r, r * 2, r * 2);
    planetFeatures(context, planet, random, time);

    // The night side, and a rim of lit atmosphere on the sunward edge.
    const night = context.createLinearGradient(lx * r, ly * r, -lx * r * 1.25, -ly * r * 1.25);
    night.addColorStop(0, 'rgba(2, 4, 10, 0)');
    night.addColorStop(0.52, 'rgba(2, 4, 10, 0.18)');
    night.addColorStop(1, 'rgba(2, 4, 10, 0.78)');
    context.fillStyle = night;
    context.fillRect(-r, -r, r * 2, r * 2);
    context.restore();

    const sunAngle = Math.atan2(ly, lx);
    context.save();
    context.beginPath();
    context.arc(x, y, r + 0.5, sunAngle - 1.35, sunAngle + 1.35);
    context.strokeStyle = planet.kind === 'dark' ? 'rgba(150, 170, 220, 0.30)' : 'rgba(190, 240, 240, 0.38)';
    context.lineWidth = 1.8;
    context.shadowColor = 'rgba(160, 240, 240, 0.55)';
    context.shadowBlur = 14;
    context.stroke();
    context.restore();

    if (planet.rings) drawRing(context, planet, time, true);
    context.restore();

    // A place-name plate under each world; the chart and the flight share it. A ringed giant's
    // plate sits out to its left, where the rings cannot hide it.
    if (planet.rings) {
      const plateX = x - r - 22;
      const plateY = y - r * 0.34;
      label(context, planet.name.toUpperCase(), plateX, plateY, {
        size: 10,
        color: PALETTE.ink,
        align: 'right',
        spacing: 2.6,
        alpha: 0.72,
      });
      plain(context, planet.note, plateX, plateY + 14, {
        size: 8,
        color: PALETTE.muted,
        align: 'right',
        alpha: 0.78,
      });
    } else {
      const labelY = y + r + 28;
      label(context, planet.name.toUpperCase(), x, labelY, {
        size: 9,
        color: PALETTE.ink,
        align: 'center',
        spacing: 2.4,
        alpha: 0.58,
      });
      plain(context, planet.note, x, labelY + 13, {
        size: 8,
        color: PALETTE.muted,
        align: 'center',
        alpha: 0.7,
      });
    }
  }

  function drawComet(context, time) {
    const tail = ATLAS.cometTail;
    const { x, y, angle, length, width } = tail;
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.globalCompositeOperation = 'lighter';
    const gradient = context.createLinearGradient(0, 0, length, 0);
    gradient.addColorStop(0, 'rgba(200, 245, 255, 0.32)');
    gradient.addColorStop(0.25, 'rgba(150, 220, 245, 0.16)');
    gradient.addColorStop(1, 'rgba(90, 160, 220, 0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(0, -8);
    context.quadraticCurveTo(length * 0.45, -width * 0.42, length, -width * 0.16);
    context.lineTo(length, width * 0.2);
    context.quadraticCurveTo(length * 0.4, width * 0.5, 0, 8);
    context.closePath();
    context.fill();
    for (let i = 0; i < 46; i += 1) {
      const t = i / 46;
      const spread = Math.sin(t * 9 + time * 0.4) * width * 0.3 * t;
      context.globalAlpha = (1 - t) * 0.5;
      context.fillStyle = '#d8f6ff';
      context.beginPath();
      context.arc(length * t, spread + Math.sin(i * 3.1) * width * 0.1, 1.4 - t, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();

    const coma = context.createRadialGradient(x, y, 2, x, y, 64);
    coma.addColorStop(0, 'rgba(235, 252, 255, 0.85)');
    coma.addColorStop(0.3, 'rgba(170, 230, 250, 0.28)');
    coma.addColorStop(1, 'rgba(120, 190, 230, 0)');
    context.fillStyle = coma;
    context.beginPath();
    context.arc(x, y, 64, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#eefbff';
    context.beginPath();
    context.arc(x, y, 12, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(150, 210, 235, 0.5)';
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(x, y, 18 + Math.sin(time * 1.3) * 2, 0, Math.PI * 2);
    context.stroke();
  }

  function drawStation(context, station, time) {
    const { x, y, radius: r } = station;
    context.save();
    context.translate(x, y);
    // Service ring, turning slowly.
    context.save();
    context.rotate(time * 0.09);
    context.strokeStyle = 'rgba(214, 224, 215, 0.92)';
    context.lineWidth = r * 0.14;
    context.beginPath();
    context.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = 'rgba(40, 52, 60, 0.9)';
    context.lineWidth = r * 0.055;
    context.beginPath();
    context.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    context.stroke();
    for (let i = 0; i < 6; i += 1) {
      const angle = (i / 6) * Math.PI * 2;
      context.save();
      context.rotate(angle);
      context.fillStyle = i % 2 === 0 ? '#cbd6cf' : '#a9b8b4';
      context.fillRect(r * 0.34, -r * 0.09, r * 0.46, r * 0.18);
      context.fillStyle = 'rgba(20, 30, 38, 0.8)';
      context.fillRect(r * 0.44, -r * 0.04, r * 0.24, r * 0.08);
      context.restore();
    }
    context.restore();

    // Non-rotating hub and the lit docking throat.
    context.fillStyle = '#d6dfd8';
    context.beginPath();
    context.arc(0, 0, r * 0.27, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#16222c';
    context.beginPath();
    context.arc(0, 0, r * 0.16, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(112, 240, 214, 0.8)';
    context.lineWidth = 2;
    context.beginPath();
    context.arc(0, 0, r * 0.2, time * 0.6, time * 0.6 + 2.1);
    context.stroke();

    context.fillStyle = '#e7ecdf';
    context.fillRect(-r * 1.02, -r * 0.045, r * 0.26, r * 0.09);
    context.fillStyle = '#f4b860';
    context.fillRect(-r * 1.06, -r * 0.08, r * 0.08, r * 0.16);
    context.strokeStyle = 'rgba(220, 230, 220, 0.6)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(r * 0.16, -r * 0.2);
    context.lineTo(r * 0.16, -r * 0.62);
    context.stroke();
    context.fillStyle = '#f4b860';
    context.beginPath();
    context.arc(r * 0.16, -r * 0.66, 2.2, 0, Math.PI * 2);
    context.fill();

    // Blinking harbour lights.
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + 0.4;
      const blink = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 1.8);
      context.fillStyle = i === 0 ? `rgba(255, 120, 110, ${0.4 + blink * 0.6})` : `rgba(120, 245, 220, ${0.3 + blink * 0.5})`;
      context.beginPath();
      context.arc(Math.cos(angle) * r * 0.9, Math.sin(angle) * r * 0.9, 2.4, 0, Math.PI * 2);
      context.fill();
    }

    // A docking ring on the chart: the one place in the Veil that answers.
    context.strokeStyle = `rgba(120, 240, 214, ${0.18 + 0.06 * Math.sin(time * 1.4)})`;
    context.setLineDash([4, 8]);
    context.lineWidth = 1;
    context.beginPath();
    context.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.restore();

    label(context, 'WAYFARER RELAY', x, y - r * 1.72, {
      size: 10,
      color: PALETTE.teal,
      align: 'center',
      spacing: 2.6,
      alpha: 0.9,
    });
    plain(context, 'SURVEY TENDER · FUEL & HULL', x, y - r * 1.72 + 14, {
      size: 8,
      color: PALETTE.muted,
      align: 'center',
    });
  }

  function drawBelt(context, belt) {
    for (const rock of belt.rocks) {
      const shade = rock.shade;
      const base = belt.tone;
      context.save();
      context.translate(rock.x, rock.y);
      context.rotate(rock.angle);
      context.beginPath();
      for (let i = 0; i < rock.sides; i += 1) {
        const angle = (i / rock.sides) * Math.PI * 2;
        const radius = rock.r * (0.72 + 0.28 * Math.sin(i * 3.7 + rock.seed));
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fillStyle = base;
      context.globalAlpha = 0.55 + shade * 0.4;
      context.fill();
      context.globalAlpha = 0.7;
      context.strokeStyle = 'rgba(210, 200, 180, 0.28)';
      context.lineWidth = 0.8;
      context.stroke();
      context.globalAlpha = 0.25;
      context.fillStyle = '#0b0d13';
      context.beginPath();
      context.arc(rock.r * 0.25, rock.r * 0.2, rock.r * 0.4, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
  }

  function drawStorm(context, storm, time) {
    const { x, y, radius: r, tone } = storm;
    context.save();
    context.globalCompositeOperation = 'lighter';
    const glow = context.createRadialGradient(x, y, r * 0.1, x, y, r);
    glow.addColorStop(0, `${tone}22`);
    glow.addColorStop(0.55, `${tone}14`);
    glow.addColorStop(1, `${tone}00`);
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = 'source-over';

    context.strokeStyle = `${tone}55`;
    context.setLineDash([3, 9]);
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);

    for (let arm = 0; arm < 5; arm += 1) {
      const base = time * 0.16 + arm * 1.26;
      context.strokeStyle = `${tone}33`;
      context.lineWidth = 1.6;
      context.beginPath();
      for (let i = 0; i <= 30; i += 1) {
        const t = i / 30;
        const angle = base + t * 2.4;
        const radius = r * (0.15 + t * 0.78);
        const px = x + Math.cos(angle) * radius;
        const py = y + Math.sin(angle) * radius * 0.82;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.stroke();
    }
    // Two short lightning cuts, deterministic in the clock.
    for (let bolt = 0; bolt < 2; bolt += 1) {
      const seed = Math.floor(time * 0.7) + bolt * 17;
      const angle = (seed * 2.399) % (Math.PI * 2);
      const length = r * (0.5 + 0.3 * ((seed * 0.37) % 1));
      context.strokeStyle = 'rgba(230, 245, 255, 0.35)';
      context.lineWidth = 1.1;
      context.beginPath();
      let px = x + Math.cos(angle) * r * 0.2;
      let py = y + Math.sin(angle) * r * 0.2;
      context.moveTo(px, py);
      for (let i = 1; i <= 5; i += 1) {
        px += Math.cos(angle + Math.sin(i * 7 + seed) * 0.5) * (length / 5);
        py += Math.sin(angle + Math.sin(i * 7 + seed) * 0.5) * (length / 5);
        context.lineTo(px, py);
      }
      context.stroke();
    }
    context.restore();

    label(context, storm.name.toUpperCase(), x, y + 4, {
      size: 8,
      color: tone,
      align: 'center',
      spacing: 2,
      alpha: 0.62,
    });
    label(context, 'ION WEATHER', x, y + 16, {
      size: 6.5,
      color: PALETTE.muted,
      align: 'center',
      spacing: 1.4,
      alpha: 0.7,
    });
  }

  function drawIcon(context, kind, size, color) {
    context.save();
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 1.6;
    context.lineCap = 'round';
    switch (kind) {
      case 'array':
        for (let i = 0; i < 3; i += 1) {
          context.globalAlpha = 1 - i * 0.22;
          context.beginPath();
          context.arc(0, 2, size * (0.25 + i * 0.2), Math.PI * 1.1, Math.PI * 1.9);
          context.stroke();
        }
        context.beginPath();
        context.moveTo(-size * 0.55, size * 0.45);
        context.lineTo(-size * 0.55, -size * 0.1);
        context.stroke();
        context.beginPath();
        context.arc(0, 2, 1.8, 0, Math.PI * 2);
        context.fill();
        break;
      case 'vent':
        for (let i = -1; i <= 1; i += 1) {
          context.beginPath();
          context.moveTo(i * size * 0.32, size * 0.55);
          context.quadraticCurveTo(i * size * 0.6, 0, i * size * 0.24, -size * 0.55);
          context.stroke();
        }
        break;
      case 'wreck':
        context.beginPath();
        context.moveTo(-size * 0.6, -size * 0.2);
        context.lineTo(-size * 0.1, -size * 0.45);
        context.lineTo(-size * 0.15, 0);
        context.lineTo(size * 0.1, size * 0.1);
        context.stroke();
        context.beginPath();
        context.moveTo(size * 0.2, -size * 0.4);
        context.lineTo(size * 0.58, -size * 0.1);
        context.lineTo(size * 0.3, size * 0.42);
        context.stroke();
        break;
      case 'monolith':
        context.beginPath();
        context.moveTo(0, -size * 0.62);
        context.lineTo(size * 0.3, size * 0.55);
        context.lineTo(-size * 0.3, size * 0.55);
        context.closePath();
        context.stroke();
        context.beginPath();
        context.moveTo(0, -size * 0.3);
        context.lineTo(0, size * 0.3);
        context.stroke();
        break;
      case 'reef':
        for (let i = 0; i < 4; i += 1) {
          const x = (i - 1.5) * size * 0.26;
          context.beginPath();
          context.moveTo(x, size * 0.5);
          context.quadraticCurveTo(x + size * 0.3, 0, x, -size * (0.2 + (i % 3) * 0.16));
          context.stroke();
        }
        break;
      case 'cache':
        context.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const angle = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const px = Math.cos(angle) * size * 0.52;
          const py = Math.sin(angle) * size * 0.52;
          if (i === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
        context.closePath();
        context.stroke();
        context.fillRect(-1.3, -1.3, 2.6, 2.6);
        break;
      case 'comet':
        context.beginPath();
        context.moveTo(-size * 0.5, size * 0.5);
        context.lineTo(size * 0.3, -size * 0.5);
        context.stroke();
        context.beginPath();
        context.arc(size * 0.34, -size * 0.52, size * 0.2, 0, Math.PI * 2);
        context.fill();
        break;
      case 'bloom':
        for (let i = 0; i < 6; i += 1) {
          const angle = (i / 6) * Math.PI * 2;
          context.beginPath();
          context.ellipse(Math.cos(angle) * size * 0.3, Math.sin(angle) * size * 0.3, size * 0.18, size * 0.1, angle, 0, Math.PI * 2);
          context.stroke();
        }
        context.beginPath();
        context.arc(0, 0, size * 0.1, 0, Math.PI * 2);
        context.fill();
        break;
      default:
        for (let i = 0; i < 3; i += 1) {
          context.globalAlpha = 0.35 + i * 0.25;
          context.beginPath();
          context.arc(0, 0, size * (0.22 + i * 0.16), 0.4 + i, 5.6 + i);
          context.stroke();
        }
        context.beginPath();
        context.arc(0, 0, 1.6, 0, Math.PI * 2);
        context.fill();
        break;
    }
    context.restore();
  }

  function drawSite(context, site, time, { targeted = false, waypoint = false } = {}) {
    const style = SITE_STYLE[site.kind] ?? SITE_STYLE.relay;
    const color = site.scanned ? '#7d95a0' : style.color;
    const pulse = 0.5 + 0.5 * Math.sin(time * 2 + site.pulse);
    const locked = site.locked;
    context.save();
    context.translate(site.x, site.y);

    if (site.flash > 0) {
      context.globalAlpha = site.flash * 0.6;
      context.strokeStyle = site.kind === 'anomaly' ? PALETTE.rose : PALETTE.teal;
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, 30 + (1 - site.flash) * 90, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
    }

    // Pulse and bracket rings.
    context.strokeStyle = locked ? 'rgba(255, 125, 143, 0.5)' : `${color}${site.scanned ? '44' : '88'}`;
    context.lineWidth = 1;
    context.beginPath();
    context.arc(0, 0, 26 + pulse * 5, 0, Math.PI * 2);
    context.stroke();
    if (!site.scanned) {
      context.setLineDash([3, 7]);
      context.lineDashOffset = -time * 14;
      context.strokeStyle = `${color}66`;
      context.beginPath();
      context.arc(0, 0, 36, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }

    if (targeted) {
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 1.4;
      const size = 46;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        context.beginPath();
        context.moveTo(sx * size - sx * 10, sy * size);
        context.lineTo(sx * size, sy * size);
        context.lineTo(sx * size, sy * size - sy * 10);
        context.stroke();
      }
    }

    context.fillStyle = locked ? 'rgba(40, 10, 20, 0.8)' : 'rgba(7, 14, 24, 0.92)';
    context.strokeStyle = locked ? 'rgba(255, 125, 143, 0.7)' : `${color}aa`;
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(0, 0, 19, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    drawIcon(context, style.icon, 22, locked ? '#d98292' : color);

    if (site.scanned) {
      context.fillStyle = 'rgba(7, 14, 24, 0.95)';
      context.strokeStyle = '#7d95a0';
      context.beginPath();
      context.arc(15, -15, 7, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.strokeStyle = PALETTE.teal;
      context.lineWidth = 1.4;
      context.beginPath();
      context.moveTo(11.5, -15);
      context.lineTo(14, -12.5);
      context.lineTo(18.5, -18);
      context.stroke();
    }

    if (waypoint) {
      context.strokeStyle = PALETTE.amber;
      context.lineWidth = 1.2;
      context.setLineDash([2, 4]);
      context.beginPath();
      context.arc(0, 0, 60, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }

    label(context, site.name.toUpperCase(), 0, 58, {
      size: 8.5,
      color: site.scanned ? '#8fa2aa' : locked ? '#e39aa6' : PALETTE.ink,
      align: 'center',
      spacing: 1.8,
      alpha: site.scanned ? 0.65 : 0.94,
    });
    label(context, locked ? 'SIGNAL MASKED' : site.scanned ? 'CHARTED' : site.className, 0, 69, {
      size: 6.4,
      color: locked ? PALETTE.rose : site.scanned ? PALETTE.tealDeep : PALETTE.muted,
      align: 'center',
      spacing: 1.5,
      alpha: 0.82,
    });
    context.restore();
  }

  return {
    drawBackdrop,
    drawSun,
    drawPlanet,
    drawComet,
    drawStation,
    drawBelt,
    drawStorm,
    drawSite,
    drawIcon,
  };
}
