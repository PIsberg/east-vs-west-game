/**
 * Boot Camp, taken with a real mouse from the menu to the medal.
 *
 * What each assertion would have to see to fail:
 *   - A newcomer's menu does not offer it, or a returning player has no way in.
 *   - The light is not on the card, the man or the button the sergeant means.
 *   - Doing what the sergeant says does not complete the lesson.
 *   - The next lesson opens by itself, without the recruit doing anything.
 *   - "Reset view" right after a turn does not bring the view back for good.
 *   - Somebody commands the East: units nobody sent for turn up.
 *   - A tank that gets through counts as a lesson learnt, or no other follows.
 *   - Passing leaves no medal, pays twice, or files a battle.
 *   - "First battle" does not start one against the easy computer.
 *   - The player's saved map and settings were overwritten.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const SHOTS = process.env.EW_SHOTS;

const fails = [];
(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1280, height: 800 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  const PREFS = { v: 2, playerSide: 'EAST', cpuLevel: 'hard', gameMode: 'flags', mapType: 'WINTER', cpuPersona: 'ivan' };
  await p.evaluateOnNewDocument(prefs => {
    if (localStorage.getItem('seeded')) return;
    const all = { seeded: '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-prefs': JSON.stringify(prefs) };
    for (const k in all) localStorage.setItem(k, all[k]);
  }, PREFS);
  await p.goto(BASE, { waitUntil: 'load', timeout: 60000 });
  await p.waitForSelector('[data-testid=bootcamp-btn]', { timeout: 60000 });
  await p.click('[data-testid=bootcamp-btn]');
  await p.waitForSelector('[data-testid=bootcamp]', { timeout: 60000 });

  const now = () => p.evaluate(() => { const e = document.querySelector('[data-testid=bootcamp]'); return e && { id: e.dataset.lesson, learnt: e.dataset.learnt === 'true', line: e.querySelector('[data-testid=bootcamp-line]').textContent }; });
  const opens = async id => {
    let n = null;
    for (let i = 0; i < 80; i++) { // hurry through the praise, which lasts 210 ticks
      n = await now();
      if (n?.id === id && !n.learnt) break;
      if (n?.learnt) await p.evaluate(() => { __ewDebug.fastForward(30); });
      await nap(200);
    }
    check(n?.id === id && !n.learnt, `lesson "${id}" did not open; the sergeant is at ${JSON.stringify(n)}`);
    await nap(700);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-${id}.png` });
  };
  const learnt = async (id, ticks = 0) => {
    for (let i = 0; i < 40; i++) {
      const n = await now();
      if (!n || n.id !== id || n.learnt) return;
      if (ticks) await p.evaluate(t => { __ewDebug.fastForward(t); }, ticks);
      await nap(250);
    }
    check(false, `did what lesson "${id}" asks, and it is still open`);
  };
  const light = () => p.evaluate(() => { const r = document.querySelector('[data-testid=spotlight]')?.getBoundingClientRect(); return r && { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  // It follows the layout frame by frame, and frames are slow here: give it five seconds
  const lit = async (sel, tries = 80) => { // a software renderer may manage two pictures a second
    for (let i = 0; ; i++) {
      const off = await p.evaluate(sel => {
        const l = document.querySelector('[data-testid=spotlight]')?.getBoundingClientRect(), t = document.querySelector(sel)?.getBoundingClientRect();
        return l && t ? [l.left + l.width / 2 - t.left - t.width / 2, l.top + l.height / 2 - t.top - t.height / 2] : null;
      }, sel);
      if (off && Math.hypot(...off) < 6) return true;
      if (i >= tries) { if (tries) console.log(`${sel}: light off by ${JSON.stringify(off)}`); return false; }
      await nap(250);
    }
  };
  const units = (team, type) => p.evaluate((team, type) => __ewDebug.unitList.filter(u => u.team === team && (!type || u.type === type) && u.health > 0).map(u => ({ id: u.id, orders: u.orders, x: Math.round(u.position.x), y: Math.round(u.position.y) })), team, type);
  const CARD = t => `[data-unit="${t}"][data-team="WEST"]`;
  // Pause first: at a handful of frames a second a marching man is gone before the click lands
  const paused = on => p.evaluate(on => { const b = [...document.querySelectorAll('button')].find(b => /^(Pause|Resume)$/i.test(b.textContent.trim())); if (/resume/i.test(b.textContent) !== on) b.click(); }, on);
  const clickMan = async () => {
    await paused(true);
    await nap(400);
    for (let i = 0; i < 8 && !await p.$('[data-order=hold]'); i++) { const l = await light(); if (l) await p.mouse.click(l.x, l.y); await nap(600); }
  };

  // 1: buy
  await opens('buy');
  check(await lit(CARD('SOLDIER')), 'the light is not on the rifle squad');
  await nap(2500);
  check((await now()).id === 'buy', 'the first lesson went by without the recruit doing anything');
  await p.click(CARD('SOLDIER'));
  await learnt('buy');

  // 2: click a man where the light is, then Hold
  await opens('hold');
  const men = await units('WEST', 'SOLDIER'), ring = await light();
  check(men.length === 3 && ring && ring.w === 52, 'the light is not on one of the men: ' + JSON.stringify({ men, ring }));
  await clickMan();
  check(await lit('[data-order=hold]'), 'a man is selected, but the light is not on Hold');
  await p.click('[data-order=hold]').catch(() => check(false, 'a click where the light was selected nobody'));
  await paused(false);
  await learnt('hold');
  check((await units('WEST', 'SOLDIER')).every(u => u.orders === 'hold'), 'the squad did not get the order');

  // 3: turn the view
  await opens('look');
  await p.mouse.move(700, 420);
  await p.mouse.down({ button: 'right' });
  await p.mouse.move(860, 440, { steps: 8 });
  await p.mouse.up({ button: 'right' });
  await learnt('look');
  // The view comes back and stays: it used to swing away again on what was left of the turn
  await p.evaluate(() => __ewCam.reset());
  await nap(900);
  const az = await p.evaluate(() => __ewCam.state().az);
  check(Math.abs(az) < 0.01, `the view was reset, and is turned by ${az.toFixed(2)} a second later`);

  // 4: the flag
  await opens('flag');
  check(!(await units('EAST')).length, 'somebody commands the East: ' + JSON.stringify(await units('EAST')));
  if (!await p.$('[data-order=advance]')) await clickMan();
  check(await lit('[data-order=advance]'), 'the light is not on Attack');
  await p.click('[data-order=advance]').catch(() => check(false, 'no Attack button'));
  await paused(false);
  await p.keyboard.press('Escape');
  const inCircle = () => p.evaluate(() => __ewDebug.unitList.filter(u => u.team === 'WEST' && Math.hypot(u.position.x - 400, u.position.y - 275) < 45).length);
  for (let i = 0; i < 80 && !await inCircle(); i++) { await p.evaluate(() => { __ewDebug.fastForward(15); }); await nap(150); }
  check(await inCircle() > 0, 'the squad never got to the flag');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-circle.png` });
  await clickMan();
  check(await lit('[data-order=hold]'), 'a man stands in the circle, but the light is not on Hold');
  await p.click('[data-order=hold]').catch(() => check(false, 'nobody in the circle could be selected'));
  await paused(false);
  await learnt('flag', 40);

  // 5: a tank. The first one is let through on purpose
  await opens('tank');
  await p.waitForFunction(() => __ewDebug.unitList.some(u => u.team === 'EAST' && u.type === 'TANK'), { timeout: 20000 }).catch(() => check(false, 'no tank came'));
  check(await lit(CARD('HELICOPTER')), 'the light is not on the helicopter');
  const first = (await units('EAST', 'TANK'))[0]?.id;
  for (let i = 0; i < 60 && (await units('EAST', 'TANK')).some(u => u.id === first); i++) { await p.evaluate(() => { __ewDebug.fastForward(60); }); await nap(120); }
  await nap(600);
  const after = await now(), got = await p.evaluate(() => __ewDebug.score?.EAST ?? null);
  check(after.id === 'tank' && !after.learnt, `the tank got through, and the sergeant calls it learnt (${JSON.stringify(after)}, East has ${got})`);
  await p.waitForFunction(id => __ewDebug.unitList.some(u => u.team === 'EAST' && u.type === 'TANK' && u.id !== id), { timeout: 30000 }, first).catch(() => check(false, 'the tank got through, and no other followed'));
  check(/got through/.test((await now()).line), 'no word about the tank that got through');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-again.png` });
  await p.click(CARD('HELICOPTER')); await p.click(CARD('HELICOPTER'));
  await learnt('tank', 40);

  // 6: the air strike
  await opens('strike');
  check(await lit(CARD('AIRSTRIKE')), 'the light is not on the airstrike');
  await p.click(CARD('AIRSTRIKE'));
  await nap(500);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-armed.png` });
  let l = await light();
  for (let i = 0; i < 80 && l?.w !== 52; i++) { await nap(250); l = await light(); }
  check(l && l.w === 52, 'the strike is armed, but no light shows where');
  await p.mouse.click(l?.x ?? 900, l?.y ?? 420);
  await learnt('strike');

  // 7: F, and shoot the truck from the seat. The tank is bought for it, and the
  // helicopters stay out of it, or they are quicker
  await opens('wheel');
  await p.waitForFunction(() => __ewDebug.unitList.some(u => u.team === 'EAST' && u.type === 'TRANSPORT' && u.health > 0), { timeout: 20000 }).catch(() => check(false, 'no truck came'));
  await p.evaluate(() => { __ewDebug.kill('WEST'); });
  check(await lit(CARD('TANK')), 'nobody left to drive, and the light is not on the tank: ' + JSON.stringify(await units('WEST')));
  await p.click(CARD('TANK'));
  check(await lit('[data-testid=take-wheel]'), 'the light is not on the Drive button');
  await p.keyboard.press('KeyF');
  await p.waitForSelector('[data-testid=driver-seat]', { timeout: 20000 }).catch(() => check(false, 'F takes no wheel in Boot Camp'));
  await nap(1500);
  await p.mouse.move(640, 420);
  await p.mouse.down();
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-driving.png` });
  for (let i = 0; i < 160 && (await now())?.id === 'wheel' && !(await now()).learnt; i++) {
    await p.evaluate(() => {
      const c = __ewDebug.chase, u = c && __ewDebug.unitList.find(u => u.id === c.id), t = __ewDebug.unitList.find(u => u.team === 'EAST' && u.health > 0);
      if (u && t) {
        const off = Math.atan2(t.position.y - u.position.y, t.position.x - u.position.x) - c.yaw;
        window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: Math.max(-200, Math.min(200, off / 0.0024)), movementY: 0 }));
      }
      __ewDebug.fastForward(12);
    });
    await nap(200);
  }
  await p.mouse.up();
  await learnt('wheel');
  await p.keyboard.press('KeyF');

  // 8: five points
  await opens('score');
  // Whoever survived the strike may sit in a house and shoot: buy as long as the light says so
  for (let i = 0; i < 80 && (await now())?.id === 'score' && !(await now()).learnt; i++) {
    if (await lit(CARD('TANK'), 0)) await p.click(CARD('TANK'));
    await p.evaluate(() => { __ewDebug.fastForward(60); });
    await nap(250);
  }
  await learnt('score');

  // The medal, once
  for (let i = 0; i < 80 && !await p.$('[data-testid=bootcamp-passed]'); i++) { await p.evaluate(() => { __ewDebug.fastForward(30); }); await nap(200); }
  check(!!await p.$('[data-testid=bootcamp-passed]'), 'eight lessons learnt, and no end');
  await nap(2600);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/camp-passed.png` });
  const rec = () => p.evaluate(() => JSON.parse(localStorage.getItem('ewv-career') || 'null'));
  const c1 = await rec();
  check(c1 && c1.medals.join() === 'boot-camp' && c1.battles === 0 && c1.xp === 75, 'the record after passing: ' + JSON.stringify(c1));
  const prefs = await p.evaluate(() => JSON.parse(localStorage.getItem('ewv-prefs')));
  check(JSON.stringify(prefs) === JSON.stringify(PREFS), 'Boot Camp rewrote the saved settings: ' + JSON.stringify(prefs));

  // Then somebody shoots back
  const drillTick = await p.evaluate(() => __ewDebug.fastForward(0).tick);
  await p.click('[data-testid=bootcamp-fight]');
  await p.waitForFunction(t => !document.querySelector('[data-testid=bootcamp-passed]') && window.__ewDebug.fastForward(0).tick < t, { timeout: 60000 }, drillTick); // the new battle's clock, or the drill gets fast-forwarded
  await p.evaluate(() => { __ewDebug.fastForward(1200); });
  await nap(800);
  const real = await p.evaluate(() => ({ chip: [...document.querySelectorAll('button')].find(x => /^CPU /.test(x.textContent))?.textContent, camp: !!document.querySelector('[data-testid=bootcamp]'), east: __ewDebug.roster().filter(u => u.team === 'EAST').length }));
  check(real.chip === 'CPU EASY' && !real.camp && real.east > 0, 'the first battle: ' + JSON.stringify(real));

  // Second time round: a returning player finds the way in, and it pays nothing
  await p.evaluate(() => localStorage.setItem('ewv-career', JSON.stringify({ ...JSON.parse(localStorage.getItem('ewv-career')), battles: 3 })));
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('[data-testid=bootcamp-btn]', { timeout: 60000 }).catch(() => check(false, 'a returning player has no way into Boot Camp'));
  await p.click('[data-testid=bootcamp-btn]');
  await p.waitForSelector('[data-testid=bootcamp-skip]', { timeout: 60000 });
  for (let i = 0; i < 12 && !await p.$('[data-testid=bootcamp-passed]'); i++) { await p.evaluate(() => document.querySelector('[data-testid=bootcamp-skip]')?.click()); await nap(400); }
  check(!!await p.$('[data-testid=bootcamp-passed]'), 'skipping every lesson does not end the course');
  const c2 = await rec();
  check(c2.xp === 75 && c2.medals.length === 1, 'passing again paid again: ' + JSON.stringify(c2));

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL\n' + [...fails, e.message].join('\n')); process.exit(1); });
