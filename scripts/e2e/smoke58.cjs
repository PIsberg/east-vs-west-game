/**
 * What the picture costs, counted rather than timed, so a slow machine gets the
 * same answer as a fast one.
 *
 * 1. Behind the menu and on pause the scene is not drawn again and again. It used
 *    to be, sixty times a second: a paused battle cost as much as a running one.
 *    A camera move on pause is still drawn, and a pause in the middle of a camera
 *    shake does not leave the world askew.
 * 2. The scenery is a handful of draw calls and a soldier or a tank is one skinned
 *    mesh. Trees, rocks, houses and flags used to be 3 to 30 draw calls each.
 * 3. A picture between two looks of a unit does not go through its whole model: the
 *    parts of a man who marches on are the very same React nodes.
 * 4. The war runs at the same speed on every screen: 75 ticks a second at 60 Hz,
 *    144 Hz and 240 Hz. It used to run 2.4 times too fast on a 144 Hz screen. The
 *    test hands out the frames itself, with the time stamps such a screen would give.
 * 5. A city block that collapses leaves a pile one can see. Its mesh had lost its
 *    geometry, so there was nothing there but the cover it gives.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 400000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const open = async (map, fx, deploy = true) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 700, height: 480 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((mapType, fx) => {
      localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', fx);
      localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType }));
      // Frames can be handed out by the test instead of the browser: hands.step(ms)
      const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), queue = new Map();
      let id = 1e6, now = 0;
      window.hands = { on: false, step(ms) { now += ms; const due = [...queue.values()]; queue.clear(); for (const f of due) f(now); }, count: 0 };
      window.requestAnimationFrame = f => { if (hands.on) { queue.set(++id, f); return id; } return raf(t => { now = t; hands.count++; f(t); }); };
      window.cancelAnimationFrame = i => { queue.delete(i); caf(i); };
      window.wait = ms => new Promise(r => setTimeout(r, ms));
      window.drawn = async ms => { const n = window.pictures, f = hands.count; await wait(ms); return { pictures: window.pictures - n, frames: hands.count - f }; };
      window.countPictures = () => { window.pictures = 0; const was = __ewScene.onBeforeRender; __ewScene.onBeforeRender = function () { window.pictures++; return was.apply(this, arguments); }; };
      window.pressP = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }));
    }, map, fx);
    await p.goto(BASE + '?seed=101', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')) && window.__ewScene && window.__ewGL, { timeout: 60000 });
    if (deploy) await go(p);
    return p;
  };
  const go = async p => {
    await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewCam?.state(), { timeout: 60000 });
  };

  // ── 1. Menu and pause, 2. what is drawn, 3. what React touches ─────────────
  const p = await open('COUNTRYSIDE', 'high', false);
  const menu = await p.evaluate(async () => { await wait(4000); countPictures(); const n = { pictures: 0, frames: 0 }; for (let i = 0; i < 40 && n.frames < 40; i++) { const d = await drawn(1500); n.pictures += d.pictures; n.frames += d.frames; } return n; });
  await go(p);
  const r = await p.evaluate(async () => {
    countPictures();
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    await wait(3000);
    // Calls for one picture of the empty field, shadows and effects included
    const g = __ewGL, calls = async () => { g.info.autoReset = false; await wait(200); const c = g.info.render.calls, n = window.pictures; await wait(3000); const out = (g.info.render.calls - c) / Math.max(1, window.pictures - n); g.info.autoReset = true; return Math.round(out); };
    const field = await calls();
    for (let i = 0; i < 4; i++) __ewDebug.spawn('WEST', 'SOLDIER', 90 + i * 22, 120);
    __ewDebug.spawn('WEST', 'TANK', 120, 190);
    __ewDebug.spawn('EAST', 'SOLDIER', 700, 120);
    await wait(2500);
    const skins = {};
    for (const u of __ewDebug.roster()) {
      let n = 0;
      __ewScene.getObjectByName('hull:' + u.id)?.traverse(o => { if (o.isSkinnedMesh) n++; });
      skins[u.type] = Math.max(skins[u.type] ?? 0, n);
    }
    // 3. A marching man: the props React holds for his model stay the same object
    __ewDebug.stance('WEST', 'advance');
    await wait(2500);
    const men = __ewDebug.roster().filter(u => u.type === 'SOLDIER' && u.team === 'WEST').map(u => __ewScene.getObjectByName('hull:' + u.id)).filter(Boolean);
    let same = 0, looks = 0, walked = 0;
    let last = men.map(h => ({ props: h.__r3f.props, x: h.parent.position.x }));
    for (let i = 0; i < 30; i++) {
      const n = window.pictures; while (window.pictures < n + 1) await wait(8);
      const at = men.map(h => ({ props: h.__r3f.props, x: h.parent.position.x }));
      at.forEach((a, k) => { if (a.x !== last[k].x) { walked++; looks++; if (a.props === last[k].props) same++; } });
      last = at;
    }
    __ewDebug.stance('WEST', 'hold');

    // 1. Pause as a missile shakes the ground
    let rig = __ewScene.getObjectByName('hq:WEST'); while (rig.parent !== __ewScene) rig = rig.parent;
    __ewDebug.spawn('WEST', 'MISSILE_STRIKE', 400, 300);
    let shook = false;
    for (let i = 0; i < 120 && !shook; i++) {
      __ewDebug.fastForward(10);
      const n = window.pictures, t = performance.now(); while (window.pictures < n + 1 && performance.now() - t < 2000) await wait(4);
      shook = rig.position.length() > 0;
    }
    pressP();
    // The shake and the ringing ears fade over some 250 pictures, then it is quiet
    for (let from = window.pictures, n = -1; n !== window.pictures && window.pictures - from < 500;) { n = window.pictures; await wait(1500); }
    const askew = rig.position.length();
    const paused = await drawn(2500);
    const before = __ewCamObj.position.length();
    __ewCam.zoom(0.8);
    const zoomed = await drawn(1500), moved = Math.abs(__ewCamObj.position.length() - before);
    pressP();
    const again = await drawn(1500);
    return { field, skins, men: men.length, walked, same, shook, askew, paused, zoomed, moved, again };
  });
  await p.close();
  console.log('menu', JSON.stringify(menu), JSON.stringify(r));
  if (menu.frames < 40) fails.push(`only ${menu.frames} frames in a minute behind the menu: too slow to tell`);
  if (menu.pictures > menu.frames * 0.2) fails.push(`behind the menu ${menu.pictures} of ${menu.frames} frames were drawn`);
  if (r.field > 100) fails.push(`an empty field takes ${r.field} draw calls a picture (at most 100, it should be about 54)`);
  if (r.skins.SOLDIER !== 1 || r.skins.TANK !== 1) fails.push(`skinned meshes per unit, expected one: ${JSON.stringify(r.skins)}`);
  if (r.walked < 20) fails.push(`only ${r.walked} steps of marching men were seen, so nothing was tested`);
  else if (r.same < r.walked * 0.6) fails.push(`the model of a marching man went through React in ${r.walked - r.same} of ${r.walked} pictures`);
  if (!r.shook) fails.push('the missile did not shake the ground, so nothing was tested');
  if (r.askew > 0) fails.push(`paused in mid-shake, and the world stayed ${r.askew.toFixed(2)} off its place`);
  if (r.paused.pictures > 0) fails.push(`${r.paused.pictures} pictures drawn while paused`);
  if (!r.zoomed.pictures || r.moved < 1) fails.push('a camera move on pause was not drawn');
  if (r.again.pictures < 3) fails.push('nothing drawn after the pause');

  // ── 4. The same war on every screen ────────────────────────────────────────
  const q = await open('DESERT', 'low');
  const speeds = await q.evaluate(async () => {
    const out = {}, tick = () => __ewDebug.fastForward(0).tick, turn = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    await wait(2000);
    hands.on = true;
    await wait(300); // the browser's last frames run out
    for (const hz of [60, 144, 240]) {
      for (let i = 0; i < 5; i++) { hands.step(1000 / hz); await turn(); }
      const t = tick(), secs = 3;
      for (let i = 0; i < hz * secs; i++) { hands.step(1000 / hz); await turn(); }
      out[hz] = Math.round((tick() - t) / secs);
    }
    return out;
  });
  await q.close();
  console.log('ticks a second', JSON.stringify(speeds));
  for (const [hz, n] of Object.entries(speeds)) if (n < 72 || n > 78) fails.push(`${n} ticks a second on a ${hz} Hz screen, expected 75`);

  // ── 5. Rubble one can see ──────────────────────────────────────────────────
  const c = await open('URBAN', 'low');
  const pile = await c.evaluate(async () => {
    await wait(1500);
    const at = __ewDebug.buildings.find(x => x.state === 'normal' || !x.state);
    const now = () => __ewDebug.buildings.find(x => x.x === at.x && x.y === at.y);
    for (let i = 0; i < 12 && !(now().isRubble || now().state === 'burnt'); i++) { __ewDebug.airOpsReset?.(); __ewDebug.spawn('WEST', 'MISSILE_STRIKE', at.x, at.y); __ewDebug.fastForward(500); await wait(400); }
    await wait(1500);
    const empty = [];
    __ewScene.traverse(o => { if (o.isMesh && !o.geometry.getAttribute('position')) { const e = o.matrixWorld.elements; empty.push(Math.round(e[12]) + ',' + Math.round(e[14])); } });
    return { house: Math.round(at.x) + ',' + Math.round(at.y), down: !!now().isRubble || now().state === 'burnt', empty };
  });
  await c.close();
  console.log('rubble', JSON.stringify(pile));
  if (!pile.down) fails.push('the house did not come down, so nothing was tested');
  if (pile.empty.length) fails.push('meshes without a geometry at ' + pile.empty.join(' '));

  await b.close();
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
