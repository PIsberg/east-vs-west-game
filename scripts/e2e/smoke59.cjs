/**
 * How they fight (gunnery.ts).
 *
 * What each assertion would have to see to fail:
 *   - A gun that shoots at the far one of two alike, on either side of the field.
 *     Until December 2026 every gun of the East did.
 *   - A tank that wastes its shell on the rifleman in front while a tank stands
 *     a little behind him, or a rifleman who does not mind his own front.
 *   - Men in a foxhole, men in a bunch or men in a house that nobody throws a
 *     grenade at; one thrown at a lone man in the open, at a tank or further than
 *     an arm can throw; and one that hurts the thrower's own side.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1100, height: 700 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' }) })) localStorage.setItem(k, v); });
  await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
  await p.evaluate(() => {
    window.requestAnimationFrame = () => 0; // the staged fights run in these loops, not in frames
    window.go = n => __ewDebug.fastForward(n);
    window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
    window.who = id => __ewDebug.roster().find(u => u.id === id);
    window.clear = (order = 'hold') => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(400); __ewDebug.flatten(); __ewDebug.setWeather('clear', 600); __ewDebug.stance('WEST', order); __ewDebug.stance('EAST', order); __ewDebug.setScore('WEST', 0); __ewDebug.setScore('EAST', 0); };
    // Which of these is the first to lose health? (low on the field, where reach is longest)
    window.firstHit = ids => { const full = ids.map(i => who(i).health); for (let t = 0; t < 130; t++) { go(3); const n = ids.findIndex((id, i) => !((who(id)?.health ?? 0) >= full[i])); if (n >= 0) return n; } return -1; };
    // The same scene for both sides: dx is how far in front of the gun
    window.scene = (side, gun, marks) => { clear(); const s = side === 'WEST' ? 1 : -1, foe = side === 'WEST' ? 'EAST' : 'WEST'; const ids = marks.map(([type, dx, dy]) => put(foe, type, 400 + s * dx, 400 + dy)); put(side, gun, 400, 400); return firstHit(ids); };
  });

  // A held house, while there are houses: clear() makes the ground a bare plain
  out.house = await p.evaluate(async () => {
    const d = () => __ewDebug, tell = async () => { await new Promise(r => setTimeout(r, 200)); go(1); };
    d().stance('WEST', 'hold'); d().stance('EAST', 'hold'); await tell();
    const h = d().buildings[0], at = () => d().buildings.find(b => b.x === h.x && b.y === h.y);
    put('EAST', 'SOLDIER', h.x + 30, h.y); put('EAST', 'SOLDIER', h.x + 32, h.y + 6);
    go(90); await tell();
    const held = at(), n = d().grenades();
    for (const dy of [-8, 8]) put('WEST', 'SOLDIER', h.x - 45, h.y + dy);
    go(60); await tell();
    return { occupant: held.occupant, thrown: d().grenades() - n, lost: held.health - at().health };
  });
  check(out.house.occupant === 'EAST' && out.house.thrown === 2 && out.house.lost >= 100, `a held house against two men with grenades: ${JSON.stringify(out.house)}`);

  // Two alike, one near and one far; neither can shoot. The far one stands first in the list
  out.near = await p.evaluate(() => {
    const res = {};
    for (const [gun, mark, near, far] of [['SOLDIER', 'TRANSPORT', 40, 95], ['SPECIAL_FORCES', 'TRANSPORT', 40, 95], ['JEEP', 'TRANSPORT', 40, 95], ['APC', 'TRANSPORT', 40, 95], ['TANK', 'TRANSPORT', 60, 150], ['SNIPER', 'MEDIC', 60, 150], ['TESLA', 'ENGINEER', 40, 95]])
      for (const side of ['WEST', 'EAST']) res[gun + ' ' + side] = scene(side, gun, [[mark, far, 35], [mark, near, -35]]);
    return res;
  });
  for (const [who, n] of Object.entries(out.near)) check(n === 1, `${who} shot at the ${n === 0 ? 'far one' : 'nobody'}`);

  // Not simply the nearest: the shell goes where it does something
  out.worth = await p.evaluate(() => Object.fromEntries(['WEST', 'EAST'].map(side => [side, [
    scene(side, 'TANK', [['SOLDIER', 80, -40], ['TANK', 110, 40]]),       // one rifleman near, a tank behind him
    scene(side, 'SOLDIER', [['ENGINEER', 40, -30], ['TANK', 95, 30]]),  // his rifle does next to nothing to the tank
  ]])));
  for (const [side, [tank, rifle]] of Object.entries(out.worth)) {
    check(tank === 1, `the ${side} tank shot at the ${tank === 0 ? 'rifleman' : 'nobody'} instead of the tank behind him`);
    check(rifle === 0, `the ${side} rifleman shot at the ${rifle === 1 ? 'tank' : 'nobody'} instead of the man in front`);
  }

  // Hand grenades, from either side
  out.grenades = await p.evaluate(() => {
    const res = {};
    for (const side of ['WEST', 'EAST']) {
      const s = side === 'WEST' ? 1 : -1, foe = side === 'WEST' ? 'EAST' : 'WEST';
      // How many are thrown at these in the first second and a half?
      const thrown = (marks, wait = 0, mate) => {
        clear();
        const ids = marks.map(([type, dx, dy]) => put(foe, type, 400 + s * dx, 400 + dy));
        go(wait + 1);
        const n = __ewDebug.grenades();
        const friend = mate && put(side, 'TRANSPORT', 400 + s * mate, 400), full = friend && who(friend).health;
        put(side, 'SOLDIER', 400, 400);
        go(110);
        return { n: __ewDebug.grenades() - n, hurt: ids.filter(i => !who(i) || who(i).health < 12).length, mate: friend ? who(friend).health - full : 0 };
      };
      const bunch = d => [['ENGINEER', d, -9], ['ENGINEER', d, 0], ['ENGINEER', d, 9]]; // unarmed, 28 health
      res[side] = {
        foxhole: thrown([['SOLDIER', 65, 0]], 520).n, bunch: thrown(bunch(65), 0, 45),
        alone: thrown([['ENGINEER', 65, 0]]).n, tank: thrown([['TANK', 65, 0]]).n, far: thrown(bunch(112)).n,
      };
    }
    return res;
  });
  for (const [side, g] of Object.entries(out.grenades)) {
    check(g.foxhole === 1, `${side}: ${g.foxhole} grenades at a man in a foxhole`);
    check(g.bunch.n === 1 && g.bunch.hurt > 0, `${side}: three men in a bunch got ${g.bunch.n} grenades, ${g.bunch.hurt} badly hurt`);
    check(g.bunch.mate === 0, `${side}: the grenade cost his own side ${-g.bunch.mate}`);
    check(g.alone + g.tank + g.far === 0, `${side}: grenades wasted: ${JSON.stringify(g)}`);
  }

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
