// Boot and the one loop. Input is read once a frame, the simulation advances in fixed 1/60 s
// steps, and the renderer paints the same stage to every screen: title, flight, chart, dock,
// pause and the two endings. ?shot=cover|scan|discovery|chart stages a fixed frame instead.

import { createWorld } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawHud, mapPointToWorld } from './hud.js';
import { stageShot } from './shots.js';
import { STEP } from './config.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261204;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);
input.setProjector(renderer.toStage);

const ui = { screen: 'title', mapOpen: false, muted: false };
let time = 0;
let accumulator = 0;
let last = performance.now();
let lostHandled = false;

const TITLE_CAMERA = { x: 1520, y: 950 };

function announce(message) {
  status.textContent = message;
}

function resetTitle() {
  world.reset();
  world.state.ship.x = 1640;
  world.state.ship.y = 1186;
  world.state.ship.angle = -1.32;
  world.state.ship.vx = 0;
  world.state.ship.vy = 0;
  world.state.camera.x = TITLE_CAMERA.x;
  world.state.camera.y = TITLE_CAMERA.y;
  world.state.targetId = null;
}

function startGame() {
  world.reset();
  ui.screen = 'play';
  ui.mapOpen = false;
  lostHandled = false;
  accumulator = 0;
  announce('Flight started. Chart three sites, recover the Veil Seed and return to Wayfarer Relay.');
  audio.click();
}

function animateTitle(t) {
  const state = world.state;
  state.camera.x = TITLE_CAMERA.x + Math.sin(t * 0.055) * 46;
  state.camera.y = TITLE_CAMERA.y + Math.cos(t * 0.042) * 28;
  state.ship.x = 1640 + Math.sin(t * 0.11) * 7;
  state.ship.y = 1186 + Math.cos(t * 0.09) * 5;
  state.ship.angle = -1.32 + Math.sin(t * 0.07) * 0.04;
}

function consumeEvents() {
  const events = world.state.events;
  for (const event of events) {
    if (event === 'discovered') audio.discovered();
    else if (event === 'damaged') audio.damaged();
    else if (event === 'scanStart') audio.scanStart();
    else if (event === 'docked') audio.docked();
    else if (event === 'ping' || event === 'click') audio.ping();
    else if (event === 'artifact') audio.victory();
  }
  if (events.includes('discovered')) {
    const newest = world.state.log[0];
    announce(`Survey complete: ${newest?.title ?? 'site charted'}. ${world.state.charted} of ${world.state.sites.length} sites charted.`);
  }
  events.length = 0;
}

function tryDock() {
  const result = world.dock();
  if (result === 'docked') {
    ui.screen = 'docked';
    announce('Docked at Wayfarer Relay. Fuel topped, hull patched. Press E to cast off.');
  } else if (result === 'won') {
    ui.screen = 'won';
    announce(`Veil Seed delivered. Score ${world.state.score}.`);
  } else {
    audio.ping();
    announce('Wayfarer Relay is out of dock range.');
  }
}

function undock() {
  if (ui.screen !== 'docked') return;
  world.undock();
  ui.screen = 'play';
  announce('Cast off. The Veil window is still running.');
}

function isHudPoint(x, y) {
  if (y < 70 || y > 672) return true;
  if (x > 986) return true;
  if (x > 440 && x < 840 && y > 500) return true;
  return false;
}

function handleClick(point) {
  if (ui.screen === 'title') {
    startGame();
    return;
  }
  if (ui.screen === 'won' || ui.screen === 'lost') {
    startGame();
    return;
  }
  if (ui.screen === 'docked') {
    undock();
    return;
  }
  if (ui.screen === 'paused') {
    ui.screen = 'play';
    audio.click();
    return;
  }
  if (ui.mapOpen) {
    const worldPoint = mapPointToWorld(point.x, point.y);
    if (worldPoint) {
      world.setWaypoint({ x: worldPoint.x, y: worldPoint.y, name: 'Chart mark', id: null });
      audio.click();
    }
    return;
  }
  if (ui.screen !== 'play' || isHudPoint(point.x, point.y)) return;
  // A click on a marker sets the course for that site; a click in open space drops a chart mark.
  const state = world.state;
  let nearest = null;
  let nearestDistance = 32;
  for (const site of state.sites) {
    const sx = site.x - state.camera.x + 640;
    const sy = site.y - state.camera.y + 360;
    const d = Math.hypot(point.x - sx, point.y - sy);
    if (d < nearestDistance) {
      nearestDistance = d;
      nearest = site;
    }
  }
  if (nearest) {
    world.setWaypoint(nearest);
    audio.click();
  } else {
    world.setWaypoint({
      x: point.x - 640 + state.camera.x,
      y: point.y - 360 + state.camera.y,
      name: 'Chart mark',
      id: null,
    });
  }
}

function handleInput() {
  let click = input.takeClick();
  while (click !== null) {
    handleClick(click);
    click = input.takeClick();
  }
  if (input.wasPressed('KeyN')) {
    ui.muted = !ui.muted;
    audio.setMuted(ui.muted);
    announce(ui.muted ? 'Sound off.' : 'Sound on.');
  }
  if (ui.screen === 'title') {
    if (input.wasPressed('Enter') || input.wasPressed('Space')) startGame();
    return;
  }
  if (ui.screen === 'won' || ui.screen === 'lost') {
    if (input.wasPressed('Enter') || input.wasPressed('Space')) startGame();
    return;
  }
  if (ui.screen === 'docked') {
    if (input.wasPressed('KeyE') || input.wasPressed('Enter') || input.wasPressed('Space')) undock();
    return;
  }
  if (ui.screen === 'paused') {
    if (input.wasPressed('KeyP') || input.wasPressed('Enter')) {
      ui.screen = 'play';
      announce('Flight resumed.');
      audio.click();
    }
    return;
  }
  // Flight, with or without the chart open.
  if (input.wasPressed('KeyM')) {
    ui.mapOpen = !ui.mapOpen;
    if (ui.mapOpen) announce('Survey chart open. Press M to return.');
    else announce('Back at the helm.');
    audio.click();
  }
  if (input.wasPressed('KeyP')) {
    ui.screen = 'paused';
    announce('Paused.');
    audio.click();
    return;
  }
  if (input.wasPressed('Escape') && ui.mapOpen) ui.mapOpen = false;
  if (input.wasPressed('KeyE') && !ui.mapOpen) {
    const distance = world.stationDistance();
    if (distance < 170) tryDock();
    else {
      audio.ping();
      announce('Wayfarer Relay is out of dock range.');
    }
  }
  if (input.wasRightPressed()) world.setWaypoint(null);
}

function flightControls() {
  const pressed = (codes) => codes.some((code) => input.isDown(code));
  return {
    turn: (pressed(['KeyD', 'ArrowRight']) ? 1 : 0) - (pressed(['KeyA', 'ArrowLeft']) ? 1 : 0),
    thrust: (pressed(['KeyW', 'ArrowUp']) ? 1 : 0) - (pressed(['KeyS', 'ArrowDown']) ? 1 : 0),
    boost: pressed(['ShiftLeft', 'ShiftRight']),
    scan: input.scanHeld(),
  };
}

function stepFlight() {
  const controls = flightControls();
  accumulator += lastDelta;
  let guard = 0;
  while (accumulator >= STEP && ui.screen === 'play' && !ui.mapOpen && guard < 8) {
    world.step(STEP, controls);
    consumeEvents();
    accumulator -= STEP;
    guard += 1;
    if (world.state.status === 'lost' && !lostHandled) {
      lostHandled = true;
      ui.screen = 'lost';
      audio.failed();
      announce(`Signal lost. ${world.state.lostReason}.`);
      break;
    }
  }
  if (ui.screen === 'play') {
    audio.flight(world.state.ship.engine, Math.hypot(world.state.ship.vx, world.state.ship.vy), world.state.scanActive, world.state.ship.hull < 28);
  }
}

let lastDelta = 0;

function frame(now) {
  requestAnimationFrame(frame);
  lastDelta = Math.min(0.25, (now - last) / 1000);
  last = now;
  time += lastDelta;
  input.beginFrame();
  handleInput();
  if (ui.screen === 'title') {
    animateTitle(time);
    accumulator = 0;
  } else if (ui.screen === 'play' && !ui.mapOpen) {
    stepFlight();
  } else {
    accumulator = 0;
    if (ui.screen === 'docked' || ui.screen === 'paused') audio.flight(0, 0, false, false);
  }
  renderer.frame(world.state, time, (context, state, clock) => drawHud(context, state, clock, ui, renderer.art));
}

if (shotName) {
  const scene = stageShot(shotName, world);
  ui.screen = scene.screen;
  ui.mapOpen = Boolean(scene.mapOpen);
  const fixedTime = scene.time ?? 18;
  let painted = 0;
  function paintShot() {
    renderer.frame(world.state, fixedTime, (context, state, clock) => drawHud(context, state, clock, ui, renderer.art));
    painted += 1;
    if (painted < 3) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
} else {
  resetTitle();
  input.onFirstGesture(() => audio.start());
  announce('Veil Surveyor. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

// A small, read-only handle for tests and screenshot tooling on the same page.
window.__veil = { world, ui, renderer };
