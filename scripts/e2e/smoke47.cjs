/**
 * The headquarters behind each edge, and the closing shot.
 *
 * What each assertion would have to see to fail:
 *   - A headquarters outside the opening view, where nobody would ever see it.
 *   - A score that climbs past a quarter, a half, three quarters, and a building
 *     that does not show it: the scene's own group is asked, not the engine.
 *   - The winner's headquarters burning as well.
 *   - An end screen that cuts the closing shot off, or one that never comes.
 *   - A record that is only filed once the shot is over: close the tab and the
 *     battle is gone.
 *   - A camera that looks at the wrong one, or flies although the player asked
 *     his system for less motion.
 *   - A click that does not skip it.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const battle = async (map, motion) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1000, height: 640 });
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: motion }]);
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(m => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'easy', gameMode: 'points', mapType: m })); }, map);
    await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene && window.__ewCam?.state(), { timeout: 60000 });
    // Pictures, not half a second: the first one builds the shaders and may take two seconds by itself
    await p.evaluate(() => new Promise(done => { const gl = __ewGL, own = gl.render; let n = 0; gl.render = function (s, c) { own.call(this, s, c); if (!gl.getRenderTarget() && ++n === 6) { gl.render = own; done(); } }; }));
    return { p, done: () => ctx.close() };
  };
  const drawn = p => p.evaluate(() => ['WEST', 'EAST'].map(t => { let s = null; __ewScene.traverse(o => { if (o.name === 'hq:' + t) s = o.userData.stage; }); return s; }));
  const until = (p, f, ms, ...a) => p.waitForFunction(f, { timeout: ms, polling: 50 }, ...a).then(() => true, () => false);

  for (const map of ['COUNTRYSIDE', 'ARCHIPELAGO']) {
    const { p, done } = await battle(map, 'no-preference');
    const seen = await p.evaluate(() => { const c = document.querySelector('canvas').getBoundingClientRect(); return [-44, 844].map(x => { const s = __ewCam.onScreen(x, 225); return !!s && s.x > c.left && s.x < c.right && s.y > c.top && s.y < c.bottom; }); });
    check(seen.every(Boolean), `${map}: out of the opening view (West, East in it: ${seen})`);
    check(String(await drawn(p)) === '0,0', `${map}: damaged before the battle: ${await drawn(p)}`);

    if (map === 'COUNTRYSIDE') {
      // West scores, East's comes apart
      for (const [score, stage] of [[24, 0], [25, 1], [50, 2], [75, 3]]) {
        const balls = await p.evaluate(() => __ewDebug.fxStats.fireballs);
        await p.evaluate(s => { __ewDebug.setScore('WEST', s); }, score);
        await until(p, s => { let at = null; __ewScene.traverse(o => { if (o.name === 'hq:EAST') at = o.userData.stage; }); return at === s; }, 8000, stage);
        await wait(300);
        const [w, e] = await drawn(p), blasts = await p.evaluate(() => __ewDebug.fxStats.fireballs) - balls;
        check(w === 0 && e === stage, `at ${score} points West's stands at ${w} and East's at ${e} (should be 0 and ${stage})`);
        if (stage) check(blasts > stage, `no blast at ${score} points`);
      }
      out.stages = await drawn(p);
    }

    // The end, watched to the end
    const from = await p.evaluate(() => [__ewCamObj.position.x, __ewCamObj.position.y]);
    await p.evaluate(() => { __ewDebug.winTeam('WEST'); });
    check(await until(p, () => !!document.querySelector('[data-testid="finale"]'), 10000), `${map}: no closing shot`);
    const t0 = Date.now();
    const during = await p.evaluate(() => ({ end: !!document.querySelector('[data-testid="end-screen"]'), filed: JSON.parse(localStorage.getItem('ewv-career') || '{}').battles, clutter: ['matchpoint-banner', 'commander-radio', 'callout'].filter(t => document.querySelector(`[data-testid="${t}"]`)) }));
    check(!during.end, `${map}: the end screen is already up`);
    check(during.filed === 1, `${map}: the battle is not on the record yet: ${during.filed}`);
    check(!during.clutter.length, `${map}: over the closing shot lie ${during.clutter}`);
    check(await until(p, () => !!document.querySelector('[data-testid="end-screen"]'), 20000), `${map}: the end screen never came`);
    out[map] = { lasted: Date.now() - t0, hq: await drawn(p), cam: await p.evaluate(() => [Math.round(__ewCamObj.position.x), Math.round(__ewCamObj.position.y)]) };
    check(out[map].lasted > 2500, `${map}: cut short after ${out[map].lasted} ms`);
    check(out[map].hq[1] === 4 && out[map].hq[0] === 0, `${map}: at the end they stand at ${out[map].hq}`);
    check(out[map].cam[0] > 600 && out[map].cam[1] < 160, `${map}: the camera went from ${from.map(Math.round)} to ${out[map].cam}, not to East's`);
    await done();
  }

  // Less motion: a cut, no flight. And a click has seen enough.
  const { p, done } = await battle('DESERT', 'reduce');
  await p.evaluate(() => {
    window.__path = [];
    window.__home = Math.round(__ewCamObj.position.x);
    const sample = () => { if (document.querySelector('[data-testid="finale"]')) __path.push(Math.round(__ewCamObj.position.x)); requestAnimationFrame(sample); };
    sample();
    __ewDebug.winTeam('EAST');
  });
  await until(p, () => !!document.querySelector('[data-testid="finale"]'), 10000);
  await until(p, () => Math.round(__ewCamObj.position.x) !== __home, 3000);
  await wait(900);
  const path = await p.evaluate(() => [...new Set(__path)].filter(x => x !== __home)); // slow frames: it may still be there for a few
  await p.mouse.click(500, 300);
  check(await until(p, () => !!document.querySelector('[data-testid="end-screen"]'), 1500), 'a click does not skip the closing shot');
  out.cut = path;
  check(path.length && path.every(x => Math.abs(x - path[path.length - 1]) <= 12 && x < 200), `with less motion asked for, the camera still travelled: ${path}`);
  check((await drawn(p))[0] === 4, 'skipped, and West\'s headquarters still stands');
  await done();

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
