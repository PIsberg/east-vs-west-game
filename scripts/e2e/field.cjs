/**
 * A battlefield to look at one unit on: the real game with nobody but whom the test
 * puts there, and the few questions every such test asks. Not a test itself.
 *
 *   field(async t => { ...in the page, returns what it saw... }, (out, check) => { ...judges it... })
 *
 * The first function runs in the page, so it knows nothing of this side; `t` is what is
 * defined below. One call into the page may take four minutes. If that is not enough, give
 * it several, by name, and a judge for each: field({ tank: async t => ... }, { tank: (out,
 * check) => ... }). Names on the command line run only those.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

const tools = () => {
  const t = window.__field = {};
  t.wait = ms => new Promise(r => setTimeout(r, ms));
  // Three times as long as it takes: in a full suite the battle runs at a third of its speed
  t.until = async (f, ms) => { const from = Date.now(); while (Date.now() - from < ms * 3) { const v = f(); if (v) return v; await t.wait(15); } return null; };
  t.men = (team, type) => __ewDebug.roster().filter(u => u.team === team && (!type || u.type === type));
  t.hull = id => __ewScene.getObjectByName('hull:' + id);
  t.clip = id => { let c = null; t.hull(id)?.traverse(o => { c ??= o.userData.clip; }); return c; };
  t.bone = (id, n) => t.hull(id)?.getObjectByName(n);
  t.at = o => { if (!o) throw new Error('nothing there'); o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
  t.apart = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
  // Game time without waiting for it. The picture follows with the next frame
  t.frame = () => new Promise(r => requestAnimationFrame(() => r()));
  t.skip = async n => { __ewDebug.fastForward(n); await t.frame(); await t.frame(); };
  // Sends one off and says how far it went and what a wheel of its made of that
  t.rolls = async (team, type, wheel, r, far = 45) => {
    __ewDebug.stance(team, 'advance');
    const from = team === 'WEST' ? 160 : 640;
    __ewDebug.spawn(team, type, from, 300);
    const u = await t.until(() => t.men(team, type)[0], 4000), w = await t.until(() => t.bone(u?.id, wheel), 9000);
    if (!w) return null;
    const x = () => t.at(t.hull(u.id))[0], runs = { up: 0, down: 0 };
    for (let i = 0; i < 90 && Math.abs(x() - from) < 8; i++) await t.skip(6);
    await t.wait(200);
    const a = [x(), w.rotation.z];
    for (let i = 0; i < 160 && Math.abs(x() - a[0]) < far; i++) {
      await t.skip(6); // a few pixels at most, or it is no drive any more but a jump
      for (const [k, n] of [['up', 'RunR0'], ['down', 'RunR2']]) { const b = t.bone(u.id, n); if (b && Math.abs(b.position.x) > Math.abs(runs[k])) runs[k] = b.position.x; }
    }
    await t.wait(200);
    return { on: Math.abs(x() - a[0]), wheel: (a[1] - w.rotation.z) * r, up: runs.up, down: runs.down };
  };
  // The picture itself: a square of it round the spot `up` above the field at x, y, r field
  // units to each side, as [red, green, blue] per pixel. For what only the graphics card knows
  t.snap = (x, y, up, r) => new Promise(done => {
    const gl = __ewGL, own = gl.render, cam = __ewCamObj, V = cam.position.constructor;
    gl.render = function (scene, camera) {
      own.call(this, scene, camera);
      if (gl.getRenderTarget()) return;
      gl.render = own;
      const el = gl.domElement, p = new V(x, up, y).project(cam), q = new V(x, up + r, y).project(cam);
      const px = (p.x + 1) / 2 * el.width, py = (1 - p.y) / 2 * el.height, half = Math.max(3, Math.round(Math.abs((1 - q.y) / 2 * el.height - py))), n = half * 2;
      const c = document.createElement('canvas'); c.width = c.height = n;
      const g = c.getContext('2d'); g.drawImage(el, px - half, py - half, n, n, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data, out = [];
      for (let i = 0; i < d.length; i += 4) out.push([d[i], d[i + 1], d[i + 2]]);
      done(out);
    };
  });
  // How much of a snapshot differs from another one, 0 to 1
  t.differs = (a, b, by = 30) => a.filter((c, i) => Math.abs(c[0] - b[i][0]) + Math.abs(c[1] - b[i][1]) + Math.abs(c[2] - b[i][2]) > by).length / a.length;
  // How much of a snapshot does not look like bare ground, by the ground at `bare` in the same light
  t.covered = async (x, y, up, r, bare, by = 60) => {
    const seen = await t.snap(x, y, up, r), g = await t.snap(bare[0], bare[1], 0, 4), mean = [0, 1, 2].map(k => g.reduce((s, c) => s + c[k], 0) / g.length);
    return seen.filter(c => Math.abs(c[0] - mean[0]) + Math.abs(c[1] - mean[1]) + Math.abs(c[2] - mean[2]) > by).length / seen.length;
  };
  // Looks at a spot from nearby: from [ahead, up, side] of it, that far away. look() gives the camera back
  t.look = async (x, y, from, far = 60) => {
    const cam = __ewCamObj, V = cam.position.constructor;
    delete cam.updateMatrixWorld;
    if (from) {
      const eye = cam.clone(), k = far / Math.hypot(...from);
      eye.position.set(x + from[0] * k, 3 + from[1] * k, y + from[2] * k); eye.near = 1; eye.updateProjectionMatrix(); eye.lookAt(new V(x, 3, y)); eye.updateMatrixWorld(true);
      cam.updateMatrixWorld = function () { this.projectionMatrix.copy(eye.projectionMatrix); this.projectionMatrixInverse.copy(eye.projectionMatrixInverse); this.matrixWorld.copy(eye.matrixWorld); this.matrixWorldInverse.copy(eye.matrixWorld).invert(); };
    }
    await t.frame(); await t.frame();
  };
  t.clear = async () => { await t.until(() => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); return !__ewDebug.roster().length; }, 9000); }; // a medic brings them back otherwise
};

module.exports = async (look, judge, { map = 'COUNTRYSIDE', query = '', mode = 'points', seed = 7 } = {}) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const errors = [], fails = [];
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, mode) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: mode, mapType: m }) })) localStorage.setItem(k, v); }, map, mode);
    await p.goto(BASE + '?seed=' + seed + query, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });
    await p.evaluate(tools);
    await p.evaluate(() => __ewDebug.setWeather('clear', 600));
    const check = (ok, what) => { if (!ok) fails.push(what); }, only = process.argv.slice(2).filter(a => !a.startsWith('--'));
    const many = typeof look !== 'function', out = many ? {} : await p.evaluate(`(${look})(window.__field)`);
    if (!many) judge(out, check);
    else for (const [k, f] of Object.entries(look)) {
      if (only.length && !only.includes(k)) continue;
      out[k] = await p.evaluate(`(${f})(window.__field)`).catch(e => { throw new Error(`in ${k}: ${e.message}${(/<anonymous>:(\d+:\d+)/.exec(e.stack || '') || ['', ''])[1].replace(/(.+)/, ' (line $1 of that part)')}`); });
      judge[k](out[k], check);
      await p.evaluate(() => window.__field.clear());
    }
    if (errors.length) fails.push('page errors: ' + errors.join(' | '));
    console.log(JSON.stringify(out));
    if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exitCode = 1; } else console.log('OK');
  } catch (e) {
    console.log('FAIL', e.message);
    process.exitCode = 1;
  } finally {
    await b.close();
  }
};
