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
 *   - A tank shot in the side again and again that keeps its tracks, one that loses
 *     them to a shot on the front plate, one that drives on without, that stops
 *     shooting, or that an engineer beside it does not get going sooner.
 *   - A charge that is no faster than a walk, that fire pins, that leaves a man in
 *     his foxhole, that can be given twice in a row, or that a medic obeys; and one
 *     the other player of an online match could order for my men.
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
    d().stance('WEST', 'hold'); d().stance('EAST', 'hold');
    for (let i = 0; i < 300 && !d().buildings?.length; i++) await tell(); // the first snapshot, late on a busy machine
    if (!d().buildings?.length) throw new Error('no snapshot with a house in it after a minute');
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

  // A track shot off: by a hit in the side, never by one on the front plate
  out.lame = await p.evaluate(() => {
    const res = {};
    for (const side of ['WEST', 'EAST']) {
      const s = side === 'WEST' ? 1 : -1, foe = side === 'WEST' ? 'EAST' : 'WEST';
      // A tank under fire from one gun until it loses a track, dies or time is up
      const hunt = (dx, dy, after) => {
        clear();
        const tank = put(foe, 'TANK', 400, 300);
        put(side, 'TANK', 400 - s * dx, 300 + dy);
        for (let t = 0; t < 900 && who(tank); t += 3) { go(3); if (who(tank)?.lamed) return after ? after(tank) : true; }
        return false;
      };
      let side_ = 0, front = 0;
      for (let k = 0; k < 16; k++) { side_ += hunt(0, 70) ? 1 : 0; front += hunt(80, 0) ? 1 : 0; }
      // Told to advance it stands for five seconds, then it drives; with an
      // engineer beside it, it drives much sooner. How many ticks until it is off?
      const mend = engineer => {
        for (let k = 0; k < 12; k++) {
          const n = hunt(0, 70, tank => {
            __ewDebug.kill(side); go(1);
            if (!who(tank)) return false; // a round was still on its way
            const { x, y } = who(tank);
            if (engineer) put(foe, 'ENGINEER', x, y + 18);
            __ewDebug.stance(foe, 'advance');
            for (let t = 0; t < 900; t += 5) { go(5); if (!who(tank)) return false; if (Math.abs(who(tank).x - x) > 6) return t; }
            return 900;
          });
          if (n) return n;
        }
        return null;
      };
      // ...and it still shoots
      let shots = null;
      for (let k = 0; k < 12 && !shots; k++) shots = hunt(0, 70, tank => {
        __ewDebug.kill(side); go(1);
        if (!who(tank)) return false;
        const { x, y } = who(tank), mark = put(side, 'TRANSPORT', x + s * -90, y), full = who(mark).health;
        go(200);
        return who(tank)?.lamed ? { hurt: full - (who(mark)?.health ?? 0) } : false;
      });
      res[side] = { side: side_, front, alone: mend(false), helped: mend(true), shots };
    }
    return res;
  });
  for (const [side, l] of Object.entries(out.lame)) {
    check(l.side >= 5, `${side}: ${l.side} of 16 tanks shot in the side lost a track`);
    check(l.front === 0, `${side}: ${l.front} of 16 tanks lost a track to a shot on the front plate`);
    check(l.alone >= 300 && l.alone < 600, `${side}: a tank without a track drove off after ${l.alone} ticks`);
    check(l.helped !== null && l.helped < 200, `${side}: with an engineer beside it, it took ${l.helped} ticks`);
    check(l.shots?.hurt > 0, `${side}: a tank without a track does not shoot: ${JSON.stringify(l.shots)}`);
  }

  // Charge: out of the foxhole, through the fire, faster than they walk
  out.charge = await p.evaluate(() => {
    const res = {};
    for (const side of ['WEST', 'EAST']) {
      const s = side === 'WEST' ? 1 : -1, foe = side === 'WEST' ? 'EAST' : 'WEST';
      const way = (type, order) => { // how far in three seconds, with nobody in the way and the railway far off
        clear(order ? 'hold' : 'advance');
        const id = put(side, type, 400 - s * 350, 300), from = who(id).x;
        go(1); if (order) __ewDebug.ability(side, [id], 'charge');
        go(220);
        return Math.round((who(id).x - from) * s);
      };
      const men = Object.fromEntries(['SOLDIER', 'SPECIAL_FORCES', 'FLAMETHROWER'].map(t => [t, [way(t, false), way(t, true)]]));
      const idle = [way('MEDIC', true), way('SNIPER', true)];
      // Under a jeep's fire: pinned where he walks, not while he charges
      const pinned = order => {
        clear('advance'); __ewDebug.stance(foe, 'hold');
        const jeep = put(foe, 'JEEP', 400 + s * 60, 300), id = put(side, 'SPECIAL_FORCES', 400 - s * 60, 300);
        go(1); if (order) __ewDebug.ability(side, [id], 'charge');
        const from = who(id).x; let n = 0;
        for (let t = 0; t < 90; t += 3) { go(3); if (!who(id)) return null; if (who(id).pinned) n++; }
        return { way: Math.round((who(id).x - from) * s), n };
      };
      // Dug in for seven seconds, then up; a second one only after the wait
      clear();
      const id = put(side, 'SOLDIER', 400 - s * 350, 300); go(520);
      const home = who(id).x; __ewDebug.ability(side, [id], 'charge'); go(400);
      const first = Math.round((who(id).x - home) * s), after = who(id).charging;
      __ewDebug.ability(side, [id], 'charge'); go(2); const again = who(id).charging;
      go(1450); __ewDebug.ability(foe, [id], 'charge'); go(2); const theirs = who(id).charging; // nobody orders the other side's men about
      __ewDebug.ability(side, [id], 'charge'); go(2); const rested = who(id).charging;
      res[side] = { men, idle, walk: pinned(false), run: pinned(true), first, after, again, theirs, rested };
    }
    const { peerMayIssue } = __ewDebug;
    res.peer = [peerMayIssue({ kind: 'order', team: 'EAST', ids: ['a'], ability: 'charge' }, 'EAST'), peerMayIssue({ kind: 'order', team: 'WEST', ids: ['a'], ability: 'charge' }, 'EAST'), peerMayIssue({ kind: 'order', team: 'EAST', ids: ['a'], ability: 'nuke' }, 'EAST')];
    return res;
  });
  for (const side of ['WEST', 'EAST']) {
    const c = out.charge[side];
    for (const [t, [walk, run]] of Object.entries(c.men)) check(run > walk * 1.4, `${side} ${t}: ${run} px on a charge, ${walk} at a walk`);
    check(c.idle.every(d => d < 25), `${side}: medics and snipers do not charge: ${c.idle}`);
    check(c.walk && c.run && c.walk.n > 5 && c.walk.way < 40 && c.run.way > 90, `${side}: under fire ${JSON.stringify(c.run)} on a charge, ${JSON.stringify(c.walk)} at a walk`);
    check(c.first > 60 && !c.after && !c.again && !c.theirs && c.rested, `${side}: out of the foxhole ${c.first} px, charging after it ${c.after}, again at once ${c.again}, on the enemy's word ${c.theirs}, rested ${c.rested}`);
  }
  check(String(out.charge.peer) === 'true,false,false', `what the other player may order: ${out.charge.peer}`);

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
