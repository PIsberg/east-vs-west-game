/**
 * How men on foot move with an enemy near them (fieldcraft.ts).
 *
 * Staged on a bare plain, from both sides of the field. The enemy is a lorry:
 * somebody to hide from who does not shoot.
 *
 * What each assertion would have to see to fail:
 *   - A man who takes cover on the wrong side of it, who runs to the far tree
 *     because it was planted first, or who stays where he is when the enemy has
 *     walked round to him. All three were so until December 2026.
 *   - A man who hides although nobody is there, or behind a trunk that burns.
 *   - A man who is lost when he comes to a house: not at a corner of it on the far
 *     side from the enemy, inside the wall, or on a wide way round it.
 *   - Men who leave the tank in front of them to itself, stand beside it or on the
 *     enemy's side, more than there is room for, and a tank that keeps nothing off them.
 *   - A heap that stays a heap, spreads in depth instead of in width, or flies apart
 *     faster than men can walk.
 *   - Men told to hold who go a long way for a rock.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  // A battle of its own for each side: later on the gold train comes through the scenes
  const open = async () => {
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
      window.requestAnimationFrame = () => 0; // the scenes run in these loops, not in frames
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.bare = () => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(400); __ewDebug.flatten(); __ewDebug.setWeather('clear', 600); __ewDebug.wind(0, 0); __ewDebug.setScore('WEST', 0); __ewDebug.setScore('EAST', 0); };
      // A scene as the side `me` sees it: dx is how far up the field from the middle
      window.side = me => {
        const s = me === 'WEST' ? 1 : -1, foe = me === 'WEST' ? 'EAST' : 'WEST';
        bare(); __ewDebug.stance(me, 'advance'); __ewDebug.stance(foe, 'hold');
        return { s, foe, mine: (type, dx, y) => put(me, type, 400 + s * dx, y), his: (type, dx, y) => put(foe, type, 400 + s * dx, y), plant: (type, dx, y) => { __ewDebug.plant(type, 400 + s * dx, y); return { x: 400 + s * dx, y }; } };
      };
      // How squarely `o` stands between the man and the enemy: 1 is on one line, behind it
      window.shade = (man, o, foe) => { const ax = o.x - foe.x, ay = o.y - foe.y, bx = man.x - o.x, by = man.y - o.y; return (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1); };
      window.until = (n, f) => { for (let i = 0; i < n; i += 5) { go(5); if (f()) return i + 5; } return null; };
    });
    return p;
  };

  for (const me of ['WEST', 'EAST']) {
    const p = await open();
    const r = out[me] = await p.evaluate(me => {
      const res = {};
      { // Behind a tree, the near one, and round it as the enemy moves
        const f = side(me), far = f.plant('tree', 10, 385), tree = f.plant('tree', -20, 300), man = f.mine('SOLDIER', -75, 290);
        let lorry = f.his('TRANSPORT', 70, 320); // within reach of his rifle, so he stays a while
        const took = until(300, () => who(man).cover), at = { ...who(man) }, first = shade(at, tree, who(lorry)), wide = Math.hypot(at.x - tree.x, at.y - tree.y);
        __ewDebug.kill(f.foe); lorry = f.his('TRANSPORT', 0, 210); go(90);
        const then = { ...who(man) };
        res.tree = { took, first, wide, near: Math.hypot(at.x - far.x, at.y - far.y) > 60, moved: Math.hypot(then.x - at.x, then.y - at.y), still: then.cover, then: shade(then, tree, who(lorry)) };
        __ewDebug.kill(f.foe); go(200); // nobody left to hide from
        res.tree.after = who(man).cover;
      }
      { // Nobody there: past the tree. And nobody hides behind a fire
        let f = side(me); f.plant('tree', -30, 300);
        const man = f.mine('SOLDIER', -100, 300); let hid = 0, from = who(man).x;
        for (let i = 0; i < 50; i++) { go(5); hid += who(man).cover; }
        res.alone = { hid, went: (who(man).x - from) * f.s };
        f = side(me); const tree = f.plant('tree', -20, 300), other = f.mine('SOLDIER', -75, 300); f.his('TRANSPORT', 170, 300);
        until(300, () => who(other).cover);
        __ewDebug.ignite(tree.x, tree.y); go(8);
        res.alone.burning = who(other).cover;
      }
      { // A house: its corner, and the way round it when there is nobody
        let f = side(me); const house = f.plant('building', -20, 300), man = f.mine('SOLDIER', -100, 310), lorry = f.his('TRANSPORT', 150, 300);
        const took = until(400, () => who(man).cover), at = who(man);
        const w = 24 * 1.3, d = 24; // half of its size
        res.house = { took, wall: Math.max(Math.abs(at.x - house.x) - w, Math.abs(at.y - house.y) - d), behind: (house.x - at.x) * f.s > w, corner: d - Math.abs(at.y - house.y) };
        res.round = { wide: 0, inside: 0, past: 0, detour: 0 };
        for (const off of [-9, 0, 4, 12]) { // he sways as he walks, and one phase of it used to stop him at the corner
          f = side(me); f.plant('building', -20, 300); const walker = f.mine('SOLDIER', -140, 300 + off);
          let way = 0, last = who(walker);
          for (let i = 0; i < 80; i++) { go(5); const m = who(walker); way += Math.hypot(m.x - last.x, m.y - last.y); last = m; if (Math.abs(m.x - house.x) < w) res.round.wide = Math.max(res.round.wide, Math.abs(m.y - 300)); res.round.inside += Math.abs(m.x - house.x) < w && Math.abs(m.y - 300) < d; }
          res.round.past += (last.x - house.x) * f.s > w; res.round.detour = Math.max(res.round.detour, way / Math.abs(last.x - (400 - f.s * 140)));
        }
      }
      { // Behind the tank
        const f = side(me), tank = f.mine('TANK', -110, 280), men = [-40, -20, 0, 20, 40, 10].map((dy, i) => f.mine('SOLDIER', -150 - i * 3, 280 + dy)), lorry = f.his('TRANSPORT', 170, 280);
        go(130);
        const t = who(tank), l = who(lorry), with_ = men.map(who).filter(m => m.behind === tank);
        res.tank = { behind: with_.length, worst: Math.min(...with_.map(m => shade(m, t, l))), far: Math.max(...with_.map(m => Math.hypot(m.x - t.x, m.y - t.y))) };
        const x0 = t.x; go(60); const t2 = who(tank);
        res.tank.rolled = (t2.x - x0) * f.s; res.tank.kept = men.map(who).filter(m => m.behind === tank && Math.hypot(m.x - t2.x, m.y - t2.y) < 75).length;
        __ewDebug.kill(me, 'TANK'); go(8);
        res.tank.orphans = men.map(who).filter(m => m?.behind).length;
      }
      { // What the tank is worth to them: four riflemen in front, who shoot at whoever comes
        const lost = tank => { const f = side(me), men = [0, 1, 2, 3].map(i => 0), ids = []; if (tank) f.mine('TANK', -60, 380); for (const i of [0, 1, 2, 3]) ids.push(f.mine('SOLDIER', -98 - (i >> 1) * 17, 372 + (i % 2) * 16)); for (const i of [0, 1, 2]) f.his('SOLDIER', 80, 360 + i * 20); let hp = 0; go(100); for (const id of ids) hp += who(id)?.health ?? 0; return 80 - hp; };
        const eight = tank => Array.from({ length: 8 }, () => lost(tank)).reduce((a, b) => a + b); // two rounds can both miss
        res.shield = { without: eight(false), with: eight(true) };
      }
      { // Heaps of six open out: the mean of four, because they sway as they go
        const n = 4; res.heap = { near: 0, width: 0, depth: 0, fastest: 0 };
        for (let h = 0; h < n; h++) {
          const f = side(me), men = [0, 1, 2, 3, 4, 5].map(i => f.mine('SOLDIER', -120 + (i % 3) * 6, 250 + h * 25 + (i >> 1) * 6)); f.his('TRANSPORT', 170, 300);
          let last = men.map(who);
          for (let t = 0; t < 160; t++) { go(1); const now = men.map(who); now.forEach((m, i) => { res.heap.fastest = Math.max(res.heap.fastest, Math.hypot(m.x - last[i].x, m.y - last[i].y)); }); last = now; }
          const xs = last.map(m => m.x), ys = last.map(m => m.y); let near = Infinity;
          last.forEach((m, i) => last.slice(i + 1).forEach(o => { near = Math.min(near, Math.hypot(m.x - o.x, m.y - o.y)); }));
          res.heap.near += near / n; res.heap.width += (Math.max(...ys) - Math.min(...ys)) / n; res.heap.depth += (Math.max(...xs) - Math.min(...xs)) / n;
        }
      }
      { // Told to hold: a rock close by, not one at the other end of the lane
        const f = side(me); __ewDebug.stance(me, 'hold'); f.plant('rock', -100, 150); f.plant('rock', -60, 330);
        const a = f.mine('SOLDIER', -100, 240), b = f.mine('SOLDIER', -95, 335); f.his('TRANSPORT', 120, 300); const [a0, b0] = [who(a), who(b)];
        go(1300);
        res.hold = { far: Math.hypot(who(a).x - a0.x, who(a).y - a0.y), near: Math.hypot(who(b).x - b0.x, who(b).y - b0.y), covered: who(b).cover };
      }
      return res;
    }, me).catch(e => ({ error: String(e).slice(0, 300) }));
    if (r.error) { fails.push(me + ': ' + r.error); continue; }
    const say = (k, what) => `${me}: ${what}: ${JSON.stringify(r[k])}`;
    check(r.tree.took && r.tree.first > 0.9 && r.tree.wide < 20 && r.tree.near, say('tree', 'a man goes behind the nearest tree, seen from the enemy'));
    check(r.tree.still && r.tree.then > 0.85 && r.tree.moved > 6, say('tree', 'and round it when the enemy is somewhere else'));
    check(!r.tree.after, say('tree', 'and on once there is nobody left'));
    check(r.alone.hid === 0 && r.alone.went > 100, say('alone', 'nobody to hide from'));
    check(!r.alone.burning, say('alone', 'a burning tree is no cover'));
    check(r.house.took && r.house.behind && r.house.wall > 4 && r.house.wall < 13 && r.house.corner > -2 && r.house.corner < 14, say('house', 'at the corner of a house, on the far side from the enemy'));
    check(r.round.past === 4 && !r.round.inside && r.round.wide < 42 && r.round.detour < 1.12, say('round', 'close round a house'));
    check(r.tank.behind === 4 && r.tank.worst > 0.85 && r.tank.far < 75, say('tank', 'four men behind the tank'));
    check(r.tank.rolled > 20 && r.tank.kept === 4 && r.tank.orphans === 0, say('tank', 'they keep up with it, and do not follow a wreck'));
    check(r.shield.without > 70 && r.shield.with < r.shield.without * 0.5, say('shield', 'health lost without the tank and with it'));
    check(r.heap.near > 22 && r.heap.width > r.heap.depth * 1.25 && r.heap.width > 90 && r.heap.fastest < 1.3, say('heap', 'six men in a heap open out into a line'));
    check(r.hold.far < 25 && r.hold.near < 60 && r.hold.covered, say('hold', 'told to hold'));
  }

  await b.close();
  const round = (k, v) => typeof v === 'number' ? +v.toFixed(2) : v;
  console.log(JSON.stringify(out, round));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
