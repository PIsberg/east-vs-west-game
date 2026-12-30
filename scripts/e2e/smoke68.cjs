/**
 * Capture the Flag (ctf.ts).
 *
 * What each assertion would have to see to fail:
 *   - The mode picked in the menu without the two flags, or with the income flags,
 *     depots and point rules of the other modes still about.
 *   - Something in the way of a stand, on any map.
 *   - A man who walks past the flag, keeps marching with it instead of turning
 *     round, or cannot get home: over a bridge, over the ice, across the chasm.
 *   - A vehicle that picks it up, a lift, a house or a bunker that swallows the carrier.
 *   - A flag that goes down with its carrier, stays in a river, cannot be brought
 *     back by its own side, or lies there for good.
 *   - A capture that does not count, or that the other side takes lying down, three that do not end it, a clock that never
 *     does, a tie that is decided by nothing.
 *   - A whole battle between two computers in which nobody ever gets one home.
 * Each scene is played for both sides.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };

  // A battle deployed from the menu, with the engine's loop taken over
  const open = async (map, seed, query = '') => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(map => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: map }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=' + seed + query, { waitUntil: 'load', timeout: 60000 });
    if (!query) {
      await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
      await p.evaluate(() => {
        const click = t => [...document.querySelectorAll('button')].find(x => t(x.textContent.trim())).click();
        click(t => t === 'Capture'); click(t => t.includes('DEPLOY FORCES'));
      });
    }
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    await p.evaluate(() => {
      window.requestAnimationFrame = () => 0;
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.until = (n, f) => { for (let i = 0; i < n; i += 5) { go(5); if (f()) return i + 5; } return null; };
      window.flag = team => __ewDebug.banners().flags.find(f => f.team === team);
      window.tally = team => __ewDebug.banners().score[team];
      // The side `me` with nobody on the field, everything at home
      window.side = me => {
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(200); // the barrage that follows a capture is over
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(5); __ewDebug.setBanners(); __ewDebug.setWeather('clear', 600); __ewDebug.wind(0, 0);
        const foe = me === 'WEST' ? 'EAST' : 'WEST'; __ewDebug.stance(me, 'advance'); __ewDebug.stance(foe, 'hold');
        return { foe, s: me === 'WEST' ? 1 : -1, home: flag(me), theirs: flag(foe) };
      };
    });
    return p;
  };

  { // Nothing of the other modes, and room round the stands
    out.stands = {};
    for (const map of ['COUNTRYSIDE', 'URBAN', 'DESERT', 'ARCHIPELAGO', 'WINTER', 'VOLCANO', 'MOON']) {
      const p = await open(map, 11);
      const r = await p.evaluate(() => {
        go(400);
        const solid = __ewDebug.solids(), f = __ewDebug.banners().flags;
        return { flags: f.length, x: f.map(q => q.x), other: (__ewDebug.flagClock?.flags.length ?? 0) + __ewDebug.depots().length + (__ewDebug.captureOwner ? 1 : 0),
          tight: solid.filter(o => f.some(q => Math.hypot(o.x - q.x, o.y - q.y) < 24)).map(o => o.type) };
      });
      out.stands[map] = r.tight.length;
      check(r.flags === 2 && r.x[0] < 100 && r.x[1] === 800 - r.x[0], map + ': flags ' + JSON.stringify(r));
      check(r.other === 0, map + ': flags or depots of another mode are about');
      check(!r.tight.length, map + ': in the way of a stand: ' + r.tight);
      if (map === 'COUNTRYSIDE') {
        const hud = await p.evaluate(() => ({ west: document.querySelector('[data-testid=score-WEST]')?.textContent, chip: document.querySelector('[data-testid=banner-chip-WEST]')?.textContent, notch: document.querySelectorAll('[data-testid=counter-notch]').length }));
        check(hud.west === '0' && /home/i.test(hud.chip ?? '') && !hud.notch, 'the scoreboard: ' + JSON.stringify(hud));
      }
      await p.close();
    }
  }

  { // The rules, on a bare plain
    const p = await open('DESERT', 7);
    await p.evaluate(() => { go(5); __ewDebug.flatten(); });
    for (const me of ['WEST', 'EAST']) {
      const r = out[me] = await p.evaluate(me => {
        const res = {};
        { // There and back
          const f = side(me), n = tally(me), man = put(me, 'SOLDIER', f.theirs.x - f.s * 130, f.theirs.y + 90);
          res.took = until(1200, () => flag(f.foe).state === 'taken');
          const from = who(man)?.x; go(100);
          res.turned = Math.round((from - who(man)?.x) * f.s); res.with = Math.round(Math.hypot(flag(f.foe).x - who(man)?.x, flag(f.foe).y - who(man)?.y));
          res.home = until(3000, () => tally(me) > n); res.back = flag(f.foe).state;
          go(5); res.reserves = __ewDebug.roster().filter(u => u.team === f.foe && u.type === 'TANK').length;
        }
        { // Orders to hold keep nobody with a flag in his hands, but they do keep the rest
          const f = side(me); __ewDebug.stance(me, 'hold');
          const still = put(me, 'SOLDIER', f.theirs.x - f.s * 60, f.theirs.y); go(200); res.held = flag(f.foe).state;
          put(me, 'SOLDIER', f.theirs.x, f.theirs.y); go(5); res.heldTook = flag(f.foe).state;
          const x = flag(f.foe).x; go(150); res.heldRan = Math.round((x - flag(f.foe).x) * f.s);
        }
        { // A tank rolls past it, and a lorry leaves its carrier alone
          const f = side(me); put(me, 'TANK', f.theirs.x, f.theirs.y); go(5); res.tank = flag(f.foe).state;
          const g = side(me); const man = put(me, 'SOLDIER', g.theirs.x, g.theirs.y); go(5);
          for (const k of [40, 80, 120]) put(me, 'TRANSPORT', g.theirs.x - g.s * k, g.theirs.y);
          go(260); res.lift = !!who(man) && flag(g.foe).state === 'taken';
        }
        { // Shot on the way: it lies there; his own side brings it back, by touching it
          const f = side(me), man = put(me, 'SOLDIER', f.theirs.x, f.theirs.y); go(300);
          const at = who(man); __ewDebug.kill(me); go(3);
          const lies = flag(f.foe); res.fell = lies.state; res.fellAt = Math.round(Math.hypot(lies.x - at.x, lies.y - at.y));
          __ewDebug.stance(f.foe, 'advance');
          put(f.foe, 'SOLDIER', lies.x + f.s * 100, lies.y + 40);
          res.fetched = until(600, () => flag(f.foe).state === 'home');
        }
        { // ...the next man picks it up where it is, and nobody at all is no way to lose it for good
          const f = side(me); put(me, 'SOLDIER', f.theirs.x, f.theirs.y); go(300); __ewDebug.kill(me); go(3);
          const lies = flag(f.foe); put(me, 'SOLDIER', lies.x - f.s * 90, lies.y + 30);
          res.again = until(600, () => flag(f.foe).state === 'taken');
          __ewDebug.kill(me); go(3); res.alone = until(1500, () => flag(f.foe).state === 'home');
        }
        { // Five go for it, not the whole army
          const f = side(me); for (let i = 0; i < 12; i++) put(me, 'SOLDIER', f.theirs.x - f.s * (150 + 5 * (i % 3)), 190 + i * 16);
          go(10); res.crew = __ewDebug.banners().errands;
        }
        return res;
      }, me);
      const say = what => me + ': ' + what + ' ' + JSON.stringify(r);
      check(r.took !== null, say('walked past the flag'));
      check(r.turned > 30 && r.with < 4, say('did not turn for home with it'));
      check(r.home !== null && r.back === 'home', say('a flag brought home did not count, or did not go back'));
      check(r.reserves >= 3, say('whoever loses a flag does not strike back'));
      check(r.held === 'home' && r.heldTook === 'taken' && r.heldRan > 40, say('orders to hold'));
      check(r.tank === 'home', say('a tank took it'));
      check(r.lift, say('a lift took the carrier in'));
      check(r.fell === 'down' && r.fellAt < 12, say('it does not lie where he fell'));
      check(r.fetched !== null, say('its own side did not bring it back'));
      check(r.again !== null && r.alone !== null && r.alone >= 1150, say('picked up again, or home by itself'));
      check(r.crew === 5, say('how many go for it'));
    }
    await p.close();
  }

  { // Home across what lies between: bridges, the ice, lava, the chasm. From the middle row and the outer ones
    out.cross = {};
    for (const [map, seed] of [['URBAN', 5], ['ARCHIPELAGO', 5], ['WINTER', 5], ['VOLCANO', 5], ['MOON', 5]]) {
      const p = await open(map, seed);
      const r = out.cross[map] = await p.evaluate(() => {
        const res = {};
        for (const me of ['WEST', 'EAST']) for (const y of [150, 275, 400]) {
          const f = side(me), n = tally(me), man = put(me, 'SOLDIER', f.theirs.x, f.theirs.y); go(5);
          __ewDebug.shove(man, 400 + f.s * 110, y);
          res[me[0] + y] = until(4000, () => tally(me) > n);
          __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(200); __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); // or they man the houses the next one has to pass
          if (tally(me) >= 2) __ewDebug.setScore(me, 0);
        }
        // Dropped in the water it washes up where men can get at it
        const f = side('WEST'), man = put('WEST', 'SOLDIER', f.theirs.x, f.theirs.y); go(5);
        const seg = __ewDebug.riverSegs.reduce((a, b) => Math.abs(b.y - 230) < Math.abs(a.y - 230) ? b : a);
        __ewDebug.shove(man, seg.x + 6, seg.y); go(1); __ewDebug.kill('WEST'); go(3);
        res.bank = Math.round(Math.abs(flag('EAST').x - seg.x) - seg.w / 2);
        return res;
      });
      for (const [k, v] of Object.entries(r)) if (k !== 'bank') check(v !== null, map + ': a carrier from ' + k + ' never got home');
      check(r.bank >= 10 && r.bank < 40, map + ': dropped in the river it lies ' + r.bank + ' px from the bank');
      await p.close();
    }
  }

  { // How it ends
    const p = await open('DESERT', 7);
    out.end = await p.evaluate(async () => {
      go(5); __ewDebug.flatten();
      const bring = me => { const f = side(me), n = tally(me); put(me, 'SOLDIER', f.home.x + f.s * 60, f.home.y); go(2); __ewDebug.giveBanner(me); until(400, () => tally(me) > n); };
      bring('WEST'); bring('EAST'); const two = __ewDebug.banners().decided;
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.setClock(21590); go(20);
      const tie = { decided: __ewDebug.banners().decided, over: __ewDebug.banners().overtime };
      bring('EAST'); go(2);
      return { two, tie, next: __ewDebug.banners().decided, score: [tally('WEST'), tally('EAST')] };
    });
    check(!out.end.two && !out.end.tie.decided && out.end.tie.over, 'a tie when the time is up has to go on: ' + JSON.stringify(out.end));
    check(out.end.next && out.end.score[1] === 2, 'the next one has to end it: ' + JSON.stringify(out.end));
    await p.close();
    const q = await open('DESERT', 7);
    await q.evaluate(() => {
      go(5); __ewDebug.flatten(); __ewDebug.setScore('WEST', 2);
      const f = side('WEST'); put('WEST', 'SOLDIER', f.home.x + 60, f.home.y); go(2); __ewDebug.giveBanner('WEST'); until(400, () => __ewDebug.banners().decided);
    });
    out.third = await q.evaluate(() => __ewDebug.banners().decided);
    check(out.third, 'the third one does not win');
    await q.close();
  }

  { // Two computers on Normal: they go for them, and get some home
    out.cpu = {};
    for (const [map, seed] of [['COUNTRYSIDE', 3], ['WINTER', 4], ['URBAN', 5]]) {
      const p = await open(map, seed, '&spectate&mode=ctf&map=' + map);
      // A few minutes of battle per call: a whole one in one call ran into the browser's time limit in a full suite
      for (let n = 0; n < 15 && !await p.evaluate(() => { for (let i = 0; i < 4 && !__ewDebug.banners().decided; i++) go(500); return __ewDebug.banners().decided; }); n++);
      const r = out.cpu[map] = await p.evaluate(() => { const s = __ewDebug.banners(); return { tick: __ewDebug.banners().tick, over: __ewDebug.banners().decided, ...s.score, ...s.stats }; });
      check(r.taken >= 1, map + ': the computer never takes a flag: ' + JSON.stringify(r));
      check(r.over, map + ': no end after 30000 ticks: ' + JSON.stringify(r));
      await p.close();
    }
    // One quiet battle is luck, three are not
    const sum = k => Object.values(out.cpu).reduce((n, r) => n + k(r), 0);
    check(sum(r => r.taken) >= 6, 'the computers hardly ever take a flag: ' + JSON.stringify(out.cpu));
    check(sum(r => r.WEST + r.EAST) >= 4, 'they hardly ever get one home: ' + JSON.stringify(out.cpu));
  }

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
