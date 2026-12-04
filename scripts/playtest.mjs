// A local play-test over the Chrome DevTools Protocol, standard library only. It drives the real
// page in headless Chromium: starts a flight, thrusts, scans a site, docks, wins and restarts, and
// collects every console error and uncaught exception on the way.

const PORT = process.argv[2] ?? '9333';
const URL_BASE = process.argv[3] ?? 'http://localhost:8080/';

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
let target = list.find((item) => item.type === 'page');
if (!target) {
  target = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
let nextId = 1;
const pending = new Map();
const errors = [];
const logs = [];

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') {
    errors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
  } else if (message.method === 'Runtime.consoleAPICalled') {
    const text = message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ');
    logs.push(`${message.params.type}: ${text}`);
    if (message.params.type === 'error') errors.push(text);
  }
});

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}

async function key(code, keyName, type) {
  const vk = { Enter: 13, Space: 32, KeyW: 87, KeyA: 65, KeyD: 68, KeyS: 83, KeyE: 69, KeyM: 77, KeyP: 80, KeyN: 78 }[code] ?? 0;
  await send('Input.dispatchKeyEvent', {
    type,
    code,
    key: keyName,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    text: type === 'keyDown' && keyName.length === 1 ? keyName : undefined,
  });
}

async function tap(code, keyName) {
  await key(code, keyName, 'keyDown');
  await sleep(60);
  await key(code, keyName, 'keyUp');
  await sleep(120);
}

async function hold(code, keyName, ms) {
  await key(code, keyName, 'keyDown');
  await sleep(ms);
  await key(code, keyName, 'keyUp');
  await sleep(120);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Log.enable');
await send('Page.bringToFront');
await send('Page.navigate', { url: `${URL_BASE}?seed=20261204` });
await sleep(1800);

const report = {};
report.title = await evaluate('document.title');
report.boot = await evaluate('typeof window.__veil === "object" && window.__veil.ui.screen');
report.status = await evaluate('document.getElementById("status").textContent');

await tap('Enter', 'Enter');
await sleep(300);
report.started = await evaluate('window.__veil.ui.screen');
const before = await evaluate('({x:window.__veil.world.state.ship.x,y:window.__veil.world.state.ship.y,fuel:window.__veil.world.state.ship.fuel})');

await hold('KeyW', 'w', 900);
const after = await evaluate('({x:window.__veil.world.state.ship.x,y:window.__veil.world.state.ship.y,fuel:window.__veil.world.state.ship.fuel})');
report.thrust = { moved: Math.hypot(after.x - before.x, after.y - before.y) > 40, fuelUsed: before.fuel - after.fuel };

// Fly to Hollowlight Array and hold the scanner on it.
await evaluate('(() => { const s = window.__veil.world.state; s.ship.x = 1945; s.ship.y = 980; s.ship.vx = 0; s.ship.vy = 0; s.camera.x = 1945; s.camera.y = 980; return true; })()');
await sleep(300);
report.targetBefore = await evaluate('window.__veil.world.state.targetId');
await hold('Space', ' ', 3400);
await sleep(300);
report.scan = await evaluate('(() => { const w = window.__veil.world.state; return { charted: w.charted, samples: w.samples, log: w.log[0]?.title, siteScanned: w.sites.find((s) => s.id === "hollowlight").scanned }; })()');

// The chart overlay pauses the flight.
await tap('KeyM', 'm');
await sleep(200);
report.mapOpen = await evaluate('window.__veil.ui.mapOpen');
await tap('KeyM', 'm');
await sleep(200);
report.mapClosed = await evaluate('window.__veil.ui.mapOpen');

// Dock: first without the artifact, then with it.
await evaluate('(() => { const s = window.__veil.world.state; s.ship.x = s.station.x; s.ship.y = s.station.y + 90; s.ship.vx = 0; s.ship.vy = 0; return true; })()');
await sleep(200);
await tap('KeyE', 'e');
await sleep(300);
report.docked = await evaluate('({screen: window.__veil.ui.screen, fuel: window.__veil.world.state.ship.fuel})');
await tap('KeyE', 'e');
await sleep(300);
report.undocked = await evaluate('window.__veil.ui.screen');

await evaluate('(() => { const s = window.__veil.world.state; s.artifact = true; s.ship.x = s.station.x; s.ship.y = s.station.y + 90; return true; })()');
await sleep(200);
await tap('KeyE', 'e');
await sleep(300);
report.won = await evaluate('({screen: window.__veil.ui.screen, score: window.__veil.world.state.score, rank: window.__veil.world.state.rank})');

await tap('Enter', 'Enter');
await sleep(300);
report.restarted = await evaluate('({screen: window.__veil.ui.screen, charted: window.__veil.world.state.charted, window: window.__veil.world.state.windowRemaining})');

// Leave a live frame for a sanity screenshot.
await evaluate('(() => { const s = window.__veil.world.state; s.ship.x = 2010; s.ship.y = 1400; s.camera.x = 2010; s.camera.y = 1370; return true; })()');
await sleep(600);
const shot = await send('Page.captureScreenshot', { format: 'png' });
const { writeFileSync } = await import('node:fs');
writeFileSync('/tmp/veil-live.png', Buffer.from(shot.data, 'base64'));

report.errors = errors;
report.logs = logs.slice(-12);
console.log(JSON.stringify(report, null, 2));
ws.close();
