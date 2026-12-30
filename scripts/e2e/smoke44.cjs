/**
 * A man you can see is a man you can click.
 *
 * What each assertion would have to see to fail:
 *   - Only the pixels a soldier covers select him. He is about ten wide in the
 *     opening view, so most clicks on him used to hit the grass and clear the
 *     selection instead.
 *   - The box drawn round a man on a hill misses him: it looked for him at the
 *     foot of the hill.
 *   - A click well away from everybody selects somebody, or keeps the selection.
 *   - A strike aimed beside a man selects the man and the strike stays armed.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1280, height: 800 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-hint-troopctl', '1');
    localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' }));
  });
  await p.goto(`${BASE}?seed=3`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.hills && window.__ewCam?.state(), { timeout: 60000 });
  await nap(900); // the menu fades out and still takes the pointer

  // One man on the highest hill, one on the plain, nobody else near them
  const spots = await p.evaluate(() => {
    __ewDebug.stance('WEST', 'hold');
    const top = [...__ewDebug.hills].sort((a, b) => b.size - a.size)[0];
    const far = (x, y) => Math.min(...__ewDebug.hills.map(h => Math.hypot(h.x - x, h.y - y) - h.size));
    let flat = null;
    for (let x = 120; x < 700; x += 20) for (let y = 180; y < 400; y += 20) if (Math.hypot(x - top.x, y - top.y) > 120 && (!flat || far(x, y) > far(flat.x, flat.y))) flat = { x, y };
    const at = { hill: { x: top.x, y: top.y }, plain: flat };
    for (const k in at) __ewDebug.spawn('WEST', 'SOLDIER', at[k].x, at[k].y);
    return at;
  });
  await p.waitForFunction(() => __ewDebug.unitList.length === 2, { timeout: 30000 });
  await nap(2500);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /^Pause$/i.test(b.textContent.trim())).click());
  await nap(600);

  // Where he is drawn, read from the scene and not from the code under test
  const seen = spot => p.evaluate(spot => {
    const u = __ewDebug.unitList.map(u => u.position).sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
    let man = null, off = 6; // the engine's list is a snapshot and may be a few ticks behind the picture
    // By name: the hill has a group of its own, and he stands on the middle of it
    __ewScene.traverse(o => { if (!o.name.startsWith('hull:')) return; const d = Math.hypot(o.parent.position.x - u.x, o.parent.position.z - u.y); if (d < off) { off = d; man = o.parent; } });
    if (!man) return null;
    const v = man.getWorldPosition(__ewCamObj.position.clone());
    const up = v.y;
    v.y += 9;
    v.project(__ewCamObj);
    const r = __ewGL.domElement.getBoundingClientRect();
    return { up, x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - v.y * 0.5) * r.height };
  }, spot);
  const open = () => p.evaluate(() => !!document.querySelector('[data-order=hold]'));
  const clear = async () => { await p.keyboard.press('Escape'); await nap(120); if (await open()) fails.push('Escape does not clear the selection'); };

  const men = {};
  for (const k in spots) {
    const m = men[k] = await seen(spots[k]);
    if (!m) { fails.push(`the man on the ${k} is not drawn`); continue; }
    const missed = [];
    for (const [dx, dy] of [[0, 0], [10, 0], [-10, 0], [0, 10], [0, -10], [7, 7], [-7, -7]]) {
      await clear();
      await p.mouse.click(m.x + dx, m.y + dy);
      await nap(450); // longer than a double click
      if (!await open()) missed.push(`${dx},${dy}`);
    }
    if (missed.length) fails.push(`the man on the ${k}: ${missed.length} of 7 clicks on or right beside him selected nobody (${missed.join(' ')})`);

    await clear();
    await p.mouse.move(m.x - 14, m.y - 14); await p.mouse.down();
    await p.mouse.move(m.x, m.y, { steps: 3 }); await p.mouse.move(m.x + 14, m.y + 14, { steps: 3 });
    await p.mouse.up();
    await nap(500);
    if (!await open()) fails.push(`a box round the man on the ${k} does not catch him`);

    // Open ground, 45 pixels off
    await p.mouse.click(m.x - 45, m.y + 10);
    await nap(450);
    if (await open()) fails.push(`a click 45 pixels from the man on the ${k} did not clear the selection`);
  }
  if (men.hill && men.hill.up < 15) fails.push(`the hill is only ${men.hill.up.toFixed(1)} high, which proves nothing`);

  // A strike goes where it is aimed, whoever stands there
  if (men.plain) {
    await p.click('[data-unit="AIRSTRIKE"][data-team="WEST"]');
    await nap(300);
    await p.mouse.click(men.plain.x + 9, men.plain.y);
    await nap(300);
    if (await open()) fails.push('a strike aimed beside a man selected the man');
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => /^Resume$/i.test(b.textContent.trim())).click());
    await p.waitForFunction(() => __ewDebug.airOps.WEST > 0, { timeout: 15000 }).catch(() => fails.push('a strike aimed beside a man was not flown'));
  }

  await b.close();
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log(`PASS (hill ${men.hill.up.toFixed(0)} high)`);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
