/**
 * The men on foot: they really run, they look like what they are, and they shoot
 * from where their gun is.
 *
 * What each assertion would have to see to fail:
 *   - A man who slides over the field in one frozen pose. The start of his clip was
 *     computed from the third character of his id, and the first ids of a battle
 *     have one or two: time NaN, no step ever taken. And a medic's pace counted as standing.
 *   - Boots that slide: a run cycle that takes no notice of how fast he gets on.
 *   - A rifleman who does not go down on a knee when told to hold, does not shoulder
 *     his rifle to shoot, does not lower the bayonet to charge, or throws a grenade
 *     without moving an arm.
 *   - Hands that are not on the gun: the poses are worked out by us (soldier.ts).
 *   - A sniper who stands about, never works his bolt, keeps his side's colour when the
 *     rules say he is hidden, or stands up to die.
 *   - A kit that costs draw calls. It is sewn into the one skinned mesh.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1100, height: 700 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' }) })) localStorage.setItem(k, v); });
  await p.goto(BASE + '?seed=7', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });

  const out = await p.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), r = {};
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await wait(15); } return null; };
    const men = (team, type) => __ewDebug.roster().filter(u => u.team === team && (!type || u.type === type));
    const hull = id => __ewScene.getObjectByName('hull:' + id);
    const clip = id => { let c = null; hull(id)?.traverse(o => { c ??= o.userData.clip; }); return c; };
    const bone = (id, n) => hull(id)?.getObjectByName(n);
    const at = o => { if (!o) throw new Error('nothing there after: ' + JSON.stringify(r)); o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
    const apart = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    const clear = async () => { await until(() => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); return !__ewDebug.roster().length; }, 9000); }; // a medic brings them back otherwise
    __ewDebug.setWeather('clear', 600);
    __ewDebug.flatten();
    __ewDebug.stance('WEST', 'advance'); __ewDebug.stance('EAST', 'hold');

    // Every kind of man on foot walks with his legs, from the first one on the field on
    r.frozen = [];
    const FOOT = ['SOLDIER', 'SNIPER', 'SPECIAL_FORCES', 'FLAMETHROWER', 'MEDIC', 'ENGINEER', 'MORTAR'];
    FOOT.forEach((t, i) => __ewDebug.spawn('WEST', t, 90, 130 + i * 42));
    await until(() => FOOT.every(t => men('WEST', t)[0] && bone(men('WEST', t)[0].id, 'LowerLegL')), 20000);
    const seen = {}, from = {};
    for (const t of FOOT) from[t] = men('WEST', t)[0].x;
    for (let i = 0; i < 60; i++) { await wait(90); for (const t of FOOT) { const u = men('WEST', t)[0], l = u && bone(u.id, 'LowerLegL'); if (l) (seen[t] ??= []).push(l.quaternion.x); } }
    for (const t of FOOT) { const v = seen[t] ?? [0]; const u = men('WEST', t)[0], went = u ? u.x - from[t] : 0; if (Math.max(...v) - Math.min(...v) < 0.15) r.frozen.push(t + ' went ' + went.toFixed(0) + ' ' + (u && clip(u.id)) + ' ' + v.slice(0, 4).map(n => n.toFixed(3)).join()); }
    r.ids = men('WEST').map(u => u.id.length);

    // One mesh, whatever he carries
    const s = men('WEST', 'SOLDIER')[0]; let meshes = 0;
    hull(s.id).traverse(o => { if (o.isMesh && o.visible && (() => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; })()) meshes++; });
    r.meshes = meshes;
    // While the boot is on the ground, the ground does not move under it
    const slide = [];
    let was = null;
    for (let i = 0; i < 150; i++) {
      await new Promise(q => requestAnimationFrame(q));
      const f = ['FootL', 'FootR'].map(n => at(bone(s.id, n))), x = at(hull(s.id))[0];
      if (was) f.forEach((q, k) => { const low = Math.min(f[0][1], f[1][1]); if (x > was.x + 0.05 && q[1] < low + 0.1 && was.f[k][1] < low + 0.35) slide.push((q[0] - was.f[k][0]) / (x - was.x)); });
      was = { f, x };
    }
    slide.sort((a, c) => a - c);
    r.slide = slide.length ? +slide[slide.length >> 1].toFixed(2) : null; // 0: planted, 1: carried along like a statue
    await clear();

    // The poses of a rifleman, and both hands on the rifle in each of them
    r.hands = {};
    const grip = (id, name) => { const g = bone(id, 'Gun'), w = at(bone(id, 'WristR')), l = at(bone(id, 'WristL')), k = at(g); r.hands[name] = [+apart(w, k).toFixed(1), +apart(l, k).toFixed(1)]; };
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.spawn('WEST', 'SOLDIER', 250, 312);
    const id = await until(() => men('WEST')[0]?.id && hull(men('WEST')[0].id) && men('WEST')[0].id, 5000);
    r.stands = await until(() => ['Stand', 'Kneel'].includes(clip(id)) && clip(id), 5000);
    const up = bone(id, 'Head') && at(bone(id, 'Head'))[1];
    __ewDebug.order('WEST', [id], 'hold');
    r.kneels = !!await until(() => clip(id) === 'Kneel' && at(bone(id, 'Head'))[1] < up - 3, 8000);
    grip(id, 'Kneel');
    __ewDebug.spawn('EAST', 'TRANSPORT', 340, 312); // a lorry does not shoot back
    r.kneelFire = !!await until(() => clip(id) === 'KneelFire', 15000);
    await wait(250); grip(id, 'KneelFire');
    __ewDebug.order('WEST', [id], null);
    __ewDebug.stance('WEST', 'advance');
    r.runFire = !!await until(() => /RunFire|^Fire/.test(clip(id)), 8000);
    __ewDebug.ability('WEST', [id], 'charge');
    r.charge = !!await until(() => clip(id) === 'Charge', 5000);
    await wait(200); grip(id, 'Charge');
    await clear();

    // A grenade is thrown with the arm. A crowd within reach is worth one, and medics do not shoot
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.spawn('WEST', 'SOLDIER', 250, 312);
    const g = await until(() => men('WEST')[0]?.id, 5000);
    for (let i = 0; i < 4; i++) __ewDebug.spawn('EAST', 'MEDIC', 312 + (i % 2) * 7, 304 + i * 5);
    let high = 0;
    r.throws = !!await until(() => { if (!men('WEST').length) __ewDebug.spawn('WEST', 'SOLDIER', 250, 312); const u = men('WEST')[0]; if (!u || clip(u.id) !== 'Throw') return false; high = Math.max(high, at(bone(u.id, 'WristR'))[1] - at(bone(u.id, 'Chest'))[1]); return high > 2; }, 30000);
    r.high = +high.toFixed(1);
    await clear();

    // The sniper: on his belly wherever he stops, the bolt after every shot, and among trees his side's colour goes
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.spawn('WEST', 'SNIPER', 250, 312);
    const sn = await until(() => men('WEST')[0] && hull(men('WEST')[0].id) && men('WEST')[0].id, 5000);
    r.prone = !!await until(() => clip(sn) === 'Prone' && at(bone(sn, 'Head'))[1] - at(hull(sn))[1] < 7, 10000);
    __ewDebug.spawn('EAST', 'TRANSPORT', 430, 312);
    await until(() => (men('WEST')[0]?.cooldown ?? 0) > 100, 15000);
    const reach = []; // the hand leaves the grip and comes back to it
    await until(() => { const u = men('WEST')[0]; if (!u) return true; reach.push(apart(at(bone(sn, 'WristR')), at(bone(sn, 'Gun')))); return u.cooldown < 40; }, 15000);
    r.bolt = [Math.min(...reach), Math.max(...reach), reach[reach.length - 1]].map(n => +n.toFixed(1));
    grip(sn, 'Prone');
    r.turned = men('WEST')[0] ? clip(sn) : 'dead';
    __ewDebug.kill('EAST');
    const paint = () => { let v = null; hull(sn).traverse(o => { if (o.isSkinnedMesh) v = o.material.userData.paint.value; }); return v; };
    r.paint = [paint()];
    __ewDebug.plant('tree', 256, 300);
    await until(() => __ewDebug.camouflaged > 0, 20000);
    await until(() => paint() < 0.3, 6000);
    r.paint.push(paint());
    // and shot there, he does not get up to fall
    let top = 0;
    __ewDebug.kill('WEST');
    await until(() => { let body = null; __ewScene.traverse(o => { if (o.name === 'Head' && o.parent) { let q = o, live = false; while (q) { if (/^hull:/.test(q.name)) live = true; q = q.parent; } if (!live) body = o; } }); if (body) top = Math.max(top, at(body)[1]); return false; }, 1500);
    r.falls = +top.toFixed(1);
    return r;
  });
  check(!out.frozen.length, 'slides over the field in a frozen pose: ' + out.frozen.join(' | '));
  check(out.meshes === 1, 'a rifleman is ' + out.meshes + ' meshes');
  check(out.slide !== null && Math.abs(out.slide) < 0.45, 'his boots slide: ' + out.slide + ' of his own speed');
  check(out.stands, 'no pose for standing about');
  check(out.kneels, 'told to hold, he does not take a knee');
  check(out.kneelFire, 'does not shoot from the knee');
  check(out.runFire, 'does not shoulder the rifle to shoot');
  check(out.charge, 'charges without lowering the bayonet');
  check(out.throws, 'throws a grenade without an arm going up');
  check(out.prone, 'the sniper does not lie down where he stops');
  check(out.bolt[1] > 1.6 && out.bolt[2] < 1.4, 'the sniper does not work his bolt: ' + out.bolt);
  check(out.paint[0] > 0.7 && out.paint[1] < 0.3, 'a sniper hidden among trees shows his colours: ' + out.paint);
  check(out.falls > 0 && out.falls < 9, 'hit on his belly, he gets up to fall: ' + out.falls);
  for (const [pose, [right, left]] of Object.entries(out.hands)) check(right < 1.6 && left < 4.6, `${pose}: hands ${right} and ${left} from the trigger`);
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
