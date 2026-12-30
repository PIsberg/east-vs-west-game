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
 *   - A commando whose barrels stand still while he fires, whose rounds
 *     leave one at a time, or who comes to attention before he falls.
 *   - A flamer whose stream falls short of the man he burns, goes on after the last one is
 *     dead, or whose hose hangs in the air.
 *   - A medic who mends somebody without looking at him or moving a hand, whose crosses
 *     rise over his own head, or who goes on when everybody is well. And one who kneels
 *     down with every other step on his way: his speed pulses with every fourth tick.
 *   - An engineer who does every job with the same empty hands: a torch and his mask down
 *     for a machine, a hammer for a bridge, and a charge one can see coming.
 *   - A mortar that floats beside its man, or one he has set up while he walks; a crew that
 *     sits there while it fires, and a bomb that lies flat in the air.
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
    // Three times as long as it takes: in a full suite the battle runs at a third of its speed
    const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms * 3) { const v = f(); if (v) return v; await wait(15); } return null; };
    const men = (team, type) => __ewDebug.roster().filter(u => u.team === team && (!type || u.type === type));
    const hull = id => __ewScene.getObjectByName('hull:' + id);
    const clip = id => { let c = null; hull(id)?.traverse(o => { c ??= o.userData.clip; }); return c; };
    const bone = (id, n) => hull(id)?.getObjectByName(n);
    const at = o => { if (!o) throw new Error('nothing there after: ' + JSON.stringify(r)); o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
    const apart = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);
    const clear = async () => { await until(() => { __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); return !__ewDebug.roster().length; }, 9000); }; // a medic brings them back otherwise
    __ewDebug.setWeather('clear', 600);
    // The engineer at a bridge, while there still is one
    const span = __ewDebug.bridges.find(b => !b.natural);
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.spawn('EAST', 'MISSILE_STRIKE', span.x, span.y);
    for (let i = 0; i < 40 && !__ewDebug.bridges.some(b => b.state === 'broken'); i++) { __ewDebug.fastForward(20); await wait(30); }
    __ewDebug.spawn('WEST', 'ENGINEER', span.x - 48, span.y);
    await until(() => { const m = men('WEST', 'ENGINEER')[0]; return m && bone(m.id, 'ToolHammer'); }, 6000);
    const smith = men('WEST', 'ENGINEER')[0].id, blows = [];
    r.mends = !!await until(() => clip(smith) === 'Mend', 12000);
    await wait(500);
    for (const t = Date.now(); Date.now() - t < 2500;) { await wait(20); if (clip(smith) === 'Mend') blows.push([at(bone(smith, 'ToolHammer'))[1], apart(at(bone(smith, 'ToolHammer')), at(bone(smith, 'WristR')))]); }
    r.hammer = [Math.max(...blows.map(b => b[0])) - Math.min(...blows.map(b => b[0])), Math.max(...blows.map(b => b[1]))].map(n => +n.toFixed(1));
    await clear();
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
    { const m = men('WEST', 'MEDIC')[0]; r.case = [clip(m.id), +apart(at(bone(m.id, 'WristL')), at(bone(m.id, 'Gun'))).toFixed(1)]; } // he puts it down to kneel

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
    await until(() => (men('WEST')[0]?.cooldown ?? 0) > 100, 40000);
    const reach = []; // the hand leaves the grip and comes back to it
    await until(() => { const u = men('WEST')[0]; if (!u) return true; reach.push(apart(at(bone(sn, 'WristR')), at(bone(sn, 'Gun')))); return u.cooldown < 40; }, 60000);
    r.bolt = [Math.min(...reach), Math.max(...reach), reach[reach.length - 1]].map(n => +n.toFixed(1));
    grip(sn, 'Prone');
    r.turned = men('WEST')[0] ? clip(sn) : 'dead';
    __ewDebug.kill('EAST');
    const paint = () => { let v = null; hull(sn).traverse(o => { if (o.isSkinnedMesh) v = o.material.userData.paint.value; }); return v; };
    r.paint = [paint()];
    __ewDebug.plant('tree', 256, 300);
    __ewDebug.fastForward(450); // seen after a shot for 150 ticks, then 240 to vanish: on a busy machine half a minute
    await until(() => paint() < 0.3, 15000);
    r.paint.push(paint());
    // and shot there, he does not get up to fall
    let top = 0;
    __ewDebug.kill('WEST');
    await until(() => { let body = null; __ewScene.traverse(o => { if (o.name === 'Head' && o.parent) { let q = o, live = false; while (q) { if (/^hull:/.test(q.name)) live = true; q = q.parent; } if (!live) body = o; } }); if (body) top = Math.max(top, at(body)[1]); return false; }, 1500);
    r.falls = +top.toFixed(1);
    await clear();

    // The commando: from the hip, the barrels turning while he pours it out
    __ewDebug.flatten(); // the sniper's tree
    __ewDebug.stance('WEST', 'hold');
    __ewDebug.spawn('WEST', 'SPECIAL_FORCES', 250, 312);
    const co = await until(() => men('WEST')[0] && hull(men('WEST')[0].id) && men('WEST')[0].id, 5000);
    // the most the barrels turn in one of the next pictures
    const turns = async () => { let most = 0, was = null; for (let i = 0; i < 12; i++) { await new Promise(q => requestAnimationFrame(q)); const z = bone(co, 'Spin').rotation.z; if (was !== null) most = Math.max(most, Math.abs(z - was)); was = z; } return +most.toFixed(2); };
    await until(() => /Stand|Kneel/.test(clip(co)), 5000);
    r.spin = [await turns()];
    for (const y of [300, 312, 324]) __ewDebug.spawn('EAST', 'TRANSPORT', 365, y); // he reaches 140
    const rounds = __ewScene.getObjectByName('rounds');
    r.string = 0;
    r.hip = !!await until(() => /Fire$/.test(clip(co)) && men('WEST')[0]?.cooldown > 0, 15000);
    for (const t = Date.now(); r.string < 3 && Date.now() - t < 6000;) { await new Promise(q => requestAnimationFrame(q)); r.string = Math.max(r.string, rounds.count); }
    r.spin.push(await turns());
    grip(co, 'Hip');
    // How far the gun points up or down, before he is hit and in the first pictures of his fall
    const dip = g => { g.updateWorldMatrix(true, false); const e = g.matrixWorld.elements; return +(e[9] / Math.hypot(e[8], e[9], e[10])).toFixed(2); };
    const bodies = () => { const l = []; __ewScene.traverse(o => { if (o.name === 'Gun') { let q = o; while (q && !/^hull:/.test(q.name)) q = q.parent; if (!q) l.push(o); } }); return l; };
    r.dip = [dip(bone(co, 'Gun'))];
    const before = new Set(bodies()); // the ones who fell earlier
    __ewDebug.kill('WEST');
    await until(() => { const g = bodies().find(o => !before.has(o)); if (g) r.dip.push(dip(g)); return !!g; }, 4000);
    await clear();

    // The flamer: a stream as long as it is far to whoever he burns, out of a hose that hangs together
    __ewDebug.spawn('WEST', 'FLAMETHROWER', 250, 312);
    const fl = await until(() => men('WEST')[0] && bone(men('WEST')[0].id, 'Gun') && men('WEST')[0].id, 5000);
    const fire = __ewScene.getObjectByName('fire');
    // Streaks have a width of their own; how far ahead of him is the farthest?
    const far = () => { const M = fire.instanceMatrix.array, D = fire.geometry.getAttribute('aData').array, x0 = at(hull(fl))[0]; let most = 0; for (let i = 0; i < fire.count; i++) if (D[i * 4 + 3] > 0) most = Math.max(most, M[i * 16 + 12] - x0); return most; };
    await until(() => /Stand|Kneel/.test(clip(fl)), 5000);
    r.stream = [far()];
    __ewDebug.spawn('EAST', 'TRANSPORT', 338, 312); // 88 away, he reaches 100
    r.pours = !!await until(() => /Fire$/.test(clip(fl)), 15000);
    let most = 0;
    await until(() => { most = Math.max(most, far()); return most > 80; }, 8000);
    r.stream.push(most);
    grip(fl, 'Pour');
    r.hose = +apart(at(bone(fl, 'Link14')), at(bone(fl, 'Gun'))).toFixed(1);
    __ewDebug.kill('EAST');
    r.stream.push(await until(() => far() === 0 && 'dry', 12000));
    const bangs = __ewDebug.fxStats.fireballs;
    __ewDebug.kill('WEST');
    r.bang = !!await until(() => __ewDebug.fxStats.fireballs > bangs, 5000);
    await clear();

    // The medic: down on a knee beside the wounded man, eyes on him, and what he throws gets there
    const heads = id => { const h = hull(id); h.updateWorldMatrix(true, false); const e = h.matrixWorld.elements; return Math.atan2(e[2], e[0]); };
    const puffs = __ewScene.getObjectByName('particles');
    const crosses = () => { const M = puffs.instanceMatrix.array, A = puffs.geometry.getAttribute('aAlpha').array, l = []; for (let i = 0; i < puffs.count; i++) if (A[i] > 2) l.push([M[i * 16 + 12], M[i * 16 + 14]]); return l; };
    __ewDebug.spawn('WEST', 'MEDIC', 250, 312); __ewDebug.spawn('WEST', 'TANK', 236, 341); // behind his back, near enough to stay where he is; a rifleman is well again after two dressings
    await until(() => men('WEST').length === 2 && bone(men('WEST', 'MEDIC')[0].id, 'Gun'), 5000);
    const [doc, hurt] = ['MEDIC', 'TANK'].map(t => men('WEST', t)[0]);
    await until(() => /Stand|Kneel/.test(clip(doc.id)), 5000);
    __ewDebug.hurt('WEST', 0.4);
    r.tends = !!await until(() => clip(doc.id) === 'Treat', 8000);
    const down = Date.now();
    const spots = [], hand = [];
    r.eyes = 9;
    // Under load five seconds may not hold a single throw: on until his hand has moved
    for (const t = Date.now(); Date.now() - t < (Math.max(...hand) - Math.min(...hand) > 2 ? 5000 : 25000);) {
      await wait(20);
      if (clip(doc.id) !== 'Treat') continue;
      const want = Math.atan2(hurt.y - doc.y, hurt.x - doc.x), d = heads(doc.id) - want;
      r.eyes = Math.min(r.eyes, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))));
      if (Date.now() - down > 900) hand.push(at(bone(doc.id, 'WristR'))[1]); // not on his way down
      spots.push(...crosses());
    }
    r.eyes = +r.eyes.toFixed(2); r.hand = +(Math.max(...hand) - Math.min(...hand)).toFixed(1);
    r.over = [spots.filter(c => Math.hypot(c[0] - hurt.x, c[1] - hurt.y) < 16).length, spots.filter(c => Math.hypot(c[0] - doc.x, c[1] - doc.y) < 16).length];
    __ewDebug.hurt('WEST', 1);
    r.rests = !!await until(() => /Stand|Kneel/.test(clip(doc.id)), 15000);
    await clear();
    // The engineer and a tank that has been through a lot, then a mine, then a bunker
    const brow = id => { const h = bone(id, 'Head'), m = bone(id, 'ToolMask'); return apart(at(h), at(m)); };
    __ewDebug.spawn('WEST', 'ENGINEER', 250, 312);
    await until(() => { const m = men('WEST', 'ENGINEER')[0]; return m && bone(m.id, 'ToolTorch') && clip(m.id); }, 5000);
    const fitter = men('WEST', 'ENGINEER')[0].id;
    await wait(400);
    const arcs = () => { let on = 0; __ewScene.traverse(o => { if (o.name === 'arc' && o.visible) on++; }); return on; };
    const maskUp = at(bone(fitter, 'ToolMask'))[1] - at(bone(fitter, 'Head'))[1], darkBefore = arcs();
    __ewDebug.spawn('WEST', 'TANK', 285, 316);
    r.welds = !!await until(() => { __ewDebug.hurt('WEST', 0.5); return clip(fitter) === 'Weld'; }, 8000);
    await wait(500);
    let lit = 0;
    for (let i = 0; i < 25; i++) { __ewDebug.hurt('WEST', 0.5); await wait(30); lit += arcs(); }
    r.torch = [apart(at(bone(fitter, 'ToolTorch')), at(bone(fitter, 'WristR'))), maskUp - (at(bone(fitter, 'ToolMask'))[1] - at(bone(fitter, 'Head'))[1])].map(n => +n.toFixed(1));
    r.arc = [darkBefore, lit];
    __ewDebug.hurt('WEST', 1);
    r.puts = !!await until(() => clip(fitter) !== 'Weld' && !arcs(), 9000);
    __ewDebug.spawn('EAST', 'MINE_TANK', 228, 338); // well away from the tank, or that one finds it
    r.mine = !!await until(() => clip(fitter) === 'Mine', 6000);
    await until(() => clip(fitter) !== 'Mine', 9000);
    await clear(); // the tank would have the bunker before he does
    __ewDebug.spawn('WEST', 'ENGINEER', 250, 312); __ewDebug.spawn('EAST', 'BUNKER', 290, 300);
    await until(() => { const m = men('WEST', 'ENGINEER')[0]; return m && clip(m.id); }, 5000);
    __ewDebug.ability('WEST', men('WEST').map(u => u.id), 'c4');
    const bag = () => __ewScene.getObjectByName('satchel');
    r.bag = !!await until(bag, 6000);
    await until(() => __ewDebug.c4[0]?.fuse < 200, 9000);
    r.bag = r.bag && bag() ? at(bag()).map(n => +n.toFixed(1)) : null;
    __ewDebug.fastForward(210);
    r.bagGone = !!await until(() => !bag(), 5000);
    await clear();
    // The mortar: on his shoulder, then on the ground, and round and round with every shot
    {
      __ewDebug.stance('WEST', 'advance');
      __ewDebug.spawn('WEST', 'MORTAR', 200, 225);
      await until(() => { const m = men('WEST', 'MORTAR')[0]; return m && bone(m.id, 'ToolBomb') && clip(m.id) === 'Walk'; }, 6000);
      const crew = men('WEST', 'MORTAR')[0].id, tube = () => at(bone(crew, 'Gun')), top = () => bone(crew, 'Gun').localToWorld(new (at.V ??= __ewScene.position.constructor)(0, 0, 0.0092)).toArray();
      await wait(400);
      r.carried = [clip(crew), +(tube()[1] - at(bone(crew, 'WristL'))[1]).toFixed(1)];
      __ewDebug.spawn('EAST', 'TRANSPORT', 420, 225);
      await until(() => clip(crew) === 'Serve', 9000);
      await until(() => tube()[1] < 2.5 && at(bone(crew, 'ToolPlate'))[1] < 1, 5000);
      r.stood = [+tube()[1].toFixed(1), +at(bone(crew, 'ToolPlate'))[1].toFixed(1)];
      const serves = [], rounds = __ewScene.getObjectByName('rounds'), nose = [];
      for (let shots = 0, was = 0, t = Date.now(); shots < 3 && Date.now() - t < 40000;) {
        await wait(15);
        const c = men('WEST', 'MORTAR')[0].cooldown;
        if (c > was) { shots++; if (serves.length) serves[serves.length - 1].push('shot'); }
        was = c;
        serves.push([apart(at(bone(crew, 'ToolBomb')), top()), at(bone(crew, 'Head'))[1], c]);
        const M = rounds.instanceMatrix.array;
        if (rounds.count) nose.push(M[1] / Math.hypot(M[0], M[1], M[2]));
      }
      const early = serves.filter(s => s[2] > 135 && s[2] < 165), late = serves.filter(s => s[2] > 2 && s[2] < 14);
      r.serve = [Math.min(...late.map(s => s[0])), Math.min(...early.map(s => s[0])), Math.min(...late.map(s => s[1])) - Math.min(...early.map(s => s[1]))].map(n => +n.toFixed(1));
      r.nose = [Math.max(...nose), Math.min(...nose)].map(n => +n.toFixed(2));
      __ewDebug.stance('WEST', 'hold');
      await clear();
    }
    __ewDebug.spawn('WEST', 'MEDIC', 250, 312); __ewDebug.spawn('WEST', 'TANK', 338, 312); // this one he has to go to
    await until(() => { const m = men('WEST', 'MEDIC')[0]; return m && bone(m.id, 'Gun'); }, 5000);
    const nurse = men('WEST', 'MEDIC')[0].id, poses = [];
    __ewDebug.hurt('WEST', 0.4);
    await until(() => men('WEST', 'MEDIC')[0].x > 258, 9000);
    await until(() => { __ewDebug.hurt('WEST', 0.4); poses.push(clip(nurse)); return men('WEST', 'MEDIC')[0].x > 272; }, 12000);
    r.treads = [poses.filter(c => c !== 'Walk').length, poses.length, +men('WEST', 'MEDIC')[0].x.toFixed(0)];
    await clear();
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
  check(out.hip && out.spin[0] < 0.02 && out.spin[1] > 0.2, 'the barrels do not turn with the shooting: ' + out.spin);
  check(out.string >= 3, 'a minigun that fires single rounds: ' + out.string);
  check(out.dip.length === 2 && out.dip[1] > -0.45, 'comes to attention before he falls: ' + out.dip);
  check(out.pours && out.stream[0] === 0 && out.stream[1] > 80 && out.stream[1] < 115, 'the flamer\'s stream does not reach the man he burns: ' + out.stream);
  check(out.stream[2] === 'dry', 'the flamer goes on pouring when nobody is left');
  check(out.hose < 3.4, 'the hose ends in the air, ' + out.hose + ' from the lance');
  check(out.bang, 'nothing happens to the tanks on his back');
  check(out.case[1] < 1.5, 'the medic\'s case hangs in the air: ' + out.case);
  check(out.tends && out.eyes < 0.4, 'the medic does not kneel to the wounded: ' + out.tends + ', looks ' + out.eyes + ' past him');
  check(out.hand > 2, 'the medic mends without moving a hand: ' + out.hand);
  check(out.over[0] > 0 && !out.over[1], 'the crosses rise in the wrong place: ' + out.over);
  check(out.mends && out.hammer[0] > 4 && out.hammer[1] < 1.5, 'the engineer does not hammer at the bridge: ' + out.mends + ' ' + out.hammer);
  check(out.welds && out.torch[0] < 1.5 && out.torch[1] > 1, 'the engineer does not weld with a torch in his hand and his mask down: ' + out.welds + ' ' + out.torch);
  check(!out.arc[0] && out.arc[1] > 5 && out.puts, 'the arc of the torch is on ' + out.arc[0] + ' before, ' + out.arc[1] + ' of 25 during, and goes out after: ' + out.puts);
  check(out.mine, 'the engineer does not kneel down to a mine');
  check(out.bag && Math.hypot(out.bag[0] - 290, out.bag[2] - 300) < 3 && out.bagGone, 'nobody sees the charge: ' + out.bag + ', gone ' + out.bagGone);
  check(out.carried[0] === 'Walk' && out.carried[1] > 3, 'the mortar does not ride on his shoulder: ' + out.carried);
  check(out.stood[0] < 3 && out.stood[1] < 1.5, 'the mortar does not stand on the ground: ' + out.stood);
  check(out.serve[0] < 2.5 && out.serve[1] > 4 && out.serve[2] > 0.8, 'the crew does not load: the bomb is ' + out.serve[0] + ' from the muzzle before a shot and ' + out.serve[1] + ' after, he ducks by ' + out.serve[2]);
  check(out.nose[0] > 0.3 && out.nose[1] < -0.3, 'a bomb flies flat: ' + out.nose);
  check(out.rests, 'the medic goes on when everybody is well');
  check(out.treads[2] > 270 && out.treads[1] > 8 && out.treads[0] / out.treads[1] < 0.1, 'the medic does not simply walk to the wounded: ' + out.treads);
  for (const [pose, [right, left]] of Object.entries(out.hands)) check(right < 1.6 && left < 4.6, `${pose}: hands ${right} and ${left} from the trigger`);
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
