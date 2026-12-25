/**
 * The land: hills you can stand on, houses that are not inside them, and a
 * home view that holds the whole field at any window shape.
 *
 * What each assertion would have to see to fail:
 *   - A unit on a hill floats or sinks: the drawn hill and the height the units
 *     stand at came apart. They were two separate formulas once.
 *   - A house stands in a hill: the last-resort placement stopped clearing the
 *     ground it builds on. Measured over several seeds of the two hilliest maps.
 *   - A corner of the field is off screen, or the far edge hides behind the
 *     scoreboard: the framing no longer follows the shape of the window.
 *   - Zooming and pressing reset lands somewhere else than the opening view.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const open = async (map, seed, quiet = false) => {
    const w = 700, h = 480;
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: w, height: h });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(mapType => { localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType })); }, map);
    await p.goto(`${BASE}?seed=${seed}${quiet ? '' : `&spectate&map=${map}`}`, { waitUntil: 'load', timeout: 60000 });
    if (quiet) { // a field with nobody on it
      await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
      await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('DEPLOY FORCES')).click());
    }
    await p.waitForFunction(() => window.__ewDebug?.hills && window.__ewCamObj && window.__ewCam?.state(), { timeout: 60000 });
    return p;
  };

  // Houses and hills
  let hills = 0, houses = 0;
  for (const map of ['DESERT', 'WINTER']) for (const seed of [1, 3, 5]) {
    const p = await open(map, seed);
    const r = await p.evaluate(() => ({ hills: __ewDebug.hills, houses: __ewDebug.buildings }));
    hills += r.hills.length; houses += r.houses.length;
    for (const s of r.houses) for (const h of r.hills)
      if (Math.hypot(h.x - s.x, h.y - s.y) < h.size * 0.6) fails.push(`${map} seed ${seed}: house at ${Math.round(s.x)},${Math.round(s.y)} stands in the hill at ${Math.round(h.x)},${Math.round(h.y)}`);
    await p.close();
  }
  if (!hills || !houses) fails.push(`nothing to compare: ${hills} hills, ${houses} houses`);

  // A tank on a hill stands on the surface that is drawn there
  const p = await open('COUNTRYSIDE', 3, true);
  const stand = await p.evaluate(async () => {
    const out = [];
    for (const h of __ewDebug.hills) for (const k of [0.1, 0.45, 0.7]) {
      const x = h.x + h.size * k, z = h.y;
      const before = new Set(__ewDebug.unitList.map(u => u.id));
      __ewDebug.stance('WEST', 'hold');
      if (!__ewDebug.spawn('WEST', 'BUNKER', x, z)) continue; // a bunker stays put
      await new Promise(r => setTimeout(r, 500));
      const u = __ewDebug.unitList.find(u => !before.has(u.id) && u.type === 'BUNKER');
      if (!u) continue;
      let ys = [], land = [], wx = u.position.x, wz = u.position.y;
      const v = __ewCamObj.position.clone();
      // The engine knows the bunker before the scene has drawn it
      for (let i = 0; i < 40 && !ys.length; i++) { await new Promise(r => setTimeout(r, 200)); land = []; __ewScene.traverse(o => {
        if (o.isGroup && Math.abs(o.position.x - u.position.x) < 0.01 && Math.abs(o.position.z - u.position.y) < 0.01 ) { o.getWorldPosition(v); ys.push(v.y); wx = v.x; wz = v.z; } // world: an explosion shakes the whole rig
        if (o.isMesh && o.geometry?.getAttribute('aTint')) land.push(o);
      }); }
      if (!ys.length && !__ewDebug.unitList.some(x => x.id === u.id)) continue; // shot meanwhile
      const ray = __ewRaycaster, from = __ewCamObj.position.clone().set(wx, 400, wz);
      ray.set(from, from.clone().set(0, -1, 0));
      const hit = ray.intersectObjects(land, false)[0];
      if (hit) out.push({ k, ys, at: u.position, ground: hit.point.y });
    }
    return out;
  });
  if (stand.length < 3) fails.push(`only ${stand.length} units could be placed on hills`);
  if (!stand.some(s => s.ground > 25)) fails.push('no unit stood on high ground: ' + JSON.stringify(stand));
  for (const s of stand) if (!s.ys.some(y => Math.abs(y - s.ground) < 2.5)) fails.push(`unit at ${s.ys} on ground at ${s.ground.toFixed(1)} (${s.k} of the way out)`);

  // The home view
  const corners = () => p.evaluate(() => [[0, 104], [800, 104], [0, 448], [800, 448]].map(([x, z]) => { const v = __ewCamObj.position.clone().set(x, 0, z).project(__ewCamObj); return [v.x, v.y]; }));
  // The layout measures itself again after a resize; wait for it to hold still
  const settled = async () => {
    let last = '';
    for (let i = 0; i < 20; i++) {
      await new Promise(r => setTimeout(r, 500));
      const c = await corners(), now = JSON.stringify(c);
      if (now === last) return c;
      last = now;
    }
    return corners();
  };
  for (const [w, h] of [[1600, 900], [1280, 800], [900, 640], [844, 390]]) {
    await p.setViewport({ width: w, height: h });
    const c = await settled();
    if (c.some(([x, y]) => Math.abs(x) > 1 || Math.abs(y) > 1)) fails.push(`${w}x${h}: field runs out of the picture ${JSON.stringify(c.map(v => v.map(n => +n.toFixed(2))))}`);
    if (c[0][1] > 0.78) fails.push(`${w}x${h}: far edge at ${c[0][1].toFixed(2)} is under the scoreboard`);
    // and close: some side of the field has to come near an edge of the picture
    if (Math.max(...c.map(([x]) => Math.abs(x)), ...c.map(([, y]) => -y)) < 0.85) fails.push(`${w}x${h}: the field is lost in the picture ${JSON.stringify(c)}`);
  }
  const home = await settled();
  await p.evaluate(() => { __ewCam.zoom(0.5); __ewCam.panTo(120); });
  await new Promise(r => setTimeout(r, 400));
  await p.evaluate(() => __ewCam.reset());
  await new Promise(r => setTimeout(r, 400));
  const back = await corners();
  if (home.some((c, i) => Math.abs(c[0] - back[i][0]) > 0.01 || Math.abs(c[1] - back[i][1]) > 0.01)) fails.push('reset did not return to the opening view: ' + JSON.stringify([home, back]));

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(`hills ${hills}, houses ${houses}, stood on ${stand.length} spots`);
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
