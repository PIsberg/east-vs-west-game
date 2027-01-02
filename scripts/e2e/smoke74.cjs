/**
 * What people have built on the field, and what the war does to it. Broken before this test
 * or while it was written:
 *   - A bridge was one flat board. It turned a shade darker when it was hit, and at the end
 *     two black halves hung there; everybody drove over it as over a carpet.
 *   - Nobody was ever seen in a house. It fired out of its walls, got two shades darker when
 *     it was hit, wherever that was, and at the end a black box lay there.
 *   - A city block that the Leviathan had driven through was gone without a trace, once more.
 *   - Window panes that had been kicked out stood on their edges in the grass.
 */
const field = require('./field.cjs');

field({
  bridge: async ({ until, wait, look, snap, skip, men, at, hull, frame, clear }) => {
    const out = {}, all = () => __ewScene.getObjectByName('bridges')?.userData.bridges ?? [];
    await until(() => all().length, 9000);
    out.drawn = [all().length, __ewDebug.bridges.filter(b => !b.natural).length];
    let b = all()[0], skin = b.bits.filter(o => o.p.skin); const t = b.t, home = o => o.mode === 0,
      // How much wood there is across the middle, at most of five places: a single plank adrift says nothing
      wood = async (dz = 0) => { const r = []; for (const dx of [-16, -8, 0, 8, 16]) { const p = await snap(t.x + dx, t.y + dz, 0, 2.5); r.push(p.filter(c => c[0] > c[2] + 15).length / p.length); } return r.sort((a, b) => a - b)[2]; };
    for (const o of all()) if (o !== b) o.t.health = 320;

    // Everybody goes up on one side and down on the other, and the planks give under a tank
    out.over = {};
    for (const team of ['WEST', 'EAST']) {
      const s = team === 'WEST' ? 1 : -1, f = out.over[team] = { bank: 0, top: 0, dip: 0, calm: 0 };
      __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, 'TANK', t.x - s * 75, t.y);
      const u = await until(() => men(team)[0], 9000); await until(() => hull(u.id), 9000);
      f.bank = at(hull(u.id))[1];
      for (let i = 0; i < 90; i++) {
        await skip(4); const x = men(team)[0]?.x; if (x === undefined || (x - t.x) * s > 60) break;
        if (Math.abs(x - t.x) < 8) { f.top = Math.max(f.top, at(hull(u.id))[1]); for (const o of skin) { const d = Math.abs(o.p.at[0] + t.x - x); if (d < 5) f.dip = Math.min(f.dip, o.dip); if (d > 30) f.calm = Math.min(f.calm, o.dip); } }
      }
      await clear();
    }

    // A boat lies under it, not on it
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'GUNBOAT', t.x, t.y);
    const boat = await until(() => men('WEST')[0], 9000); await until(() => hull(boat.id), 9000); await skip(4); out.boat = at(hull(boat.id))[1];
    await clear();

    // Shells take the planks they land beside, and the river takes those along
    await look(t.x, t.y, [0.2, 0.8, 1], 150);
    __ewDebug.fastForward(600); await frame(); await frame(); // the smoke of whoever has just been killed there hangs over it
    out.deck = await wood();
    const boom = async (x, y) => { const n = __ewDebug.fxStats.fireballs; __ewDebug.plant('barrel', x, y); __ewDebug.ignite(x, y); await until(() => __ewDebug.fxStats.fireballs > n, 9000); await frame(); await frame(); };
    await boom(t.x + 28, t.y - 26); t.health = Math.min(t.health, 210); // what a real shell would have left
    await until(() => skin.some(o => !home(o)), 9000); await wait(200);
    const lost = skin.filter(o => !home(o)), mean = l => l.reduce((n, o) => n + o.p.at[0], 0) / l.length;
    out.hit = { lost: lost.length, of: skin.length, where: mean(lost), all: mean(skin) };
    const afloat = await until(() => lost.filter(o => o.mode === 2).length > lost.length * 0.7 && lost.filter(o => o.mode === 2), 9000) || [];
    const z = afloat.map(o => o.pos.z), drift = () => Math.min(...afloat.map((o, i) => o.mode === 4 ? 99 : o.pos.z - z[i])); await until(() => drift() > 4, 3000); out.drift = drift();

    // At the end the span goes, and whoever is on it with it
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'TANK', t.x, t.y);
    const v = await until(() => men('WEST')[0], 9000); await until(() => hull(v.id), 9000); await until(() => at(hull(v.id))[1] > 4, 6000); out.stood = at(hull(v.id))[1];
    // West's own missile hurts no man of his, but it takes the deck away
    __ewDebug.fastForward(4000); __ewDebug.weakenBridge(t.y); __ewDebug.spawn('WEST', 'MISSILE_STRIKE', t.x, t.y);
    for (let i = 0; i < 300 && t.state !== 'broken'; i++) { __ewDebug.weakenBridge(t.y); await skip(3); }
    out.fall = [];
    for (let i = 0; i < 25; i++) { await skip(1); out.fall.push(at(hull(v.id))[1]); if (out.fall.at(-1) < 0.3) break; }
    out.fallen = out.fall.at(-1); out.fall = out.fall.length;
    await clear(); await until(() => b.fell > 1.2 && !skin.some(o => o.mode === 1 || o.mode === 2 && Math.abs(o.pos.z) < 14), 15000);
    __ewDebug.fastForward(600); await frame(); await frame();
    out.gap = await wood(-10); out.left = skin.filter(home).length;
    // Other effects build the scene anew, and what has fallen does not fall a second time
    const switchFx = async () => {
      const old = b; document.querySelector('button[title*="graphics"]').click();
      b = await until(() => __ewScene.getObjectByName('bridges') && all().find(x => x.t === t && x !== old), 15000); skin = b.bits.filter(o => o.p.skin); await wait(1200);
    };
    await switchFx(); out.anew = { flying: b.bits.filter(o => o.mode === 1).length, up: b.span.level };
    await switchFx(); await look(t.x, t.y, [0.2, 0.8, 1], 150);

    // Left alone it mends itself, from the banks to the middle, and is whole at the end
    const order = [];
    for (let i = 0; i < 90 && t.state === 'broken'; i++) { await skip(100); order.push(skin.filter(o => home(o) || o.mode === 5).map(o => Math.abs(o.p.t))); }
    out.mends = { steps: new Set(order.map(l => l.length)).size, inner: Math.min(...order[Math.floor(order.length / 2)]), state: t.state };
    for (let i = 0; i < 90 && t.health < 320; i++) await skip(100);
    await until(() => b.bits.every(home), 20000); await wait(600);
    out.whole = [b.bits.filter(home).length, b.bits.length, await wood(0)];
    __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'TANK', t.x, t.y);
    const w = await until(() => men('WEST')[0], 9000); await until(() => hull(w.id), 9000); await skip(4); out.again = at(hull(w.id))[1];
    await clear();
    await look();
    return out;
  },

  house: async ({ until, wait, look, snap, skip, men, clear, differs, frame }) => {
    const out = {}, all = () => __ewScene.getObjectByName('houses')?.userData.houses ?? [], home = o => o.mode === 0;
    await until(() => all().length, 9000);
    out.drawn = [all().length, __ewDebug.buildings.length];
    // Where the men at the windows are, seen from the middle of that house
    const seen = (b, team) => {
      const all = __ewScene.getObjectByName('garrison:' + team), m = all.instanceMatrix.array, l = [];
      for (let i = 0; i < all.count; i++) if (Math.abs(m[i * 16 + 12] - b.t.x) < b.t.width / 2 + 12 && Math.abs(m[i * 16 + 14] - b.t.y) < b.t.height / 2 + 12) l.push([m[i * 16 + 12] - b.t.x, m[i * 16 + 13] - b.y, m[i * 16 + 14] - b.t.y]);
      return l;
    };
    const mean = (l, f) => l.reduce((n, o) => n + f(o), 0) / (l.length || 1), gear = b => b.bits.filter(o => o.p.gear);
    const paint = (px, team) => px.filter(c => team === 'WEST' ? c[2] > c[0] + 50 : c[0] > c[2] + 70 && c[0] > c[1] + 70).length / px.length;

    // They move in, one house each: a man at a window for every man in it, on the side where the enemy is
    const [mine, theirs] = all(); out.held = {};
    for (const [team, foe, b, s] of [['WEST', 'EAST', mine, 1], ['EAST', 'WEST', theirs, -1]]) {
      const t = b.t, f = out.held[team] = { empty: gear(b).filter(home).length };
      __ewDebug.stance(team, 'hold'); __ewDebug.stance(foe, 'hold');
      await look(t.x, t.y, [0.3, 0.7, 1], 220); const pole = [t.x + b.plan.pole[0] + 6, t.y + b.plan.pole[2], b.y + b.plan.pole[1] + 14.5];
      f.before = paint(await snap(...pole, 2), team);
      for (let i = 0; i < 4; i++) __ewDebug.spawn(team, 'SOLDIER', t.x - s * (t.width / 2 + 12), t.y + (i - 1.5) * 8);
      for (let i = 0; i < 60 && t.garrisonUnits.length < 4; i++) await skip(10);
      f.inside = t.garrisonUnits.length;
      __ewDebug.spawn(foe, 'TRANSPORT', t.x + s * (t.width / 2 + 85), t.y); // it does not shoot
      const lorry = await until(() => men(foe, 'TRANSPORT')[0], 9000);
      const off = () => Math.max(...b.posts.map((p, i) => [p, b.plan.windows[i]]).filter(([p]) => p.want).map(([p, w]) => { const a = Math.atan2(lorry.y - t.y - w.z, lorry.x - t.x - w.x) - p.aim; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); }));
      await until(() => seen(b, team).length === f.inside && b.posts.every(p => p.want ? p.up > 0.9 : p.up < 0.04) && off() < 1, 5000);
      const l = seen(b, team); f.shown = l.length; f.side = mean(l, m => m[0]) * s; f.off = off();
      f.bags = await until(() => gear(b).every(home), 15000) && gear(b).length;
      f.panes = b.bits.filter(o => o.p.pane !== undefined && !home(o)).length;
      // The flag is up, and it is theirs
      await until(() => b.flag >= 1, 9000); await wait(300); f.flag = 0;
      for (let i = 0; i < 5; i++) { f.flag = Math.max(f.flag, paint(await snap(...pole, 2), team)); await wait(120); }
      // Flashes at the windows when the rules fire, and not without
      f.flash = 0; f.idle = 0; let was = t.fireCooldown;
      for (let i = 0; i < 60 && !f.flash; i++) {
        if (!men(foe).length) __ewDebug.spawn(foe, 'TRANSPORT', t.x + s * (t.width / 2 + 85), t.y); // they shoot one after the other
        __ewDebug.fastForward(3); const fired = t.fireCooldown > was; was = t.fireCooldown; for (let k = 0; k < 3; k++) { await frame(); if (fired) f.flash = Math.max(f.flash, b.posts.filter(p => p.flash > 0).length); } }
      await clear(); for (let i = 0; i < 10; i++) await skip(4);
      for (let i = 0; i < 10; i++) { await skip(4); f.idle += b.posts.filter(p => p.flash > 0).length; }
    }

    await look();
    return out;
  },

  storm: async ({ until, wait, look, snap, skip, men, clear, differs }) => {
    const out = {}, all = () => __ewScene.getObjectByName('houses')?.userData.houses ?? [], home = o => o.mode === 0;
    const seen = (b, team) => {
      const all = __ewScene.getObjectByName('garrison:' + team), m = all.instanceMatrix.array, l = [];
      for (let i = 0; i < all.count; i++) if (Math.abs(m[i * 16 + 12] - b.t.x) < b.t.width / 2 + 12 && Math.abs(m[i * 16 + 14] - b.t.y) < b.t.height / 2 + 12) l.push(m[i * 16 + 13] - b.y);
      return l;
    };
    const mean = (l, f) => l.reduce((n, o) => n + f(o), 0) / (l.length || 1);
    const crew = async (team, b, s, n) => { __ewDebug.stance(team, 'hold'); for (let i = 0; i < n; i++) __ewDebug.spawn(team, 'SOLDIER', b.t.x - s * (b.t.width / 2 + 12), b.t.y + (i - 1.5) * 8); for (let i = 0; i < 60 && b.t.garrisonUnits.length < n; i++) await skip(10); };
    await until(() => all().length, 9000); await crew('WEST', all()[0], 1, 4);

    // A tank to the right of it: the stones on that side go, as many as it lost health
    const b = all()[0], t = b.t, skin = b.bits.filter(o => o.p.skin), share = () => skin.filter(home).length / skin.length;
    await look(t.x, t.y, [0.3, 0.7, 1], 220);
    const ridge = () => snap(t.x, t.y, b.y + b.plan.high - 4, 6); out.roof = await ridge();
    __ewDebug.stance('EAST', 'hold'); for (let i = 0; i < 2; i++) __ewDebug.spawn('EAST', 'TANK', t.x + t.width / 2 + 90, t.y + i * 26 - 13);
    for (let i = 0; i < 400 && t.health > t.maxHealth * 0.72; i++) await skip(4);
    await clear(); await until(() => !b.bits.some(o => o.mode === 1), 9000);
    const gone = skin.filter(o => !home(o));
    out.hit = { health: t.health / t.maxHealth, share: share(), where: mean(gone, o => o.p.at[0]) / t.width * 2, from: t.hit?.x > t.x };
    await until(() => !b.bits.some(o => o.mode === 3 && o.age < 0.5), 5000);
    // Whatever lies there lies flat, the panes as well
    const upright = o => { const e = new (__ewCamObj.matrixWorld.constructor)().makeRotationFromQuaternion(o.q).elements; return Math.abs(e[1]) * o.p.size[0] + Math.abs(e[5]) * o.p.size[1] + Math.abs(e[9]) * o.p.size[2] - Math.min(...o.p.size); };
    const lying = b.bits.filter(o => o.mode === 3); out.lies = [lying.length, Math.max(...lying.map(upright))];
    // A barrel goes up against the wall and takes bags and panes with it
    const n = __ewDebug.fxStats.fireballs; __ewDebug.plant('barrel', t.x, t.y + t.height / 2 + 9); __ewDebug.ignite(t.x, t.y + t.height / 2 + 9);
    await until(() => __ewDebug.fxStats.fireballs > n, 9000); t.health -= t.maxHealth * 0.04;
    await until(() => b.bits.some(o => o.p.gear && o.mode === 1), 5000); await until(() => !b.bits.some(o => o.mode === 1), 9000);
    out.bags = b.bits.filter(o => o.p.gear && o.mode === 3).length; out.share = share();
    // Other effects build the scene anew: the hole is there and nothing falls out of it again
    const at = all().indexOf(b);
    const switchFx = async () => { const old = all()[at]; document.querySelector('button[title*="graphics"]').click(); const n = await until(() => __ewScene.getObjectByName('houses') && all()[at] !== old && all()[at], 15000); await wait(1200); return n; };
    let c = await switchFx(); out.anew = [c.bits.filter(o => o.p.skin && home(o)).length / skin.length,
      c.bits.filter((o, i) => o.mode === 1 && !home(b.bits[i])).length, // the men may be climbing back in, and kick out panes that were whole
      c.bits.filter((o, i) => (o.p.pane !== undefined || o.p.gear) && b.bits[i].mode === 3 && home(o)).length];
    c = await switchFx();

    // It burns, and it comes down: no roof any more, a heap with the corners standing
    t.health = t.maxHealth * 0.2; await until(() => t.state === 'burning' && c.flames.length && Math.max(...c.bits.map(o => o.dark)) > 0.2, 15000);
    out.fire = [t.state, c.flames.length, Math.max(...c.bits.map(o => o.dark)), Math.min(...c.flames.map(f => f.obj.userData.heat))];
    await look(t.x, t.y, [0.3, 0.7, 1], 220);
    t.health = 0; await until(() => c.ruin && !c.bits.some(o => o.mode === 1 || o.mode === 5), 15000); await wait(700);
    out.ruin = { rubble: !!t.isRubble, skin: c.bits.filter(o => o.p.skin && home(o)).length, stubs: c.bits.filter(o => o.p.stub && home(o)).length, heap: c.bits.filter(o => o.p.heap && home(o)).length };
    out.roof = differs(out.roof, await snap(t.x, t.y, c.y + c.plan.high - 4, 6));
    // Two men are enough to hold that too. They lie low in it
    for (let i = 0; i < 4 && t.occupant !== 'EAST'; i++) { await clear(); if (t.occupant) { t.garrisonUnits = []; t.occupant = null; } await crew('EAST', c, -1, 2); } // whoever got out of it alive would shoot them, or crawl back in first
    await until(() => seen(c, 'EAST').length === 2 && c.posts.every(p => !p.want || p.up > 0.9), 5000);
    out.nest = [t.occupant, seen(c, 'EAST').length, Math.min(...seen(c, 'EAST')) + 19, c.plan.mound]; // a man is 19 high
    t.health = 0; await until(() => c.dust && c.low === 0.5 && !c.bits.some(o => o.mode === 1), 15000); await wait(300);
    out.dust = { state: t.state, stubs: c.bits.filter(o => o.p.stub && home(o)).length, men: seen(c, 'EAST').length + seen(c, 'WEST').length };
    c = await switchFx(); out.still = [c.bits.filter(o => o.mode === 1).length, c.bits.filter(o => (o.p.skin || o.p.stub) && home(o)).length]; await switchFx();
    await look();
    return out;
  },

  // What nobody can hold: guns only break its windows, but what is as big as a house drives through it
  flats: async ({ until, look, snap, skip, frame, wait, differs, clear }) => {
    const out = {}, all = () => __ewScene.getObjectByName('houses')?.userData.houses ?? [], home = o => o.mode === 0, X = 300, Y = 330;
    __ewDebug.flatten(); __ewDebug.plant('building', X, Y);
    const mine = () => all().find(b => !b.t.occupiable);
    let b = await until(mine, 9000); const t = b.t;
    out.drawn = [all().length, __ewDebug.solids().filter(o => o.type === 'building').length];
    const panes = () => b.bits.filter(o => o.p.pane !== undefined);
    out.panes = panes().length; await look(X, Y, [0.3, 0.6, 1], 260); const top = () => snap(X, Y, b.y + b.plan.high - 3, 6), roof = await top();
    const n = __ewDebug.fxStats.fireballs; __ewDebug.plant('barrel', X, Y + 34); __ewDebug.ignite(X, Y + 34); await until(() => __ewDebug.fxStats.fireballs > n, 9000);
    b = await until(() => mine() && !mine().bits.every(home) && mine(), 9000); await until(() => !b.bits.some(o => o.mode === 1), 9000);
    const broken = panes().filter(o => !home(o)); out.burst = [broken.length, Math.min(...broken.map(o => o.p.at[2])), b.bits.filter(o => !o.p.pane && !o.p.heap && !home(o)).length];
    const switchFx = async () => { const old = b; document.querySelector('button[title*="graphics"]').click(); b = await until(() => mine() && mine() !== old && mine(), 15000); await wait(1000); };
    await switchFx(); out.anew = [panes().filter(o => !home(o)).length, b.bits.filter(o => o.mode === 1).length]; await switchFx();

    __ewDebug.stance('WEST', 'advance'); __ewDebug.spawn('WEST', 'LEVIATHAN', X - 90, Y);
    for (let i = 0; i < 200 && t.state !== 'burnt'; i++) await skip(5);
    await clear(); out.state = t.state;
    await until(() => b.ruin && !b.bits.some(o => o.mode === 1 || o.mode === 5), 15000); await until(() => !b.bits.some(o => o.mode === 3 && o.age < 0.5), 5000);
    const up = () => b.bits.filter(o => home(o) && !o.p.firm && !o.p.heap);
    out.left = { stubs: up().length, high: Math.max(...up().map(o => o.pos.y)), heap: b.bits.filter(o => o.p.heap && home(o)).length, of: b.bits.length };
    await look(X, Y, [0.3, 0.6, 1], 260); out.roof = differs(roof, await top());
    const stubs = up().length; await switchFx(); out.still = [b.bits.filter(o => o.mode === 1).length, up().length - stubs]; await switchFx();
    await look();
    return out;
  },
}, {
  bridge: (b, check) => {
    check(b.drawn[0] === b.drawn[1] && b.drawn[0] > 0, `${b.drawn[1]} bridges in the rules, ${b.drawn[0]} in the picture`);
    for (const team of ['WEST', 'EAST']) {
      const f = b.over[team];
      check(f.bank < 0.5 && f.top > 5, `${team}'s tank does not climb the bridge: ${f.bank} on the bank, ${f.top} on top`);
      check(f.dip < -0.2 && f.calm > -0.1, `the planks do not give under ${team}'s tank, or all of them do: ${f.dip}, ${f.calm}`);
    }
    check(b.boat < 1, `a gunboat at a bridge stands ${b.boat} up, on the deck`);
    check(b.hit.lost > 4 && b.hit.lost < b.hit.of * 0.4 && b.hit.where > b.hit.all + 12, `a shell to the right of it does not take the planks there: ${JSON.stringify(b.hit)}`);
    check(b.drift > 4, `the river does not take the planks along: ${b.drift}`);
    check(b.stood > 4 && b.fallen < 0.5 && b.fall > 2, `a tank on a falling bridge does not go down with it: from ${b.stood} to ${b.fallen} in ${b.fall} steps`);
    check(b.deck > 0.8 && b.gap < 0.35 && b.left < b.hit.of * 0.4, `a broken bridge still has a deck: ${b.deck} before, ${b.gap} after, ${b.left} planks`);
    check(b.anew.flying === 0 && b.anew.up === 0, `with other effects a fallen bridge falls once more: ${JSON.stringify(b.anew)}`);
    check(b.again > 5, `a mended bridge does not carry anybody: ${b.again}`);
    check(b.mends.steps > 4 && b.mends.inner > 0.3 && b.mends.state === 'normal', `it is not laid again from the banks: ${JSON.stringify(b.mends)}`);
    check(b.whole[0] === b.whole[1] && b.whole[2] > 0.8, `mended, it is not whole: ${b.whole}`);
  },
  house: (h, check) => {
    check(h.drawn[0] === h.drawn[1] && h.drawn[0] > 1, `${h.drawn[1]} houses in the rules, ${h.drawn[0]} in the picture`);
    for (const team of ['WEST', 'EAST']) {
      const f = h.held[team], say = JSON.stringify(f);
      check(f.inside === 4 && f.shown === 4, `${team}: not a man at a window for every man in the house: ${say}`);
      check(f.side > 4 && f.off < 1, `${team}: they do not look out where the enemy is: ${say}`);
      check(f.empty === 0 && f.bags > 10 && f.panes > 0, `${team}: they do not settle in, sandbags out and panes gone: ${say}`);
      check(f.before < 0.1 && f.flag > 0.5, `${team}: no flag of theirs over the house: ${say}`);
      check(f.flash > 0 && f.flash <= 4 && f.idle === 0, `${team}: no shots out of the windows, or some without a volley: ${say}`);
    }
  },
  storm: (h, check) => {
    check(h.hit.from && h.hit.where > 0.35, `what is shot from the right does not break on the right: ${JSON.stringify(h.hit)}`);
    check(Math.abs(h.hit.share - (0.5 + 0.5 * h.hit.health)) < 0.04 && h.hit.health < 0.75, `the holes do not go by its health: ${JSON.stringify(h.hit)}`);
    check(h.lies[0] > 10 && h.lies[1] < 0.6, `of ${h.lies[0]} pieces on the ground one stands ${h.lies[1]} on its edge`);
    check(h.bags > 0 && Math.abs(h.anew[0] - h.share) < 0.03 && h.anew[1] === 0 && h.anew[2] === 0, `with other effects a damaged house is hit once more, or its panes and bags are back: ${h.anew} for ${h.share}, ${h.bags} bags blown away`);
    check(h.fire[0] === 'burning' && h.fire[1] > 3 && h.fire[2] > 0.2 && h.fire[3] > 0.3, `it does not burn: ${h.fire}`);
    check(h.ruin.rubble && h.ruin.skin === 0 && h.ruin.stubs > 8 && h.ruin.heap > 20 && h.roof > 0.6, `it does not come down to a ruin: ${JSON.stringify(h.ruin)}, the roof is ${h.roof} gone`);
    check(h.nest[0] === 'EAST' && h.nest[1] === 2 && h.nest[2] > h.nest[3] && h.nest[2] < h.nest[3] + 12, `nobody to be seen in a ruin that is held: ${h.nest}`);
    check(h.dust.state === 'burnt' && h.dust.stubs === 0 && h.dust.men === 0, `the second time nothing is left standing: ${JSON.stringify(h.dust)}`);
    check(h.still[0] === 0 && h.still[1] === 0, `with other effects a ruin stands again or falls again: ${h.still}`);
  },
  flats: (f, check) => {
    check(f.drawn[0] === f.drawn[1], `${f.drawn[1]} buildings in the rules, ${f.drawn[0]} in the picture`);
    check(f.burst[0] > 0 && f.burst[0] < f.panes / 2 && f.burst[1] > 0 && f.burst[2] === 0, `a shell in the street does not break the windows next to it, and only those: ${f.burst} of ${f.panes}`);
    check(f.anew[0] === f.burst[0] && f.anew[1] === 0, `with other effects the windows are whole or break again: ${f.anew}`);
    check(f.state === 'burnt' && f.left.stubs > 0 && f.left.stubs < f.left.of * 0.1 && f.left.high < 24 && f.left.heap > 20 && f.roof > 0.6, `the giant tank drove through and it stands: ${f.state}, ${JSON.stringify(f.left)}, the roof is ${f.roof} gone`);
    check(f.still[0] === 0 && f.still[1] === 0, `with other effects it stands again or falls again: ${f.still}`);
  },
}, { map: 'COUNTRYSIDE' });
