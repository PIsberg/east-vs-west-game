/**
 * The bosses with a rhythm of their own (bosses.ts): the Iron Mole, which can only
 * be hit while it is up, and the Storm Walker, which is soft while its coil is dark.
 *
 * What each assertion would have to see to fail:
 *   - A Mole that takes damage underground, or none above it.
 *   - One that comes up where nobody stands, without a ring first, under a ring
 *     that moves, or that hurts whoever left it.
 *   - One that never brings its riflemen, or still does when it is half dead, or
 *     that goes down again with a broken drill.
 *   - A Walker whose bolt stops at the first man, or reaches across any gap, or no
 *     further in the rain; that shoots while dark, or takes as much with its coil lit.
 *   - One that a river or a house stops, or that leaves nothing standing.
 *   - One that spares its own side when it leaks.
 *   - A death without bounty and wreck; cards that send nothing, or a whole one.
 *   - A health bar that does not say what it is up to.
 *   - The same seed giving two different battles.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map = 'COUNTRYSIDE', cards = '0', flat = true) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, cards) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': cards, 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map, cards);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bosses, { timeout: 60000 });
    await p.evaluate(flat => {
      if (flat) __ewDebug.flatten();
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.go = n => __ewDebug.fastForward(n);
      window.boss = () => __ewDebug.bosses().up[0];
      window.clear = () => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(260); };
    }, flat);
    return { p, done: () => ctx.close() };
  };

  { // The Mole
    const { p, done } = await open('DESERT');
    if (!await p.evaluate(() => { try { put('EAST', 'MOLE', 700, 260); return boss()?.phase; } catch { return null; } })) { console.log('FAIL\nthe engine knows no Mole'); process.exit(1); }
    const bar = await p.waitForSelector('[data-testid=boss-bar]', { timeout: 15000 }).then(e => e.evaluate(n => n.textContent)).catch(() => null);
    check(/iron mole/i.test(bar ?? ''), 'health bar: ' + bar);
    check(await p.evaluate(() => !document.querySelector('[data-unit=MOLE], [data-unit=WALKER]')), 'for sale');
    await p.evaluate(() => { window.until = (phase, most = 2500) => { let n = 0; while (boss() && boss().phase !== phase && n < most) { go(5); n += 5; } return boss()?.phase === phase ? n : null; }; });

    out.mole = await p.evaluate(() => {
      const r = {};
      clear(); __ewDebug.stance('WEST', 'hold');
      put('EAST', 'MOLE', 700, 260); go(2);
      // Unarmed: a crowd, one man alone, and one just outside where the ring will be
      const crowd = [0, 1, 2, 3, 4, 5].map(i => put('WEST', 'MEDIC', 500 + (i % 3) * 12, 180 + i * 7)), lone = put('WEST', 'MEDIC', 560, 380);
      go(2); r.dived = until('under') !== null;
      const h0 = boss().hp; for (let i = 0; i < 3; i++) put('WEST', 'TANK', boss().x - 90, boss().y - 30 + i * 30); __ewDebug.spawn('WEST', 'MISSILE_STRIKE', boss().x - 40, boss().y); go(60);
      r.safe = boss().hp === h0; r.warned = until('warn') !== null; const ring = boss().ring; go(60); const ring2 = boss()?.ring;
      r.ring = [Math.round(ring.x), Math.round(ring.y)]; r.still = ring.x === ring2.x && ring.y === ring2.y;
      const live = crowd.filter(i => who(i)?.health > 0).length; until('up'); go(2);
      r.crowd = [live, crowd.filter(i => who(i)?.health > 0).length]; r.lone = who(lone)?.health > 0;      return r;
    });
    const M = out.mole;
    check(M.dived && M.safe, 'underground: ' + JSON.stringify(M));
    check(M.warned && M.still && Math.abs(M.ring[0] - 512) < 45 && Math.abs(M.ring[1] - 197) < 45, 'the ring: ' + JSON.stringify(M));
    check(M.crowd[0] >= 5 && M.crowd[1] <= M.crowd[0] - 4 && M.lone, 'what comes up: ' + JSON.stringify(M));

    out.stages = await p.evaluate(() => {
      const round = (frac, tanks = 3) => {
        clear(); __ewDebug.stance('WEST', 'hold');
        put('EAST', 'MOLE', 700, 260); go(2); if (frac < 1) __ewDebug.hurt('EAST', frac); go(2);
        if (frac > 0.5) { until('under'); until('up'); } // its first look round is a short one
        const h = boss().hp; for (let i = 0; i < tanks; i++) put('WEST', 'TANK', boss().x - 100, 230 + i * 30); go(tanks ? 300 : 0); const hurt = Math.round(h - (boss()?.hp ?? 0)); __ewDebug.kill('WEST');
        const under = until('under', 1500) !== null; let crew = null;
        // Only who stands beside it: a supply drop can bring three more in that very moment
        const beside = () => __ewDebug.roster().filter(u => u.type === 'SOLDIER' && Math.hypot(u.x - boss().x, u.y - boss().y) < 55).length;
        if (under) { until('up'); go(2); crew = beside(); }
        return { stage: boss()?.stage, hurt, under, crew };
      };
      return [round(1), round(0.55, 0), round(0.3)];
    });
    check(out.stages[0].hurt > 100, 'above the ground: ' + JSON.stringify(out.stages));
    check(out.stages[0].crew === 3 && out.stages[1].crew === 0 && out.stages[1].under && !out.stages[2].under, 'by stage: ' + JSON.stringify(out.stages));

    out.moleEnd = await p.evaluate(() => {
      clear(); put('EAST', 'MOLE', 500, 260); go(2); __ewDebug.hurt('EAST', 0.002); put('WEST', 'TANK', 420, 260);
      let n = 0, before = 0; while (boss() && n++ < 400) { before = go(0).money.WEST; go(1); }
      const paid = Math.round(go(0).money.WEST - before), dying = __ewDebug.bosses().throes.length; go(170);
      clear(); const s = go(0).score.EAST; put('EAST', 'MOLE', 30, 260); go(500); return { paid, dying, points: go(0).score.EAST - s };
    });
    check(out.moleEnd.paid === 350 && out.moleEnd.dying === 1 && out.moleEnd.points >= 15, 'its end: ' + JSON.stringify(out.moleEnd));
    await done();
  }
  { // The Walker
    const { p, done } = await open('DESERT');
    await p.evaluate(() => { window.until = (phase, most = 2500) => { let n = 0; while (boss() && boss().phase !== phase && n < most) { go(1); n++; } return boss()?.phase === phase ? n : null; }; });
    out.bolt = await p.evaluate(() => {
      const strike = (gap, weather) => { // six medics in a row leading away from it
        clear(); __ewDebug.setWeather(weather, 200); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
        put('EAST', 'WALKER', 500, 260); go(2); until('full');
        const men = Array.from({ length: 6 }, (_, i) => put('WEST', 'MEDIC', 400 - i * gap, 260)); const h = men.map(i => who(i)?.health ?? 0);
        until('dark', 60); return { hit: men.filter((i, k) => (who(i)?.health ?? 0) < h[k]).length, phase: boss().phase };
      };
      return { near: strike(44, 'clear'), dry: strike(66, 'clear'), wet: strike(66, 'rain') };
    });
    check(out.bolt.near.hit >= 5 && out.bolt.near.phase === 'dark', 'the bolt: ' + JSON.stringify(out.bolt));
    check(out.bolt.dry.hit < out.bolt.near.hit && out.bolt.wet.hit > out.bolt.dry.hit, 'the bolt across gaps, dry and in the rain: ' + JSON.stringify(out.bolt));
    out.coil = await p.evaluate(() => {
      const shoot = phase => {
        clear(); __ewDebug.setWeather('clear', 200); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
        put('EAST', 'WALKER', 560, 260); go(2);
        if (phase === 'dark') { until('full'); put('WEST', 'MEDIC', 480, 260); until('dark'); __ewDebug.kill('WEST'); go(1); }
        const h = boss().hp; for (let i = 0; i < 4; i++) put('WEST', 'TANK', 450, 200 + i * 40); go(190); // it cannot strike in either
        return Math.round(h - (boss()?.hp ?? 0));
      };
      return { lit: shoot('charge'), dark: shoot('dark') };
    });
    check(out.coil.lit > 0 && out.coil.dark > out.coil.lit * 1.9, 'lit and dark: ' + JSON.stringify(out.coil));
    out.leak = await p.evaluate(() => {
      const near = frac => { clear(); __ewDebug.stance('EAST', 'hold'); put('EAST', 'WALKER', 560, 260); go(2); if (frac < 1) __ewDebug.hurt('EAST', frac); go(2); const own = put('EAST', 'MEDIC', 580, 285), h = who(own).health; go(130); return Math.round(h - (who(own)?.health ?? 0)); };
      return [near(1), near(0.3)];
    });
    check(out.leak[0] === 0 && out.leak[1] > 0, 'at its own feet, whole and burning: ' + out.leak);
    out.walkerEnd = await p.evaluate(() => {
      clear(); put('EAST', 'WALKER', 500, 260); go(2); __ewDebug.hurt('EAST', 0.002); put('WEST', 'TANK', 400, 260); __ewDebug.stance('WEST', 'hold');
      let n = 0, before = 0; while (boss() && n++ < 600) { before = go(0).money.WEST; go(1); }
      return { paid: Math.round(go(0).money.WEST - before), dying: __ewDebug.bosses().throes.length };
    });
    check(out.walkerEnd.paid === 400 && out.walkerEnd.dying === 1, 'its end: ' + JSON.stringify(out.walkerEnd));
    await p.evaluate(() => { clear(); put('EAST', 'WALKER', 600, 260); });
    check(await p.waitForFunction(() => /storm walker[^%]*(charg|lit|dark)/i.test(document.querySelector('[data-testid=boss-bar]')?.textContent ?? ''), { timeout: 20000 }).then(() => true).catch(() => false), 'the bar does not say what the coil is doing');
    await done();
  }
  { // It steps over a river and a house, and both are still there
    const { p, done } = await open('ARCHIPELAGO', '0', false); // this one needs its ground
    out.stride = await p.evaluate(async () => {
      const segs = __ewDebug.riverSegs, houses = __ewDebug.buildings, bridges = __ewDebug.bridges;
      // Past whatever is there, from the east, in a line with it
      const past = (x, y) => { clear(); put('EAST', 'WALKER', x + 110, y); go(1); let n = 0; while (boss() && boss().x > x - 80 && n++ < 60) go(50); return { from: [Math.round(x), Math.round(y)], x: Math.round(boss()?.x ?? -1), y: Math.round(boss()?.y ?? -1) }; };
      const row = [160, 180, 200, 250, 270, 290, 370, 390].find(y => bridges.every(b => Math.abs(b.y - y) > b.h / 2 + 25)), seg = segs.find(s => Math.abs(s.y - row) < 12), house = houses[0];
      if (!seg || !house) return null;
      const river = past(seg.x, seg.y), wall = past(house.x, house.y);
      const was = __ewDebug; for (let i = 0; i < 100 && __ewDebug === was; i++) await new Promise(r => setTimeout(r, 100)); // riverSegs and buildings are from the last UI tick
      return { river, wall, water: __ewDebug.riverSegs.length === segs.length, house: __ewDebug.buildings.some(h => Math.hypot(h.x - house.x, h.y - house.y) < 1 && h.state === 'normal') };
    });
    for (const [what, way] of [['river', out.stride?.river], ['house', out.stride?.wall]]) check(way && way.x > 0 && way.x < way.from[0] - 60 && Math.abs(way.y - way.from[1]) < 30, `over the ${what}: ${JSON.stringify(out.stride)}`);
    check(out.stride?.water && out.stride.house, 'what it stepped over should still stand: ' + JSON.stringify(out.stride));
    await done();
  }
  { // The cards
    const { p, done } = await open('COUNTRYSIDE', '1');
    out.cards = await p.evaluate(() => ['mole', 'walker'].map(id => { __ewDebug.kill('WEST'); go(260); __ewDebug.giveCard('WEST', id); go(5); const z = boss(); return z && [z.type, z.team, Math.round(z.hp), z.x < 120]; }));
    check(JSON.stringify(out.cards) === JSON.stringify([['MOLE', 'WEST', 1050, true], ['WALKER', 'WEST', 1600, true]]), 'the cards: ' + JSON.stringify(out.cards));
    await done();
  }
  { // Same seed, same battle, with both of them in it
    const runs = await Promise.all([0, 1].map(async () => {
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();
      p.on('pageerror', e => errors.push('pair: ' + String(e).slice(0, 200)));
      await p.setViewport({ width: 320, height: 240 });
      await p.setRequestInterception(true);
      p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
      await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
      await p.goto(`${BASE}?spectate&speed=1&seed=9&map=COUNTRYSIDE`, { waitUntil: 'load', timeout: 60000 });
      await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.bosses, { timeout: 60000 });
      const seen = await p.evaluate(async () => {
        let t = __ewDebug.fastForward(0).tick; __ewDebug.fastForward(1200 - t);
        __ewDebug.spawn('EAST', 'MOLE', 760, 260); __ewDebug.spawn('WEST', 'WALKER', 40, 240);
        let bombs = 0; while (__ewDebug.fastForward(150).tick < 7000) { bombs += __ewDebug.bosses().up.length + __ewDebug.bosses().throes.length; await new Promise(r => setTimeout(r, 0)); }
        return bombs;
      });
      await new Promise(r => setTimeout(r, 1500));
      const r = await p.evaluate(() => ({ sums: __ewDebug.checksums }));
      await ctx.close();
      return { ...r, seen };
    }));
    const common = Object.keys(runs[0].sums).map(Number).filter(t => t in runs[1].sums).sort((x, y) => x - y), off = common.find(t => runs[0].sums[t] !== runs[1].sums[t]);
    out.same = { checkpoints: common.length, through: common[common.length - 1], seen: runs[0].seen };
    check(runs[0].seen > 5, 'the bosses were gone at once: the comparison proves nothing');
    check(common.length > 20 && off === undefined, `two runs of one seed part at tick ${off} (${common.length} checkpoints)`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
