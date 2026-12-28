/**
 * The order panel: drag a box over your men, press a button, they obey.
 *
 * What each assertion would have to see to fail:
 *   - A left-drag across the field selects units and opens the panel.
 *   - Overdrive reaches the selected tanks (the engine reports them), and not
 *     the other side's tanks standing in the same box. Charge reaches the rifleman
 *     in it, not the enemy's and not the tanks, and then counts down.
 *   - The engine sets the price itself. Twenty tanks ordered in one breath with
 *     $1200 in the bank yield ten; a Squad is one $25 purchase of three men.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errors = [];
  const fails = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 760 });
  await p.evaluateOnNewDocument(() => {
    localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
    localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT', cpuPersona: 'balanced' }));
  });
  await p.goto(BASE + '?seed=4242', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await p.waitForFunction(() => window.__ewDebug && window.__ewDebug.music.calls > 2, { timeout: 60000 });
  await new Promise(r => setTimeout(r, 900)); // the splash fades out over 700ms and still takes the pointer
  await p.evaluate(() => {
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    __ewDebug.spawn('WEST', 'TANK', 250, 260); __ewDebug.spawn('WEST', 'TANK', 250, 330); __ewDebug.spawn('EAST', 'TANK', 560, 300);
    __ewDebug.spawn('WEST', 'SOLDIER', 250, 295); __ewDebug.spawn('EAST', 'SOLDIER', 575, 330);
  });
  await p.waitForFunction(() => __ewDebug.unitList.length === 5, { timeout: 30000 });
  const box = await p.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await p.mouse.move(box.x + box.w * 0.04, box.y + box.h * 0.25);
  await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(box.x + box.w * (0.04 + 0.11 * i), box.y + box.h * (0.25 + 0.08 * i)); await new Promise(r => setTimeout(r, 60)); }
  await p.mouse.up();
  const button = () => p.evaluate(() => { const x = Array.from(document.querySelectorAll('button')).find(e => /overdrive/i.test(e.textContent + e.title)); if (x) x.click(); return !!x; });
  let pressed = false;
  for (let i = 0; i < 20 && !pressed; i++) { pressed = await button(); if (!pressed) await new Promise(r => setTimeout(r, 250)); }
  if (!pressed) fails.push('dragging a box over two tanks did not open the order panel');
  await p.waitForFunction(() => __ewDebug.overdrive > 0, { timeout: 15000 }).catch(() => {});
  const over = await p.evaluate(() => __ewDebug.overdrive);
  if (over !== 2) fails.push(`Overdrive is running on ${over} of the 3 tanks in the box, want West's 2`);
  await p.evaluate(() => document.querySelector('[data-testid=ability-charge]')?.click());
  await p.waitForFunction(() => __ewDebug.roster().some(u => u.charging), { timeout: 15000 }).catch(() => {});
  const rush = await p.evaluate(() => __ewDebug.roster().filter(u => u.charging).map(u => u.team + ' ' + u.type).join());
  if (rush !== 'WEST SOLDIER') fails.push(`Charge sent off: ${rush || 'nobody'}, want West's one rifleman`);
  await p.waitForFunction(() => { const x = document.querySelector('[data-testid=ability-charge]'); return x?.disabled && /\d+s/.test(x.textContent); }, { timeout: 8000 }).catch(() => fails.push('the Charge button does not count down'));
  await p.close();

  // The till: orders go through the same route the buttons use
  const q = await b.newPage();
  q.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await q.evaluateOnNewDocument(() => {
    localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low');
    localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'easy', gameMode: 'points', mapType: 'DESERT', cpuPersona: 'balanced' }));
  });
  await q.goto(BASE + '?seed=4242', { waitUntil: 'load', timeout: 60000 });
  await q.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await q.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await q.waitForFunction(() => window.__ewDebug && window.__ewDebug.tickCount > 5, { timeout: 60000 });
  await q.bringToFront();
  const till = async (type, n) => {
    const had = await q.evaluate(() => ({ t: __ewDebug.tickCount, m: __ewDebug.money.WEST }));
    await q.evaluate((ty, k) => { for (let i = 0; i < k; i++) __ewDebug.spawnNet(ty); }, type, n);
    await q.waitForFunction(t => __ewDebug.tickCount > t + 15, { timeout: 60000 }, had.t);
    return q.evaluate((ty, m) => ({ n: __ewDebug.unitList.filter(u => u.team === 'WEST' && u.type === ty).length, had: m, left: __ewDebug.money.WEST }), type, had.m);
  };
  const squad = await till('SOLDIER', 1);
  if (squad.n !== 3 || squad.had - squad.left < 10 || squad.had - squad.left > 25) fails.push(`one Squad: ${squad.n} men for $${(squad.had - squad.left).toFixed(0)}, want 3 for 25`);
  const spree = await till('TANK', 20);
  if (spree.n !== Math.floor(spree.had / 110)) fails.push(`$${spree.had.toFixed(0)} bought ${spree.n} tanks at $110 and left $${spree.left.toFixed(0)}`);
  await b.close();

  if (errors.length) fails.push(`page errors: ${errors.join(' | ')}`);
  console.log(`panel opened: ${pressed}; overdrive on ${over} tanks; $${spree.had.toFixed(0)} buys ${spree.n} tanks`);
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
