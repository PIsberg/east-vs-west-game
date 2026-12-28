/**
 * Breakthrough burst: a unit crossing the far line and scoring throws a
 * team-colored ring, sparks and signal flares, bigger for a tank's 3-point run.
 *
 * Staged with the CPU off: a West jeep and then a West tank are dropped just
 * short of the East edge and drive over it.
 * What each assertion would have to see to fail:
 *   - Score rises but no burst is recorded: the FX block is unreachable or was
 *     moved off the scoring path.
 *   - The burst is empty (0 particles): the pushes were dropped.
 *   - The tank's burst is not larger than the jeep's: the `big` branch broke,
 *     so a 3-point run reads the same as a 1-point one.
 *   - A second tank, crossing an empty field, is worth anything but 3 points,
 *     shows up as a loss, leaves a wreck or pays East: a unit that broke through
 *     went through the death pass again, as it used to.
 *   - An APC and its squad, unopposed on bare ground, bring in anything but 4
 *     points, or the men are not on foot before the vehicle crosses: the README
 *     and the buy panel promise a point for each of them, earned by walking.
 *   - A squad, a stick of paratroopers or a jeep brings back anything but half of
 *     its price: the README says 50% of the cost, and a squad used to bring 144%
 *     because every man of it was paid half of what all three had cost.
 * Counts come from __ewDebug.fxStats, which tallies particles CREATED (alive
 * particle counts decay every tick and cannot measure one event).
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1280, height: 800 });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-forces', '0'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-fx', 'high'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' })); });
  await p.goto((process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/') + '?seed=101&speed=8', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.fxStats && window.__ewDebug.music.calls > 3, { timeout: 60000 });

  const state = () => p.evaluate(() => ({ score: __ewDebug.score?.WEST ?? null, fx: __ewDebug.fxStats }));
  // Drive one unit over the line and return the burst it produced
  const run = async (type, y) => {
    const before = await state();
    const ok = await p.evaluate((t, yy) => __ewDebug.spawn('WEST', t, 785, yy), type, y);
    if (!ok) return { error: `spawn ${type} refused` };
    await p.waitForFunction(n => __ewDebug.fxStats.breakthroughs > n, { timeout: 60000 }, before.fx.breakthroughs).catch(() => {});
    const after = await state();
    return {
      bursts: after.fx.breakthroughs - before.fx.breakthroughs,
      particles: after.fx.breakthroughParticles - before.fx.breakthroughParticles,
    };
  };

  const fails = [];
  const jeep = await run('JEEP', 300);
  const tank = await run('TANK', 360);
  if (jeep.error || tank.error) fails.push(jeep.error || tank.error);
  else {
    if (jeep.bursts < 1) fails.push('jeep crossed the line but no breakthrough burst was recorded');
    if (tank.bursts < 1) fails.push('tank crossed the line but no breakthrough burst was recorded');
    if (jeep.particles <= 0) fails.push('jeep burst created no particles');
    if (!(tank.particles / Math.max(1, tank.bursts) > jeep.particles / Math.max(1, jeep.bursts))) fails.push(`tank burst (${tank.particles}) is not bigger than the jeep's (${jeep.particles})`);
  }
  // Another tank on an otherwise empty field, played flat out
  const clean = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    await wait(600);
    const lost = __ewDebug.stats.WEST.lost, wrecks = __ewDebug.wrecks.length;
    // East's income per tick on its own, to compare with
    const m0 = __ewDebug.fastForward(0), m1 = __ewDebug.fastForward(700);
    __ewDebug.spawn('WEST', 'TANK', 770, 300);
    const m2 = __ewDebug.fastForward(700);
    await wait(600);
    return { points: m2.score.WEST - m1.score.WEST, lost: __ewDebug.stats.WEST.lost - lost, wrecks: __ewDebug.wrecks.length - wrecks,
      eastExtra: +((m2.money.EAST - m1.money.EAST) - (m1.money.EAST - m0.money.EAST)).toFixed(1) };
  });
  if (clean.points !== 3) fails.push(`a tank breaking through scored ${clean.points}, not 3`);
  if (clean.lost) fails.push('a unit that broke through was counted as lost');
  if (clean.wrecks) fails.push('a unit that broke through left a wreck');
  if (clean.eastExtra > 12) fails.push(`the defender was paid ${clean.eastExtra} for letting it past`);
  // The APC: one point for the vehicle, one for each man it put down on the way
  const apc = await p.evaluate(async () => {
    __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.flatten();
    const from = __ewDebug.fastForward(5).score.WEST;
    __ewDebug.spawn('WEST', 'APC', 60, 250);
    let points = 0, onFoot = 0;
    for (let i = 0; i < 50 && points < 4; i++) {
      points = __ewDebug.fastForward(80).score.WEST - from;
      await new Promise(r => setTimeout(r, 120)); // unitList follows on the UI tick
      if (!points) onFoot = Math.max(onFoot, __ewDebug.unitList.filter(u => u.team === 'WEST' && u.type === 'SOLDIER').length);
    }
    // Nobody may be left to bring in a fifth
    points = __ewDebug.fastForward(400).score.WEST - from;
    return { points, onFoot };
  });
  if (apc.points !== 4) fails.push(`an APC and its squad brought in ${apc.points} points, not 4`);
  if (apc.onFoot !== 3) fails.push(`${apc.onFoot} men were on foot before the APC crossed, not 3`);
  // Half its price, however many men that price buys
  const paid = await p.evaluate(() => {
    const purse = () => { const a = __ewDebug.fastForward(0).money.WEST; return () => __ewDebug.fastForward(0).money.WEST - a; };
    const over = (type, n) => {
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.fastForward(5);
      const idle = purse(); __ewDebug.fastForward(1100); const income = idle();
      const from = __ewDebug.fastForward(0).score.WEST, got = purse();
      for (let i = 0; i < n; i++) __ewDebug.spawn('WEST', type, 770, 220 + i * 40);
      __ewDebug.fastForward(1100);
      return [__ewDebug.fastForward(0).score.WEST - from, Math.round(got() - income)];
    };
    return { squad: over('SOLDIER', 3), stick: over('AIRBORNE', 1), jeep: over('JEEP', 1) };
  });
  for (const [who, men, half] of [['squad', 3, 12.5], ['stick', 4, 35], ['jeep', 1, 30]]) if (!(paid[who][0] >= men) || Math.abs(paid[who][1] - half) > 5) fails.push(`a ${who} (${paid[who][0]} points) brought back $${paid[who][1]}, not about $${half}`);
  if (errors.length) fails.push(`page errors: ${errors.join(' | ')}`);
  await b.close();

  console.log(JSON.stringify({ jeep, tank, clean, apc, paid }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
