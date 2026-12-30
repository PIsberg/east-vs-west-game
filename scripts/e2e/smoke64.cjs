/**
 * The eight War Cards of the "Ground and fire" update (warCards.ts), each next to
 * a side that does not hold it.
 *
 * What each assertion would have to see to fail:
 *   - A tank that starts at home although the Quartermaster is in play, or arrives
 *     at the front without him; a depot that holds no more than before.
 *   - Incendiaries that light no more trees than ordinary shells do, or whose own
 *     men burn like everybody else.
 *   - A Storm Front that brings no storm, or lightning that strikes its own side.
 *   - Grenadiers who throw no more often.
 *   - Mines that lie anywhere but across the middle, on their own side of it, or on one lane only.
 *   - Head Hunters paid the ordinary bounty, or the other side paid more as well.
 *   - Men who dig in no faster, or are hit as hard in their holes.
 *   - A Militia that stays at home when they break through, turns out twice within
 *     ten seconds, or turns out for its own side's breakthrough.
 *   - A card dealt where it can do nothing: the Quartermaster without depots, fire
 *     and storm on the Moon.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
  const fails = [], errors = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1100, height: 700 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '1', 'ewv-depots': '1', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' }) })) localStorage.setItem(k, v); });
  /** A fresh battle for every card, so that none of them is measured with another one in play */
  const open = async () => {
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewDebug.issue, { timeout: 60000 });
    await p.evaluate(() => {
      __ewDebug.flatten();
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.who = id => __ewDebug.roster().find(u => u.id === id);
      window.men = (team, type) => __ewDebug.roster().filter(u => u.team === team && u.type === type);
      window.card = (team, id) => __ewDebug.giveCard(team, id);
      window.hold = () => { __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); };
    });
  };
  const NEW = ['quarter', 'incendiary', 'stormfront', 'grenadiers', 'minefield', 'headhunters', 'trench', 'militia'];

  // ── The deck ──
  await open();
  const deck = out.deck = await p.evaluate(NEW => {
    const C = window.__ewCards; if (!C) return null;
    const seen = {}, wrong = [];
    for (let seed = 1; seed <= 400; seed++) for (const stage of [0, 1]) {
      for (const id of C.dealCards(seed, 'WEST', stage, [])) seen[id] = (seen[id] ?? 0) + 1;
      for (const id of C.dealCards(seed, 'WEST', stage, [], [], ['quarter', 'incendiary'])) if (id === 'quarter' || id === 'incendiary') wrong.push(id);
    }
    const n = NEW.map(id => seen[id] ?? 0);
    return { least: Math.min(...n), most: Math.max(...n), wrong: wrong.length, legends: Object.keys(seen).filter(id => C.WAR_CARDS[id].suit === 'legend').length, moon: C.barredCards('MOON', true).sort().join(), plain: C.barredCards('DESERT', false).join(), all: C.barredCards('DESERT', true).join() };
  }, NEW);
  if (!deck) { console.log('FAIL\n - the engine has none of these cards'); process.exit(1); }
  check(deck.least > 40 && !deck.wrong && !deck.legends, 'the deck: ' + JSON.stringify(deck));
  check(deck.moon === 'incendiary,stormfront' && deck.plain === 'quarter' && deck.all === '', 'barred by the ground: ' + JSON.stringify(deck));

  // ── Quartermaster ──
  out.quarter = await p.evaluate(() => {
    hold(); __ewDebug.setMoney?.('WEST', 5000); __ewDebug.setFlag(0, 'WEST'); go(3000);
    const stock = __ewDebug.depots()[0].stock, buy = () => { const had = new Set(men('WEST', 'TANK').map(u => u.id)); __ewDebug.issue({ kind: 'spawn', team: 'WEST', type: 'TANK', front: true, lane: 'top' }); go(1); return Math.round(men('WEST', 'TANK').find(u => !had.has(u.id))?.x ?? -1); };
    const before = buy(); card('WEST', 'quarter'); go(1400); const more = __ewDebug.depots()[0].stock;
    return { stock, more, before, after: buy() };
  });
  check(out.quarter.before < 60 && out.quarter.after > 200 && out.quarter.more === out.quarter.stock + 2, 'Quartermaster: ' + JSON.stringify(out.quarter));

  // ── Incendiaries ──
  await open();
  out.fire = await p.evaluate(() => {
    const lit = () => { // a dozen trees round a man who gets six grenades and as many shells
      const n0 = __ewDebug.trees().filter(t => t.state === 'burning').length;
      let n = 0; for (let k = 0; k < 5; k++) {
        const x = 300 + k * 50, y = 180 + (k % 2) * 60; __ewDebug.setWeather('clear', 999);
        for (const [dx, dy] of [[20, 0], [-14, 14], [0, -20]]) __ewDebug.plant('tree', x + dx, y + dy);
        const it = [0, 1, 2].map(i => put('EAST', 'MEDIC', x, y - 6 + i * 6)); const g = [0, 1].map(i => put('WEST', 'SOLDIER', x - 46, y - 8 + i * 16));
        go(90); n += __ewDebug.trees().filter(t => Math.hypot(t.x - x, t.y - y) < 30 && t.state !== 'normal').length;
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(5); __ewDebug.flatten(); go(1);
      }
      return n;
    };
    const plain = lit(); card('WEST', 'incendiary'); const with_ = lit();
    // Men of either side beside a burning tree
    __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(5); __ewDebug.flatten(); hold(); __ewDebug.setWeather('clear', 999);
    __ewDebug.plant('tree', 150, 250); __ewDebug.plant('tree', 650, 250);
    const w = put('WEST', 'MEDIC', 151, 252), e = put('EAST', 'MEDIC', 649, 252), h = [who(w).health, who(e).health];
    __ewDebug.ignite(150, 250); __ewDebug.ignite(650, 250); go(40);
    return { plain, with_, west: +(h[0] - who(w).health).toFixed(2), east: +(h[1] - (who(e)?.health ?? 0)).toFixed(2) };
  });
  check(out.fire.with_ > out.fire.plain + 3, 'trees lit by grenades: ' + JSON.stringify(out.fire));
  check(out.fire.east > 0 && out.fire.west < out.fire.east * 0.5, 'men in the fire: ' + JSON.stringify(out.fire));

  // ── Storm Front ──
  await open();
  out.storm = await p.evaluate(() => {
    hold(); __ewDebug.setWeather('clear', 999);
    const line = (team, x) => Array.from({ length: 24 }, (_, i) => put(team, 'TANK', x + (i % 4) * 34 * (team === 'WEST' ? 1 : -1), 130 + Math.floor(i / 4) * 55));
    const w = line('WEST', 40), e = line('EAST', 760); go(5);
    card('WEST', 'stormfront'); go(1500);
    const hurt = ids => ids.filter(i => !who(i) || who(i).health < 239).length;
    return { west: hurt(w), east: hurt(e) };
  });
  await p.evaluate(() => { __ewDebug.setWeather('clear', 999); card('EAST', 'stormfront'); }); // read off the screen, which follows a little later
  out.storm.sky = await p.waitForFunction(() => __ewDebug.weather === 'storm', { timeout: 20000 }).then(() => 'storm').catch(() => 'no storm');
  check(out.storm.sky === 'storm' && out.storm.west === 0 && out.storm.east >= 3, 'Storm Front: ' + JSON.stringify(out.storm));

  // ── Grenadiers ──
  await open();
  out.grenades = await p.evaluate(() => {
    const thrown = () => { // two men against tougher ones in a bunch, who cannot answer
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(5); hold(); const n = __ewDebug.grenades();
      put('WEST', 'SOLDIER', 300, 250); put('WEST', 'SOLDIER', 300, 280);
      for (let k = 0; k < 40; k++) { for (const u of men('EAST', 'MEDIC')) if (u.health < 20) __ewDebug.kill('EAST'); if (!men('EAST', 'MEDIC').length) for (let i = 0; i < 4; i++) put('EAST', 'MEDIC', 344, 255 + i * 7); go(75); }
      return __ewDebug.grenades() - n;
    };
    const plain = thrown(); card('WEST', 'grenadiers'); return { plain, with_: thrown() };
  });
  check(out.grenades.plain > 0 && out.grenades.with_ >= out.grenades.plain * 1.6, 'Grenadiers: ' + JSON.stringify(out.grenades));

  // ── Minefield ──
  await open();
  out.mines = await p.evaluate(() => { card('WEST', 'minefield'); go(1); const m = [...men('WEST', 'MINE_TANK'), ...men('WEST', 'MINE_PERSONAL')]; return { n: m.length, x: [Math.min(...m.map(u => u.x)), Math.max(...m.map(u => u.x))].map(Math.round), top: m.filter(u => u.y < 220).length, mid: m.filter(u => u.y >= 220 && u.y < 330).length, bot: m.filter(u => u.y >= 330).length }; });
  check(out.mines.n >= 9 && out.mines.x[0] > 290 && out.mines.x[1] <= 400 && Math.min(out.mines.top, out.mines.mid, out.mines.bot) >= 2, 'Minefield: ' + JSON.stringify(out.mines));

  // ── Head Hunters ──
  await open();
  out.bounty = await p.evaluate(() => {
    const paid = team => { const foe = team === 'WEST' ? 'EAST' : 'WEST'; put(foe, 'TANK', 400, 300); go(2); const m = go(0).money[team]; __ewDebug.kill(foe); go(1); return Math.round(go(0).money[team] - m); };
    const before = [paid('WEST'), paid('EAST')]; card('WEST', 'headhunters'); return { before, after: [paid('WEST'), paid('EAST')] };
  });
  check(Math.abs(out.bounty.after[0] / out.bounty.before[0] - 1.25) < 0.04 && out.bounty.after[1] === out.bounty.before[1], 'Head Hunters: ' + JSON.stringify(out.bounty));

  // ── Trench Works ──
  await open();
  out.trench = await p.evaluate(() => {
    hold(); card('WEST', 'trench'); __ewDebug.setWeather('clear', 999);
    const w = put('WEST', 'SPECIAL_FORCES', 100, 250); put('EAST', 'SPECIAL_FORCES', 700, 250); go(200); const early = __ewDebug.dugIn('WEST') + ':' + __ewDebug.dugIn('EAST'); go(200);
    const both = __ewDebug.dugIn('WEST') + ':' + __ewDebug.dugIn('EAST');
    // The same round at a man in either kind of hole: the smallest loss in one tick is one hit. A sum over volleys is luck
    const hit = team => { let least = Infinity; for (let k = 0; k < 6; k++) { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(5); const foe = team === 'WEST' ? 'EAST' : 'WEST', dir = team === 'WEST' ? 1 : -1; const m = put(team, 'MEDIC', 400 - dir * 150, 150 + k * 40); go(400); put(foe, 'JEEP', 400 - dir * 60, 150 + k * 40); for (let i = 0, h = who(m).health; i < 90; i++) { go(1); const now = who(m)?.health; if (!now) break; if (h - now > 0.5) least = Math.min(least, h - now); h = now; } } return Math.round(least * 100) / 100; };
    return { early, both, west: hit('WEST'), east: hit('EAST') };
  });
  check(out.trench.early === '1:0' && out.trench.both === '1:1', 'digging in: ' + JSON.stringify(out.trench));
  check(Math.abs(out.trench.west / out.trench.east - 0.38 / 0.55) < 0.06, 'in the hole: ' + JSON.stringify(out.trench));

  // ── Militia ──
  await open();
  out.militia = await p.evaluate(() => {
    const n = () => men('WEST', 'SOLDIER').length, through = team => { put(team, 'JEEP', team === 'EAST' ? 8 : 792, 260); go(60); };
    __ewDebug.stance('WEST', 'hold'); through('EAST'); const without = n(); card('WEST', 'militia'); through('WEST'); const own = n(); through('EAST'); const first = n(); through('EAST'); const soon = n(); go(760); through('EAST');
    return { without, own, first, soon, later: n(), home: men('WEST', 'SOLDIER').every(u => u.x < 120) };
  });
  const T = out.militia;
  check(T.without === 0 && T.own === 0 && T.first === 3 && T.soon === 3 && T.later === 6 && T.home, 'Militia: ' + JSON.stringify(T));

  check(!errors.length, 'page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exitCode = 1; } else console.log('OK');
  await b.close();
})().catch(e => { console.log('CRASH', e.stack ?? e); process.exit(1); });
