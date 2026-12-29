/**
 * The computer's assaults (assault.ts).
 *
 * What each assertion would have to see to fail:
 *   - An assault that comes unannounced: no headline that names the lane, no word
 *     from the commander on the radio, or men who set off before the eight seconds
 *     are over.
 *   - Men who do not gather, or gather where the player's army is thickest.
 *   - Men called to one who file into the house next to the meeting place and stay
 *     there (they did, at first).
 *   - An assault that arrives one by one: at the whistle most of them go forward,
 *     and the riflemen charge once somebody is in reach.
 *   - A crowd shot to pieces before the whistle that attacks all the same, or for
 *     which the player gets no credit.
 *   - Five units that are sent off by themselves, and an Easy commander who mounts one.
 *   - A Hard commander who spends every dollar as it comes in: on a quiet field he
 *     made 13 rifle squads and 2 tanks out of 80 seconds of income.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const battle = async (cpuLevel, fight, arg) => {
    const tab = await b.createBrowserContext(), p = await tab.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 700 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(level => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: level, gameMode: 'points', mapType: 'DESERT', cpuPersona: 'ivan' }) })) localStorage.setItem(k, v); }, cpuLevel);
    await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    await p.evaluate(() => {
      window.requestAnimationFrame = () => 0; // staged fights run in these loops, not in frames
      window.go = n => __ewDebug.fastForward(n);
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.east = () => __ewDebug.assault().EAST;
      window.men = () => { const ids = new Set(east().ids); return __ewDebug.roster().filter(u => ids.has(u.id)); };
      window.mean = f => { const m = men(); return m.reduce((s, u) => s + f(u), 0) / (m.length || 1); };
      // An empty plain, nobody on it, and the computer broke so that it buys nobody
      window.stage = (n, guard, tanks) => {
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(400); __ewDebug.flatten(); __ewDebug.setWeather('clear', 600); __ewDebug.stance('WEST', 'hold');
        __ewDebug.kill('EAST'); go(2);
        for (const [type, x, y] of guard) put('WEST', type, x, y);
        for (let i = 0; i < n; i++) put('EAST', tanks || i % 3 === 2 ? 'TANK' : 'SOLDIER', 640 + (i % 4) * 20, 180 + i * 22);
      };
    });
    const r = await p.evaluate(fight, arg).catch(e => ({ error: String(e).slice(0, 300) }));
    await tab.close();
    if (r?.error) fails.push(r.error);
    return r;
  };

  // West stands at the top and in the middle, so it comes at the bottom
  out.normal = await battle('normal', async () => {
    go(1100); // the commander has said hello and may speak again
    stage(10, [['TANK', 150, 165], ['TANK', 150, 275], ['TANK', 180, 275]]);
    __ewDebug.callAssault('EAST'); go(3);
    const a = { ...east() }, before = mean(u => Math.hypot(u.x - a.x, u.y - a.y));
    for (let i = 0; i < 3; i++) { await new Promise(r => setTimeout(r, 150)); go(1); }
    const radio = document.querySelector('[data-testid=commander-radio]')?.dataset.moment;
    go(565);
    const title = __ewDebug.callout; // refreshed with the HUD, ten times a second
    const crowd = mean(u => Math.hypot(u.x - a.x, u.y - a.y)), waiting = east().phase, x0 = mean(u => u.x);
    go(60);
    const phase = east().phase;
    put('WEST', 'BUNKER', x0 - 170, a.y);
    const ran = new Set(), near = new Set();
    for (let t = 0; t < 300; t += 10) {
      const foe = __ewDebug.roster().find(u => u.type === 'BUNKER'); // half built, it does not last
      if (foe) for (const u of men()) if (u.type === 'SOLDIER' && Math.hypot(u.x - foe.x, u.y - foe.y) < 150) near.add(u.id);
      go(20); t += 10;
      for (const u of men()) if (u.charging) ran.add(u.id);
      for (const id of [...near]) if (!men().some(u => u.id === id)) near.delete(id); // shot before he could
    }
    return { phase0: a.phase, lane: a.lane, men: a.men, title: title && [title.title, title.sub], radio, before, crowd, waiting, phase, forward: x0 - mean(u => u.x), near: near.size, ran: [...near].filter(id => ran.has(id)).length };
  });
  const n = out.normal;
  check(n.phase0 === 'gather' && n.men >= 8, `no assault: ${n.phase0}, ${n.men} men`);
  check(n.lane === 2, `it gathers in lane ${n.lane}, where West is strong`);
  check(n.title?.[0] === 'Assault' && /at the bottom/.test(n.title[1]), `announced as ${n.title}`);
  check(n.radio === 'assault', `on the radio: ${n.radio}`);
  check(n.crowd < 70 && n.crowd < n.before * 0.7, `they stand ${Math.round(n.crowd)} px from the place, ${Math.round(n.before)} at the start`);
  check(n.waiting === 'gather' && n.phase === 'push', `after 7.6 s ${n.waiting}, after 8.4 s ${n.phase}`);
  check(n.forward > 80, `they went ${Math.round(n.forward)} px in four seconds`);
  check(n.near >= 2 && n.ran === n.near, `${n.ran} of the ${n.near} riflemen near the enemy charged`);

  // A house beside the way swallows nobody (the first one is on real ground, with its houses)
  out.house = await battle('normal', () => {
    __ewDebug.stance('WEST', 'hold');
    const h = [...__ewDebug.buildings].sort((a, b) => b.x - a.x)[0];
    for (let i = 0; i < 12; i++) put('EAST', i % 3 === 2 ? 'TANK' : 'SOLDIER', Math.min(780, h.x + 70 + (i % 4) * 14), h.y - 40 + i * 7);
    __ewDebug.callAssault('EAST'); go(2);
    const { phase, men } = east(), ids = new Set(east().ids);
    let inside = 0;
    for (let t = 0; t < 1000; t += 20) { go(20); inside = Math.max(inside, east().left - __ewDebug.roster().filter(u => ids.has(u.id)).length); }
    return { phase, men, inside };
  });
  check(out.house.phase === 'gather' && out.house.inside === 0, `${out.house.inside} of ${out.house.men} men went into a house on the way`);

  // Shelled while they stand about
  out.broken = await battle('normal', async () => {
    stage(10, [['TANK', 150, 165]]);
    __ewDebug.callAssault('EAST'); go(200);
    const was = east().phase;
    __ewDebug.kill('EAST'); go(3);
    const now = east().phase; await new Promise(r => setTimeout(r, 200)); go(1);
    return { was, now, log: JSON.stringify(__ewDebug.lastEvents) };
  });
  check(out.broken.was === 'gather' && out.broken.now === 'wait' && /West beats off the assault/.test(out.broken.log), `shot to pieces: ${JSON.stringify(out.broken)}`);

  out.few = await battle('normal', () => { stage(5, [], true); __ewDebug.callAssault('EAST'); go(20); return east().phase; });
  check(out.few === 'wait', `five tanks are sent off: ${out.few}`);
  out.easy = await battle('easy', () => { stage(10, []); __ewDebug.callAssault('EAST'); go(20); return east().phase; });
  check(out.easy === 'wait', `Easy mounts one: ${out.easy}`);

  // With nobody at the door he saves for what he wants. His own men are taken off, so
  // that no breakthrough pays him anything and nothing but his income counts
  out.purse = await battle('hard', () => {
    go(1100); __ewDebug.kill('WEST'); __ewDebug.flatten(); __ewDebug.setWeather('clear', 600);
    const had = { ...__ewDebug.typeStats.EAST.spawned };
    for (let t = 0; t < 6000; t += 100) { __ewDebug.kill('EAST'); go(100); }
    const now = __ewDebug.typeStats.EAST.spawned, got = t => (now[t] || 0) - (had[t] || 0);
    return { squads: got('SOLDIER') / 3, dear: ['TANK', 'APC', 'SNIPER', 'HELICOPTER', 'SPECIAL_FORCES', 'FIGHTER', 'TESLA'].reduce((n, t) => n + got(t), 0) };
  });
  check(out.purse.squads <= 6 && out.purse.dear >= 12, `80 quiet seconds of Hard's income became ${out.purse.squads} rifle squads and ${out.purse.dear} units of $90 or more`);

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
