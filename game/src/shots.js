// The four frames behind ?shot=cover|scan|discovery|chart. Each one resets the real world, flies
// the ship to a place the game can really reach and fills the log with surveys the game can really
// file; nothing is drawn that the running game would not draw. The fixed clock makes each frame
// repeat exactly, which is what a screenshot needs.

import { MISSION } from './config.js';

function logEntry(stamp, title, className, text, yieldLine, tone) {
  return { id: `${title}-${stamp}`, stamp, title, className, text, yieldLine, tone };
}

function scan(id, progress, flash = 0, stamp = null) {
  return { id, progress, flash, stamp };
}

function applySites(state, scans) {
  for (const entry of scans) {
    const site = state.sites.find((item) => item.id === entry.id);
    if (!site) continue;
    site.scanned = true;
    site.scanProgress = 1;
    site.flash = entry.flash;
    site.discoveredAt = entry.stamp;
  }
}

function setTrail(state, points) {
  state.trail = points.map(([x, y], index) => ({
    x,
    y,
    a: 0,
    life: 0.25 + (index / (points.length - 1)) * 1.35,
  }));
}

function engineParticles(state, count, spread = 1) {
  const ship = state.ship;
  const back = ship.angle + Math.PI;
  const cos = Math.cos(ship.angle);
  const sin = Math.sin(ship.angle);
  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const ox = Math.cos(back) * (18 + (i % 5) * 8) - sin * side * 6;
    const oy = Math.sin(back) * (18 + (i % 5) * 8) + cos * side * 6;
    const power = 30 + ((i * 37) % 90);
    state.particles.push({
      x: ship.x + ox,
      y: ship.y + oy,
      vx: Math.cos(back + (i % 7) * 0.08 - 0.24) * power * spread,
      vy: Math.sin(back + (i % 7) * 0.08 - 0.24) * power * spread,
      life: 0.25 + ((i * 13) % 50) / 100,
      maxLife: 0.8,
      size: 1.4 + ((i * 7) % 18) / 10,
      color: i % 4 === 0 ? '#ffd08a' : '#7fe6d6',
      kind: 'engine',
    });
  }
}

function burstAt(state, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + (i % 5) * 0.13;
    const power = 40 + ((i * 53) % 170);
    state.particles.push({
      x: x + Math.cos(angle) * ((i % 4) * 5),
      y: y + Math.sin(angle) * ((i % 4) * 5),
      vx: Math.cos(angle) * power,
      vy: Math.sin(angle) * power,
      life: 0.5 + ((i * 29) % 90) / 100,
      maxLife: 1.4,
      size: 1 + ((i * 11) % 26) / 10,
      color: i % 3 === 0 ? '#ffd08a' : color,
      kind: 'burst',
    });
  }
}

function siteOf(state, id) {
  return state.sites.find((site) => site.id === id);
}

function common(state, { fuel, hull, samples, charted, window: windowLeft }) {
  state.status = 'flying';
  state.ship.fuel = fuel;
  state.ship.hull = hull;
  state.ship.engine = 0.78;
  state.ship.rcs = 0.18;
  state.samples = samples;
  state.charted = charted;
  state.windowRemaining = windowLeft;
  state.elapsed = MISSION.windowSeconds - windowLeft;
  state.paleOpen = true;
  state.artifact = false;
  state.targetId = null;
  state.scanActive = false;
  state.scanSpeedFactor = 1;
  state.camera.shake = 0;
  state.toast = null;
  state.particles = [];
  state.trail = [];
  state.waypoint = null;
  const pale = siteOf(state, 'pale');
  if (pale) pale.locked = false;
}

function coverShot(state) {
  common(state, { fuel: 76, hull: 87, samples: 8, charted: 3, window: 206 });
  state.ship.x = 1840;
  state.ship.y = 1080;
  state.ship.vx = 96;
  state.ship.vy = -58;
  state.ship.angle = -0.75;
  state.camera.x = 1750;
  state.camera.y = 950;
  applySites(state, [scan('anvil', 1, 0, 79), scan('rustfall', 1, 0, 148), scan('saffron', 1, 0, 204)]);
  const target = siteOf(state, 'hollowlight');
  target.scanProgress = 0.38;
  state.targetId = 'hollowlight';
  state.scanActive = true;
  state.scanSpeedFactor = 0.84;
  state.log = [
    logEntry(206, 'Saffron Bloom', 'GAS BLOOM', 'A pollen tide blooms out of Tallow\'s upper cloud deck.', '+3 SAMPLES · +10 FUEL', 'found'),
    logEntry(205, 'Triangulation', 'NAVIGATION', 'Three charts agree. The Pale Signal is open at the Veil\'s north-east edge.', null, 'pale'),
    logEntry(148, 'Rustfall Wreck', 'WRECK FIELD', 'A hauler broke apart here. Something in the hold is still warm.', '+3 SAMPLES · +18 FUEL · -6 HULL', 'found'),
    logEntry(79, 'Anvil Cache', 'SALVAGE CACHE', 'A survey tender left a fuel bladder lashed to the largest rock.', '+2 SAMPLES · +22 FUEL', 'found'),
    logEntry(0, 'Wayfarer Relay', 'DEPARTURE', 'Meridian cleared the tender. The Veil window is open.', null, 'neutral'),
  ];
  setTrail(state, [
    [1620, 1280], [1650, 1250], [1690, 1218], [1725, 1190], [1760, 1155],
    [1790, 1132], [1815, 1105], [1830, 1090], [1840, 1080],
  ]);
  engineParticles(state, 26);
  return { screen: 'play', mapOpen: false, time: 12.4 };
}

function scanShot(state) {
  common(state, { fuel: 47, hull: 72, samples: 10, charted: 4, window: 186 });
  state.ship.x = 3090;
  state.ship.y = 2110;
  state.ship.vx = 62;
  state.ship.vy = 74;
  state.ship.angle = 0.69;
  state.camera.x = 3220;
  state.camera.y = 2190;
  applySites(state, [
    scan('anvil', 1, 0, 70),
    scan('rustfall', 1, 0, 140),
    scan('saffron', 1, 0, 190),
    scan('frostglass', 1, 0, 228),
  ]);
  const target = siteOf(state, 'choir');
  target.scanProgress = 0.68;
  state.targetId = 'choir';
  state.scanActive = true;
  state.scanSpeedFactor = 0.86;
  state.log = [
    logEntry(228, 'Frostglass Crevasse', 'CRYO VENT', 'Blue ice breathes in slow plumes; the crevasse holds a clean sample.', '+2 SAMPLES · +8 FUEL', 'found'),
    logEntry(224, 'Triangulation', 'NAVIGATION', 'Three charts agree. The Pale Signal is open at the Veil\'s north-east edge.', null, 'pale'),
    logEntry(190, 'Saffron Bloom', 'GAS BLOOM', 'A pollen tide blooms out of Tallow\'s upper cloud deck.', '+3 SAMPLES · +10 FUEL', 'found'),
    logEntry(140, 'Rustfall Wreck', 'WRECK FIELD', 'A hauler broke apart here. Something in the hold is still warm.', '+3 SAMPLES · +18 FUEL · -6 HULL', 'found'),
    logEntry(70, 'Anvil Cache', 'SALVAGE CACHE', 'A survey tender left a fuel bladder lashed to the largest rock.', '+2 SAMPLES · +22 FUEL', 'found'),
    logEntry(0, 'Wayfarer Relay', 'DEPARTURE', 'Meridian cleared the tender. The Veil window is open.', null, 'neutral'),
  ];
  setTrail(state, [
    [2880, 1940], [2915, 1970], [2950, 2000], [2985, 2028], [3020, 2055], [3050, 2080], [3075, 2098], [3090, 2110],
  ]);
  engineParticles(state, 20);
  return { screen: 'play', mapOpen: false, time: 21.7 };
}

function discoveryShot(state) {
  common(state, { fuel: 39, hull: 66, samples: 14, charted: 5, window: 142 });
  state.ship.x = 3130;
  state.ship.y = 2130;
  state.ship.vx = 48;
  state.ship.vy = 66;
  state.ship.angle = 0.75;
  state.camera.x = 3220;
  state.camera.y = 2180;
  applySites(state, [
    scan('anvil', 1, 0, 82),
    scan('rustfall', 1, 0, 150),
    scan('saffron', 1, 0, 210),
    scan('frostglass', 1, 0, 250),
    scan('choir', 1, 0.74, 277),
  ]);
  state.targetId = null;
  state.scanActive = false;
  state.log = [
    logEntry(277, 'Choir of Vesper', 'XENO REEF', 'Something under the shallows sings in chords the hull can hear.', '+4 SAMPLES · +6 FUEL', 'found'),
    logEntry(250, 'Frostglass Crevasse', 'CRYO VENT', 'Blue ice breathes in slow plumes; the crevasse holds a clean sample.', '+2 SAMPLES · +8 FUEL', 'found'),
    logEntry(244, 'Triangulation', 'NAVIGATION', 'Three charts agree. The Pale Signal is open at the Veil\'s north-east edge.', null, 'pale'),
    logEntry(210, 'Saffron Bloom', 'GAS BLOOM', 'A pollen tide blooms out of Tallow\'s upper cloud deck.', '+3 SAMPLES · +10 FUEL', 'found'),
    logEntry(150, 'Rustfall Wreck', 'WRECK FIELD', 'A hauler broke apart here. Something in the hold is still warm.', '+3 SAMPLES · +18 FUEL · -6 HULL', 'found'),
    logEntry(82, 'Anvil Cache', 'SALVAGE CACHE', 'A survey tender left a fuel bladder lashed to the largest rock.', '+2 SAMPLES · +22 FUEL', 'found'),
    logEntry(0, 'Wayfarer Relay', 'DEPARTURE', 'Meridian cleared the tender. The Veil window is open.', null, 'neutral'),
  ];
  const choir = siteOf(state, 'choir');
  burstAt(state, choir.x, choir.y, '#8ff5e4', 54);
  engineParticles(state, 16);
  setTrail(state, [
    [2920, 1995], [2955, 2020], [2990, 2048], [3030, 2075], [3065, 2098], [3095, 2115], [3115, 2125], [3130, 2130],
  ]);
  state.toast = {
    title: 'SURVEY COMPLETE',
    subtitle: 'CHOIR OF VESPER',
    lines: ['XENO REEF · +4 SAMPLES · +6 FUEL', 'Something under the shallows sings in chords the hull can hear.'],
    tone: 'found',
    life: 6.5,
    time: 0.55,
  };
  return { screen: 'play', mapOpen: false, time: 33.2 };
}

function chartShot(state) {
  common(state, { fuel: 37, hull: 58, samples: 16, charted: 6, window: 118 });
  state.ship.x = 2700;
  state.ship.y = 1850;
  state.ship.angle = -0.75;
  state.camera.x = 2700;
  state.camera.y = 1800;
  applySites(state, [
    scan('anvil', 1, 0, 72),
    scan('rustfall', 1, 0, 132),
    scan('saffron', 1, 0, 188),
    scan('frostglass', 1, 0, 236),
    scan('hollowlight', 1, 0, 258),
    scan('choir', 1, 0, 292),
  ]);
  state.targetId = null;
  state.scanActive = false;
  state.waypoint = { x: 4240, y: 432, name: 'Pale Signal', id: 'pale' };
  state.log = [
    logEntry(292, 'Choir of Vesper', 'XENO REEF', 'Something under the shallows sings in chords the hull can hear.', '+4 SAMPLES · +6 FUEL', 'found'),
    logEntry(258, 'Hollowlight Array', 'DERELICT RELAY', 'A chain of listening posts, still humming a carrier tone at nobody.', '+2 SAMPLES · +14 FUEL', 'found'),
    logEntry(236, 'Frostglass Crevasse', 'CRYO VENT', 'Blue ice breathes in slow plumes; the crevasse holds a clean sample.', '+2 SAMPLES · +8 FUEL', 'found'),
    logEntry(188, 'Saffron Bloom', 'GAS BLOOM', 'A pollen tide blooms out of Tallow\'s upper cloud deck.', '+3 SAMPLES · +10 FUEL', 'found'),
    logEntry(132, 'Rustfall Wreck', 'WRECK FIELD', 'A hauler broke apart here. Something in the hold is still warm.', '+3 SAMPLES · +18 FUEL · -6 HULL', 'found'),
    logEntry(72, 'Anvil Cache', 'SALVAGE CACHE', 'A survey tender left a fuel bladder lashed to the largest rock.', '+2 SAMPLES · +22 FUEL', 'found'),
    logEntry(0, 'Wayfarer Relay', 'DEPARTURE', 'Meridian cleared the tender. The Veil window is open.', null, 'neutral'),
  ];
  engineParticles(state, 12);
  return { screen: 'play', mapOpen: true, time: 44.6 };
}

export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'scan') return scanShot(state);
  if (name === 'discovery') return discoveryShot(state);
  if (name === 'chart') return chartShot(state);
  return coverShot(state);
}

