// A full-route play-test over the Chrome DevTools Protocol: every rule of a winning flight, the
// lock on the Pale Signal, docking, the loss states, pause, chart and a mouse-set course.

const PORT = process.argv[2] ?? '9333';
const URL_BASE = process.argv[3] ?? 'http://localhost:8080/';

const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const target = list.find((item) => item.type === 'page') ?? (await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: 'PUT' })).json());
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve) => ws.addEventListener('open', resolve, { once: true }));
let nextId = 1;
const pending = new Map();
const errors = [];

ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(JSON.stringify(message.error)));
    else resolve(message.result);
  } else if (message.method === 'Runtime.exceptionThrown') {
    errors.push(message.params.exceptionDetails?.exception?.description ?? message.params.exceptionDetails?.text ?? 'exception');
  } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    errors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '));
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
const KEYS = { Enter: ['Enter', 13], Space: [' ', 32], KeyW: ['w', 87], KeyA: ['a', 65], KeyD: ['d', 68], KeyS: ['s', 83], KeyE: ['e', 69], KeyM: ['m', 77], KeyP: ['p', 80], KeyN: ['n', 78] };
async function key(code, type) {
  const [keyName, vk] = KEYS[code];
  await send('Input.dispatchKeyEvent', {
    type,
    code,
    key: keyName,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    text: type === 'keyDown' && keyName.length === 1 ? keyName : undefined,
  });
}
async function tap(code) {
  await key(code, 'keyDown');
  await sleep(50);
  await key(code, 'keyUp');
  await sleep(140);
}
async function hold(code, ms) {
  await key(code, 'keyDown');
  await sleep(ms);
  await key(code, 'keyUp');
  await sleep(150);
}
async function mouse(type, x, y) {
  await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
}
async function teleport(x, y) {
  await evaluate(`(() => { const s = window.__veil.world.state; s.ship.x = ${x}; s.ship.y = ${y}; s.ship.vx = 0; s.ship.vy = 0; s.camera.x = ${x}; s.camera.y = ${y}; return true; })()`);
  await sleep(250);
}
async function scanAt(x, y, ms) {
  await teleport(x, y);
  await hold('Space', ms);
  await sleep(250);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.bringToFront');
await send('Page.navigate', { url: `${URL_BASE}?seed=20261204` });
await sleep(1600);

const report = {};
await tap('Enter');
await sleep(250);
report.started = await evaluate('window.__veil.ui.screen');

// The Pale Signal refuses a scan until three other charts agree.
await scanAt(4200, 560, 900);
report.locked = await evaluate('(() => { const w = window.__veil.world.state; const p = w.sites.find((s) => s.id === "pale"); return { target: w.targetId, locked: p.locked, progress: p.scanProgress, scanned: p.scanned, charted: w.charted }; })()');

// Three surveys open it.
await scanAt(2265, 1240, 2900);
await scanAt(2470, 1640, 3200);
await scanAt(2848, 1690, 3200);
report.three = await evaluate('(() => { const w = window.__veil.world.state; return { charted: w.charted, paleOpen: w.paleOpen, paleLocked: w.sites.find((s) => s.id === "pale").locked, samples: w.samples, log: w.log.slice(0, 4).map((e) => e.title) }; })()');

// A mouse click drops a course mark.
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 500, y: 330, button: 'left', buttons: 1, clickCount: 1 });
await sleep(60);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 500, y: 330, button: 'left', buttons: 0, clickCount: 1 });
await sleep(250);
report.waypoint = await evaluate('window.__veil.world.state.waypoint');

// Mouse-held scanning on a fourth site.
await teleport(690, 2260);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 330, button: 'left', buttons: 1, clickCount: 1 });
await sleep(2900);
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 330, button: 'left', buttons: 0, clickCount: 1 });
await sleep(250);
report.mouseScan = await evaluate('(() => { const w = window.__veil.world.state; return { charted: w.charted, frostglass: w.sites.find((s) => s.id === "frostglass").scanned }; })()');

// The pale anomaly yields the artifact.
await scanAt(4200, 560, 5000);
report.artifact = await evaluate('(() => { const w = window.__veil.world.state; return { artifact: w.artifact, charted: w.charted, toast: w.toast?.title, paleScanned: w.sites.find((s) => s.id === "pale").scanned }; })()');

// Carry it home, dock, win.
await teleport(2010, 1420);
await tap('KeyE');
await sleep(400);
report.won = await evaluate('(() => { const w = window.__veil.world.state; return { screen: window.__veil.ui.screen, score: w.score, rank: w.rank, status: w.status }; })()');

await tap('Enter');
await sleep(300);
report.restart = await evaluate('(() => { const w = window.__veil.world.state; return { screen: window.__veil.ui.screen, charted: w.charted, artifact: w.artifact, window: w.windowRemaining }; })()');

// Pause and chart.
await tap('KeyP');
report.paused = await evaluate('window.__veil.ui.screen');
await tap('KeyP');
await tap('KeyM');
report.chartOpen = await evaluate('window.__veil.ui.mapOpen');
await tap('KeyM');
report.chartClosed = await evaluate('window.__veil.ui.mapOpen');

// Storm loss.
await evaluate('(() => { const s = window.__veil.world.state; s.ship.hull = 1; s.ship.x = 1210; s.ship.y = 1450; s.ship.vx = 0; s.ship.vy = 0; return true; })()');
await sleep(900);
report.lost = await evaluate('(() => { const w = window.__veil.world.state; return { screen: window.__veil.ui.screen, status: w.status, reason: w.lostReason }; })()');
await tap('Enter');
await sleep(250);
report.afterLoss = await evaluate('(() => { const w = window.__veil.world.state; return { screen: window.__veil.ui.screen, hull: w.ship.hull }; })()');

report.errors = errors;
console.log(JSON.stringify(report, null, 2));
ws.close();
