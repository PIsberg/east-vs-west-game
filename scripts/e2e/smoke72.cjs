/**
 * What floats and what flies (components/machines.ts), with a river under it. Broken
 * before this test or while it was written:
 *   - The gunboat lay on the river without moving, fired without a turn of its gun, and
 *     was simply gone when it was lost.
 */
const field = require('./field.cjs');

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
}, { map: 'ARCHIPELAGO' });
