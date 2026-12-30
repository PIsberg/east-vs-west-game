/**
 * Aircraft fly nose first.
 *
 * What each assertion would have to see to fail:
 *   - A heading applied without regard for East's units standing in a frame
 *     turned about: one side of every aircraft type then flies backwards. West's
 *     fighters did, with the afterburner glowing on the nose.
 *   - A helicopter that flies sideways, as both sides' did.
 *   - The spinning rotor away from the hub: it used to hover 12 units above it.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 720 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' })); });
  await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });

  // Aircraft: nose first, on both sides
  const air = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    __ewDebug.stance('WEST', 'advance'); __ewDebug.stance('EAST', 'advance');
    const out = {};
    for (const type of ['FIGHTER', 'HELICOPTER']) for (const team of ['WEST', 'EAST']) {
      __ewDebug.spawn(team, type, team === 'WEST' ? 120 : 680, 250);
      await wait(1200);
      let u = __ewDebug.unitList.find(u => u.type === type && u.team === team);
      let best = null, near = 40;
      // unitList is from the last UI tick, the scene from the last picture: on a busy machine they part
      for (let i = 0; i < 40 && !best; i++) { if (i) { await wait(100); u = __ewDebug.unitList.find(u => u.type === type && u.team === team) ?? u; } __ewScene.traverse(o => { const d = o.isGroup ? Math.hypot(o.position.x - u.position.x, o.position.z - u.position.y) : 99; if (d < near) { near = d; best = o; } }); }
      // Matrices are as old as the last frame drawn; the hull and the rotor have to be
      // measured in the same moment, or a climbing helicopter has its rotor in the air
      best.updateWorldMatrix(true, true);
      if (type === 'HELICOPTER') { // one skinned mesh: its joints say which end is which
        const at = n => { const o = best.getObjectByName(n), w = __ewCamObj.position.clone(); if (!o) throw new Error('no ' + n); return o.getWorldPosition(w); };
        const nose = at('Chin'), tail = at('Tail'), hub = at('Rotor'), disc = at('disc'), dir = team === 'WEST' ? 1 : -1;
        out[type + team] = { nose: Math.round((nose.x - tail.x) * dir), aside: Math.round(Math.abs(nose.z - tail.z)), rotor: +(disc.y - hub.y).toFixed(1) };
        __ewDebug.kill(team); await wait(300);
        continue;
      }
      let glow = null, model = null; const v = __ewCamObj.position.clone(), at = v.clone(); best.getWorldPosition(at);
      best.traverse(o => { if (o.isMesh && o.material?.color?.getHexString() === 'fb923c' && !glow) { o.getWorldPosition(v); glow = Math.round(v.x - at.x); } });
      best.traverse(o => { if (!model && o.isMesh && o.geometry?.attributes?.position?.count > 60) model = o; });
      // The hull in the direction of flight: how long it is for its width, and
      // where its bulk sits (a jet's is at its back).
      const pos = model.geometry.attributes.position, idx = model.geometry.index, dir = team === 'WEST' ? 1 : -1, pts = [];
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(model.matrixWorld); pts.push([(v.x - at.x) * dir, v.y, v.z - at.z]); }
      const ys = pts.map(q => q[1]), cut = Math.max(...ys);
      const span = (l, k) => Math.max(...l.map(q => q[k])) - Math.min(...l.map(q => q[k]));
      const hull = pts.filter(q => q[1] <= cut);
      let area = 0, moment = 0;
      for (let i = 0; i < (idx ? idx.count : pos.count); i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => pts[idx ? idx.getX(i + k) : i + k]);
        if (Math.max(a[1], b[1], c[1]) > cut) continue;
        const e = [0, 1, 2].map(k => b[k] - a[k]), f = [0, 1, 2].map(k => c[k] - a[k]);
        const s = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]);
        area += s; moment += s * (a[0] + b[0] + c[0]) / 3;
      }
      const mid = (Math.max(...hull.map(q => q[0])) + Math.min(...hull.map(q => q[0]))) / 2;
      out[type + team] = { slim: +(span(hull, 0) / span(hull, 2)).toFixed(2), bulk: +((moment / area - mid) / span(hull, 0)).toFixed(3), glow };
      __ewDebug.kill(team); await wait(300);
    }
    return out;
  });
  for (const team of ['WEST', 'EAST']) {
    check(air['HELICOPTER' + team].nose > 20 && air['HELICOPTER' + team].aside < 14, `${team}'s helicopter does not fly nose first: ${JSON.stringify(air['HELICOPTER' + team])}`);
    check(Math.abs(air['HELICOPTER' + team].rotor) < 2, `${team}'s rotor turns ${air['HELICOPTER' + team].rotor} above the hub`);
    check(air['FIGHTER' + team].bulk < -0.02, `${team}'s fighter flies tail first: ${JSON.stringify(air['FIGHTER' + team])}`);
  }
  check(air.FIGHTERWEST.glow < -5 && air.FIGHTEREAST.glow > 5, `afterburners: West's at ${air.FIGHTERWEST.glow}, East's at ${air.FIGHTEREAST.glow} of the plane`);

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(air));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
