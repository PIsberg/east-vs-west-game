/**
 * The Volcano map: a river nobody fords.
 *
 * What each assertion would have to see to fail:
 *   - No lava, not three crossings, or not exactly one of them grown there.
 *   - A squad that attacks across it and is ever seen in the lava while the
 *     bridges stand, or that never gets to the far side: the detour is broken.
 *     Going back across has to work as well, which water never asked for.
 *   - A blown bridge that leaves its column standing on nothing: the
 *     tank on it burns.
 *   - The arch of rock going the same way as a timber bridge.
 *   - Paratroopers who survive being dropped into it, a gunboat that floats on
 *     it, a bunker poured into it.
 *   - Lava on any other map.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map, seed) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 900, height: 600 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=' + seed, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bridges, { timeout: 60000 });
    return { p, done: () => ctx.close() };
  };

  for (const seed of [2, 5]) {
    const { p, done } = await open('VOLCANO', seed);
    const land = await p.evaluate(() => ({ lava: __ewDebug.riverSegs.filter(s => s.lava).length, water: __ewDebug.riverSegs.filter(s => !s.lava).length, bridges: __ewDebug.bridges }));
    check(land.lava > 40 && !land.water, `seed ${seed}: ${land.lava} pieces of lava and ${land.water} of water`);
    check(land.bridges.length === 3 && land.bridges.filter(x => x.natural).length === 1, `seed ${seed}: crossings ${JSON.stringify(land.bridges)}`);
    if (!land.bridges.length || !land.lava) { await done(); continue; }

    // Across and back again, one kind of everything that walks or drives
    const walk = await p.evaluate(() => {
      const mid = y => __ewDebug.riverSegs.reduce((a, s) => Math.abs(s.y - y) < Math.abs(a.y - y) ? s : a).x;
      const res = { wet: 0, over: [], back: [] };
      for (const [type, y] of [['ENGINEER', 150], ['JEEP', 230], ['MEDIC', 320], ['TANK', 410]]) {
        const known = new Set(__ewDebug.roster().map(u => u.id));
        __ewDebug.stance('WEST', 'advance');
        __ewDebug.spawn('WEST', type, mid(y) - 90, y);
        const until = (done, n) => {
          for (let i = 0; i < n; i++) {
            __ewDebug.fastForward(10);
            const u = __ewDebug.roster().find(q => !known.has(q.id) && q.type === type);
            if (!u) return false;
            if (__ewDebug.inLava(u.x, u.y)) res.wet++;
            if (done(u.x - mid(u.y))) return true;
          }
          return false;
        };
        if (until(d => d > 32, 300)) res.over.push(type);
        __ewDebug.stance('WEST', 'retreat');
        if (until(d => d < -32, 300)) res.back.push(type);
        __ewDebug.kill('WEST'); __ewDebug.fastForward(2);
      }
      return res;
    });
    out['walk' + seed] = walk;
    check(walk.over.length === 4, `seed ${seed}: only ${walk.over} of ENGINEER, JEEP, MEDIC, TANK got across`);
    check(walk.back.length === 4, `seed ${seed}: ordered back, only ${walk.back} came over again`);
    check(walk.wet === 0, `seed ${seed}: units were in the lava ${walk.wet} times with every bridge standing`);
    await done();
  }

  // The crossings under fire
  const { p, done } = await open('VOLCANO', 5);
  const blown = await p.evaluate(async () => {
    const at = __ewDebug.bridges, timber = at.find(x => !x.natural), rock = at.find(x => x.natural);
    const res = {};
    for (const [name, br] of [['timber', timber], ['rock', rock]]) {
      __ewDebug.fastForward(4000); // the strike command has to rearm
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.fastForward(2);
      __ewDebug.stance('WEST', 'hold');
      __ewDebug.weakenBridge(br.y);
      const known = new Set(__ewDebug.roster().map(u => u.id));
      const mine = () => __ewDebug.roster().filter(u => !known.has(u.id) && u.type === 'TANK');
      // West's own missile: it hurts no man of his, but it takes the deck away
      __ewDebug.spawn('WEST', 'MISSILE_STRIKE', br.x, br.y);
      __ewDebug.fastForward(120); // it is on its way
      __ewDebug.spawn('WEST', 'TANK', br.x, br.y);
      let burntAt = null, t = 0;
      for (; t < 700; t += 5) {
        __ewDebug.fastForward(5);
        if (!mine().length) { burntAt = t; break; }
      }
      await new Promise(r => setTimeout(r, 400)); // the snapshot
      res[name] = { burntAt, state: __ewDebug.bridges.find(x => x.y === br.y).state };
    }
    return res;
  });
  out.blown = blown;
  check(blown.timber.state === 'broken' && blown.timber.burntAt !== null, `the timber bridge was shot from under a tank: ${JSON.stringify(blown.timber)}`);
  check(blown.rock.state !== 'broken' && blown.rock.burntAt === null, `the arch of rock was shot at: ${JSON.stringify(blown.rock)}`);

  const others = await p.evaluate(() => {
    const s = __ewDebug.riverSegs.filter(q => q.lava && q.y > 130 && q.y < 420).find(q => __ewDebug.bridges.every(x => Math.abs(x.y - q.y) > 34));
    const boat = __ewDebug.spawn('WEST', 'GUNBOAT', s.x, s.y), bunker = __ewDebug.spawn('WEST', 'BUNKER', s.x, s.y);
    __ewDebug.fastForward(4000);
    __ewDebug.kill('WEST'); __ewDebug.fastForward(2);
    const before = new Set(__ewDebug.roster().map(u => u.id));
    const jump = __ewDebug.spawn('WEST', 'AIRBORNE', s.x, s.y);
    let landed = 0, burnt = 0;
    for (let i = 0; i < 160; i++) { __ewDebug.fastForward(10); const live = __ewDebug.roster().filter(u => u.type === 'AIRBORNE' && !before.has(u.id)); landed = Math.max(landed, live.length); burnt = landed - live.length; }
    return { boat, bunker, jump, landed, burnt };
  });
  out.others = others;
  check(others.boat === false, 'a gunboat was launched on lava');
  check(others.bunker === false, 'a bunker was poured into lava');
  check(others.jump && others.landed > 0 && others.burnt > 0, `a stick dropped over the river: ${others.landed} landed, ${others.burnt} burnt`);
  await done();

  const river = await open('WINTER', 5);
  const wet = await river.p.evaluate(() => __ewDebug.riverSegs.filter(s => s.lava).length);
  check(!wet, `Winter has ${wet} pieces of lava`);
  await river.done();

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
