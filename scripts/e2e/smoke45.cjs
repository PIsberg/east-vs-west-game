/**
 * Units face where they drive, guns point where they shoot, soldiers do what
 * they are doing, and the dead fall over.
 *
 * What each assertion would have to see to fail:
 *   - A hull that keeps looking at the enemy's edge while the unit drives
 *     somewhere else (every ground unit did), or East's turned the wrong way
 *     because its units stand in a frame turned about.
 *   - A tank that fires at a flanker without traversing its turret.
 *   - A soldier who runs on the spot while he stands and shoots.
 *   - A fallen soldier or a burnt-out tank drawn as a box instead of the model.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 720 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' })); });
  await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });

  const out = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const off = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    // Which way +X of a node looks on the map
    const looks = o => { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return Math.atan2(e[2], e[0]); };
    const hull = id => __ewScene.getObjectByName('hull:' + id);
    const unit = (team, type) => __ewDebug.unitList.find(u => u.team === team && u.type === type && u.health > 0);
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const r = f(); if (r) return r; await wait(100); } return null; };
    const r = {};
    __ewDebug.flatten();

    // Falling back: the hull has to come round to the way it drives
    for (const team of ['WEST', 'EAST']) {
      __ewDebug.stance(team, 'retreat');
      __ewDebug.spawn(team, 'JEEP', 400, 200);
      const home = team === 'WEST' ? Math.PI : 0;
      r['back' + team] = !!await until(() => { const u = unit(team, 'JEEP'); return u && hull(u.id) && off(looks(hull(u.id)), home) < 0.3; }, 20000);
      __ewDebug.kill(team); await wait(400);
    }

    // A tank told to hold, shot at from the side: the turret goes there, the hull stays
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    __ewDebug.spawn('WEST', 'TANK', 300, 200); __ewDebug.spawn('EAST', 'BUNKER', 322, 262); // sideways distance counts double for reach
    r.turret = await until(() => {
      const u = unit('WEST', 'TANK'), h = u && hull(u.id), t = h?.getObjectByName('TurretPivot');
      if (!t || u.aim === undefined) return null;
      const gun = looks(t) + Math.PI; // the model's barrel points along its -X
      return off(gun, u.aim) < 0.25 && off(looks(h), 0) < 0.3 && off(u.aim, 0) > 1 ? { aim: +u.aim.toFixed(2) } : null;
    }, 30000);
    __ewDebug.kill('EAST'); __ewDebug.kill('WEST'); await wait(400);

    // A rifleman who stands and shoots
    const clips = new Set();
    __ewDebug.spawn('WEST', 'SOLDIER', 300, 250); __ewDebug.spawn('EAST', 'BUNKER', 380, 250);
    r.stands = !!await until(() => {
      const u = unit('WEST', 'SOLDIER'), h = u && hull(u.id); let clip = null;
      h?.traverse(o => { clip ??= o.userData.clip; });
      if (clip) clips.add(clip);
      return clip === 'CharacterArmature|Idle_Gun_Shoot' && off(looks(h), u.aim) < 0.3;
    }, 20000);
    r.clips = [...clips];
    __ewDebug.kill('EAST'); __ewDebug.kill('WEST'); await wait(700);

    // The dead: skinned models on the ground, not boxes
    __ewDebug.spawn('EAST', 'SOLDIER', 560, 250); __ewDebug.spawn('EAST', 'TANK', 600, 330); await wait(900);
    const at = unit('EAST', 'SOLDIER').position, tk = unit('EAST', 'TANK').position;
    const pos = { s: { ...at }, t: { ...tk } };
    __ewDebug.kill('EAST');
    const skinnedAt = q => { let n = 0; __ewScene.traverse(o => { if (o.isSkinnedMesh) { let g = o; while (g) { if (Math.hypot(g.position.x - q.x, g.position.z - q.y) < 14) { n++; break; } g = g.parent; } } }); return n; };
    r.fallen = await until(() => !unit('EAST', 'SOLDIER') && skinnedAt(pos.s), 15000);
    r.hulk = await until(() => __ewDebug.wrecks.length && skinnedAt(pos.t), 15000);
    return r;
  });
  check(out.backWEST, "West's jeep falls back without turning round");
  check(out.backEAST, "East's jeep falls back without turning round");
  check(out.turret, 'the tank never brought its turret to bear on a target beside it');
  check(out.stands, 'the rifleman never stood and shot; clips seen: ' + out.clips.join(', '));
  check(out.fallen > 0, 'no fallen soldier where one died');
  check(out.hulk > 0, 'no burnt-out tank model where one died');

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
