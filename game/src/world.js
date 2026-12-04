// The simulation: the Meridian's flight, the nine sites, the storms and rocks, the survey window
// and the survey log. It owns all mutable state; the renderer only reads it. Time advances in fixed
// 1/60 s steps handed in by main, so a slow frame never changes the physics.

import { ATLAS, BRIEFING } from './catalog.js';
import { DAMAGE, MISSION, SHIP, WORLD } from './config.js';
import { clamp, createRandom, distance, lerp, range } from './random.js';

const TRAIL_STEP = 0.05;
const MAX_PARTICLES = 420;

export function createWorld(seed) {
  const random = createRandom(seed);
  const state = {
    seed,
    status: 'flying',
    lostReason: '',
    time: 0,
    elapsed: 0,
    windowRemaining: MISSION.windowSeconds,
    ship: createShip(),
    sites: [],
    stations: [],
    planets: [],
    belts: [],
    storms: [],
    station: null,
    particles: [],
    trail: [],
    log: [],
    toast: null,
    events: [],
    charted: 0,
    samples: 0,
    artifact: false,
    paleOpen: false,
    targetId: null,
    scanLocked: false,
    scanActive: false,
    scanSpeedFactor: 1,
    waypoint: null,
    camera: { x: 2010, y: 1330, shake: 0 },
    damageCooldown: 0,
    stormSoundAt: 0,
    adriftTime: 0,
    trailAt: 0,
    dockedFuel: 0,
    dockedRepair: 0,
    score: 0,
    rank: '',
    bestCombo: 0,
    flightDistance: 0,
  };

  function createShip() {
    return {
      x: ATLAS.station.x,
      y: ATLAS.station.y + 158,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      fuel: 100,
      hull: 100,
      thrust: 0,
      boost: false,
      engine: 0,
      rcs: 0,
    };
  }

  function copySite(source) {
    return {
      ...source,
      scanned: false,
      scanProgress: 0,
      flash: 0,
      discoveredAt: null,
      pulse: range(random, 0, Math.PI * 2),
    };
  }

  function build() {
    const fresh = createShip();
    state.ship = fresh;
    state.sites = ATLAS.sites.map(copySite);
    const pale = state.sites.find((site) => site.artifact);
    if (pale) pale.locked = true;
    state.planets = ATLAS.planets.map((planet) => ({ ...planet }));
    state.station = { ...ATLAS.station };
    state.storms = ATLAS.storms.map((storm) => ({ ...storm }));
    state.belts = ATLAS.belts.map((belt) => ({ ...belt, rocks: buildBelt(belt, random) }));
    state.particles = [];
    state.trail = [];
    state.log = [];
    state.toast = null;
    state.events = [];
    state.charted = 0;
    state.samples = 0;
    state.artifact = false;
    state.paleOpen = false;
    state.targetId = null;
    state.scanLocked = false;
    state.scanActive = false;
    state.waypoint = null;
    state.status = 'flying';
    state.lostReason = '';
    state.elapsed = 0;
    state.time = 0;
    state.windowRemaining = MISSION.windowSeconds;
    state.damageCooldown = 0;
    state.stormSoundAt = 0;
    state.adriftTime = 0;
    state.trailAt = 0;
    state.score = 0;
    state.rank = '';
    state.flightDistance = 0;
    state.camera = { x: fresh.x, y: fresh.y, shake: 0 };
    state.dockedFuel = 0;
    state.dockedRepair = 0;
    addLog('Wayfarer Relay', 'DEPARTURE', 'Meridian cleared the tender. The Veil window is open.', null, 'neutral');
  }

  function addLog(title, className, text, yieldLine, tone = 'found') {
    const stamp = MISSION.windowSeconds - state.windowRemaining;
    state.log.unshift({
      id: `${state.log.length}-${title}`,
      stamp,
      title,
      className,
      text,
      yieldLine,
      tone,
    });
    if (state.log.length > 40) state.log.length = 40;
  }

  function buildBelt(belt, rng) {
    const rocks = [];
    for (let i = 0; i < belt.rocks; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * 0.92 + 0.08;
      const localX = Math.cos(angle) * belt.rx * radius;
      const localY = Math.sin(angle) * belt.ry * radius;
      const cos = Math.cos(belt.angle);
      const sin = Math.sin(belt.angle);
      rocks.push({
        x: belt.x + localX * cos - localY * sin,
        y: belt.y + localX * sin + localY * cos,
        r: range(rng, 3, 15),
        angle: rng() * Math.PI * 2,
        spin: range(rng, -0.4, 0.4),
        drift: range(rng, -2.5, 2.5),
        shade: range(rng, 0.55, 1),
        sides: 5 + Math.floor(rng() * 4),
        seed: rng() * 1000,
      });
    }
    return rocks;
  }

  function spawn(x, y, vx, vy, life, size, color, kind = 'spark') {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    state.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, kind });
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const power = range(random, speed * 0.25, speed);
      spawn(
        x + Math.cos(angle) * range(random, 0, 14),
        y + Math.sin(angle) * range(random, 0, 14),
        Math.cos(angle) * power,
        Math.sin(angle) * power,
        range(random, 0.5, 1.5),
        range(random, 1, 3.6),
        color,
        'burst',
      );
    }
  }

  function addEngineParticles(thrust, boost) {
    if (thrust <= 0) return;
    const back = state.ship.angle + Math.PI;
    const cos = Math.cos(state.ship.angle);
    const sin = Math.sin(state.ship.angle);
    const count = boost ? 4 : 2;
    for (let i = 0; i < count; i += 1) {
      const side = i % 2 === 0 ? -1 : 1;
      const ox = Math.cos(back) * 19 - sin * side * 6;
      const oy = Math.sin(back) * 19 + cos * side * 6;
      const spread = range(random, -0.32, 0.32);
      const power = range(random, 50, boost ? 190 : 120);
      spawn(
        state.ship.x + ox,
        state.ship.y + oy,
        state.ship.vx * 0.45 + Math.cos(back + spread) * power,
        state.ship.vy * 0.45 + Math.sin(back + spread) * power,
        range(random, 0.35, 0.9),
        range(random, 1.2, boost ? 3.8 : 2.8),
        boost ? '#ffd08a' : '#7fe6d6',
        'engine',
      );
    }
  }

  function updateTrail(dt) {
    state.trailAt += dt;
    if (state.trailAt >= TRAIL_STEP) {
      state.trailAt = 0;
      state.trail.push({ x: state.ship.x, y: state.ship.y, a: state.ship.angle, life: 1.6 });
      if (state.trail.length > 42) state.trail.shift();
    }
    for (const point of state.trail) point.life -= dt;
    state.trail = state.trail.filter((point) => point.life > 0);
  }

  function updateParticles(dt) {
    for (const particle of state.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 1 - 1.4 * dt;
      particle.vy *= 1 - 1.4 * dt;
      if (particle.kind === 'engine') {
        particle.vx *= 1 - 1.1 * dt;
        particle.vy *= 1 - 1.1 * dt;
      }
      particle.life -= dt;
    }
    state.particles = state.particles.filter((particle) => particle.life > 0);
    for (const site of state.sites) {
      site.flash = Math.max(0, site.flash - dt * 0.7);
      site.pulse += dt;
    }
  }

  function damageShip(amount, source) {
    if (state.status !== 'flying' || amount <= 0) return;
    state.ship.hull = Math.max(0, state.ship.hull - amount);
    state.camera.shake = Math.min(1, state.camera.shake + amount / 24);
    if (source !== 'storm') {
      state.events.push('damaged');
      if (amount >= 5) addLog('Hull stress', 'DAMAGE', `${Math.round(amount)} points lost to ${source}. The survey continues.`, null, 'danger');
    }
    if (state.ship.hull <= 0) lose('hull');
  }

  function lose(reason) {
    if (state.status !== 'flying') return;
    state.status = 'lost';
    state.lostReason = reason;
    state.events.push('lost');
    const words = {
      hull: 'Hull integrity reached zero. Meridian is off the chart.',
      window: 'The Veil window closed. The Pale Signal folded away with it.',
      adrift: 'Fuel gone and no way home. A rescue tug is four hours out.',
    };
    addLog('Signal lost', 'MISSION END', words[reason] ?? 'The survey ended early.', null, 'danger');
  }

  function unlockPale() {
    if (state.paleOpen) return;
    state.paleOpen = true;
    const pale = state.sites.find((site) => site.artifact);
    if (pale) pale.locked = false;
    state.events.push('ping');
    state.toast = {
      title: 'TRIANGULATION COMPLETE',
      subtitle: 'THE PALE SIGNAL IS OPEN',
      lines: ['Three charts agree. A door in the Veil is holding itself ajar.', 'Set a course for the far north-east.'],
      tone: 'pale',
      life: 6,
      time: 0,
    };
    addLog('Triangulation', 'NAVIGATION', 'Three charts agree. The Pale Signal is open at the Veil\'s north-east edge.', null, 'pale');
  }

  function resolveSite(site) {
    site.scanned = true;
    site.scanProgress = 1;
    site.discoveredAt = MISSION.windowSeconds - state.windowRemaining;
    site.flash = 1;
    state.charted += 1;
    state.samples += site.samples;
    const fuelBefore = state.ship.fuel;
    state.ship.fuel = clamp(state.ship.fuel + site.fuel, 0, 100);
    const fuelGain = Math.round(state.ship.fuel - fuelBefore);
    const yieldParts = [`+${site.samples} SAMPLES`];
    if (fuelGain > 0) yieldParts.push(`+${fuelGain} FUEL`);
    if (site.damage > 0) yieldParts.push(`-${site.damage} HULL`);
    burst(site.x, site.y, site.kind === 'anomaly' ? '#ff8b98' : '#8ff5e4', 46, 240);
    state.events.push('discovered');
    state.toast = {
      title: 'SURVEY COMPLETE',
      subtitle: site.name.toUpperCase(),
      lines: [`${site.className} · ${yieldParts.join(' · ')}`, site.lore],
      tone: site.kind === 'anomaly' ? 'pale' : 'found',
      life: 6.5,
      time: 0,
    };
    addLog(site.name, site.className, site.lore, yieldParts.join(' · '), site.kind === 'anomaly' ? 'pale' : 'found');
    if (site.artifact) {
      state.artifact = true;
      state.events.push('artifact');
      state.toast = {
        title: 'VEIL SEED RECOVERED',
        subtitle: 'THE FAR SIDE IS LISTENING',
        lines: ['The sample is alive. It is also a key.', 'Carry it home to Wayfarer Relay. Dock with E.'],
        tone: 'pale',
        life: 8,
        time: 0,
      };
    } else if (site.damage > 0) {
      damageShip(site.damage, 'the feedback');
    }
    if (state.charted >= MISSION.chartGoal && !state.paleOpen) unlockPale();
    if (state.status === 'flying') {
      state.camera.shake = Math.min(1, state.camera.shake + 0.15);
    }
  }

  function nearestSite() {
    let best = null;
    let bestDistance = SHIP.scanRange;
    for (const site of state.sites) {
      if (site.scanned) continue;
      const d = distance(state.ship.x, state.ship.y, site.x, site.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = site;
      }
    }
    return best;
  }

  function updateScan(dt, scanHeld) {
    const target = nearestSite();
    const targetChanged = (target?.id ?? null) !== state.targetId;
    if (targetChanged) {
      state.targetId = target?.id ?? null;
      if (target) state.events.push('scanStart');
    }
    state.scanLocked = Boolean(target?.locked);
    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    state.scanSpeedFactor = clamp(1.22 - speed / 430, 0.3, 1.06);
    state.scanActive = false;
    for (const site of state.sites) {
      if (site.scanned) continue;
      const inRange = target !== null && site.id === target.id;
      if (inRange && scanHeld && !site.locked) {
        site.scanProgress = clamp(site.scanProgress + (dt / site.scanTime) * state.scanSpeedFactor, 0, 1);
        state.scanActive = true;
        if (random() < 0.22) {
          const mix = site.scanProgress;
          spawn(
            lerp(state.ship.x, site.x, mix) + range(random, -6, 6),
            lerp(state.ship.y, site.y, mix) + range(random, -6, 6),
            range(random, -18, 18),
            range(random, -18, 18),
            range(random, 0.2, 0.7),
            range(random, 0.8, 2.2),
            site.kind === 'anomaly' ? '#ff9aa8' : '#9ff8e8',
            'scan',
          );
        }
        if (site.scanProgress >= 1) resolveSite(site);
      } else if (site.scanProgress > 0) {
        site.scanProgress = Math.max(0, site.scanProgress - dt * 0.06);
      }
    }
    if (state.scanActive && !state.scanWasActive) state.events.push('scanStart');
    state.scanWasActive = state.scanActive;
  }

  function updateStorms(dt) {
    let inStorm = null;
    for (const storm of state.storms) {
      const d = distance(state.ship.x, state.ship.y, storm.x, storm.y);
      if (d < storm.radius) {
        inStorm = storm;
        const push = (1 - d / storm.radius) * 90;
        const angle = Math.atan2(state.ship.y - storm.y, state.ship.x - storm.x) + 0.9;
        state.ship.vx += Math.cos(angle) * push * dt;
        state.ship.vy += Math.sin(angle) * push * dt;
        state.ship.hull = Math.max(0, state.ship.hull - DAMAGE.stormPerSecond * dt);
        state.camera.shake = Math.min(1, state.camera.shake + dt * 0.9);
        if (state.time - state.stormSoundAt > 2.1) {
          state.stormSoundAt = state.time;
          state.events.push('damaged');
        }
        if (random() < dt * 30) {
          spawn(
            state.ship.x + range(random, -50, 50),
            state.ship.y + range(random, -50, 50),
            range(random, -60, 60),
            range(random, -60, 60),
            range(random, 0.2, 0.8),
            range(random, 1, 2.6),
            storm.tone,
            'storm',
          );
        }
        if (state.ship.hull <= 0) lose('hull');
      }
    }
    if (inStorm && state.inStormId !== inStorm.id) {
      state.inStormId = inStorm.id;
      state.toast = {
        title: 'ION SQUALL',
        subtitle: inStorm.name.toUpperCase(),
        lines: ['Charged dust is stripping the hull.', 'Turn out of the weather or lose the ship.'],
        tone: 'danger',
        life: 4.5,
        time: 0,
      };
    } else if (!inStorm) {
      state.inStormId = null;
    }
  }

  function updateAsteroids(dt) {
    state.damageCooldown = Math.max(0, state.damageCooldown - dt);
    for (const belt of state.belts) {
      for (const rock of belt.rocks) {
        rock.angle += rock.spin * dt;
        rock.x += Math.cos(rock.seed) * rock.drift * dt;
        rock.y += Math.sin(rock.seed) * rock.drift * dt;
        const d = distance(state.ship.x, state.ship.y, rock.x, rock.y);
        const min = rock.r + SHIP.radius;
        if (d < min && d > 0.001) {
          const nx = (state.ship.x - rock.x) / d;
          const ny = (state.ship.y - rock.y) / d;
          const overlap = min - d;
          state.ship.x += nx * overlap;
          state.ship.y += ny * overlap;
          const dot = state.ship.vx * nx + state.ship.vy * ny;
          if (dot < 0) {
            state.ship.vx -= 1.7 * dot * nx;
            state.ship.vy -= 1.7 * dot * ny;
          }
          state.ship.vx *= 0.72;
          state.ship.vy *= 0.72;
          if (state.damageCooldown <= 0) {
            state.damageCooldown = DAMAGE.asteroidCooldown;
            burst(state.ship.x, state.ship.y, '#c9b18c', 18, 150);
            damageShip(DAMAGE.asteroid, 'a rock strike');
          }
        }
      }
    }
  }

  function updateShip(dt, controls) {
    const ship = state.ship;
    let turn = controls.turn;
    let thrust = controls.thrust;
    const boosting = Boolean(controls.boost) && ship.fuel > 0;
    ship.boost = boosting;
    if (ship.fuel <= 0) thrust = 0;
    if (thrust > 0 && ship.fuel > 0) {
      const accel = boosting ? SHIP.boostAccel : SHIP.accel;
      ship.vx += Math.cos(ship.angle) * accel * dt;
      ship.vy += Math.sin(ship.angle) * accel * dt;
      ship.fuel = Math.max(0, ship.fuel - (boosting ? SHIP.boostBurn : SHIP.fuelBurn) * dt);
      addEngineParticles(1, boosting);
    } else if (thrust < 0 && ship.fuel > 0) {
      ship.vx -= Math.cos(ship.angle) * SHIP.retro * dt;
      ship.vy -= Math.sin(ship.angle) * SHIP.retro * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * 0.6 * dt);
      addEngineParticles(0.6, false);
    }
    ship.thrust = thrust > 0 ? (boosting ? 1 : 0.7) : thrust < 0 ? 0.35 : 0;
    ship.angle += turn * SHIP.turnRate * dt;
    ship.engine += ((thrust > 0 ? 1 : 0) - ship.engine) * Math.min(1, dt * 9);
    ship.rcs += (Math.abs(turn) - ship.rcs) * Math.min(1, dt * 7);
    const drag = Math.exp(-SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    const px = ship.x;
    const py = ship.y;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;
    state.flightDistance += distance(px, py, ship.x, ship.y);
    const margin = 40;
    if (ship.x < margin) {
      ship.x = margin;
      ship.vx = Math.abs(ship.vx) * 0.4;
    } else if (ship.x > WORLD.width - margin) {
      ship.x = WORLD.width - margin;
      ship.vx = -Math.abs(ship.vx) * 0.4;
    }
    if (ship.y < margin) {
      ship.y = margin;
      ship.vy = Math.abs(ship.vy) * 0.4;
    } else if (ship.y > WORLD.height - margin) {
      ship.y = WORLD.height - margin;
      ship.vy = -Math.abs(ship.vy) * 0.4;
    }
    if (ship.fuel <= 0 && speed < 8) state.adriftTime += dt;
    else state.adriftTime = 0;
    if (state.adriftTime > MISSION.adriftGrace) lose('adrift');
  }

  function updateCamera(dt) {
    const ship = state.ship;
    const targetX = clamp(ship.x + ship.vx * 0.42, 640, WORLD.width - 640);
    const targetY = clamp(ship.y + ship.vy * 0.42, 360, WORLD.height - 360);
    const ease = 1 - Math.exp(-dt * 3.4);
    state.camera.x = lerp(state.camera.x, targetX, ease);
    state.camera.y = lerp(state.camera.y, targetY, ease);
    state.camera.shake = Math.max(0, state.camera.shake - dt * 1.8);
  }

  function updateToast(dt) {
    if (!state.toast) return;
    state.toast.time += dt;
    if (state.toast.time >= state.toast.life) state.toast = null;
  }

  function step(dt, controls) {
    state.events.length = 0;
    if (state.status !== 'flying') {
      updateParticles(dt);
      updateToast(dt);
      return;
    }
    state.time += dt;
    state.elapsed += dt;
    state.windowRemaining = Math.max(0, state.windowRemaining - dt);
    updateShip(dt, controls);
    updateStorms(dt);
    updateAsteroids(dt);
    updateScan(dt, controls.scan);
    updateParticles(dt);
    updateTrail(dt);
    updateToast(dt);
    updateCamera(dt);
    if (state.windowRemaining <= 0 && state.status === 'flying') lose('window');
    if (state.status === 'flying' && state.ship.hull <= 0) lose('hull');
  }

  function dock() {
    if (state.status !== 'flying') return state.status;
    const d = distance(state.ship.x, state.ship.y, state.station.x, state.station.y);
    if (d > MISSION.dockRange) return 'far';
    if (state.artifact) {
      state.status = 'won';
      state.score = Math.round(
        state.samples * 120 +
          state.charted * 250 +
          state.ship.hull * 2 +
          state.windowRemaining * 4 +
          500,
      );
      state.rank =
        state.score >= 3000 ? 'MASTER CARTOGRAPHER' : state.score >= 2400 ? 'SURVEYOR FIRST CLASS' : state.score >= 1700 ? 'FIELD SURVEYOR' : 'VEIL RUNNER';
      state.events.push('won');
      addLog('Veil Seed delivered', 'MISSION COMPLETE', 'Wayfarer Relay has the seed. The chart will have a new edge on it by morning.', `SCORE ${state.score}`, 'pale');
      return 'won';
    }
    state.status = 'docked';
    state.dockedFuel = Math.round(100 - state.ship.fuel);
    state.dockedRepair = Math.min(Math.round(100 - state.ship.hull), MISSION.repairAtDock);
    state.ship.fuel = 100;
    state.ship.hull = Math.min(100, state.ship.hull + MISSION.repairAtDock);
    state.windowRemaining = Math.max(6, state.windowRemaining - MISSION.dockCostSeconds);
    state.events.push('docked');
    addLog('Wayfarer Relay', 'DOCKED', 'Fuel topped, hull patched, survey log filed. Twenty seconds of the window spent.', `FUEL +${state.dockedFuel} · HULL +${state.dockedRepair}`, 'neutral');
    return 'docked';
  }

  function undock() {
    if (state.status !== 'docked') return;
    state.status = 'flying';
    state.ship.vx = Math.cos(state.ship.angle) * 30;
    state.ship.vy = Math.sin(state.ship.angle) * 30;
    state.ship.x += Math.cos(state.ship.angle) * 8;
    state.ship.y += Math.sin(state.ship.angle) * 8;
    state.events.push('click');
  }

  function setWaypoint(site) {
    if (!site) {
      state.waypoint = null;
      return;
    }
    state.waypoint = { x: site.x, y: site.y, name: site.name, id: site.id };
  }

  function objective() {
    if (state.artifact) return 'RETURN TO WAYFARER RELAY — DOCK WITH E';
    if (state.paleOpen) return 'THE PALE SIGNAL IS OPEN — RECOVER THE VEIL SEED';
    return `CHART ${Math.min(state.charted, MISSION.chartGoal)}/${MISSION.chartGoal} SITES TO TRIANGULATE THE PALE SIGNAL`;
  }

  function scanTarget() {
    if (!state.targetId) return null;
    return state.sites.find((site) => site.id === state.targetId) ?? null;
  }

  build();

  return {
    state,
    step,
    dock,
    undock,
    reset: () => build(),
    setWaypoint,
    objective,
    scanTarget,
    stationDistance: () => distance(state.ship.x, state.ship.y, state.station.x, state.station.y),
    briefing: BRIEFING,
  };
}
