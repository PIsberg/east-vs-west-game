/**
 * What stands and lies on the field, and what the war does to it. Broken before this
 * test or while it was written:
 *   - Trees were three cones that never stirred. Run over, one lay there in the same
 *     tick, in a direction of its own, and vanished twelve seconds later; burning it
 *     turned brown, burnt out it turned grey and kept every leaf.
 */
const field = require('./field.cjs');

field({
  tree: async ({ until, wait, snap, differs, covered, frame, skip, men, clear }) => {
    // Snow behind them, so that a crown stands out from the ground
    const out = {}, wood = () => __ewScene.getObjectByName('forest').userData.wood, air = () => __ewScene.getObjectByName('forest').userData.air.uBreeze.value;
    await until(() => wood().list.length, 9000);
    out.standing = [wood().list.length, __ewDebug.trees().filter(t => t.type === 'tree').length];
    __ewDebug.flatten();
    await until(() => wood().list.every(o => o.cleared), 9000); await skip(1);
    // A spruce, not a birch: the species goes by the place
    const spot = (x, y) => { while (Math.abs((x * 73856093) ^ (y * 19349663)) % 4 === 3) x++; return [x, y]; };
    const tree = ([x, y]) => [...wood().trees.values()].find(o => o.t.x === x && o.t.y === y);
    const plant = async at => { __ewDebug.plant('tree', ...at); return until(() => tree(at), 9000); };
    const crown = at => snap(at[0], at[1], 42, 15), leafy = at => covered(at[0] + 12, at[1], 24, 5, [at[0], at[1] + 34]), top = at => covered(at[0], at[1], 60, 6, [at[0], at[1] + 34]);
    const state = at => __ewDebug.trees().find(t => t.x === at[0] && t.y === at[1])?.state;

    // The wind goes through it, from where the game says
    const a = spot(300, 300); out.bare = await leafy(a);
    __ewDebug.wind(0, 1); await plant(a); await skip(1);
    out.crown = await leafy(a);
    await until(() => air().x > 0.8, 9000); out.wind = [air().x];
    // Once the wind blows steadily, whatever still moves up there is the tree
    for (let i = 0, was = -1; i < 400 && Math.abs(air().z - was) > 1e-3; i++) { was = air().z; await frame(); await frame(); }
    const full = await crown(a); out.sway = 0;
    for (let i = 0; i < 6; i++) { await wait(300); out.sway = Math.max(out.sway, differs(await crown(a), full, 45)); }
    __ewDebug.wind(Math.PI, 1); await until(() => air().x < -0.8, 9000); out.wind.push(air().x);

    // A tank pushes it over, the way it is going, and a stump stays
    out.fells = {};
    for (const team of ['WEST', 'EAST']) {
      const f = out.fells[team] = {}, s = team === 'WEST' ? 1 : -1, at = spot(600 - s * 40, team === 'WEST' ? 380 : 270); // not beside the other's wreck
      await plant(at); await skip(1); f.stood = await top(at);
      __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, 'TANK', at[0] - s * 40, at[1]);
      await until(() => { __ewDebug.fastForward(3); return tree(at).fall > 0; }, 9000);
      f.early = tree(at).fall; f.way = tree(at).dx * s;
      const seen = []; await until(() => { seen.push(tree(at).fall); return tree(at).fall >= 1.42; }, 9000);
      f.steps = new Set(seen.map(v => v.toFixed(1))).size;
      f.crown = await top(at);
      __ewDebug.shove(men(team)[0].id, 400 - s * 340, 60); await skip(1); // or its smoke lies over the spot
      await clear();
      for (let i = 0; i < 20 && state(at); i++) await skip(90);
      f.swept = !state(at);
      await until(() => tree(at).gone >= 1, 9000); await skip(1);
      f.stump = await covered(at[0], at[1], 2, 3, [at[0], at[1] + 34]);
    }

    // Fire goes up it, eats what is green and leaves the limbs
    const b = spot(520, 240);
    await plant(b); __ewDebug.setWeather('clear', 600); await skip(1);
    const before = await leafy(b); __ewDebug.ignite(...b);
    const burn = []; let glow = 0;
    for (let i = 0; i < 90 && state(b) === 'burning'; i++) { await skip(8); burn.push(tree(b).burn); glow = Math.max(glow, (await crown(b)).filter(c => c[0] > 220 && c[1] > 90 && c[2] < 150).length); }
    await until(() => tree(b).burn > 0.99 && !tree(b).flames.length, 9000);
    out.fire = { before, after: await leafy(b), glow, state: state(b), steady: burn.every((v, i) => !i || v >= burn[i - 1]), half: burn.filter(v => v > 0.2 && v < 0.8).length };

    // A blast beside it bends it away and shakes leaves off it, and it comes back
    const c = spot(200, 200); await plant(c); __ewDebug.plant('barrel', c[0] - 25, c[1]); await skip(1);
    const loose = wood().leaves.length; __ewDebug.ignite(c[0] - 25, c[1]);
    let most = 0; await until(() => { if (Math.abs(most) < 0.05) most = tree(c).px; return Math.abs(most) >= 0.05 && Math.abs(tree(c).px) < 0.01 && Math.abs(tree(c).vx) < 0.05; }, 9000); // the first way it goes
    out.blast = { most, rests: tree(c).px, leaves: wood().leaves.length - loose };
    __ewDebug.flatten();
    return out;
  },
}, {
  tree: (t, check) => {
    check(t.standing[0] === t.standing[1] && t.standing[0] > 5, `${t.standing[1]} trees in the rules, ${t.standing[0]} in the picture`);
    check(t.crown > 0.5 && t.bare < 0.05, `there is no crown to see: ${t.crown}, and ${t.bare} without a tree`);
    check(t.sway > 0.2, `the trees stand still in the wind: ${t.sway}`);
    check(t.wind[0] > 0.8 && t.wind[1] < -0.8, `they do not know where the wind blows: ${t.wind}`);
    for (const team of ['WEST', 'EAST']) {
      const f = t.fells[team];
      check(f.way > 0.7, `${team}'s tank drives over a tree and it falls the other way: ${f.way}`);
      check(f.early < 0.6 && f.steps > 3, `a tree run over by ${team} lies there at once: ${f.early}, ${f.steps} steps`);
      check(f.stood > 0.35 && f.crown < 0.2, `the top of a felled tree is still up there: ${f.stood} before, ${f.crown} after`);
      check(f.swept && f.stump > 0.3, `no stump where ${team} felled a tree: swept ${f.swept}, ${f.stump}`);
    }
    check(t.fire.state === 'burnt' && t.fire.steady && t.fire.half > 5, `the fire does not climb: ${JSON.stringify(t.fire)}`);
    check(t.fire.glow > 5, `a burning tree does not glow: ${t.fire.glow}`);
    check(t.fire.after < t.fire.before * 0.5, `a burnt tree keeps its leaves: ${t.fire.before} of the crown before, ${t.fire.after} after`);
    check(t.blast.most > 0.05 && Math.abs(t.blast.rests) < 0.02, `a blast to its west does not bend a tree eastwards and let it back: ${JSON.stringify(t.blast)}`);
    check(t.blast.leaves > 5, `no leaves come off in a blast: ${t.blast.leaves}`);
  },
}, { map: 'WINTER' });
