/**
 * Chain reactions (wildfire.ts): fire that travels, fuel that goes off in turn,
 * bolts that run through water.
 *
 * What each assertion would have to see to fail:
 *   - A burning tree that leaves its neighbours alone, or a wind that makes no
 *     difference: of a row lit in the middle the lee side burns, the other stands.
 *   - Rain that does not put it out.
 *   - Men who stay standing in a fire, take cover behind it, or walk into it; or
 *     a fire that hurts nobody.
 *   - Barrels that ignore each other, or that all go off in one tick.
 *   - A bolt that jumps no further among men in a river than on dry land.
 *   - A wooded map without a wood on it, or with woods on one side only.
 *   - The same seed giving two different fires.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map = 'COUNTRYSIDE', seed = 7) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=' + seed, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    if (!await p.evaluate(() => !!__ewDebug.plant && !!__ewDebug.trees && !!__ewDebug.wind)) { console.log('FAIL\nthe engine knows nothing of travelling fire (no __ewDebug.plant/trees/wind)'); process.exit(1); }
    await p.evaluate(() => {
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.bare = () => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(4); __ewDebug.flatten(); __ewDebug.setWeather('clear', 600); };
    });
    return { p, done: () => ctx.close() };
  };

  { // Fire, wind and rain
    const { p, done } = await open();
    out.row = await p.evaluate(() => {
      const run = (dir, weather) => { // eleven trees in a line, the middle one lit; how many burned on each side of it
        let west = 0, east = 0, saved = 0, last = 0;
        for (let n = 0; n < 4; n++) {
          bare(); __ewDebug.wind(dir, 0.9);
          for (let i = -5; i <= 5; i++) __ewDebug.plant('tree', 300 + i * 30, 150 + n * 70);
          if (weather) __ewDebug.setWeather(weather, 600);
          __ewDebug.ignite(300, 150 + n * 70);
          let t = 0; while (__ewDebug.trees().some(o => o.state === 'burning') && t < 6000) { go(20); t += 20; }
          last = Math.max(last, t);
          for (const o of __ewDebug.trees()) if (o.state === 'burnt') { if (o.x < 299) west++; else if (o.x > 301) east++; } else if (Math.abs(o.x - 300) < 1) saved++;
        }
        return { west, east, saved, last };
      };
      return { east: run(0), west: run(Math.PI), rain: run(0, 'rain') };
    });
    check(out.row.east.east >= 14 && out.row.east.west <= 6, `wind from the west, 20 trees each side: ${JSON.stringify(out.row.east)}`);
    check(out.row.west.west >= 14 && out.row.west.east <= 6, `wind from the east: ${JSON.stringify(out.row.west)}`);
    check(out.row.rain.east + out.row.rain.west === 0 && out.row.rain.last < 700, `in the rain: ${JSON.stringify(out.row.rain)}`);

    out.men = await p.evaluate(() => {
      const stand = lit => { // a man told to hold beside a tree, for three seconds
        bare(); __ewDebug.wind(0, 0); __ewDebug.stance('WEST', 'hold');
        const id = put('WEST', 'MEDIC', 300, 260); go(4);
        const at = who(id), h = at.health;
        __ewDebug.plant('tree', at.x + 9, at.y);
        if (lit) __ewDebug.ignite(at.x + 9, at.y);
        go(8); const soon = who(id)?.health ?? 0; go(217);
        const now = who(id);
        return { soon: +(h - soon).toFixed(2), lost: +(h - (now?.health ?? 0)).toFixed(2), moved: Math.round(now ? Math.hypot(now.x - at.x - 9, now.y - at.y) : -1) };
      };
      // A rifleman under orders to advance, with a tree in his way
      const walk = () => {
        bare(); __ewDebug.wind(0, 0); __ewDebug.stance('WEST', 'advance');
        const id = put('WEST', 'FLAMETHROWER', 200, 260), full = who(id).health; go(2); // he stops for nothing
        const y = who(id).y; __ewDebug.plant('tree', 270, y); __ewDebug.ignite(270, y);
        let near = 999; for (let i = 0; i < 60; i++) { go(5); const m = who(id); if (!m) return { near: 0, x: 0 }; near = Math.min(near, ...__ewDebug.trees().map(t => Math.hypot(t.x - m.x, t.y - m.y))); }
        return { near: Math.round(near), x: Math.round(who(id).x), lost: +(full - who(id).health).toFixed(1) };
      };
      return { cold: stand(false), hot: stand(true), round: walk() };
    });
    check(out.men.hot.soon > 0 && out.men.cold.soon === 0, `beside a fire: ${JSON.stringify(out.men)}`);
    check(out.men.hot.moved > 24 && out.men.hot.lost < 10 && out.men.cold.moved <= 10 /* the tree stands 9 px off him */, `a man told to hold should step out of a fire, and only that: ${JSON.stringify(out.men)}`);
    check(out.men.round.near > 18 && out.men.round.x > 330 && out.men.round.lost < 3, `a man on the march goes round a fire: ${JSON.stringify(out.men)}`);

    out.cover = await p.evaluate(() => { // riflemen look for cover with an enemy in front of them; a burning tree is none
      const tally = lit => {
        let n = 0;
        for (let r = 0; r < 4; r++) {
          bare(); __ewDebug.wind(0, 0); __ewDebug.stance('WEST', 'advance');
          for (let i = 0; i < 6; i++) { __ewDebug.plant('tree', 280 + (i % 2) * 60, 150 + i * 45); }
          for (let i = 0; i < 6; i++) put('WEST', 'SOLDIER', 200, 150 + i * 45);
          __ewDebug.stance('EAST', 'hold'); put('EAST', 'TRANSPORT', 480, 200); put('EAST', 'TRANSPORT', 480, 330); // who do not shoot
          for (let k = 0; k < 50; k++) { if (lit) __ewDebug.trees().forEach(t => __ewDebug.ignite(t.x, t.y)); go(5); n += __ewDebug.roster().filter(u => u.cover).length; }
        }
        return n;
      };
      return { trees: tally(false), fires: tally(true) };
    });
    check(out.cover.trees > 20 && out.cover.fires === 0, `in cover behind trees / behind burning ones: ${JSON.stringify(out.cover)}`);

    out.fuel = await p.evaluate(() => {
      bare(); __ewDebug.stance('WEST', 'hold');
      for (let i = 0; i < 6; i++) __ewDebug.plant('barrel', 300 + i * 26, 260);
      __ewDebug.plant('barrel', 600, 260); __ewDebug.plant('tree', 456, 260);
      const id = put('WEST', 'MEDIC', 428, 272); go(2); const h = who(id).health;
      __ewDebug.ignite(300, 260);
      const seen = []; let t = 0;
      while (t < 400) { go(1); t++; const n = __ewDebug.trees().filter(o => o.type === 'barrel' && o.state === 'broken').length; if (n !== (seen[seen.length - 1]?.[1] ?? 0)) seen.push([t, n]); }
      const left = __ewDebug.trees();
      return { seen, far: left.filter(o => o.type === 'barrel' && o.state !== 'broken').length, tree: left.find(o => o.type === 'tree')?.state, lost: +(h - (who(id)?.health ?? 0)).toFixed(1) };
    });
    const bangs = out.fuel.seen;
    check(bangs.length >= 4 && bangs[bangs.length - 1][1] === 6 && out.fuel.far === 1, `six barrels in a row and one far off: ${JSON.stringify(out.fuel)}`);
    check(out.fuel.lost > 0, `the man beside the last barrel lost nothing: ${JSON.stringify(out.fuel)}`);
    check(out.fuel.tree === 'burning' || out.fuel.tree === 'burnt', `the tree beside the last barrel is ${out.fuel.tree}`);
    await done();
  }

  { // A bolt in the river
    const { p, done } = await open('ARCHIPELAGO');
    out.bolt = await p.evaluate(() => {
      const segs = __ewDebug.riverSegs.filter(s => s.y > 150 && s.y < 420);
      const bridges = __ewDebug.bridges;
      const x = Math.min(...segs.map(s => s.x)), ch = segs.filter(s => Math.abs(s.x - x) < 60).sort((a, c) => a.y - c.y);
      // three places 76 apart where the river has no bridge over it
      let y0 = 130; while ([0, 76, 152].some(d => bridges.some(b => Math.abs(b.x - x) < 120 && Math.abs(b.y - y0 - d) < b.h / 2 + 14)) && y0 < 280) y0 += 5;
      const shot = (wet, weather) => {
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(4); __ewDebug.setWeather(weather, 600);
        __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
        const at = [y0, y0 + 76, y0 + 152].map(y => { const s = ch.reduce((a, c) => Math.abs(c.y - y) < Math.abs(a.y - y) ? c : a); return { x: wet ? s.x : s.x - 70, y: s.y }; });
        const men = at.map(q => put('WEST', 'MEDIC', q.x, q.y)); go(2);
        const h = men.map(i => who(i)?.health ?? 0);
        put('EAST', 'TESLA', at[0].x + (wet ? 70 : -60), at[0].y + 4);
        let hit = 0; for (let i = 0; i < 30 && !hit; i++) { go(4); hit = men.filter((id, k) => (who(id)?.health ?? 0) < h[k]).length; }
        return hit;
      };
      return { dry: shot(false, 'clear'), wading: shot(true, 'clear'), y0, x };
    });
    check(out.bolt.dry === 1 && out.bolt.wading === 3, `one bolt among three men 76 apart hit: ${JSON.stringify(out.bolt)}`);
    await done();
  }

  { // The woods
    out.woods = {};
    for (const [map, seed] of [['COUNTRYSIDE', 3], ['COUNTRYSIDE', 4], ['WINTER', 3], ['VOLCANO', 3], ['ARCHIPELAGO', 3], ['DESERT', 3]]) {
      const { p, done } = await open(map, seed);
      const w = await p.evaluate(() => {
        const all = __ewDebug.trees(), t = all.filter(o => o.type === 'tree'), left = new Set(t), woods = [];
        while (left.size) { // whatever fire can walk through is one wood
          const q = [[...left][0]]; left.delete(q[0]);
          for (const a of q) for (const c of [...left]) if (Math.hypot(a.x - c.x, a.y - c.y) < 40) { left.delete(c); q.push(c); }
          if (q.length >= 5) woods.push({ n: q.length, x: q.reduce((s, o) => s + o.x, 0) / q.length });
        }
        const near = all.filter(o => o.type === 'barrel').map((o, _, l) => l.filter(c => c !== o && Math.hypot(o.x - c.x, o.y - c.y) < 40).length);
        return { west: woods.filter(o => o.x < 400).map(o => o.n), east: woods.filter(o => o.x > 400).map(o => o.n), dump: near.filter(n => n > 1).length, track: __ewDebug.onTrack().length };
      });
      out.woods[map + seed] = w;
      if (map !== 'DESERT') check(w.west.length >= 1 && w.west.length === w.east.length, `${map} seed ${seed}: woods west ${w.west}, east ${w.east}`);
      check(w.dump >= 6, `${map} seed ${seed}: ${w.dump} barrels standing together`);
      check(w.track === 0, `${map} seed ${seed}: something stands on the railway`);
      await done();
    }
  }

  { // Same seed, same fire
    // Both light it at the same tick, which neither may have passed: on a busy machine one
    // page was at 2400 when it was told to light at 1200, and two different fires parted
    const here = []; let all; const both = new Promise(r => { all = r; });
    const runs = await Promise.all([0, 1].map(async () => {
      const ctx = await b.createBrowserContext(), p = await ctx.newPage();
      p.on('pageerror', e => errors.push('pair: ' + String(e).slice(0, 200)));
      await p.setViewport({ width: 320, height: 240 });
      await p.setRequestInterception(true);
      p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
      await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
      await p.goto(`${BASE}?spectate&speed=1&seed=9&map=COUNTRYSIDE`, { waitUntil: 'load', timeout: 60000 });
      await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
      here.push(await p.evaluate(() => __ewDebug.fastForward(0).tick)); if (here.length === 2) all(); await both;
      const { lit, met } = await p.evaluate(async at => {
        const t = __ewDebug.fastForward(0).tick; if (t < at) __ewDebug.fastForward(at - t);
        for (const o of __ewDebug.trees().filter(o => o.type === 'tree').slice(-12)) __ewDebug.ignite(o.x, o.y);
        // Counted at once: 150 ticks on, the rain has put some of them out
        let n = __ewDebug.trees().filter(o => o.state === 'burning').length; while (__ewDebug.fastForward(150).tick < at + 4800) { n = Math.max(n, __ewDebug.trees().filter(o => o.state === 'burning').length); await new Promise(r => setTimeout(r, 0)); }
        return { lit: n, met: t < at };
      }, Math.max(3000, ...here.map(t => t + 900)));
      await new Promise(r => setTimeout(r, 1500));
      const r = await p.evaluate(() => ({ sums: __ewDebug.checksums }));
      await ctx.close();
      return { ...r, lit, met };
    }));
    const common = Object.keys(runs[0].sums).map(Number).filter(t => t in runs[1].sums).sort((x, y) => x - y), off = common.find(t => runs[0].sums[t] !== runs[1].sums[t]);
    out.same = { checkpoints: common.length, lit: runs[0].lit };
    check(runs.every(r => r.met), 'one of the two had passed the tick at which both light the fire');
    check(runs[0].lit > 3, 'nothing burned: the comparison proves nothing');
    check(common.length > 15 && off === undefined, `two runs of one seed part at tick ${off} (${common.length} checkpoints)`);
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
