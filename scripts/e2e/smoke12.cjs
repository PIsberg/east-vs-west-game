/** Hotkeys spawn units, tooltips carry statlines + hotkey badge, urban lane markings render, rotor loop crashes nothing. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const results = {};

  {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1280, height: 800 });
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'high'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' })); });
    await p.goto(BASE, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });

    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    // Wait for the splash to actually unmount, not a fixed 1200ms: the hotkey
    // listener is armed by that same state flip, and on a software rasterizer
    // the handover lands anywhere from 0.8s to 2.8s after the click. A press
    // that beats it is silently dropped, which read as "the hotkey is broken".
    await p.waitForFunction(() => !document.querySelector('img[alt="East vs West"]'), { timeout: 30000 });
    await new Promise(r => setTimeout(r, 250));

    // What the mouse gets to read on a card
    const card = await p.evaluate(() => { const r = document.querySelector('[data-unit="TANK"][data-team="WEST"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    await p.mouse.move(...card);
    await p.waitForSelector('[data-testid=unit-intel]', { timeout: 15000 }).catch(() => { });
    results.tooltip = await p.evaluate(() => {
      const tip = document.querySelector('[data-testid=unit-intel]');
      return { statline: /Health.*240.*Damage.*95/.test(tip?.textContent ?? ''), hotkeyBadge: tip?.querySelector('kbd')?.textContent === '7' };
    });

    // Hotkey '7' spawns a tank; '9' a helicopter (also arms the rotor loop path)
    const before = await p.evaluate(() => window.__ewDebug.unitList.length);
    await p.keyboard.press('7');
    await new Promise(r => setTimeout(r, 700));
    await p.keyboard.press('9');
    // Spawns ride the tick-stamped input pipeline (one tick of latency) and
    // headless tick rates swing with machine load — poll for the units
    // instead of trusting a fixed sleep, then let the rotor loop spin.
    await p.waitForFunction(() => {
      const l = window.__ewDebug.unitList;
      return l.some(u => u.type === 'TANK' && u.team === 'WEST') &&
             l.some(u => u.type === 'HELICOPTER' && u.team === 'WEST');
    }, { timeout: 20000 }).catch(() => { /* the assertion below reports it */ });
    await new Promise(r => setTimeout(r, 2500)); // > one rotor-interval tick
    results.spawn = await p.evaluate(() => {
      const list = window.__ewDebug.unitList;
      return {
        tank: list.some(u => u.type === 'TANK' && u.team === 'WEST'),
        heli: list.some(u => u.type === 'HELICOPTER' && u.team === 'WEST'),
        total: list.length,
      };
    });
    results.spawnDelta = results.spawn.total - before;
    await p.close();
  }

  // Urban lane markings screenshot
  {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push('URBAN: ' + String(e).slice(0, 150)));
    await p.setViewport({ width: 1280, height: 800 });
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'high'); });
    await p.goto(BASE + '?map=URBAN', { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });

    await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
    await new Promise(r => setTimeout(r, 2500));
    await p.screenshot({ path: require('os').tmpdir() + '/ewv-urban-roads.png' });
    await p.close();
  }

  await b.close();
  console.log(JSON.stringify(results, null, 1));
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
  const ok = results.tooltip.statline && results.tooltip.hotkeyBadge && results.spawn.tank && results.spawn.heli && errors.length === 0;
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})().catch(e => { console.error('SMOKE12 FAILED:', e.message); process.exit(1); });
