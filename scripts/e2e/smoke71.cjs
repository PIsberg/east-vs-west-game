/**
 * What the machines do with themselves (components/machines.ts): one skinned mesh each,
 * and the joints in it tell what it is doing. Broken before this test or while it was
 * written:
 *   - A tank glided over the field on tracks that ran at one speed or not at all, its gun
 *     never came back from a shot, and with a track off it had both.
 *   - Both sides drove the same one, and both left the same hulk.
 */
const field = require('./field.cjs');
const rolls = (r, who, check) => check(r && Math.abs(r.wheel - r.on) < r.on * 0.15, `${who} slides: its wheels did not turn as far as it went: ${JSON.stringify(r)}`);

field({
  tank: async ({ wait, skip, until, men, hull, bone, clear, rolls }) => {
    __ewDebug.flatten(); // nobody up a hill, nobody hidden
    const tank = {}, rest = (id, n) => bone(id, n).position.x;
    tank.west = await rolls('WEST', 'TANK', 'Road2', 2.1); await clear();
    tank.east = await rolls('EAST', 'TANK', 'Road2', 2.45); await clear();
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    __ewDebug.spawn('WEST', 'TANK', 300, 200); __ewDebug.spawn('EAST', 'TANK', 700, 400);
    const W = await until(() => men('WEST')[0], 4000), E = men('EAST')[0];
    await until(() => bone(W.id, 'Barrel') && bone(E.id, 'Barrel'), 9000);
    const count = id => { let n = 0; hull(id).traverse(o => { if (o.name === 'Machine') n = o.geometry.getAttribute('position').count; }); return n; };
    tank.differ = count(W.id) !== count(E.id);
    await wait(500);
    const home = rest(W.id, 'Barrel'), crew = bone(W.id, 'Crew').scale.x;
    __ewDebug.spawn('EAST', 'BUNKER', 420, 200);
    let back = 0, nose = 0;
    await until(() => { back = Math.max(back, home - rest(W.id, 'Barrel')); nose = Math.max(nose, bone(W.id, 'Body').rotation.z); return back > 2 && nose > 0.015; }, 15000);
    tank.back = back; tank.nose = nose;
    tank.crew = [crew, !!await until(() => bone(W.id, 'Crew').scale.x < 0.1, 4000)];
    tank.home = !!await until(() => home - rest(W.id, 'Barrel') < 0.2, 6000);
    const track = () => [bone(W.id, 'RunR2').scale.x, bone(W.id, 'RunL2').scale.x, bone(W.id, 'Shed').scale.x].map(v => +v.toFixed(2)).join();
    tank.whole = track();
    __ewDebug.lame('WEST', 2500);
    tank.off = !!await until(() => track() === '0,1,1', 4000);
    for (let i = 0; i < 40 && !(tank.on = track() === '1,1,0'); i++) await skip(10); // not by the clock: on a slow machine these 2.5 seconds last a minute
    // Dead: the same machine, its turret off the ring
    const ring = bone(W.id, 'Turret').position.y;
    __ewDebug.kill('WEST'); __ewDebug.kill('EAST');
    tank.hulk = await until(() => { let n = 0; __ewScene.traverse(o => { if (o.name === 'Turret' && o.position.y > ring + 1) n++; }); return n > 1 ? n : 0; }, 9000);
    return tank;
  },
  artillery: async ({ wait, skip, until, men, bone, clear, rolls }) => {
    // What goes on between two shots, for both sides
    const out = {}, rest = (id, n) => bone(id, n).position.x;
    __ewDebug.flatten();
    for (const [team, foe, x] of [['WEST', 'EAST', 250], ['EAST', 'WEST', 550]]) {
      const g = out[team] = {};
      g.on = await rolls(team, 'ARTILLERY', 'Road2', team === 'WEST' ? 2.1 : 1.8, 12);
      await clear();
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'ARTILLERY', x, 300);
      const u = await until(() => men(team)[0], 4000);
      await until(() => bone(u.id, 'Gun'), 9000);
      await wait(300);
      const up = () => bone(u.id, 'Gun').rotation.z, spade = () => bone(u.id, 'Spade').rotation.z, stays = rest(u.id, 'Barrel');
      g.road = [up(), spade()];
      __ewDebug.spawn(foe, 'BUNKER', x + (team === 'WEST' ? 240 : -240), 300);
      g.back = 0;
      g.fires = !!await until(() => { g.back = Math.max(g.back, stays - rest(u.id, 'Barrel')); return g.back > 5; }, 20000);
      g.dug = !!await until(() => spade() > 2.3 && up() > 0.6, 4000);
      await skip(80);
      g.loads = !!await until(() => up() < 0.35 && bone(u.id, 'Shell').scale.x === 1, 6000);
      await skip(150);
      g.again = !!await until(() => up() > 0.6 && bone(u.id, 'Shell').scale.x < 0.1, 6000);
      g.crew = !!bone(u.id, 'Loader');
      await clear();
    }
    return out;
  },
  jeep: async ({ until, men, bone, clear, rolls }) => {
    // Who is in it, where its gun looks and its wheels point
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const j = out[team] = {}, s = team === 'WEST' ? 1 : -1, x = 400 - s * 150, foe = team === 'WEST' ? 'EAST' : 'WEST';
      j.on = await rolls(team, 'JEEP', 'Rear', 3);
      const id = men(team, 'JEEP')[0].id; await until(() => bone(id, 'Rider'), 9000);
      j.seat = bone(id, 'Rider').scale.x;
      __ewDebug.stance(team, 'retreat');
      j.steers = 0;
      await until(() => { j.steers = Math.max(j.steers, Math.abs(bone(id, 'SteerL')?.rotation.y ?? 0)); return j.steers > 0.25; }, 6000);
      await clear();
      // Somebody beside it (across the field counts double for a gun's reach): the gun goes there, the jeep does not
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'JEEP', x, 200); __ewDebug.spawn(foe, 'TRANSPORT', x + s * 5, 232);
      const u = await until(() => men(team)[0], 4000);
      j.swings = !!await until(() => Math.abs(bone(u.id, 'Turret')?.rotation.y ?? 0) > 1, 12000);
      await clear();
      __ewDebug.stance(team, 'advance');
      __ewDebug.spawn(team, 'JEEP', 400 - s * 300, 300); __ewDebug.spawn(team, 'ENGINEER', 400 - s * 285, 300);
      const v = men(team, 'JEEP')[0];
      j.rider = !!await until(() => bone(v.id, 'Rider')?.scale.x === 1 && !men(team, 'ENGINEER').length, 12000);
      await clear();
    }
    return out;
  },
  truck: async ({ until, men, bone, clear, rolls, skip }) => {
    // Every seat is a passenger, and the tailboard drops for them
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const k = out[team] = {}, s = team === 'WEST' ? 1 : -1, x = 400 - s * 300;
      k.on = await rolls(team, 'TRANSPORT', 'Rear', 3.3);
      await clear();
      const taken = id => [0, 1, 2, 3, 4, 5].filter(i => bone(id, 'Seat' + i)?.scale.x > 0.9).length;
      __ewDebug.stance(team, 'advance');
      __ewDebug.spawn(team, 'TRANSPORT', x, 300);
      const u = men(team)[0];
      await until(() => bone(u.id, 'Gate'), 9000);
      await skip(200); // so that nobody takes the first look at it for somebody getting in
      k.empty = [taken(u.id), bone(u.id, 'Gate').rotation.z];
      const at = men(team)[0], on = [];
      for (let i = 0; i < 4; i++) __ewDebug.spawn(team, 'ENGINEER', at.x + s * 8, at.y + i * 4);
      k.gate = 0;
      await until(() => { k.gate = Math.max(k.gate, bone(u.id, 'Gate').rotation.z); return taken(u.id) === 4; }, 12000);
      k.full = [taken(u.id), 4 - men(team, 'ENGINEER').length];
      await until(() => { k.gate = Math.max(k.gate, bone(u.id, 'Gate').rotation.z); return k.gate > 2; }, 3000);
      k.shut = false; // by ticks: a slow machine takes over half a minute for these seconds
      for (let i = 0; i < 80 && !(k.shut = bone(u.id, 'Gate').rotation.z < 0.1); i++) await skip(10);
      await clear();
    }
    return out;
  },
  apc: async ({ until, men, bone, clear, rolls, skip }) => {
    // Its squad is to be seen until it gets out, and the way out opens for it
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const a = out[team] = {}, west = team === 'WEST', s = west ? 1 : -1, foe = west ? 'EAST' : 'WEST';
      a.on = await rolls(team, 'APC', 'Road2', west ? 2.4 : 2.2, 25);
      await clear();
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'APC', 400 - s * 150, 200);
      const u = men(team, 'APC')[0];
      await until(() => bone(u.id, 'Ramp'), 9000);
      const seen = () => [0, 1, 2].filter(i => bone(u.id, 'Man' + i).scale.x > 0.9).length;
      const open = () => Math.abs(bone(u.id, 'Ramp').rotation[west ? 'z' : 'y']);
      await skip(20);
      a.before = [seen(), +open().toFixed(2), men(team, 'SOLDIER').length];
      __ewDebug.spawn(foe, 'TRANSPORT', 400 - s * 145, 232);
      a.drops = !!await until(() => open() > 1.5, 6000);
      a.after = [seen(), men(team, 'SOLDIER').length];
      a.swings = !!await until(() => Math.abs(bone(u.id, 'Turret').rotation.y) > 1, 9000);
      await skip(260);
      a.shut = !!await until(() => open() < 0.1, 9000);
      await clear();
    }
    return out;
  },
  flak: async ({ until, wait, men, bone, clear, rolls, skip }) => {
    // Its radar turns, its arms go up to what flies, and so do its missiles
    const out = {};
    __ewDebug.flatten();
    const rockets = () => { const l = []; __ewScene.traverse(o => { if (o.name === 'missile') l.push(o.position.y); }); return l; };
    for (const team of ['WEST', 'EAST']) {
      const a = out[team] = {}, west = team === 'WEST', s = west ? 1 : -1, foe = west ? 'EAST' : 'WEST', x = 400 - s * 150;
      a.on = await rolls(team, 'ANTI_AIR', 'Rear', west ? 3.5 : 2.9, 20);
      await clear();
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'ANTI_AIR', x, 300);
      const u = men(team)[0];
      await until(() => bone(u.id, 'Radar'), 9000);
      const was = bone(u.id, 'Radar').rotation.y;
      await skip(30);
      a.radar = bone(u.id, 'Radar').rotation.y - was;
      // Men on the ground: the guns come down to them and kick
      __ewDebug.spawn(foe, 'SOLDIER', x + s * 110, 300);
      a.down = !!await until(() => bone(u.id, 'Arms').rotation.z < 0.12, 3000);
      const home = bone(u.id, 'Guns').userData.x;
      a.kick = 0;
      for (let i = 0; i < 3 && a.kick < 0.5; i++) {
        __ewDebug.spawn(foe, 'SOLDIER', x + s * 110, 300);
        await until(() => { a.kick = Math.max(a.kick, home - bone(u.id, 'Guns').position.x); return a.kick > 0.5; }, 1500);
      }
      __ewDebug.kill(foe);
      // A bomber crosses, far above
      a.up = 0; a.climbs = 0;
      for (let i = 0; i < 4 && (a.climbs < 70 || a.up < 0.3); i++) {
        __ewDebug.spawn(foe, 'AIRSTRIKE', x, 300);
        await until(() => { a.up = Math.max(a.up, bone(u.id, 'Arms')?.rotation.z ?? 0); a.climbs = Math.max(a.climbs, ...rockets()); return a.climbs > 70 && a.up > 0.3; }, 3000);
      }
      await clear();
      await wait(300);
    }
    return out;
  },
  coil: async ({ until, wait, men, bone, clear, rolls, skip }) => {
    // It fills ring by ring, and with the bolt it goes dark. The bolt comes from its crown
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const c = out[team] = {}, west = team === 'WEST', s = west ? 1 : -1, foe = west ? 'EAST' : 'WEST', x = 400 - s * 150;
      c.on = await rolls(team, 'TESLA', 'Road2', west ? 2.5 : 2.1, 15);
      await clear();
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'TESLA', x, 300);
      const u = men(team)[0];
      await until(() => bone(u.id, 'Core'), 9000);
      const lit = () => [0, 1, 2, 3, 4].filter(i => bone(u.id, 'Ring' + i).scale.x > 0.5).length;
      await skip(10);
      c.full = lit();
      const crown = new Set(); let high = 0;
      c.sparks = !!await until(() => { for (const i of [0, 1, 2]) if (bone(u.id, 'Arc' + i).scale.x > 0.5) crown.add(i); return crown.size > 1; }, 9000);
      __ewDebug.spawn(foe, 'SOLDIER', x + s * 90, 300);
      const arc = () => { let a = null; __ewScene.traverse(o => { if (o.name === 'arc') a = o; }); return a; };
      const bolt = await until(() => arc() && lit() < 2 && { dark: lit(), arc: arc() }, 9000);
      c.dark = bolt ? bolt.dark : lit();
      if (bolt) { bolt.arc.geometry.computeBoundingBox(); const b = bolt.arc.geometry.boundingBox; high = b.max.y - b.min.y; c.long = b.max.x - b.min.x; }
      c.high = high;
      __ewDebug.kill(foe);
      const steps = [];
      for (let i = 0; i < 40 && lit() < 5; i++) { await skip(6); steps.push(lit()); }
      c.steps = steps.filter((n, i) => n !== steps[i - 1]).join('');
      await clear();
    }
    return out;
  },
  bunker: async ({ until, men, bone, hull, clear, skip }) => {
    // Poured between planks, then the roof, then the gun. A rifle in the slit for every man in it
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const k = out[team] = {}, s = team === 'WEST' ? 1 : -1, foe = team === 'WEST' ? 'EAST' : 'WEST', x = 400 - s * 150;
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'BUNKER', x, 300);
      const u = men(team)[0];
      await until(() => bone(u.id, 'Walls'), 9000);
      const see = () => ({ wall: +bone(u.id, 'Walls').scale.y.toFixed(2), roof: +(bone(u.id, 'Roof').scale.x).toFixed(1), planks: +bone(u.id, 'Planks').scale.x.toFixed(1), gun: +bone(u.id, 'Turret').scale.x.toFixed(1) });
      await skip(10); k.dug = see();
      await skip(300); k.half = see();
      await skip(420);
      await until(() => see().gun === 1, 4000); k.done = see();
      const seen = () => [0, 1, 2, 3].filter(i => bone(u.id, 'Man' + i).scale.x > 0.9).length;
      k.empty = seen();
      for (const dy of [-12, 0, 12]) __ewDebug.spawn(team, 'SOLDIER', x - s * 24, 300 + dy);
      const came = men(team, 'SOLDIER').length;
      for (let i = 0; i < 40 && men(team, 'SOLDIER').length; i++) await skip(15);
      await skip(2); k.manned = [seen(), came - men(team, 'SOLDIER').length];
      let n = 0; hull(u.id).traverse(o => { if (o.isMesh || o.isSprite) n++; }); k.meshes = n;
      // Somebody off to its side
      __ewDebug.spawn(foe, 'TRANSPORT', x + s * 60, 380);
      k.swings = !!await until(() => Math.abs(bone(u.id, 'Turret').rotation.y) > 0.7, 5000);
      await clear();
    }
    return out;
  },
  mines: async ({ until, men, hull, bone, at, clear, skip }) => {
    // Laid, dug in, live. And then somebody comes
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    const out = {};
    for (const type of ['MINE_PERSONAL', 'MINE_TANK']) for (const team of ['WEST', 'EAST']) {
      const m = out[team + ' ' + type] = {}, foe = team === 'WEST' ? 'EAST' : 'WEST';
      __ewDebug.spawn(team, type, 400, 300);
      const u = await until(() => men(team)[0], 4000), b = n => bone(u.id, n);
      await until(() => b('Mine'), 9000);
      await skip(1); // before its first picture it lies as it was built
      m.falls = b('Mine').position.y; m.early = b('Lamp').scale.x > 0.5; m.bare = b('Earth').scale.x;
      await skip(110);
      m.lies = b('Mine').position.y; m.earth = b('Earth').scale.x; m.meshes = 0; m.corners = 0;
      hull(u.id).traverse(o => { if (o.isMesh) { m.meshes++; m.corners = o.geometry.getAttribute('position').count; } });
      let on = 0; for (let i = 0; i < 80; i++) { await skip(3); if (b('Lamp').scale.x > 0.5) on++; }
      m.on = on;
      const bangs = __ewDebug.fxStats.fireballs, had = __ewDebug.particles;
      __ewDebug.spawn(foe, type === 'MINE_TANK' ? 'TANK' : 'SOLDIER', 412, 300);
      m.gone = !!await until(() => { __ewDebug.fastForward(1); return !men(team).length; }, 6000);
      await skip(2);
      m.bangs = __ewDebug.fxStats.fireballs - bangs; m.flies = __ewDebug.particles - had;
      await clear();
    }
    return out;
  },
}, {
  tank: (tank, check) => {
    rolls(tank.west, "West's tank", check); rolls(tank.east, "East's tank", check);
    for (const r of [tank.west, tank.east]) check(r && r.down < -0.3 && r.up > 0.3, 'the track does not lie still under it and come forward on top: ' + JSON.stringify(r));
    check(tank.differ, 'both sides drive the same tank');
    check(tank.back > 2 && tank.home, 'the barrel does not come back from a shot and go home: ' + tank.back);
    check(tank.nose > 0.015, 'the shot does not rock the hull: ' + tank.nose);
    check(tank.crew[0] === 1 && tank.crew[1], 'the commander does not look out before the fight and duck in it: ' + tank.crew);
    check(tank.whole === '1,1,0' && tank.off && tank.on, 'a thrown track is not off, on the ground, and back on: ' + [tank.whole, tank.off, tank.on]);
    check(tank.hulk > 1, 'two dead tanks left ' + tank.hulk + ' hulks with the turret off its ring');
  },
  artillery: (gun, check) => {
    for (const team of ['WEST', 'EAST']) {
      const g = gun[team];
      rolls(g.on, team + "'s artillery", check);
      check(g.road[0] < 0.12 && g.road[1] < 0.1, `${team}'s artillery does not travel with its tube down and its spade up: ${g.road}`);
      check(g.fires, `${team}'s tube does not fly back: ${g.back}`);
      check(g.dug, `${team}'s artillery fires without its spade in the ground or its tube up`);
      check(g.loads && g.again, `${team}'s tube does not come down for a shell and go up again: ${g.loads}, ${g.again}`);
    }
    check(gun.EAST.crew && !gun.WEST.crew, 'who stands at the gun: only the East works in the open');
  },
  jeep: (jeep, check) => {
    for (const team of ['WEST', 'EAST']) {
      const j = jeep[team];
      rolls(j.on, team + "'s jeep", check);
      check(j.steers > 0.25, `${team}'s jeep turns round without its front wheels: ${j.steers}`);
      check(j.swings, `${team}'s gunner does not swing the gun to somebody beside the jeep`);
      check(j.seat < 0.1 && j.rider, `the passenger in ${team}'s jeep: there before it picked him up (${j.seat}), seen after it did (${j.rider})`);
    }
  },
  truck: (truck, check) => {
    for (const team of ['WEST', 'EAST']) {
      const k = truck[team];
      rolls(k.on, team + "'s truck", check);
      check(k.empty[0] === 0 && k.empty[1] < 0.1, `${team}'s truck starts with somebody in it or its tailboard down: ${k.empty}`);
      check(k.full[0] === 4 && k.full[1] === 4, `${k.full[1]} men got into ${team}'s truck and ${k.full[0]} seats are taken`);
      check(k.gate > 2 && k.shut, `the tailboard of ${team}'s truck does not drop for them and shut again: ${k.gate}, ${k.shut}`);
    }
  },
  apc: (apc, check) => {
    for (const team of ['WEST', 'EAST']) {
      const a = apc[team];
      rolls(a.on, team + "'s APC", check);
      check(a.before.join() === '3,0,0', `${team}'s APC does not start with three men to be seen and its ramp up: ${a.before}`);
      check(a.drops && a.shut, `the ramp of ${team}'s APC does not drop for them and close again: ${a.drops}, ${a.shut}`);
      check(a.after.join() === '0,3', `after they got out, ${a.after[0]} are still on ${team}'s APC and ${a.after[1]} on the ground`);
      check(a.swings, `the turret of ${team}'s APC does not swing to somebody beside it`);
    }
  },
  flak: (flak, check) => {
    for (const team of ['WEST', 'EAST']) {
      const a = flak[team];
      rolls(a.on, team + "'s anti-air", check);
      check(Math.abs(a.radar) > 0.5, `the radar on ${team}'s anti-air does not turn: ${a.radar}`);
      check(a.down && a.kick > 0.5, `${team}'s anti-air does not lower its guns to men on the ground and fire them: ${a.down}, ${a.kick}`);
      check(a.up > 0.3, `${team}'s anti-air does not raise its arms to a bomber: ${a.up}`);
      check(a.climbs > 70, `its missiles pass under the bomber, which flies at 120: ${a.climbs}`);
    }
  },
  coil: (coil, check) => {
    for (const team of ['WEST', 'EAST']) {
      const c = coil[team];
      rolls(c.on, team + "'s coil", check);
      check(c.full === 5 && c.sparks, `${team}'s coil stands there full with ${c.full} of 5 rings lit, sparks: ${c.sparks}`);
      check(c.dark < 2, `${team}'s coil has struck and ${c.dark} rings are still lit`);
      check(c.long > 60 && c.high > 15, `the bolt does not come down from the crown to the man: ${c.long} long, ${c.high} high`);
      check(/2.*3.*4.*5$/.test(c.steps), `the rings of ${team}'s coil do not light one after the other: ${c.steps}`);
    }
  },
  bunker: (bunker, check) => {
    for (const team of ['WEST', 'EAST']) {
      const k = bunker[team];
      check(k.dug.wall < 0.2 && k.dug.planks === 1 && !k.dug.roof && !k.dug.gun, `${team}'s bunker does not begin as a building site: ${JSON.stringify(k.dug)}`);
      check(k.half.wall > 0.3 && k.half.wall < 0.95 && !k.half.gun, `the walls of ${team}'s bunker do not grow: ${JSON.stringify(k.half)}`);
      check(k.done.wall === 1 && k.done.roof === 1 && !k.done.planks && k.done.gun === 1, `${team}'s bunker does not end up with a roof, a gun and no planks: ${JSON.stringify(k.done)}`);
      check(k.empty === 0 && k.manned[0] === 3 && k.manned[1] === 3, `${k.manned[1]} men in ${team}'s bunker, ${k.manned[0]} rifles in the slit, and ${k.empty} when it was empty`);
      check(k.swings, `the gun on ${team}'s bunker does not turn`);
      check(k.meshes < 10, `${team}'s bunker is ${k.meshes} meshes`);
    }
  },
  mines: (mines, check) => {
    for (const [who, m] of Object.entries(mines)) {
      check(m.falls > 0.3 && m.lies < 0 && m.falls - m.lies > 1, `${who} is not dug in: from ${m.falls} to ${m.lies}`);
      check(m.bare < 0.3 && m.earth > 0.95, `the earth does not close round ${who}: ${m.bare} to ${m.earth}`);
      check(!m.early && m.on > 3 && m.on < 24, `the lamp of ${who} was on while it was laid (${m.early}) or does not blink: ${m.on} of 80`);
      check(m.meshes === 1, `${who} is ${m.meshes} meshes`);
      check(m.gone && m.bangs >= 1 && m.flies > 28, `${who} goes up (${m.gone}) with ${m.bangs} blasts and ${m.flies} things in the air`);
    }
    for (const t of ['MINE_PERSONAL', 'MINE_TANK']) check(mines['WEST ' + t].corners !== mines['EAST ' + t].corners, `both sides lay the same ${t}`);
  },
});
