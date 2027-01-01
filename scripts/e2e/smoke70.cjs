/**
 * The specialists on foot: each has a tool, and one can see what he does with it.
 *
 * What each assertion would have to see to fail:
 *   - A medic who mends somebody without looking at him or moving a hand, whose crosses
 *     rise over his own head, or who goes on when everybody is well. And one who kneels
 *     down with every other step on his way: his speed pulses with every fourth tick.
 *   - An engineer who does every job with the same empty hands: a torch and his mask down
 *     for a machine, a hammer for a bridge, and a charge one can see coming.
 *   - A mortar that floats beside its man, or one he has set up while he walks; a crew that
 *     sits there while it fires, and a bomb that lies flat in the air.
 *   - Paratroopers who appear out of thin air instead of coming out of their plane, stand to
 *     attention under the canopy, or take it along when they run off.
 */
const field = require('./field.cjs');

// One call into the page per man: all of them in one took three of the four minutes it may last
field({
  bridge: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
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
    return r;
  },
  medic: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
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
    return r;
  },
  engineer: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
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
    r.puts = !!await until(() => { __ewDebug.fastForward(2); return clip(fitter) !== 'Weld' && !arcs(); }, 9000);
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
    return r;
  },
  mortar: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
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
      for (let shots = 0, was = 0, t = Date.now(); shots < 3 && Date.now() - t < 90000;) {
        await skip(men('WEST', 'MORTAR')[0].cooldown > 16 ? 1 : 0); // a slow machine has a slow battle; and his bones have to be as new as his cooldown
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
    return r;
  },
  drop: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    // The drop: out of the plane, down under silk, over the shoulder and off
    {
      __ewDebug.stance('WEST', 'advance');
      const silk = __ewScene.getObjectByName('canopies'), drop = { plane: null, from: null, hands: 9, over: 9, most: 0, stays: null, left: null, high: 0 };
      __ewDebug.spawn('WEST', 'AIRBORNE', 300, 300);
      let id = null, landed = 0;
      // In game time: a minute on the clock was not enough with four tests at once
      for (let i = 0; i < 400; i++) {
        await skip(3);
        const plane = __ewScene.getObjectByName('dropplane');
        if (plane) drop.plane = at(plane);
        id ??= men('WEST', 'AIRBORNE')[0]?.id;
        const c = id && clip(id);
        if (!c) continue;
        drop.most = Math.max(drop.most, silk.count);
        const head = at(bone(id, 'Head'));
        if (c === 'Hang') { drop.from ??= head; drop.high = Math.max(drop.high, head[1]); if (silk.count) drop.hands = Math.min(drop.hands, at(bone(id, 'WristR'))[1] - head[1]); }
        if (c === 'Roll') drop.over = Math.min(drop.over, head[1] - at(bone(id, 'Body'))[1]);
        if (c === 'Run' && !landed) landed = Date.now();
        const u = men('WEST', 'AIRBORNE')[0];
        if (landed && !drop.stays && u.x > 345) drop.stays = [silk.count, +(u.x - silk.instanceMatrix.array[12]).toFixed(0)];
        if (drop.stays && !silk.count) { drop.left = 0; break; }
      }
      r.drop = { ...drop, hands: +drop.hands.toFixed(1), over: +drop.over.toFixed(1) };
      __ewDebug.stance('WEST', 'hold');
    }
    return r;
  },
  walk: async t => {
    const { wait, until, men, hull, clip, bone, at, apart, clear, skip } = t, r = {};
    __ewDebug.flatten(); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    // The way to somebody further off
    __ewDebug.spawn('WEST', 'MEDIC', 250, 312); __ewDebug.spawn('WEST', 'TANK', 338, 312); // this one he has to go to
    await until(() => { const m = men('WEST', 'MEDIC')[0]; return m && bone(m.id, 'Gun'); }, 5000);
    const nurse = men('WEST', 'MEDIC')[0].id, poses = [];
    __ewDebug.hurt('WEST', 0.4);
    await until(() => men('WEST', 'MEDIC')[0].x > 258, 9000);
    await until(() => { __ewDebug.hurt('WEST', 0.4); poses.push(clip(nurse)); return men('WEST', 'MEDIC')[0].x > 272; }, 12000);
    r.treads = [poses.filter(c => c !== 'Walk').length, poses.length, +men('WEST', 'MEDIC')[0].x.toFixed(0)];
    return r;
  },
}, {
  bridge: (out, check) => {
    check(out.mends && out.hammer[0] > 4 && out.hammer[1] < 1.5, 'the engineer does not hammer at the bridge: ' + out.mends + ' ' + out.hammer);
  },
  medic: (out, check) => {
    check(out.tends && out.eyes < 0.4, 'the medic does not kneel to the wounded: ' + out.tends + ', looks ' + out.eyes + ' past him');
    check(out.hand > 2, 'the medic mends without moving a hand: ' + out.hand);
    check(out.over[0] > 0 && !out.over[1], 'the crosses rise in the wrong place: ' + out.over);
    check(out.rests, 'the medic goes on when everybody is well');
  },
  engineer: (out, check) => {
    check(out.welds && out.torch[0] < 1.5 && out.torch[1] > 1, 'the engineer does not weld with a torch in his hand and his mask down: ' + out.welds + ' ' + out.torch);
    check(!out.arc[0] && out.arc[1] > 5 && out.puts, 'the arc of the torch is on ' + out.arc[0] + ' before, ' + out.arc[1] + ' of 25 during, and goes out after: ' + out.puts);
    check(out.mine, 'the engineer does not kneel down to a mine');
    check(out.bag && Math.hypot(out.bag[0] - 290, out.bag[2] - 300) < 3 && out.bagGone, 'nobody sees the charge: ' + out.bag + ', gone ' + out.bagGone);
  },
  mortar: (out, check) => {
    check(out.carried[0] === 'Walk' && out.carried[1] > 3, 'the mortar does not ride on his shoulder: ' + out.carried);
    check(out.stood[0] < 3 && out.stood[1] < 1.5, 'the mortar does not stand on the ground: ' + out.stood);
    check(out.serve[0] < 2.5 && out.serve[1] > 4 && out.serve[2] > 0.8, 'the crew does not load: the bomb is ' + out.serve[0] + ' from the muzzle before a shot and ' + out.serve[1] + ' after, he ducks by ' + out.serve[2]);
    check(out.nose[0] > 0.3 && out.nose[1] < -0.3, 'a bomb flies flat: ' + out.nose);
  },
  drop: (out, check) => {
    const d = out.drop;
    check(d.plane && d.from && Math.abs(d.from[2] - d.plane[2]) < 60 && Math.abs(d.from[1] - d.plane[1]) < 60, 'the paratroopers do not come out of their plane: ' + d.plane + ' / ' + d.from);
    check(d.most === 4, 'four men hang under ' + d.most + ' canopies');
    check(d.hands > 0.3, 'he hangs there with his hands down: ' + d.hands);
    check(d.over < -2, 'he does not roll: his head never gets below his hips, ' + d.over);
    check(d.stays && d.stays[0] === 4 && d.stays[1] > 25 && d.left === 0, 'the canopy does not stay behind and vanish: ' + d.stays + ' / ' + d.left);
  },
  walk: (out, check) => {
    check(out.treads[2] > 270 && out.treads[1] > 8 && out.treads[0] / out.treads[1] < 0.1, 'the medic does not simply walk to the wounded: ' + out.treads);
  },
});
