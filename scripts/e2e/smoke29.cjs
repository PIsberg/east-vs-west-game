/**
 * The war starts when you deploy, not when the page loads.
 *
 * The engine mounts behind the splash and used to start ticking right away:
 * the CPU spent the whole time you read the menu buying units and economy, so
 * a slow reader deployed into an army. Match duration counted menu time too.
 *
 * What each assertion would have to see to fail:
 *   - Eight seconds on the menu must leave the CPU with nothing built, its
 *     opening money untouched and the sim clock at (nearly) zero on deploy.
 *   - After deploying, the sim must actually run and the CPU must play: a
 *     clock that never starts would pass the first check.
 */
const puppeteer = require('puppeteer-core');

const PORT = process.env.EW_PORT || 3000;
const INITIAL_MONEY = 1200; // keep in step with constants.ts

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1100, height: 700 });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
    localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'hard', gameMode: 'points', mapType: 'DESERT' }));
  });
  await p.goto(`http://localhost:${PORT}/east-vs-west-game/?seed=101&speed=4`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await new Promise(r => setTimeout(r, 8000)); // reading the menu
  const onMenu = await p.evaluate(() => ({ tick: window.__ewDebug?.tickCount ?? 0, built: window.__ewDebug?.stats.EAST.built ?? 0, money: window.__ewDebug?.money.EAST ?? null }));

  await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.tickCount > 0, { timeout: 60000 });
  const t0 = await p.evaluate(() => __ewDebug.tickCount);
  await p.waitForFunction(t => __ewDebug.tickCount > t + 900, { timeout: 120000 }, t0).catch(() => {});
  const later = await p.evaluate(() => ({ tick: __ewDebug.tickCount, built: __ewDebug.stats.EAST.built, elapsedMs: __ewDebug.elapsedMs }));
  await b.close();

  const fails = [];
  const check = (ok, msg) => { if (!ok) fails.push(msg); };
  check(onMenu.tick === 0, `the sim ran ${onMenu.tick} ticks behind the menu`);
  check(onMenu.built === 0 && (onMenu.money === null || onMenu.money >= INITIAL_MONEY), `the CPU played behind the menu: ${JSON.stringify(onMenu)}`);
  check(later.tick > 900, `the sim did not run after deploying (tick ${later.tick})`);
  check(later.built > 0, 'the CPU never built anything after deploying');
  check(errors.length === 0, `page errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ onMenu, later }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
