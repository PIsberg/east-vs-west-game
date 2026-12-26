/**
 * No light comes or goes during a battle.
 *
 * three.js compiles the number of lights into every shader, so mounting one
 * recompiles all of them. The centre flag used to light up when it was taken,
 * and an orbital laser, a missile and every lightning bolt brought their own:
 * each froze the picture, for seconds on an integrated GPU.
 *
 * Staged with both armies told to hold: West takes the centre flag, then calls
 * an orbital laser and a missile. What it would have to see to fail: the number
 * of lights in the scene differs at any sampled moment from the number at the
 * start, or the count of compiled shaders jumps by half.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 700, height: 480 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'high'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' })); });
  await p.goto(BASE + '?seed=101', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => { [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await p.waitForFunction(() => window.__ewDebug && window.__ewScene && window.__ewGL, { timeout: 60000 });

  const r = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const lights = () => { const n = {}; __ewScene.traverseVisible(o => { if (o.isLight) n[o.type] = (n[o.type] || 0) + 1; }); return JSON.stringify(n); };
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    for (const y of [230, 275, 320]) __ewDebug.spawn('WEST', 'TANK', 150, y);
    await wait(3000);
    const seen = { start: lights() }, programs = __ewGL.info.programs.length;
    const watch = async (name, ms, until) => {
      const t = performance.now();
      while (performance.now() - t < ms) { const l = lights(); if (l !== seen.start) seen[name] = l; if (until?.()) break; await wait(60); }
    };
    for (const dx of [-14, 0, 14]) __ewDebug.spawn('WEST', 'SOLDIER', 400 + dx, 275);
    await wait(400);
    __ewDebug.fastForward(900);
    await watch('flag', 30000, () => __ewDebug.captureOwner === 'WEST');
    const taken = __ewDebug.captureOwner;
    await watch('flag', 1500);
    const laser = __ewDebug.spawn('WEST', 'SATELLITE', 620, 250);
    await watch('laser', 5000);
    __ewDebug.airOpsReset?.();
    const missile = __ewDebug.spawn('WEST', 'MISSILE_STRIKE', 620, 300);
    await watch('missile', 4000);
    return { seen, taken, laser, missile, programs, after: __ewGL.info.programs.length };
  });
  await b.close();
  console.log(JSON.stringify(r));
  const fails = [];
  if (r.taken !== 'WEST') fails.push('the flag was never taken, so nothing was tested');
  if (!r.laser) fails.push('the orbital laser did not launch');
  for (const k of Object.keys(r.seen)) if (k !== 'start') fails.push(`lights changed during ${k}: ${r.seen.start} became ${r.seen[k]}`);
  if (r.after > r.programs * 1.5) fails.push(`compiled shaders went from ${r.programs} to ${r.after}`);
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
