/**
 * Landmarks: one thing on every battlefield that is worth more broken than whole.
 *
 * What each assertion would have to see to fail:
 *   - A map without its landmark, or one where none belongs (a battle for the flags, a harness run).
 *   - Guns that shoot at it unasked, or that do not when told to, or do not stop;
 *     shells that fly over it.
 *   - A button for the enemy's guns in a battle against somebody else.
 *   - The dam: a flood that spares who stands by the river or takes who does not,
 *     leaves a bridge, or leaves water behind; a tank that still looks for a bridge.
 *   - The tower: one that falls on the side that shot it down, or leaves no way through.
 *   - The refinery: no fire, no smoke, or smoke that guns see through.
 *   - The ship: a bridge that survives the wave.
 *   - The sluice: lava that stays, that never comes back, or that spares who is on it.
 *   - The depot: men who keep their feet, or fly no further on the Moon.
 *   - The ice: a hole under a missile that hurts nobody or never closes, or a
 *     rifle that makes one.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const page = async (map, query, prefs = {}) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(map + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 640 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((m, extra) => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m, ...extra }) })) localStorage.setItem(k, v); }, map, prefs);
    await p.goto(BASE + query, { waitUntil: 'load', timeout: 60000 });
    return { p, done: () => ctx.close() };
  };
  const open = async (map, seed, prefs) => {
    const { p, done } = await page(map, '?seed=' + seed, prefs);
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.landmark, { timeout: 60000 });
    // Snapshot fields of __ewDebug follow the clock on the wall; what the tests stand on
    await p.evaluate(() => {
      const D = () => window.__ewDebug;
      window.T = {
        lm: () => D().landmark().now, go: n => D().fastForward(n), 
        // Until the clock on the wall has written them anew, twice; a fixed wait is too short on a busy machine
        rest: async () => { for (let k = 0; k < 2; k++) for (let n = 0, was = D(); D() === was && n < 400; n++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 120)); },
        clear: () => { D().kill('WEST'); D().kill('EAST'); D().fastForward(2); },
        put: (team, type, x, y) => { const known = new Set(D().roster().map(u => u.id)); D().spawn(team, type, x, y); return D().roster().find(u => !known.has(u.id))?.id; },
        man: id => D().roster().find(u => u.id === id),
        riverX: y => D().riverSegs.reduce((a, s) => Math.abs(s.y - y) < Math.abs(a.y - y) ? s : a).x,
        // One real missile, after the wear that would have led up to it
        raze: by => { const l = T.lm(); D().razeLandmark(by); D().spawn(by, 'MISSILE_STRIKE', l.x, Math.max(101, l.y)); let n = 0; while (!T.lm().fell && n < 600) { D().fastForward(1); n++; } return T.lm().fell > 0; },
      };
      D().stance('WEST', 'hold'); D().stance('EAST', 'hold');
    });
    return { p, done };
  };

  // Which map has which
  const KIND = { URBAN: 'tower', DESERT: 'refinery', ARCHIPELAGO: 'ship', VOLCANO: 'sluice', MOON: 'depot' };
  // One page at a time: they are drawn in software
  const on = async (map, seed, fn, prefs) => {
    const { p, done } = await open(map, seed, prefs);
    const l = await p.evaluate(() => T.lm());
    if (KIND[map]) check(l?.kind === KIND[map] && l.hp > 0 && !l.fell, `${map}: ${JSON.stringify(l)}`);
    try { await fn(p, l); } catch (e) { fails.push(`${map}: ${String(e).slice(0, 300)}`); }
    await done();
  };
  // The Countryside has a river on some seeds only
  let river = null, dry = null;
  for (let seed = 1; seed < 14 && !(river && dry); seed++) {
    await on('COUNTRYSIDE', seed, async (_p, l) => { if (l?.kind === 'dam') river ??= seed; else if (l?.kind === 'depot') dry ??= seed; else fails.push(`COUNTRYSIDE ${seed}: ${JSON.stringify(l)}`); });
  }
  check(river && dry, `the Countryside: dam ${!!river}, depot ${!!dry}`);
  const flags = await open('URBAN', 5, { gameMode: 'flags' });
  check(await flags.p.evaluate(() => !T.lm()), 'a battle for the flags has a landmark');
  await flags.done();
  const bare = await page('URBAN', '?spectate&map=URBAN&seed=5');
  await bare.p.waitForFunction(() => window.__ewDebug?.landmark, { timeout: 60000 });
  check(await bare.p.evaluate(() => !__ewDebug.landmark().now), 'a harness run has a landmark nobody asked for: its baselines are off');
  await bare.done();

  // Whose guns shoot at it, and when
  const buttons = async p => {
    await p.waitForSelector('[data-testid=landmark-mark]', { timeout: 30000 }).catch(() => {}); // the panel comes with the first pictures
    return p.$$eval('[data-testid=landmark-mark]', n => n.map(x => x.dataset.team).join());
  };
  await on('DESERT', 5, async p => { out.one = await buttons(p); check(out.one === 'WEST', `against the computer there are buttons for: ${out.one}`); }, { cpuLevel: 'easy' });
  await on('DESERT', 5, async p => {
    out.two = await buttons(p);
    check(out.two === 'WEST,EAST', `two at one screen have buttons for: ${out.two}`);
    out.guns = await p.evaluate(async () => {
      T.clear();
      const l = T.lm(), y = Math.min(425, Math.max(130, l.y));
      for (const d of [-14, 14]) T.put('WEST', 'TANK', l.x - 95, Math.min(430, Math.max(120, y + d)));
      const spell = (ticks = 700) => { const was = T.lm().hp; T.go(ticks); return Math.round(was - T.lm().hp); };
      const button = () => document.querySelector('[data-testid=landmark-mark][data-team=WEST]');
      const idle = spell();
      button().click(); await T.rest(); T.go(2); await T.rest();
      // Not for long: 700 ticks left 90 points of 1800, and whatever fired next decided what the rest of this saw
      const marked = { ...T.lm().marked }, on = spell(300); await T.rest();
      const label = button().textContent, hp = document.querySelector('[data-testid=landmark-hp]').textContent;
      // Shells come down on it, they do not fly over it
      T.clear(); for (const d of [-14, 14]) T.put('WEST', 'MORTAR', l.x - 170, Math.min(430, Math.max(120, y + d)));
      const lobbed = spell();
      button().click(); await T.rest(); T.go(260); // what is in the air lands
      const off = spell();
      return { idle, on, off, lobbed, marked, label, hp, stands: !T.lm().fell };
    });
    check(out.guns.stands, `it fell before all of this was seen: ${JSON.stringify(out.guns)}`);
    check(out.guns.idle === 0 && out.guns.off === 0, `nobody told them to: ${JSON.stringify(out.guns)}`);
    check(out.guns.on > 100 && out.guns.marked.WEST && !out.guns.marked.EAST && /call off/i.test(out.guns.label), `two tanks ordered to: ${JSON.stringify(out.guns)}`);
    check(out.guns.lobbed > 60, `two mortars ordered to: ${out.guns.lobbed}`);
    check(parseInt(out.guns.hp) < 100, `the panel still says ${out.guns.hp}`);

    out.refinery = await p.evaluate(() => {
      T.clear();
      const l = T.lm(), side = l.x > 400 ? -1 : 1, y = Math.min(425, Math.max(125, l.y));
      const far = T.put('WEST', 'MEDIC', l.x + side * 260, y), full = T.man(far).health;
      const fell = T.raze('WEST');
      T.go(120);
      // Two that see each other fine without the smoke
      const pool = T.lm().pools[0], in0 = T.put('EAST', 'TANK', pool.x, pool.y), h0 = T.man(in0).health;
      T.go(260);
      const burnt = h0 - (T.man(in0)?.health ?? 0), smoke = __ewDebug.smokes;
      return { fell, far: T.man(far)?.health === full, burnt, pools: T.lm().pools.length, smoke };
    });
    await p.evaluate(() => T.rest());
    out.refinery.dark = await p.evaluate(() => __ewDebug.smokes);
    check(out.refinery.fell && out.refinery.pools >= 6 && out.refinery.burnt > 20 && out.refinery.far, `refinery: ${JSON.stringify(out.refinery)}`);
    check(JSON.stringify(out.refinery.dark) !== '0' && (out.refinery.dark?.length ?? out.refinery.dark) >= 3, `smoke: ${JSON.stringify(out.refinery.dark)}`);
  });

  // The dam
  if (river) await on('COUNTRYSIDE', river, async p => {
    out.dam = await p.evaluate(async () => {
      T.clear();
      const y0 = [170, 210, 250, 290, 330, 370, 410].map(y => ({ y, d: Math.min(...__ewDebug.bridges.map(q => Math.abs(q.y - y))) })).sort((a, c) => c.d - a.d)[0].y;
      const w = __ewDebug.riverSegs[0].w ?? 65, x = T.riverX(y0);
      const segs = __ewDebug.riverSegs, T0 = q => segs.reduce((a, s) => Math.abs(s.y - q) < Math.abs(a.y - q) ? s : a).x; // where the river ran, water or not
      const cross = () => {
        const id = T.put('WEST', 'TANK', x - w / 2 - 60, y0);
        __ewDebug.stance('WEST', 'advance');
        let deck = null, over = false; // deck: how far from the middle of a bridge he was on the river
        const decks = __ewDebug.bridges.map(q => q.y);
        for (let i = 0; i < 260 && !over; i++) { T.go(8); const u = T.man(id); if (!u) break; if (Math.abs(u.x - T0(u.y)) < 12) deck = Math.round(Math.min(999, ...decks.map(q => Math.abs(q - u.y)))); over = u.x > x + w / 2 + 20; }
        __ewDebug.stance('WEST', 'hold'); T.clear();
        return { over, deck };
      };
      const before = cross(), bridges = __ewDebug.bridges.length;
      const near = T.put('EAST', 'SNIPER', x + w / 2 + 12, y0), boat = T.put('EAST', 'TANK', x - w / 2 - 14, Math.min(425, y0 + 30)), far = T.put('EAST', 'SNIPER', x + w / 2 + 130, y0);
      const h = [near, boat, far].map(i => T.man(i).health);
      const fell = T.raze('WEST');
      const early = T.man(near)?.health === h[0]; // the wave has not come yet
      T.go(330);
      const left = [near, boat, far].map((i, k) => (T.man(i)?.health ?? 0) / h[k]);
      T.go(260); await T.rest();
      const after = { bridges: __ewDebug.bridges.length, water: __ewDebug.riverSegs.length };
      T.clear();
      return { y0, bridges, before, fell, early, left, after, dry: cross(), chip: !!document.querySelector('[data-testid=landmark-chip]') };
    });
    const d = out.dam;
    check(d.fell && d.early && d.left[0] < 0.5 && d.left[1] < 0.7 && d.left[2] === 1, `the flood: ${JSON.stringify(d)}`);
    check(d.bridges >= 1 && d.after.bridges === 0 && d.after.water === 0, `after the flood: ${JSON.stringify(d.after)}`);
    check(d.before.over && d.before.deck !== null && d.before.deck < 30 && d.dry.over && d.dry.deck === 999, `a tank before ${JSON.stringify(d.before)} and after ${JSON.stringify(d.dry)}`);
    check(!d.chip, 'the panel is still up when there is nothing left to say');
  });

  // The tower: shot down by the East, so it falls on the West
  await on('URBAN', 5, async p => { out.tower = await p.evaluate(async () => {
    T.clear();
    const l = T.lm(), y = Math.max(125, Math.min(425, l.y));
    const w = T.put('WEST', 'MEDIC', l.x - 95, y), e = T.put('EAST', 'MEDIC', l.x + 95, y), h = T.man(w).health;
    const fell = T.raze('EAST');
    T.go(140); await T.rest();
    const hit = [(T.man(w)?.health ?? 0) / h, (T.man(e)?.health ?? 0) / h];
    T.clear();
    const gap = __ewDebug.bridges.filter(q => q.natural);
    __ewDebug.spawn('EAST', 'MISSILE_STRIKE', l.x, y); T.go(200); await T.rest();
    const held = __ewDebug.bridges.filter(q => q.natural && q.state !== 'broken').length;
    T.clear();
    const id = T.put('WEST', 'TANK', l.x - 60, y);
    __ewDebug.stance('WEST', 'advance');
    let through = false, sway = 0;
    for (let i = 0; i < 200 && !through; i++) { T.go(8); const u = T.man(id); if (!u) break; sway = Math.max(sway, Math.abs(u.y - y)); through = u.x > l.x + 60; }
    return { fell, dir: T.lm().dir, hit, gap: gap.length, held, through, sway: Math.round(sway) };
  });
  check(out.tower.fell && out.tower.dir === -1 && out.tower.hit[0] < 0.3 && out.tower.hit[1] === 1, `the tower: ${JSON.stringify(out.tower)}`);
  check(out.tower.gap === 1 && out.tower.held === 1 && out.tower.through && out.tower.sway < 45, `the way through the wall: ${JSON.stringify(out.tower)}`); });

  // The ship
  await on('ARCHIPELAGO', 5, async p => { out.ship = await p.evaluate(async () => {
    T.clear(); await T.rest();
    const before = __ewDebug.bridges.map(q => q.state), fell = T.raze('WEST');
    T.go(230); await T.rest();
    return { fell, before, after: __ewDebug.bridges.map(q => q.state) };
  });
  check(out.ship.fell && out.ship.before.length >= 2 && !out.ship.before.includes('broken') && out.ship.after.every(s => s === 'broken'), `the ship: ${JSON.stringify(out.ship)}`); });

  // The sluice
  await on('VOLCANO', 5, async p => { out.sluice = await p.evaluate(async () => {
    T.clear(); await T.rest();
    const y0 = [180, 220, 260, 300, 340, 380, 420].map(y => ({ y, d: Math.min(...__ewDebug.bridges.map(q => Math.abs(q.y - y))) })).sort((a, c) => c.d - a.d)[0].y, x = T.riverX(y0);
    const wet = __ewDebug.inGulf(x, y0), fell = T.raze('WEST'), at0 = T.lm().fell;
    T.go(130); await T.rest();
    const open = !__ewDebug.inGulf(x, y0), left = parseInt(document.querySelector('[data-testid=landmark-left]')?.textContent);
    const id = T.put('WEST', 'TANK', x, y0), h = T.man(id).health; // men would walk off to find cover
    T.go(2600);
    const during = T.man(id)?.health === h && !__ewDebug.inGulf(x, y0);
    T.go(900); await T.rest();
    return { wet, fell, open, left, during, back: __ewDebug.inGulf(x, y0), man: (T.man(id)?.health ?? 0) / h, warned: __ewDebug.lastEvents.some(e => /coming back/.test(e.text ?? e)) };
  });
  const s = out.sluice;
  check(s.wet && s.fell && s.open && s.left > 35 && s.left <= 46 && s.during, `the lava gone: ${JSON.stringify(s)}`);
  check(s.back && s.man < 1 && s.warned, `the lava back: ${JSON.stringify(s)}`); });

  // The depot, on both worlds
  const thrown = q => q.evaluate(() => {
    T.clear();
    const l = T.lm(), men = [];
    for (const [dx, dy] of [[-110, 0], [110, 0], [-80, 70], [80, 70], [-80, -70], [80, -70]]) {
      const y = l.y + dy; if (y < 125 || y > 425 || __ewDebug.inGulf(l.x + dx, y)) continue;
      men.push(T.put('EAST', 'MEDIC', l.x + dx, y));
    }
    const d = id => { const u = T.man(id); return u ? Math.hypot(u.x - l.x, u.y - l.y) : null; }, before = men.map(d);
    const fell = T.raze('WEST'); let air = 0;
    for (let i = 0; i < 24; i++) { T.go(5); air = Math.max(air, men.filter(id => T.man(id)?.leaping).length); }
    const gone = men.map((id, i) => d(id) === null ? null : Math.round(d(id) - before[i])).filter(v => v !== null);
    return { fell, n: men.length, air, gone, mean: gone.reduce((a, c) => a + c, 0) / Math.max(1, gone.length) };
  });
  await on('MOON', 5, async p => { out.moon = await thrown(p); });
  out.moon ??= {};
  check(out.moon.fell && out.moon.air >= 2 && out.moon.mean > 20, `the rocket: ${JSON.stringify(out.moon)}`);
  if (dry) {
    await on('COUNTRYSIDE', dry, async p => { out.depot = await thrown(p); });
    out.depot ??= {};
    check(out.depot.fell && out.depot.air >= 2 && out.depot.mean > 5, `the fuel depot: ${JSON.stringify(out.depot)}`);
    check(out.moon.mean > out.depot.mean, `thrown ${out.moon.mean} on the Moon and ${out.depot.mean} on Earth`);
  }

  // The ice
  await on('WINTER', 5, async p => { out.ice = await p.evaluate(async () => {
    T.clear(); await T.rest();
    const y = [180, 220, 260, 300, 340, 380].map(q => ({ q, d: Math.min(...__ewDebug.bridges.map(o => Math.abs(o.y - q))) })).sort((a, c) => c.d - a.d)[0].q, x = T.riverX(y);
    const holes = () => __ewDebug.riverSegs.filter(o => !o.frozen).length;
    const at0 = holes(), man = T.put('EAST', 'SNIPER', x, y), h = T.man(man).health;
    for (const d of [-9, 0, 9]) T.put('WEST', 'JEEP', x - 100, y + d);
    T.go(400); await T.rest();
    const rifles = holes();
    T.clear();
    const swimmer = T.put('EAST', 'SNIPER', x, y + 20), far = T.put('EAST', 'SNIPER', x + 150, y), hs = T.man(swimmer).health;
    __ewDebug.spawn('WEST', 'MISSILE_STRIKE', x, y); T.go(230); await T.rest();
    const open = holes(), boat = __ewDebug.spawn('WEST', 'GUNBOAT', x, y);
    const res = { at0, rifles, open, boat, swimmer: (T.man(swimmer)?.health ?? 0) / hs, far: (T.man(far)?.health ?? 0) / hs, chip: document.querySelector('[data-testid=landmark-chip]')?.dataset.kind, buttons: document.querySelectorAll('[data-testid=landmark-mark]').length };
    T.go(3900); await T.rest();
    return { ...res, closed: holes() };
  });
  const i = out.ice;
  check(i.at0 === 0 && i.rifles === 0 && i.open > 0 && i.closed === 0, `the ice: ${JSON.stringify(i)}`);
  check(i.swimmer < 0.7 && i.far === 1 && i.boat === false && i.chip === 'ice' && !i.buttons, `on the ice: ${JSON.stringify(i)}`); });

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
