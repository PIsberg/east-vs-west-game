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
      // One skinned mesh each: its joints say which end is which
      const u = __ewDebug.roster().find(u => u.type === type && u.team === team), dir = team === 'WEST' ? 1 : -1;
      const joint = n => __ewScene.getObjectByName('hull:' + u.id)?.getObjectByName(n);
      for (let i = 0; i < 40 && !joint('Body'); i++) await wait(100);
      const at = n => { const o = joint(n), w = __ewCamObj.position.clone(); if (!o) throw new Error('no ' + n); return o.getWorldPosition(w); };
      // Only once it has been drawn on its way: before its first picture it points wherever it was built
      for (let i = 0, x = at('Body').x; i < 60 && Math.abs(at('Body').x - x) < 12; i++) await wait(100);
      const [nose, tail] = (type === 'HELICOPTER' ? ['Chin', 'Tail'] : ['Body', 'Burner']).map(at);
      out[type + team] = { nose: Math.round((nose.x - tail.x) * dir), aside: Math.round(Math.abs(nose.z - tail.z)) };
      if (type === 'HELICOPTER') out[type + team].rotor = +(at('disc').y - at('Rotor').y).toFixed(1);
      __ewDebug.kill(team); await wait(300);
    }
    return out;
  });
  for (const team of ['WEST', 'EAST']) {
    for (const type of ['HELICOPTER', 'FIGHTER']) check(air[type + team].nose > 12 && air[type + team].aside < 14, `${team}'s ${type.toLowerCase()} does not fly nose first: ${JSON.stringify(air[type + team])}`);
    check(Math.abs(air['HELICOPTER' + team].rotor) < 2, `${team}'s rotor turns ${air['HELICOPTER' + team].rotor} above the hub`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(air));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
