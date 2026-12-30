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
  t.clear = async () => { await t.until(() => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); return !__ewDebug.roster().length; }, 9000); }; // a medic brings them back otherwise
};

module.exports = async (look, judge, { map = 'COUNTRYSIDE', query = '' } = {}) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const errors = [], fails = [];
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=7' + query, { waitUntil: 'load', timeout: 60000 });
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
      out[k] = await p.evaluate(`(${f})(window.__field)`);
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
