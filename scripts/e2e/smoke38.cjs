/**
 * The gold train.
 *
 * What each assertion would have to see to fail:
 *   - A house, bridge, tree or rock stands on the line on any map: the track is
 *     laid after (or without regard to) the terrain.
 *   - No train at 0:56, or one in a challenge or a Flags match.
 *   - A rifleman by the track gets nothing, or the gold he takes is not the gold
 *     the train loses; one far from it gets something.
 *   - A tank driving across the line, or one parked on it, is run over: the
 *     level crossing rule is gone.
 *   - A mine on the track does not stop the train, or the gold left on board is
 *     not lying on the ground afterwards for the next man to fetch.
 *   - A bunker is accepted on the line, or a gunboat on the city wall.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const DEPLOY = () => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click();

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const open = async (map, seed, start = DEPLOY, gameMode = 'points') => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 900, height: 640 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((mapType, gameMode) => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode, mapType })); }, map, gameMode);
    await p.goto(BASE + '?seed=' + seed, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(start);
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    return p;
  };

  // The line is clear on every map
  for (const map of ['COUNTRYSIDE', 'URBAN', 'DESERT', 'ARCHIPELAGO', 'WINTER', 'VOLCANO', 'MOON']) for (const seed of [1, 2, 3]) {
    const p = await open(map, seed);
    const blocked = await p.evaluate(() => __ewDebug.railX(275) === null ? ['no line'] : __ewDebug.onTrack());
    check(!blocked.length, `${map} seed ${seed}: ${blocked.join(' ')} on the track`);
    if (map === 'URBAN' && seed === 1) {
      const boat = await p.evaluate(() => { const w = __ewDebug.riverSegs.find(r => r.y > 200); return __ewDebug.spawn('WEST', 'GUNBOAT', w.x, w.y); });
      check(boat === false, 'a gunboat was launched on the city wall');
    }
    await p.close();
  }

  const p = await open('ARCHIPELAGO', 101);
  const r = await p.evaluate(async () => {
    // The hook is replaced on every UI tick; on a slow machine that can take a while
    const fresh = async () => { for (let i = 0; i < 2; i++) { const was = window.__ewDebug, t0 = performance.now(); while (window.__ewDebug === was && performance.now() - t0 < 15000) await new Promise(r => setTimeout(r, 50)); } };
    const ff = n => __ewDebug.fastForward(n), out = {};
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    ff(4100 - ff(0).tick);
    out.before = __ewDebug.train().runs;
    ff(200); await fresh();
    out.after = __ewDebug.train().runs; out.title = __ewDebug.callout?.title;
    // Let the first one go by, with nobody there
    ff(2200);
    out.untouched = { ...__ewDebug.train().robbed };

    // Robbing: one West man by the track, one far away for East; income is the
    // same for both, so the difference is the robbery
    const x = y => __ewDebug.railX(y);
    __ewDebug.spawn('WEST', 'SOLDIER', x(400) - 28, 400); // clear of the houses, which he would enter
    __ewDebug.spawn('WEST', 'TANK', x(360), 360);
    __ewDebug.callTrain(); ff(2);
    const m0 = ff(0).money;
    ff(1500);
    const m1 = ff(0).money, t1 = __ewDebug.train();
    await fresh();
    out.rob = { west: t1.robbed.WEST, east: t1.robbed.EAST, purse: Math.round((m1.WEST - m0.WEST) - (m1.EAST - m0.EAST)) };
    out.tankParked = __ewDebug.unitList.some(u => u.type === 'TANK');
    // A column driving across while the train comes through
    ff(400);
    __ewDebug.kill('WEST'); ff(2);
    __ewDebug.stance('WEST', 'advance');
    __ewDebug.callTrain(); ff(400);
    for (const y of [200, 260, 330, 390]) __ewDebug.spawn('WEST', 'TANK', x(y) - 60, y);
    ff(20); await fresh();
    out.column = [__ewDebug.unitList.filter(u => u.type === 'TANK').length];
    ff(420); await fresh();
    out.column.push(__ewDebug.unitList.filter(u => u.type === 'TANK').length, __ewDebug.train().crushed);

    // Sabotage: a mine on the line, gold on the ground, and a man to fetch it
    ff(900);
    __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); ff(3);
    __ewDebug.stance('WEST', 'hold');
    out.bunker = __ewDebug.spawn('WEST', 'BUNKER', x(300), 300);
    __ewDebug.spawn('WEST', 'MINE_TANK', x(290), 290);
    __ewDebug.callTrain();
    const d0 = __ewDebug.train().derailed;
    let gold = 0;
    for (let i = 0; i < 160 && __ewDebug.train().derailed === d0; i++) { gold = __ewDebug.train().now?.gold ?? gold; ff(10); }
    out.derailed = __ewDebug.train().derailed - d0; out.aboard = gold;
    ff(5); await fresh();
    out.wreck = __ewDebug.wrecks.map(w => w.of); out.headline = __ewDebug.callout?.title;
    const heaps = __ewDebug.crateList().filter(c => c.type === 'gold');
    out.heaps = heaps.reduce((s, c) => s + c.value, 0);
    const p0 = __ewDebug.train().robbed.WEST;
    for (const c of heaps) __ewDebug.spawn('WEST', 'SOLDIER', c.x + 10, c.y);
    ff(5);
    out.fetched = __ewDebug.train().robbed.WEST - p0;
    return out;
  });
  check(r.before === 0 && r.after === 1 && /gold train/i.test(r.title ?? ''), `the first train: ${r.before} runs, then ${r.after}, headline "${r.title}"`);
  check(r.untouched.WEST === 0 && r.untouched.EAST === 0, `robbed with nobody there: ${JSON.stringify(r.untouched)}`);
  check(r.rob.west >= 40 && r.rob.east === 0 && r.rob.west === r.rob.purse, `robbery: ${JSON.stringify(r.rob)}`);
  check(r.tankParked, 'a tank parked on the line was run over');
  check(r.column[0] === 4 && r.column[1] === 4 && r.column[2] === 0, `tanks at the crossing, before and after: ${r.column}`);
  check(r.bunker === false, 'a bunker was accepted on the line');
  check(r.derailed === 1 && /derailed/i.test(r.headline ?? ''), `a mine on the track: ${r.derailed} derailed, headline "${r.headline}"`);
  check(r.wreck.includes('locomotive'), `wrecks: ${r.wreck}`);
  check(r.aboard === 360 && r.heaps >= r.aboard - 25 && r.heaps <= r.aboard && r.fetched === r.heaps, `gold: ${r.aboard} aboard, ${r.heaps} on the ground, ${r.fetched} fetched`);
  await p.close();

  const never = async (what, page) => {
    const runs = await page.evaluate(() => { __ewDebug.fastForward(6500); return __ewDebug.train().runs; });
    check(runs === 0, `${what}: ${runs} trains`);
    await page.close();
  };
  await never('a challenge', await open('ARCHIPELAGO', 101, () => [...document.querySelectorAll('button')].find(x => x.textContent.includes('First Blood')).click()));
  await never('a Flags match', await open('COUNTRYSIDE', 101, DEPLOY, 'flags'));

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  await b.close();
  console.log(JSON.stringify(r));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
