/**
 * What floats and what flies (components/machines.ts), with a river under it. Broken
 * before this test or while it was written:
 *   - The gunboat lay on the river without moving, fired without a turn of its gun, and
 *     was simply gone when it was lost.
 *   - Helicopters flew level whatever they did, and a fighter over its target stood in
 *     the air and shook. Shot down, both were gone in the same tick.
 *   - The drone, sold as a flying bomb, slid sideways to its target and hung there firing
 *     rifle rounds until it was dead.
 */
const field = require('./field.cjs');

const flown = (fighter, check) => {
  for (const team of Object.keys(fighter)) {
    const f = fighter[team];
    check(f.wide > 40 && f.stood < 5, `${team}'s fighter stands in the air over its target: ${f.wide} wide, still in ${f.stood} of 49 pictures`);
    check(f.astern < 8, `${team}'s fighter flies tail first in ${f.astern} of 49 pictures`);
    check(f.bank > 0.5 && f.dive > 6, `${team}'s fighter comes round without leaning (${f.bank}) or diving (${f.dive})`);
    check(!f.rockets && f.atAir, `${team}'s fighter has ${f.rockets} missiles for an APC and ${f.atAir} for a drone`);
    check(f.falls.length > 5 && f.falls[0] > 30 && f.falls.at(-1) < 14, `${team}'s fighter is shot down and does not come down: ${f.falls}`);
  }
};

const fighter = async ({ until, men, bone, at, clear, skip }) => {
  // The rules hold a jet over its target, turning about with every tick. It has to be seen flying
  const out = {};
  __ewDebug.flatten();
  for (const team of ['WEST', 'EAST']) {
    const f = out[team] = {}, s = team === 'WEST' ? 1 : -1, foe = team === 'WEST' ? 'EAST' : 'WEST', x = 400 - s * 200;
    __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
    __ewDebug.spawn(foe, 'APC', x + s * 240, 300);
    __ewDebug.spawn(team, 'FIGHTER', x, 300);
    const u = men(team)[0], b = n => bone(u.id, n), missiles = () => { let n = 0; __ewScene.traverse(o => { if (o.name === 'missile') n++; }); return n; };
    await until(() => b('Body'), 9000);
    f.rockets = 0;
    for (let i = 0; i < 60; i++) { await skip(2); f.rockets += missiles(); } // on its way, cannon only
    const xs = [], ys = []; let stood = 0, astern = 0, was = null; f.bank = 0;
    for (let i = 0; i < 50; i++) {
      __ewDebug.hurt(foe, 0); await skip(3);
      const p = at(b('Body')), q = at(b('Burner')); xs.push(p[0]); ys.push(p[1]);
      f.bank = Math.max(f.bank, Math.abs(b('Body').rotation.x));
      if (was) { const d = [p[0] - was[0], p[2] - was[2]], l = Math.hypot(...d); if (l < 1) stood++; else if ((d[0] * (p[0] - q[0]) + d[1] * (p[2] - q[2])) < 0) astern++; }
      was = p;
      if (!men(foe).length) __ewDebug.spawn(foe, 'APC', x + s * 240, 300);
    }
    f.wide = Math.round(Math.max(...xs) - Math.min(...xs)); f.dive = Math.round(Math.max(...ys) - Math.min(...ys)); f.stood = stood; f.astern = astern;
    __ewDebug.kill(foe); await skip(4);
    f.atAir = 0;
    for (let k = 0; k < 10 && !f.atAir; k++) { __ewDebug.spawn(foe, 'DRONE', x + s * 380, 300); for (let i = 0; i < 45 && !f.atAir; i++) { await skip(1); f.atAir += missiles(); } }
    __ewDebug.kill(team);
    const wreck = await until(() => __ewScene.getObjectByName('downed:' + u.id), 6000);
    await skip(1); f.falls = [];
    if (wreck) for (let i = 0; i < 24 && wreck.parent; i++) { f.falls.push(Math.round(wreck.position.y)); await skip(6); }
    await clear();
  }
  return out;
};

field({
  boat: async ({ until, wait, men, bone, hull, at, clear, skip }) => {
    // At anchor in a river: rides it, leans away from its own shot, and goes under when it is lost
    const out = {}, S = __ewDebug.riverSegs, B = __ewDebug.bridges;
    const wet = S.filter(s => s.y > 200 && s.y < 400 && B.every(b => Math.abs(b.y - s.y) > 60 || Math.abs(b.x - s.x) > 90));
    for (const team of ['WEST', 'EAST']) {
      const g = out[team] = {}, s = team === 'WEST' ? 1 : -1, foe = team === 'WEST' ? 'EAST' : 'WEST', { x, y } = wet[Math.floor(wet.length / 2)];
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(team, 'GUNBOAT', x, y);
      const u = men(team)[0];
      await until(() => bone(u?.id, 'Hull'), 9000);
      const heaves = [], leans = [];
      for (let i = 0; i < 24; i++) { await skip(12); heaves.push(bone(u.id, 'Hull').position.y); leans.push(Math.abs(bone(u.id, 'Hull').rotation.x)); }
      g.heave = Math.max(...heaves) - Math.min(...heaves); g.rolls = Math.max(...leans); g.pose = +Math.max(...leans).toFixed(3);
      // Somebody abeam, and close: in the water it reaches 104 px, not the 260 it is sold with
      const b = men(team)[0];
      __ewDebug.spawn(foe, 'TRANSPORT', b.x + s * 14, b.y - 44);
      g.lean = 0; g.swing = 0;
      for (let i = 0; i < 70; i++) { await skip(3); g.lean = Math.max(g.lean, Math.abs(bone(u.id, 'Hull').rotation.x)); g.swing = Math.max(g.swing, Math.abs(Math.sin(bone(u.id, 'Turret').rotation.y))); }
      __ewDebug.kill(team);
      const gone = await until(() => __ewScene.getObjectByName('downed:' + u.id), 6000);
      g.sinks = !!gone;
      if (gone) { await skip(20); const from = gone.position.y; await skip(200); g.nose = gone.rotation.z; await skip(150); g.deep = from - gone.position.y; await skip(90); g.left = !!__ewScene.getObjectByName('downed:' + u.id); }
      await clear();
    }
    return out;
  },
  helicopter: async ({ until, wait, men, bone, clear, skip }) => {
    // Nose down to get anywhere, a lean while it circles, missiles that come down from it, and an end one can watch
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const h = out[team] = { nose: 0, lean: 0, from: 0, to: 99, spun: 0 }, s = team === 'WEST' ? 1 : -1, foe = team === 'WEST' ? 'EAST' : 'WEST', x = 400 - s * 330;
      __ewDebug.stance(team, 'advance'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(foe, 'TESLA', x + s * 420, 300);
      __ewDebug.spawn(team, 'HELICOPTER', x, 300);
      const u = men(team)[0], b = n => bone(u.id, n);
      await until(() => b('Rotor'), 9000);
      const turn = b('Rotor').rotation.y;
      for (let i = 0; i < 16; i++) { await skip(6); h.nose = Math.min(h.nose, b('Body').rotation.z); h.spun = Math.max(h.spun, Math.abs(b('Rotor').rotation.y - turn)); }
      for (let i = 0; i < 90 && (Math.abs(h.lean) < 0.12 || h.from < 25 || h.to > 20); i++) {
        await skip(4);
        h.lean = Math.max(h.lean, Math.abs(b('Body')?.rotation.x ?? 0));
        __ewScene.traverse(o => { if (o.name === 'missile') { h.from = Math.max(h.from, o.position.y); h.to = Math.min(h.to, o.position.y); } });
        if (!men(foe).length) __ewDebug.spawn(foe, 'TESLA', x + s * 420, 300);
      }
      __ewDebug.kill(team, 'HELICOPTER');
      const wreck = await until(() => __ewScene.getObjectByName('downed:' + u.id), 6000);
      h.falls = [];
      await skip(1);
      if (wreck) for (let i = 0; i < 24 && wreck.parent; i++) { h.falls.push(Math.round(wreck.position.y)); h.turned = Math.abs(wreck.rotation.y); await skip(6); }
      h.gone = !__ewScene.getObjectByName('downed:' + u.id);
      await clear();
    }
    return out;
  },
  fighterWest: fighter.toString().replace("['WEST', 'EAST']", "['WEST']"), fighterEast: fighter.toString().replace("['WEST', 'EAST']", "['EAST']"), // together they take longer than one call may
  drone: async ({ until, men, bone, at, clear, skip }) => {
    // It flies to its target, hangs over it and lets go of one bomb after another
    const out = {};
    __ewDebug.flatten();
    for (const team of ['WEST', 'EAST']) {
      const f = out[team] = {}, s = team === 'WEST' ? 1 : -1, foe = team === 'WEST' ? 'EAST' : 'WEST', x = 400 - s * 150;
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      __ewDebug.spawn(foe, 'TANK', x + s * 170, 360);
      __ewDebug.spawn(team, 'DRONE', x, 240);
      const u = men(team)[0], b = n => bone(u.id, n);
      await until(() => b('Body'), 9000);
      f.tips = 0; f.ahead = 1; let was = null; const blades = new Set();
      for (let i = 0; i < 12; i++) {
        await skip(3);
        const p = at(b('Body')), e = at(b('Eye')), l = at(b('Lamp'));
        f.tips = Math.min(f.tips, b('Body').rotation.z); blades.add(b('Prop0').rotation.y.toFixed(2));
        if (was && i > 6) { const d = [p[0] - was[0], p[2] - was[2]], n = [e[0] - l[0], e[2] - l[2]]; f.ahead = Math.min(f.ahead, (d[0] * n[0] + d[1] * n[1]) / Math.hypot(...d) / Math.hypot(...n)); }
        was = p;
      }
      f.blades = blades.size;
      await until(() => { __ewDebug.fastForward(4); const t = men(foe)[0], m = men(team)[0]; return t && m && Math.hypot(t.x - m.x, t.y - m.y) < 6; }, 9000);
      await skip(20);
      const bangs = __ewDebug.fxStats.fireballs, high = []; let away = 0, back = 0, looks = 0;
      for (let i = 0; i < 40; i++) {
        __ewDebug.hurt(foe, 1); await skip(3); // or its target is gone before it has shown everything
        const k = b('Bomb').scale.x; if (k < 0.05) away++; if (k > 0.9) back++;
        looks = Math.min(looks, b('Eye').rotation.z); high.push(at(b('Body'))[1]);
      }
      f.bangs = __ewDebug.fxStats.fireballs - bangs; f.away = away; f.back = back; f.looks = looks; f.hop = Math.max(...high) - Math.min(...high);
      __ewDebug.kill(team);
      const wreck = await until(() => __ewScene.getObjectByName('downed:' + u.id), 6000);
      await skip(1); f.falls = [];
      if (wreck) for (let i = 0; i < 24 && wreck.parent; i++) { f.falls.push(Math.round(wreck.position.y)); await skip(4); }
      await clear();
    }
    return out;
  },
}, {
  boat: (boat, check) => {
    for (const team of ['WEST', 'EAST']) {
      const g = boat[team];
      check(g.heave > 0.5, `${team}'s boat lies on the river like a brick: ${g.heave}`);
      check(g.swing > 0.7, `the gun on ${team}'s boat does not swing: ${g.swing}`);
      check(g.lean > g.rolls + 0.02, `${team}'s boat does not lean when its gun goes off: ${g.lean}, and ${g.rolls} before`);
      check(g.sinks && g.nose > 0.3 && g.deep > 15 && !g.left, `${team}'s boat does not go under: ${g.sinks}, nose up ${g.nose}, ${g.deep} deep, still there ${g.left}`);
    }
  },
  helicopter: (helicopter, check) => {
    for (const team of ['WEST', 'EAST']) {
      const h = helicopter[team];
      check(h.spun > 0.05, `the rotor of ${team}'s helicopter stands still`);
      check(h.nose < -0.12, `${team}'s helicopter does not put its nose down to go: ${h.nose}`);
      check(h.lean > 0.08, `${team}'s helicopter does not lean into its circling: ${h.lean}`);
      check(h.from > 25 && h.to < 20, `its missiles do not come down from where it is: ${h.from} to ${h.to}`);
      check(h.falls.length > 5 && h.falls[0] > 25 && h.falls.at(-1) < 12 && h.gone, `${team}'s helicopter is shot down and does not come down: ${h.falls}, gone ${h.gone}`);
    }
  },
  fighterWest: flown, fighterEast: flown,
  drone: (drone, check) => {
    for (const team of ['WEST', 'EAST']) {
      const f = drone[team];
      check(f.tips < -0.2, `${team}'s drone flies level: ${f.tips}`);
      check(f.ahead > 0.7, `${team}'s drone does not look where it flies: ${f.ahead}`);
      check(f.blades > 6, `${team}'s drone hangs from blades that stand still`);
      check(f.bangs >= 2 && f.away > 2 && f.back > 2, `${team}'s drone has let go of ${f.bangs} bombs in 120 ticks, its rack was empty ${f.away} and full ${f.back} times out of 40`);
      check(f.looks < -0.9, `${team}'s drone does not look down at its target: ${f.looks}`);
      check(f.hop > 1.5, `${team}'s drone does not feel a bomb go: ${f.hop}`);
      check(f.falls.length > 4 && f.falls[0] > 20 && f.falls.at(-1) < 14, `${team}'s drone is shot down and does not come down: ${f.falls}`);
    }
  },
}, { map: 'ARCHIPELAGO' });
