/**
 * The Moon: a sixth of the weight, none of the air, and a chasm down the middle.
 *
 * What each assertion would have to see to fail:
 *   - No chasm, water or lava in its place, or no bridge over it.
 *   - Men who walk to a bridge instead of leaping, who are never seen in the air,
 *     or who cannot leap back: the routing still treats it as a river.
 *   - A jeep or a tank that is ever over the drop while the bridges stand.
 *   - A tank that stands on nothing when its bridge is shot away, or a man who
 *     falls with it although he can jump.
 *   - Anything that needs air or water for sale: rotors, propellers, parachutes, fire.
 *   - A mortar that reaches no further than on Earth, or an Earth one that does too.
 *   - A solar flare that stops men, spares machines in the open, stops one that
 *     stands in the shadow of a hill, or does not let go again.
 *   - A meteor shower that leaves no craters, or that fills in the old ones.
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
    await p.setViewport({ width: 1100, height: 640 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '1', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=' + seed, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bridges, { timeout: 60000 });
    return { p, done: () => ctx.close() };
  };

  for (const seed of [2, 5]) {
    const { p, done } = await open('MOON', seed);
    const land = await p.evaluate(() => ({
      chasm: __ewDebug.riverSegs.filter(s => s.chasm).length, other: __ewDebug.riverSegs.filter(s => !s.chasm).length,
      bridges: __ewDebug.bridges, craters: __ewDebug.craters().filter(c => c.natural).length,
    }));
    check(land.chasm > 40 && !land.other, `seed ${seed}: ${land.chasm} pieces of chasm and ${land.other} of something else`);
    check(land.bridges.length >= 2, `seed ${seed}: bridges ${JSON.stringify(land.bridges)}`);
    check(land.craters >= 6, `seed ${seed}: ${land.craters} old craters`);
    if (!land.bridges.length || !land.chasm) { await done(); continue; }

    const walk = await p.evaluate(() => {
      const mid = y => __ewDebug.riverSegs.reduce((a, s) => Math.abs(s.y - y) < Math.abs(a.y - y) ? s : a).x;
      // Men start as far from a bridge as the field allows
      const far = [140, 180, 220, 260, 300, 340, 380, 420].map(y => ({ y, d: Math.min(...__ewDebug.bridges.map(q => Math.abs(q.y - y))) })).sort((a, c) => c.d - a.d)[0].y;
      const res = { far, over: [], back: [], leapt: {}, detour: {}, wheelsOverDrop: 0 };
      for (const type of ['ENGINEER', 'MEDIC', 'SPECIAL_FORCES', 'JEEP', 'TANK']) {
        const known = new Set(__ewDebug.roster().map(u => u.id)), foot = type !== 'JEEP' && type !== 'TANK';
        __ewDebug.stance('WEST', 'advance');
        __ewDebug.spawn('WEST', type, mid(far) - 70, far);
        res.leapt[type] = 0; res.detour[type] = 0;
        const until = (done, n) => {
          for (let i = 0; i < n; i++) {
            __ewDebug.fastForward(8);
            const u = __ewDebug.roster().find(q => !known.has(q.id) && q.type === type);
            if (!u) return false;
            if (u.leaping) res.leapt[type]++;
            if (foot && Math.abs(u.x - mid(u.y)) < 30) res.detour[type] = Math.max(res.detour[type], Math.round(Math.abs(u.y - far)));
            if (!foot && __ewDebug.inGulf(u.x, u.y)) res.wheelsOverDrop++;
            if (done(u.x - mid(u.y))) return true;
          }
          return false;
        };
        if (until(d => d > 34, 400)) res.over.push(type);
        __ewDebug.stance('WEST', 'retreat');
        if (until(d => d < -34, 400)) res.back.push(type);
        __ewDebug.kill('WEST'); __ewDebug.fastForward(2);
      }
      return res;
    });
    out['walk' + seed] = walk;
    check(walk.over.length === 5, `seed ${seed}: only ${walk.over} got across`);
    check(walk.back.length === 5, `seed ${seed}: ordered back, only ${walk.back} came over again`);
    for (const t of ['ENGINEER', 'MEDIC', 'SPECIAL_FORCES']) {
      check(walk.leapt[t] >= 4, `seed ${seed}: ${t} was seen in the air ${walk.leapt[t]} times in two crossings`);
      check(walk.detour[t] < 60, `seed ${seed}: ${t} crossed ${walk.detour[t]} px from where it stood`);
    }
    check(!walk.leapt.JEEP && !walk.leapt.TANK, `seed ${seed}: vehicles do not jump: ${JSON.stringify(walk.leapt)}`);
    check(walk.wheelsOverDrop === 0, `seed ${seed}: a vehicle was over the drop ${walk.wheelsOverDrop} times with every bridge standing`);
    await done();
  }

  const { p, done } = await open('MOON', 5);
  const blown = await p.evaluate(async () => {
    const br = __ewDebug.bridges[0], known = new Set(__ewDebug.roster().map(u => u.id));
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.weakenBridge(br.y);
    __ewDebug.spawn('WEST', 'MISSILE_STRIKE', br.x, br.y);
    __ewDebug.fastForward(120);
    __ewDebug.spawn('WEST', 'TANK', br.x, br.y + 8);
    __ewDebug.spawn('WEST', 'ENGINEER', br.x + 4, br.y - 8);
    const mine = t => __ewDebug.roster().find(u => !known.has(u.id) && u.type === t);
    let gone = null, jumped = false;
    for (let t = 0; t < 500; t += 4) {
      __ewDebug.fastForward(4);
      if (mine('ENGINEER')?.leaping) jumped = true;
      if (gone === null && !mine('TANK')) gone = t;
    }
    await new Promise(r => setTimeout(r, 400));
    const man = mine('ENGINEER');
    return { state: __ewDebug.bridges.find(x => x.y === br.y).state, gone, jumped, man: man && { x: man.x, over: __ewDebug.inGulf(man.x, man.y) }, wrecks: __ewDebug.wrecks.filter(w => Math.abs(w.y - br.y) < 60 && Math.abs(w.x - br.x) < 60).length };
  });
  out.blown = blown;
  check(blown.gone !== null, `the bridge went (${blown.state}) and the tank stood on nothing`);
  check(blown.jumped && blown.man && !blown.man.over, `the engineer on it: ${JSON.stringify(blown)}`);
  check(!blown.wrecks, 'a tank that fell into the chasm left its hull at the top');

  const AIR = ['AIRBORNE', 'HELICOPTER', 'DRONE', 'FLAMETHROWER', 'AIRSTRIKE', 'SMOKE', 'GUNSHIP', 'CRUISE', 'GUNBOAT'];
  const shop = await p.evaluate(list => {
    __ewDebug.fastForward(4000);
    const s = __ewDebug.riverSegs.find(q => q.y > 250);
    return {
      sold: list.filter(t => __ewDebug.spawn('WEST', t, s.x, s.y) !== false),
      fighter: __ewDebug.spawn('WEST', 'FIGHTER', 200, 250) !== false,
      bunker: __ewDebug.spawn('WEST', 'BUNKER', s.x, s.y),
      open: list.filter(t => { const c = document.querySelector(`[data-unit="${t}"][data-team="WEST"]`); return c && !c.disabled; }),
    };
  }, AIR);
  out.shop = shop;
  check(!shop.sold.length, `for sale on the Moon: ${shop.sold}`);
  check(!shop.open.length, `cards that can be bought: ${shop.open}`);
  check(shop.fighter, 'the fighter is a rocket and should fly');
  check(shop.bunker === false, 'a bunker was poured into the chasm');

  // The mortar, the same shot on both worlds
  const reach = page => page.evaluate(() => {
    __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.fastForward(2);
    __ewDebug.flatten();
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    const R = __ewDebug.unitConfig('MORTAR').range;
    __ewDebug.spawn('WEST', 'MORTAR', 150, 430);
    __ewDebug.spawn('EAST', 'TRANSPORT', 150 + R * 1.15, 430);
    const truck = () => __ewDebug.roster().find(u => u.type === 'TRANSPORT' && u.team === 'EAST');
    const before = truck().health, x = truck().x;
    let after = before;
    for (let i = 0; i < 30 && after === before; i++) { __ewDebug.fastForward(40); after = truck()?.health ?? 0; }
    return { R, before, after, gap: Math.round(x - 150), moved: truck() && Math.round(truck().x - x) };
  });
  const earth = await open('COUNTRYSIDE', 5);
  out.moonMortar = await reach(p); out.earthMortar = await reach(earth.p);
  check(out.moonMortar.after < out.moonMortar.before, `on the Moon a mortar bomb should carry: ${JSON.stringify(out.moonMortar)}`);
  check(out.earthMortar.after >= out.earthMortar.before, `on Earth it should not: ${JSON.stringify(out.earthMortar)}`);
  await earth.done(); await done();

  // The sun
  const f = await open('MOON', 5);
  const flare = await f.p.evaluate(() => {
    const D = __ewDebug;
    D.kill('WEST'); D.kill('EAST'); D.fastForward(2);
    D.stance('WEST', 'advance');
    const shade = D.shade().sort((a, c) => c.r - a.r).find(s => s.x > 60 && s.x < 300);
    D.callForce();
    D.fastForward(560); // the warning, nearly over
    const lit = [160, 200, 240, 280, 320, 360, 400].flatMap(y => [60, 80, 100, 130, 160, 190, 220].map(x => ({ x, y }))).find(q => D.shade().every(s => Math.hypot(s.x - q.x, s.y - q.y) > s.r + 45));
    const known = new Set(D.roster().map(u => u.id)), mine = t => D.roster().find(u => !known.has(u.id) && u.type === t);
    D.spawn('WEST', 'TANK', lit.x, lit.y); D.spawn('WEST', 'MEDIC', lit.x, lit.y + 14);
    D.fastForward(190);
    const t0 = mine('TANK'), m0 = mine('MEDIC');
    D.fastForward(200);
    const t1 = mine('TANK'), m1 = mine('MEDIC');
    // One in the shadow
    D.spawn('WEST', 'JEEP', shade.x, shade.y);
    D.fastForward(3);
    const j = mine('JEEP');
    const kind = D.force().now?.kind;
    D.fastForward(700);
    const over = D.force().now, t2 = mine('TANK');
    return { kind, lit, shade, down: [t0?.down, t1?.down], tank: [t0?.x, t1?.x, t2?.x], man: [m0?.down, m0?.x, m1?.x], jeep: j?.down, over: !over, after: t2?.down };
  });
  out.flare = flare;
  check(flare.kind === 'flare', `the force of the Moon is ${flare.kind}`);
  check(flare.down[0] && flare.down[1] && Math.abs(flare.tank[1] - flare.tank[0]) < 3, `a tank in the open: ${JSON.stringify(flare)}`);
  check(!flare.man[0] && flare.man[2] > flare.man[1] + 15, `a man in the open: ${JSON.stringify(flare.man)}`);
  check(flare.jeep === false, 'a jeep in the shadow of a hill went dead');
  check(flare.over && !flare.after && flare.tank[2] > flare.tank[1] + 60, `when it was over: ${JSON.stringify(flare)}`);

  const shower = await f.p.evaluate(() => {
    const D = __ewDebug, count = () => { const c = D.craters(); return { old: c.filter(q => q.natural).length, fresh: c.filter(q => !q.natural).length }; };
    const before = count();
    let seen = 0;
    D.setWeather('storm', 40);
    for (let i = 0; i < 60; i++) { D.fastForward(50); seen = Math.max(seen, count().fresh); }
    return { before, after: count(), seen };
  });
  out.shower = shower;
  check(shower.seen >= 5, `40 s of meteors left ${shower.seen} craters`);
  check(shower.after.old === shower.before.old, `old craters: ${JSON.stringify(shower)}`);
  await f.done();

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
