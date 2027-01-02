/**
 * Air Command + AA interception: strikes are paced and counterable.
 *
 * Two mechanics, both of which fail silently if they rot:
 *  - The shared rearm clock: if the spawnUnit veto stops firing, strike
 *    chains come back (and if it fires but still charges, players lose money
 *    for nothing — the veto path must return false BEFORE any charge).
 *  - AA interception: a gun aims where the plane will be when its round gets
 *    there. If the lead and the speed of a round part ways, every round misses
 *    behind the plane (or before it), and no test that merely "fires at
 *    flyovers" would notice. So the assertion here is END TO END: a real plane
 *    must actually fall out of a real sky. And it takes two guns: a round hits
 *    within 35 px, which forgives half the lead up to some 300 px. The one far
 *    off does not forgive it.
 *
 * All probes run early in the match, before the CPUs' own strike logic can
 * lock the clocks we assert on.
 *
 * Also asserts GAME_TEMPO — measured at spectate speed 1, where the sim must
 * run ~75 ticks/s (60 × 1.25) and a reading of ~60 means the tempo multiplier
 * or its fractional-tick carry has been lost. Speed 1 matters: at higher
 * speeds a slow headless frame hits the 240-ticks/frame catch-up cap and
 * silently drops ticks, so the measured rate sags below nominal and the
 * assertion would flake. At speed 1 the cap can never bite.
 */
const puppeteer = require('puppeteer-core');
// Of 20, for each gun. With the right lead 18 or 19 come down at either distance. With half of it
// (until January 2027) 19 at 245 px and none at 365; with no lead at all none at 245 either.
const SKY_LIMIT = 12;
const GUNS = { near: 300, far: 420 }; // their y; the planes cross at 55
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.evaluateOnNewDocument(() => localStorage.setItem('ewv-fx', 'high'));
  await p.goto(BASE + '?spectate&map=COUNTRYSIDE&speed=4',
    { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForFunction('!!(window.__ewDebug && window.__ewDebug.airOps)', { timeout: 60000 });

  // 0. Sim tempo: a separate speed-1 page (cap-proof, see header). Both ends are
  //    the engine's own tick/time pair, taken as a new snapshot lands. A software
  //    renderer draws about one frame a second and each advances ~75 ticks, so
  //    timing from outside was off by up to a frame: 67 to 95 for the same build.
  const pt = await b.newPage();
  await pt.evaluateOnNewDocument(() => localStorage.setItem('ewv-fx', 'low'));
  await pt.goto(BASE + '?spectate&map=COUNTRYSIDE&speed=1',
    { waitUntil: 'domcontentloaded', timeout: 60000 });
  await pt.waitForFunction('!!(window.__ewDebug && window.__ewDebug.tickCount)', { timeout: 60000 });
  const nextSnapshot = async () => {
    const seen = await pt.evaluate(() => __ewDebug.tickCount);
    const h = await pt.waitForFunction(n => __ewDebug.tickCount !== n && { tick: __ewDebug.tickCount, ms: __ewDebug.elapsedMs }, { timeout: 60000, polling: 50 }, seen);
    return h.jsonValue();
  };
  const t0 = await nextSnapshot();
  await new Promise(r => setTimeout(r, 15000));
  const t1 = await nextSnapshot();
  await pt.close();
  const tickRate = (t1.tick - t0.tick) / (t1.ms - t0.ms) * 1000;

  // 1. Rearm clock. The WEST CPU shares this clock and may already hold it
  //    (the sim runs ~5x wall time here — "early in the match" is seconds),
  //    so don't assume a virgin clock: wait for a free window, launch, then
  //    assert the IMMEDIATE second launch is vetoed.
  let first = false;
  for (let i = 0; i < 30 && !first; i++) {
    first = await p.evaluate(() =>
      __ewDebug.airOps.WEST === 0 ? __ewDebug.spawn('WEST', 'MISSILE_STRIKE', 500, 300) : false);
    if (!first) await new Promise(r => setTimeout(r, 500));
  }
  const second = await p.evaluate(() => __ewDebug.spawn('WEST', 'AIRSTRIKE', 450, 280));
  const cd = { first, second };
  await new Promise(r => setTimeout(r, 400)); // let the debug snapshot refresh
  const lock0 = await p.evaluate(() => __ewDebug.airOps.WEST);

  // 2. The clock counts down (tick-based, so it runs with the sim).
  //    Sampled repeatedly rather than as one before/after pair: this page runs
  //    under ?spectate, so BOTH sides are CPU-controlled and the WEST CPU can
  //    launch its own strike inside the window, which resets the shared clock
  //    UPWARD. One pair straddling that reset reads as "not counting down" and
  //    fails a working build (seen once in a full-suite run; passes 3/3 alone
  //    on both this branch and main). Requiring one strictly-decreasing
  //    consecutive pair keeps the assertion: a dead clock never decreases.
  const locks = [lock0];
  for (let i = 0; i < 5; i++) {
    await new Promise(r => setTimeout(r, 600));
    locks.push(await p.evaluate(() => __ewDebug.airOps.WEST));
  }
  const lock1 = locks[locks.length - 1];
  const counted = locks.some((v, i) => i > 0 && v < locks[i - 1]);

  // 3. Interception: twenty strikes past one gun on a bare plain, nobody else on
  //    the field, ticked through fastForward, and the same for a second gun in the
  //    lowest lane. The near one stands 245 off the line of flight: nearer to it a
  //    plane flies into rounds aimed at where it is, and three guns under it bring
  //    down 56 of 60 with no lead at all. The far one stands 365 off. It used to be
  //    three guns in the battle of the two computers, often dead before the plane
  //    came (red without a bug), or with planes enough for a lucky hit (green
  //    without the lead, 4 runs of 5).
  const plain = await b.newPage();
  plain.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await plain.setRequestInterception(true);
  plain.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await plain.evaluateOnNewDocument(() => {
    localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-forces', '0');
    localStorage.setItem('ewv-cards', '0'); // or Mined Roads takes the gun away half way
    localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE', cpuPersona: 'balanced' }));
  });
  await plain.goto(BASE + '?seed=1', { waitUntil: 'load', timeout: 60000 });
  await (await plain.waitForFunction(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 })).evaluate(x => x.click());
  await plain.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
  const past = y => plain.evaluate(async y => {
    const go = n => __ewDebug.fastForward(n);
    __ewDebug.flatten(); go(5);
    const before = __ewDebug.fxStats.planesDown;
    let sent = 0;
    for (let k = 0; k < 20; k++) {
      __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); go(3);
      __ewDebug.stance('WEST', 'hold');
      __ewDebug.spawn('WEST', 'ANTI_AIR', 300, y);
      go(60);
      for (let i = 0; i < 200; i++) { if (__ewDebug.spawn('EAST', 'AIRSTRIKE', 300, 260)) { sent++; break; } go(15); } // the rearm clock
      go(600); await new Promise(r => setTimeout(r, 5));
    }
    await new Promise(r => setTimeout(r, 400)); go(10); // the counters follow the clock on the wall
    return { sent, down: __ewDebug.fxStats.planesDown - before };
  }, y);
  const sky = { near: await past(GUNS.near), far: await past(GUNS.far) };
  await b.close();

  console.log(`sim rate              : ${Math.round(tickRate)} ticks/s (expect ~75 = 60 x tempo 1.25 at speed 1)`);
  console.log(`first strike accepted : ${cd.first}`);
  console.log(`second strike vetoed  : ${cd.second === false}`);
  console.log(`rearm ticks after use : ${locks.join(' -> ')} (must start >0 and fall at least once)`);
  for (const g in sky) console.log(`shot down, ${g.padEnd(4)} gun   : ${sky[g].down} of ${sky[g].sent}`);

  const fail = [];
  if (tickRate < 68 || tickRate > 83) fail.push(`sim rate ${Math.round(tickRate)} ticks/s outside 68-83 — GAME_TEMPO or its tick carry is off (60 = tempo lost entirely)`);
  if (!cd.first) fail.push('first strike rejected — clock started locked or spawn hook broke');
  if (cd.second !== false) fail.push('second strike accepted immediately — the shared rearm veto is dead');
  if (!(lock0 > 0)) fail.push('airOps ticks not set after a launch');
  if (!counted) fail.push('airOps ticks never counted down across 5 samples');
  for (const g in sky) {
    if (sky[g].sent < 20) fail.push(`only ${sky[g].sent} of 20 strikes took off past the ${g} gun`);
    if (sky[g].down < SKY_LIMIT) fail.push(`${sky[g].down} of ${sky[g].sent} strikes shot down by the ${g} gun — interception/lead is not connecting`);
  }
  if (errors.length) fail.push(`page errors: ${errors.slice(0, 3).join(' | ')}`);

  if (fail.length) { console.error('FAIL\n - ' + fail.join('\n - ')); process.exit(1); }
  console.log('PASS');
})();
