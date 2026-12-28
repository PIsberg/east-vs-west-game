/**
 * The forces of nature (forces.ts): one per map, announced, on nobody's side,
 * and with something to do about it.
 *
 * What each assertion would have to see to fail:
 *   - A map whose force does not come, comes without 5 s of warning, or without
 *     the chip under the scoreboard.
 *   - A force that harms nobody in its way, or somebody who is out of it.
 *   - The answer to it not working: the worm finds those who stand still, the
 *     guns do not drive off the kraken (or nobody is paid), the kraken left
 *     alone does not hurt its bridge.
 *   - Snow that buries a man who then walks on, or never lets him go.
 *   - The hard computer's men walking into an avalanche they were warned of.
 *   - The same seed giving two different battles.
 *   - The switch in the menu, or a challenge, that does not keep them away.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map, { cpu = 'off', forces, before } = {}) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, cpu, forces) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', ...(forces === undefined ? {} : { 'ewv-forces': forces }), 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: cpu, gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, map, cpu, forces);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    if (before) await p.evaluate(before);
    else await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.force, { timeout: 60000 });
    // put(team, type, x, y): one unit, and a way to find it again
    await p.evaluate(() => {
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.go = n => __ewDebug.fastForward(n);
      window.call = () => { __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); __ewDebug.callForce(); go(2); return __ewDebug.force().now; };
      window.now = () => __ewDebug.force().now;
    });
    return { p, done: () => ctx.close() };
  };
  const come = async (map, kind) => {
    const { p, done } = await open(map);
    const f = await p.evaluate(() => call());
    check(f?.kind === kind, `${map}: expected a ${kind}, got ${f?.kind}`);
    check(f && f.live - f.born >= 375, `${map}: ${f && (f.live - f.born) / 75} s of warning`);
    const chip = await p.waitForSelector('[data-testid=force-chip]', { timeout: 15000 }).then(e => e.evaluate(n => n.textContent)).catch(() => null);
    check(/in \d+s/.test(chip ?? ''), `${map}: the chip says ${JSON.stringify(chip)}`);
    return { p, done, f, chip };
  };

  { // Twister: whoever is under it is thrown about, whoever is not is not; it takes aircraft down too
    const { p, done } = await come('COUNTRYSIDE', 'twister');
    const r = out.twister = await p.evaluate(() => {
      __ewDebug.flatten();
      while (now().y < 200 || go(0).tick < now().live) go(5);
      const f = now(), far = f.x < 400 ? f.x + 230 : f.x - 230;
      const men = [-12, 0, 12].map(d => put('WEST', 'SOLDIER', f.x + d, f.y + 25)), heli = put('EAST', 'HELICOPTER', f.x, f.y + 30), away = put('WEST', 'SOLDIER', far, f.y + 25);
      const at = men.map(id => who(id)), sky = who(heli)?.health, calm = who(away);
      let thrown = 0;
      for (let i = 0; i < 30; i++) { go(8); men.forEach((id, k) => { const u = who(id); if (u) thrown = Math.max(thrown, Math.hypot(u.x - at[k].x, u.y - at[k].y)); }); }
      return { thrown: Math.round(thrown), left: men.map(id => Math.round(who(id)?.health ?? 0)), full: at[0].health, heli: [sky, Math.round(who(heli)?.health ?? 0)], away: [calm.health, who(away)?.health] };
    });
    check(r.thrown > 15, `the twister moved nobody more than ${r.thrown}`);
    check(r.left.every(h => h < r.full * 0.85), `men under the funnel: ${r.left} of ${r.full}`);
    check(r.heli[1] < r.heli[0] * 0.8, `helicopter under it: ${r.heli}`);
    check(r.away[1] === r.away[0], `a man 230 away was hurt: ${r.away}`);
    await done();
  }
  { // Gas main: the marks blow one after the other, and only the marks
    const { p, done, f } = await come('URBAN', 'gas');
    const r = out.gas = await p.evaluate(() => {
      __ewDebug.flatten();
      const s = now().spots, on = put('WEST', 'SOLDIER', s[4].x, s[4].y), tank = put('WEST', 'TANK', s[6].x, s[6].y), y = s[4].y < 280 ? s[4].y + 120 : s[4].y - 120, off = put('WEST', 'SOLDIER', s[4].x, y);
      const t = who(tank).health, m = who(off).health;
      while (now()) go(5);
      return { blows: __ewDebug.force().blows, on: who(on)?.health ?? 0, tank: [t, who(tank)?.health ?? 0], off: [m, who(off)?.health ?? 0] };
    });
    check(f.spots.length === 9 && r.blows === 9, `${f.spots.length} marks, ${r.blows} explosions`);
    check(r.on < 10, `the man on a mark has ${r.on} left`);
    check(r.tank[1] > 0 && r.tank[1] < r.tank[0] * 0.8, `the tank on a mark: ${r.tank}`);
    check(r.off[1] === r.off[0], `the man off the marks: ${r.off}`);
    await done();
  }
  { // Sandworm: it hears what moves
    const { p, done } = await come('DESERT', 'worm');
    const still = await p.evaluate(() => {
      __ewDebug.flatten(); __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(3);
      const ids = [[300, 180], [420, 300], [560, 380]].map(([x, y]) => put('WEST', 'TANK', x, y));
      go(40);
      while (now()) go(10);
      return { blows: __ewDebug.force().blows, left: ids.map(i => who(i)?.health ?? 0) };
    });
    check(still.blows === 0, `the worm struck ${still.blows} times at tanks that stood still`);
    const moving = await p.evaluate(() => {
      const near = [];
      __ewDebug.kill('WEST'); go(3); // their guns would stop the jeeps before the worm does
      call(); __ewDebug.stance('EAST', 'advance');
      while (now()) {
        if (!__ewDebug.roster().some(u => u.team === 'EAST' && u.x > 120)) put('EAST', 'JEEP', 740, 260);
        const was = now().done; go(1);
        if (now() && now().done > was) near.push(Math.round(Math.min(...__ewDebug.roster().filter(u => u.team === 'EAST').map(u => Math.hypot(u.x - now().last.x, u.y - now().last.y)), 999)));
      }
      const f = __ewDebug.force();
      return { blows: f.blows, hit: f.hit, killed: f.killed, near, tanks: __ewDebug.roster().filter(u => u.team === 'WEST').length };
    });
    out.worm = { still, moving };
    check(moving.blows > 0 && moving.near.some(d => d < 45), `the worm struck where nobody was going: ${JSON.stringify(moving)}`);
    await done();
  }
  { // Kraken: left alone it wrecks its bridge, shot at it goes, and somebody is paid
    const { p, done } = await come('ARCHIPELAGO', 'kraken');
    const alone = await p.evaluate(() => {
      const f = now(), hp = () => __ewDebug.bridges.find(q => Math.hypot(q.x - f.a, q.y - f.b) < 5);
      while (now()) go(10);
      return { blows: __ewDebug.force().blows, x: f.a, y: f.b };
    });
    await new Promise(r => setTimeout(r, 900)); // `bridges` is from the last UI tick
    alone.bridge = await p.evaluate(({ x, y }) => __ewDebug.bridges.find(q => Math.hypot(q.x - x, q.y - y) < 5), alone);
    const shot = await p.evaluate(() => {
      const f = call(), cash = go(0).money.WEST;
      const guns = [-1, 1].flatMap(s => [0, 1, 2].map(i => put('WEST', 'TANK', f.x + s * (75 + i * 16), f.y - 25 + i * 25)));
      while (now() && go(0).tick < f.live) go(5);
      const t0 = go(0).tick; let last = now();
      while (now()) { last = now(); go(5); }
      return { sec: Math.round((go(0).tick - t0) / 75), hp: last.hp, hurt: last.hurt, paid: Math.round(go(0).money.WEST - cash), guns: guns.filter(g => who(g)).length };
    });
    out.kraken = { alone, shot };
    check(alone.blows > 3 && (alone.bridge.state === 'broken' || alone.bridge.health < 320), `alone with its bridge: ${JSON.stringify(alone)}`);
    check(shot.sec < 14 && shot.hurt.WEST > 500, `six tanks against the kraken: ${JSON.stringify(shot)}`);
    check(shot.paid >= 300, `driving it off paid ${shot.paid}`);
    await done();
  }
  { // Avalanche: buried men stay put, then dig themselves out
    const { p, done } = await come('WINTER', 'avalanche');
    const r = out.avalanche = await p.evaluate(() => {
      __ewDebug.flatten();
      const f = now(), y = 300, inside = put('WEST', 'SOLDIER', f.a, y), beside = put('WEST', 'SOLDIER', f.a + (f.a < 400 ? 140 : -140), y);
      const full = who(inside).health;
      while (!who(inside)?.down && now()) go(2);
      const hit = who(inside);
      __ewDebug.stance('WEST', 'advance');
      go(300); const later = who(inside);
      go(600); const free = who(inside);
      return { full, hit: hit?.health, dx: later && hit && Math.round(later.x - hit.x), then: free ? Math.round(free.x - hit.x) : null, buriedAfter: free?.down, beside: who(beside)?.health };
    });
    check(r.hit < r.full && r.hit > 0, `under the snow: ${r.hit} of ${r.full}`);
    check(Math.abs(r.dx) <= 2, `a buried man walked ${r.dx}`);
    check(r.buriedAfter === false && r.then > 20, `dug out: ${JSON.stringify(r)}`);
    check(r.beside === r.full, `the man beside the slope: ${r.beside}`);
    await done();
  }
  { // The hard computer's men wait at the edge of the slope; a player's do what they are told
    const { p, done } = await open('WINTER', { cpu: 'hard' });
    const r = out.heed = await p.evaluate(() => {
      __ewDebug.flatten();
      const f = call(), caught = { WEST: new Set(), EAST: new Set() };
      __ewDebug.stance('WEST', 'advance'); __ewDebug.stance('EAST', 'advance');
      while (go(0).tick < f.live - 60) go(5);
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(2);
      const east = [150, 210, 270, 330].map(y => put('EAST', 'SOLDIER', f.a + 135, y)), west = [150, 210, 270, 330].map(y => put('WEST', 'SOLDIER', f.a - 105, y + 25));
      while (now()) { go(2); for (const u of __ewDebug.roster()) if (u.down) { if (east.includes(u.id)) caught.EAST.add(u.id); if (west.includes(u.id)) caught.WEST.add(u.id); } }
      return { computer: caught.EAST.size, player: caught.WEST.size };
    });
    check(r.computer === 0, `${r.computer} of 4 computer soldiers walked into the snow`);
    check(r.player > 0, 'no player soldier was caught either: the test proves nothing');
    await done();
  }
  { // Eruption: bombs on their rings, burning ground after
    const { p, done } = await come('VOLCANO', 'eruption');
    const r = out.eruption = await p.evaluate(() => {
      __ewDebug.flatten();
      while (!now().spots.length) go(3);
      const s = now().spots[0], on = put('WEST', 'SOLDIER', s.x, s.y);
      const h = who(on).health;
      while (now().done === 0) go(1);
      const direct = who(on)?.health ?? 0, late = put('WEST', 'TANK', s.x, s.y), t = who(late).health;
      go(60);
      const burnt = who(late)?.health ?? 0, pools = now().pools.length;
      while (now()) go(20);
      return { h, direct, tank: [t, Math.round(burnt)], pools, blows: __ewDebug.force().blows };
    });
    check(r.direct < r.h * 0.4, `the man on the ring: ${r.direct} of ${r.h}`);
    check(r.pools > 0 && r.tank[1] < r.tank[0] * 0.95, `the tank on the burning ground: ${r.tank}`);
    check(r.blows >= 8, `only ${r.blows} lava bombs`);
    await done();
  }
  { // Same seed, same battle, on every map: two browsers' worth of CPU against CPU
    out.same = {};
    for (const map of ['COUNTRYSIDE', 'URBAN', 'DESERT', 'ARCHIPELAGO', 'WINTER', 'VOLCANO', 'MOON']) {
      const runs = await Promise.all([0, 1].map(async () => {
        const ctx = await b.createBrowserContext(), p = await ctx.newPage();
        p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
        await p.setViewport({ width: 320, height: 240 });
        await p.setRequestInterception(true);
        p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
        await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
        await p.goto(`${BASE}?spectate&forces&speed=1&seed=7&map=${map}`, { waitUntil: 'load', timeout: 60000 });
        await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.force, { timeout: 60000 });
        await p.evaluate(async () => { while (__ewDebug.fastForward(150).tick < 7600) await new Promise(r => setTimeout(r, 0)); });
        await new Promise(r => setTimeout(r, 1500)); // `checksums` is from the last UI tick
        const r = await p.evaluate(() => { const f = __ewDebug.force(); return { sums: __ewDebug.checksums, blows: f.blows, hit: f.hit, killed: f.killed, came: f.came }; });
        await ctx.close();
        return r;
      }));
      const common = Object.keys(runs[0].sums).map(Number).filter(t => t in runs[1].sums).sort((x, y) => x - y), off = common.find(t => runs[0].sums[t] !== runs[1].sums[t]);
      out.same[map] = { through: common[common.length - 1], came: runs[0].came, blows: runs[0].blows, hit: runs[0].hit, killed: runs[0].killed };
      check(runs[0].came > 0, `${map}: no force came by itself in 100 s`);
      check(common.length > 20 && off === undefined, `${map}: two runs of one seed part at tick ${off} (${common.length} checkpoints)`);
    }
  }
  { // Off is off
    const off = await open('DESERT', { forces: '0' });
    const quiet = await off.p.evaluate(() => { call(); go(60); return __ewDebug.force().came; });
    check(quiet === 0, 'a force came with the switch off');
    await off.done();
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
