/**
 * Taking the wheel: a player drives one of their own units by hand.
 *
 * What each assertion would have to see to fail:
 *   - F that takes no wheel, or a camera that stays on the map.
 *   - W that does not move the tank, or moves it while its army holds only
 *     because the stance let go of it.
 *   - A gun that fires at what it likes instead of where the driver looks: the
 *     nearer enemy stands off to the side, and the one looked at has to die.
 *   - Wheels that swim: the river has to stop a jeep wherever there is no bridge.
 *   - A seat that survives its unit, or a view that does not come back.
 *   - On a phone: a thumb that does not drive, or a trigger that cannot be held
 *     while the same finger aims.
 *   - A peer that drives the other side's units, or sends nonsense for a stick.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 720 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' })); });
  await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene && window.__ewCam?.state(), { timeout: 60000 });
  const helm = () => p.evaluate(() => __ewDebug.helm.WEST);
  const unit = id => p.evaluate(id => __ewDebug.unitList.find(u => u.id === id) ?? null, id);
  const eye = () => p.evaluate(() => ({ y: __ewCamObj.position.y, x: __ewCamObj.position.x, z: __ewCamObj.position.z, fov: __ewCamObj.fov }));
  const until = (f, ms, ...a) => p.waitForFunction(f, { timeout: ms, polling: 100 }, ...a).then(() => true, () => false);

  // ── Climb in, and drive while the army stands ─────────────────────────────
  await p.evaluate(() => { __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); __ewDebug.spawn('WEST', 'SOLDIER', 90, 120); __ewDebug.spawn('WEST', 'TANK', 90, 380); });
  await wait(700);
  const home = await eye();
  await p.keyboard.press('KeyF');
  check(await until(() => !!__ewDebug.helm.WEST.id && document.querySelector('[data-testid="driver-seat"]'), 8000), 'F did not take the wheel');
  const id = (await helm()).id;
  check((await unit(id))?.type === 'TANK', 'with nobody selected F should pick the tank over the rifleman');
  await until(() => Math.abs(__ewCamObj.fov - 58) < 0.1, 15000);
  const chase = await eye(), start = await unit(id);
  check(chase.y < 90 && Math.hypot(chase.x - start.position.x, chase.z - start.position.y) < 130, `the camera does not ride along: ${JSON.stringify(chase)}`);
  // A software renderer draws a dozen frames a second, so the sim is wound on by ticks
  // and only once the key has reached the seat, which takes a busy machine a while
  const leaning = on => until(on => !!(__ewDebug.helm.WEST.mx || __ewDebug.helm.WEST.my) === on, 15000, on);
  const hold = async (key, ticks) => { await p.keyboard.down(key); await leaning(true); await p.evaluate(n => { __ewDebug.fastForward(n); }, ticks); await p.keyboard.up(key); await leaning(false); await wait(400); };
  await hold('KeyW', 60);
  const driven = await unit(id);
  out.drove = [Math.round(driven.position.x - start.position.x), Math.round(driven.position.y - start.position.y)];
  check(out.drove[0] > 25 && Math.abs(out.drove[1]) < 15, `W moved the tank by ${out.drove}`);
  await hold('KeyA', 30);
  check((await unit(id)).position.y < driven.position.y - 12, 'A did not take it to the left');

  // ── The gun shoots where the driver looks ─────────────────────────────────
  await p.evaluate(() => { __ewDebug.kill('WEST'); }); await wait(300);
  check(await until(() => !!document.querySelector('[data-testid="seat-lost"]'), 5000), 'the seat outlived its tank');
  check(await until(() => !document.querySelector('[data-testid="driver-seat"]'), 8000), 'nobody left to drive, and still no way back to the map');
  await until(() => Math.abs(__ewCamObj.fov - 45) < 0.1, 15000);
  await wait(500);
  const back = await eye();
  check(Math.hypot(back.x - home.x, back.y - home.y, back.z - home.z) < 3 && Math.abs(back.fov - home.fov) < 0.5, `the view did not come back: ${JSON.stringify([home, back])}`);

  await p.evaluate(() => { __ewDebug.flatten(); __ewDebug.spawn('WEST', 'TANK', 200, 250); __ewDebug.spawn('EAST', 'BUNKER', 300, 250); __ewDebug.spawn('EAST', 'JEEP', 290, 330); });
  await wait(600);
  await p.keyboard.press('KeyF');
  await until(() => !!__ewDebug.helm.WEST.id, 8000);
  await wait(900);
  out.before = await p.evaluate(() => __ewDebug.helm.WEST.mark);
  // The jeep is 42 degrees to the right: bring the sights onto it with the mouse
  await p.evaluate(async () => {
    const want = Math.atan2(80, 90);
    for (let i = 0; i < 60; i++) {
      const off = want - __ewDebug.chase.yaw;
      if (Math.abs(off) < 0.02) break;
      window.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', movementX: Math.round(Math.max(-60, Math.min(60, off / 0.0024))), movementY: 0 }));
      await new Promise(r => setTimeout(r, 120));
    }
  });
  await wait(300);
  const jeep = await p.evaluate(() => __ewDebug.unitList.find(u => u.type === 'JEEP').id);
  const sights = await helm();
  out.sights = { aim: sights.aim, onJeep: sights.mark === jeep };
  check(out.sights.onJeep, `the jeep is not in the sights: ${JSON.stringify(sights)}`);
  check(out.before !== jeep, 'the jeep was in the sights before anybody looked at it');
  const box = await (await p.$('[data-testid="driver-seat"]')).boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  check(await until(() => !__ewDebug.unitList.some(u => u.type === 'JEEP' && u.health > 0), 25000), 'the jeep in the sights survived the gun');
  await p.mouse.up();
  const after = await p.evaluate(() => ({ kills: __ewDebug.helm.WEST.kills, bunker: __ewDebug.unitList.find(u => u.type === 'BUNKER') }));
  out.kills = after.kills;
  check(after.kills === 1, `kills from the seat: ${after.kills}`);
  await p.keyboard.press('KeyF');
  check(await until(() => !__ewDebug.helm.WEST.id && !document.querySelector('[data-testid="driver-seat"]'), 8000), 'F did not get out');
  await p.evaluate(() => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); });

  // ── Wheels do not swim ────────────────────────────────────────────────────
  const page2 = await b.newPage();
  page2.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await page2.setRequestInterception(true);
  page2.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  // On this seed the countryside has no river; the desert has its wadi
  await page2.evaluateOnNewDocument(() => localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' })));
  await page2.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await page2.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await page2.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await page2.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
  out.swim = await page2.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), d = () => __ewDebug;
    d().stance('WEST', 'hold');
    // A stretch of bank with no bridge near it
    const seg = d().riverSegs.find(s => s.y > 60 && s.y < 420 && !d().bridges.some(b => Math.abs(b.y - s.y) < 40));
    if (!seg) return { noBank: [d().riverSegs, d().bridges] };
    const x0 = seg.x - 70;
    d().spawn('WEST', 'JEEP', x0, seg.y); await wait(400);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', key: 'f', bubbles: true })); await wait(800);
    const id = d().helm.WEST.id;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })); await wait(300);
    d().fastForward(900); await wait(200);
    const u = d().unitList.find(u => u.id === id);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true }));
    return { from: Math.round(x0), at: Math.round(u.position.x), bank: Math.round(seg.x - 26), far: Math.round(seg.x + 26), y: Math.round(u.position.y) };
  });
  check(out.swim.at > out.swim.from + 15 && out.swim.at < out.swim.far, `the jeep should stop at the bank: ${JSON.stringify(out.swim)}`);

  // ── Two thumbs ────────────────────────────────────────────────────────────
  const phone = await b.newPage();
  phone.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await phone.setRequestInterception(true);
  phone.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await phone.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true, isLandscape: true });
  await phone.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await phone.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /DEPLOY/i.test(b.textContent)), { timeout: 60000 });
  await phone.evaluate(() => [...document.querySelectorAll('button')].find(x => /DEPLOY/i.test(x.textContent)).click());
  await phone.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
  await phone.evaluate(() => { __ewDebug.spawn('WEST', 'TANK', 200, 250); });
  await wait(600);
  await phone.evaluate(() => document.querySelector('[data-testid="take-wheel"]').click());
  await phone.waitForSelector('[data-testid="seat-fire"]', { timeout: 20000 });
  await phone.waitForFunction(() => !!__ewDebug.helm.WEST.id && __ewDebug.chase, { timeout: 20000 });
  const seat = await (await phone.$('[data-testid="driver-seat"]')).boundingBox(), red = await (await phone.$('[data-testid="seat-fire"]')).boundingBox();
  const cdp = await phone.createCDPSession();
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const left = { x: seat.x + 90, y: seat.y + seat.height - 80, id: 1 }, pushed = { ...left, y: left.y - 45 }, right = { x: red.x + red.width / 2, y: red.y + red.height / 2, id: 2 };
  const yaw = await phone.evaluate(() => __ewDebug.chase.yaw);
  await touch('touchStart', left); await touch('touchMove', pushed); await touch('touchStart', pushed, right); await touch('touchMove', pushed, { ...right, x: right.x - 60 });
  await wait(1200);
  const held = await phone.evaluate(() => ({ ...__ewDebug.helm.WEST, yaw: __ewDebug.chase.yaw }));
  await touch('touchEnd');
  await wait(1200);
  const freed = await phone.evaluate(() => __ewDebug.helm.WEST);
  out.thumbs = { push: Math.round(Math.hypot(held.mx, held.my)), fire: held.fire, turned: +(held.yaw - yaw).toFixed(2) };
  check(out.thumbs.push > 90 && held.fire && out.thumbs.turned < -0.3, `two thumbs: ${JSON.stringify(out.thumbs)}`);
  check(!freed.mx && !freed.my && !freed.fire, `fingers off, and it goes on: ${JSON.stringify(freed)}`);

  // ── A peer only drives its own side, and only with a real stick ───────────
  out.peer = await p.evaluate(async () => {
    const { peerMayIssue } = __ewDebug;
    const stick = { kind: 'stick', team: 'EAST', mx: 0, my: 99, aim: -3000, reach: 200, fire: true };
    return {
      ok: peerMayIssue(stick, 'EAST') && peerMayIssue({ kind: 'wheel', team: 'EAST', id: null }, 'EAST') && peerMayIssue({ kind: 'wheel', team: 'EAST', id: 'a' }, 'EAST'),
      bad: [{ ...stick, team: 'WEST' }, { ...stick, mx: 5000 }, { ...stick, mx: 99, my: 99 }, { ...stick, aim: NaN }, { ...stick, aim: 1.5 }, { ...stick, reach: -4 }, { ...stick, fire: 1 }, { kind: 'wheel', team: 'EAST', id: 7 }].filter(c => peerMayIssue(c, 'EAST')).length,
    };
  });
  check(out.peer.ok, 'an honest driver is turned away');
  check(out.peer.bad === 0, `${out.peer.bad} crooked sticks got through`);

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 6).join('\n')); process.exit(1); });
