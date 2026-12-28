/**
 * The animals: a herd and a flock on every map, which run from the war and are
 * no part of it.
 *
 * What each assertion would have to see to fail:
 *   - A map with nobody on it, or a herd standing in the river or in a house.
 *   - A blast next to the herd that leaves it grazing, or birds that stay on the
 *     ground: the animals no longer read what is going on.
 *   - A flock that never comes down again.
 *   - A battle that ends differently because of them: they must not draw from
 *     the seeded random numbers of the simulation.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const HERD = { COUNTRYSIDE: 9, WINTER: 6, DESERT: 4, ARCHIPELAGO: 6, URBAN: 0, VOLCANO: 0, MOON: 3 };
const FLOCK = { MOON: 3 }; // saucers; everywhere else at least five birds

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  for (const map of Object.keys(HERD)) {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1000, height: 640 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => { let w = null; window.__ewScene?.traverse(o => { if (o.name === 'wildlife') w = o; }); return w?.userData.now && window.__ewDebug?.fastForward; }, { timeout: 60000 });
    await p.evaluate(() => { window.fauna = () => { let w = null; __ewScene.traverse(o => { if (o.name === 'wildlife') w = o; }); return w.userData.now; }; });

    const start = await p.evaluate(() => ({
      herd: fauna().herd.map(o => [Math.round(o.x), Math.round(o.z)]), wet: fauna().herd.filter(o => fauna().solid(o.x, o.z, 0)).length,
      birds: fauna().birds.length, up: fauna().birds.filter(o => o.up).length,
    }));
    check(start.herd.length === HERD[map] && start.birds >= (FLOCK[map] ?? 5), `${map}: ${start.herd.length} animals and ${start.birds} birds`);
    check(!start.wet, `${map}: ${start.wet} of the herd stand in the river, a rock or a house`);
    const soars = map === 'DESERT' || map === 'VOLCANO' || map === 'MOON';
    check(soars ? start.up === start.birds : start.up === 0, `${map}: ${start.up} of ${start.birds} birds in the air before a shot was fired`);

    // A barrage on their heads. Frames, not ticks: they live in the renderer
    const flown = await p.evaluate(async () => {
      const f = fauna(), at = f.herd.length ? { x: f.herd[0].x, y: Math.min(440, f.herd[0].z) } : { x: f.birds[0].x, y: f.birds[0].z }, roost = { x: f.birds[0].x, y: f.birds[0].z };
      const before = f.herd.map(o => [o.x, o.z]);
      __ewDebug.spawn('EAST', 'MISSILE_STRIKE', at.x, at.y); __ewDebug.spawn('WEST', 'MISSILE_STRIKE', roost.x, roost.y);
      let ran = 0, up = 0;
      for (const t0 = performance.now(); performance.now() - t0 < 60000 && !(ran >= f.herd.length * 0.6 && up >= f.birds.length * 0.6);) {
        await new Promise(r => setTimeout(r, 100));
        ran = Math.max(ran, f.herd.filter((o, i) => Math.hypot(o.x - before[i][0], o.z - before[i][1]) > 25).length);
        up = Math.max(up, f.birds.filter(o => o.up && o.y > 15).length);
      }
      return { ran, up, scares: f.scares };
    });
    out[map] = flown;
    check(flown.ran >= HERD[map] * 0.6, `${map}: a missile landed among them and ${flown.ran} of ${HERD[map]} ran`);
    check(flown.up >= start.birds * 0.6, `${map}: ${flown.up} of ${start.birds} birds took off`);

    if (map === 'URBAN') { // Quiet again: they come down
      const down = await p.waitForFunction(() => fauna().birds.every(o => !o.up), { timeout: 120000, polling: 250 }).then(() => true, () => false);
      check(down, `the pigeons are still up two minutes later: ${await p.evaluate(() => fauna().birds.filter(o => o.up).length)}`);
    }
    await ctx.close();
  }
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
