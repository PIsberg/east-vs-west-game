/**
 * What stands and lies on the field, and what the war does to it. Broken before this
 * test or while it was written:
 *   - Trees were three cones that never stirred. Run over, one lay there in the same
 *     tick, in a direction of its own, and vanished twelve seconds later; burning it
 *     turned brown, burnt out it turned grey and kept every leaf.
 *   - Grass and bushes were there for nobody: a tank drove through them and they stood
 *     as before, and what it left on the ground was gone six seconds later.
 *   - Rocks were drawn up to twice as wide as the rules have them, so a man in cover stood
 *     inside one. Nothing ever left a mark on them, and one driven over was gone without a trace.
 */
const field = require('./field.cjs');

field({
  // The field as it was dealt, so this comes first: the others clear it
  whole: async ({ until }) => {
    const out = {}, wood = () => __ewScene.getObjectByName('forest')?.userData.wood, yard = () => __ewScene.getObjectByName('rocks')?.userData.yard;
    await until(() => wood()?.list.length && yard()?.stones.size, 9000);
    out.trees = [wood().list.length, __ewDebug.trees().filter(t => t.type === 'tree').length];
    out.rocks = [yard().stones.size, __ewDebug.solids().filter(o => o.type === 'rock').length];
    // A hull keeps 13 px off its middle and a man in its cover stands at 15, whatever its size
    const all = [...yard().stones.values()].map(s => { let wide = 0, tall = 0; for (let i = 0; i < s.pos.length; i += 3) { const y = s.pos[i + 1] - s.y; if (y > 4) wide = Math.max(wide, Math.hypot(s.pos[i] - s.t.x, s.pos[i + 2] - s.t.y)); tall = Math.max(tall, y); } return [s.t.size, wide, tall]; }).sort((a, b) => a[0] - b[0]);
    out.wide = [Math.min(...all.map(a => a[1])), Math.max(...all.map(a => a[1]))]; out.tall = [all[0][2], all[all.length - 1][2]];
    return out;
  },
  tree: async ({ until, wait, snap, differs, covered, frame, skip, men, clear }) => {
    // Snow behind them, so that a crown stands out from the ground
    const out = {}, wood = () => __ewScene.getObjectByName('forest').userData.wood, air = () => __ewScene.getObjectByName('forest').userData.air.uBreeze.value;
    __ewDebug.flatten(); __ewScene.getObjectByName('meadow').visible = false; // nor a bush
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
    __ewDebug.flatten(); __ewScene.getObjectByName('meadow').visible = true;
    return out;
  },
  grass: async ({ until, wait, look, snap, differs, covered, frame, skip, men, clear }) => {
    const out = {}, meadow = __ewScene.getObjectByName('meadow'), { treadAt, waves } = meadow.userData, SIDE = [0, 0.5, 1];
    const tufts = () => { const m = meadow.getObjectByName('grass'), a = m.instanceMatrix.array; return Array.from({ length: m.count }, (_, i) => ({ x: a[i * 16 + 12], y: a[i * 16 + 14], tall: Math.hypot(a[i * 16 + 4], a[i * 16 + 5], a[i * 16 + 6]) })); };
    const first = async (x0, x1, y0, y1) => tufts().filter(o => o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1 && o.tall > 5.6)[0];
    // It is sown once: the list of what stands on the field is a new one whenever a bridge falls,
    // and with it the grass must not come up somewhere else. flatten() makes a new list each time
    const sown = () => meadow.getObjectByName('grass').instanceMatrix.version;
    await clear(); __ewDebug.flatten(); __ewDebug.wind(0, 0); __ewDebug.setWeather('clear', 900); await wait(300); await skip(1);
    const was = sown(); __ewDebug.flatten(); await skip(1); await wait(100); out.again = sown() - was; out.grows = tufts().length;

    // A hull lays it flat, the way it goes, and leaves a trail in the snow
    out.trod = {};
    for (const team of ['WEST', 'EAST']) {
      const f = out.trod[team] = {}, s = team === 'WEST' ? 1 : -1, o = await first(...(team === 'WEST' ? [200, 320, 180, 400] : [480, 600, 180, 400]));
      await look(o.x, o.y, SIDE); const up = async () => { const p = await snap(o.x, o.y, o.tall * 0.5, 0.9); return p.filter(c => c[0] - c[2] > 22).length / p.length; }; // straw is yellow, snow and what is pressed into it are not
      const bare = []; // spots under its tracks where nothing stands. It does not pass over the middle of the tuft every time
      const trail = ([d, w]) => covered(o.x - s * d, o.y + w, 0, 2, [o.x - s * d, o.y + 24], 24);
      f.stood = await up(); f.fresh = 0;
      for (const d of [8, 13, 18, 23]) for (const w of [9, 6, -6, -9]) { const v = await trail([d, w]); if (v < 0.1) { bare.push([d, w]); f.fresh = Math.max(f.fresh, v); } }
      f.clean = treadAt(o.x, o.y).flat;
      __ewDebug.stance(team, 'advance'); __ewDebug.spawn(team, 'TANK', o.x - s * 34, o.y);
      for (let i = 0; i < 80 && !(men(team, 'TANK')[0]?.x * s > (o.x + s * 34) * s); i++) await skip(6);
      const at = men(team, 'TANK')[0], t = treadAt(o.x, o.y); f.flat = t.flat; f.way = t.x * s;
      __ewDebug.shove(at.id, 400 - s * 340, 60); await skip(1); await clear(); await skip(120);
      f.stands = await up();
      f.trail = 0; for (const b of bare) f.trail = Math.max(f.trail, await trail(b));
    }

    // Men only bend it
    __ewDebug.stance('WEST', 'advance'); __ewDebug.spawn('WEST', 'SNIPER', 330, 420);
    for (let i = 0; i < 40; i++) await skip(6);
    const m = men('WEST')[0]; out.man = Math.max(...[-4, -2, 0, 2, 4].map(d => treadAt(m.x - 9, m.y + d).flat)); await clear();

    // A blast goes through it as a wave, and burns what is close
    const o = await first(420, 470, 200, 400); await look(o.x, o.y, SIDE); await skip(1);
    __ewDebug.plant('barrel', o.x - 46, o.y - 8); await skip(1); __ewDebug.ignite(o.x - 46, o.y - 8);
    out.sent = 0; await until(() => { for (const w of waves) if (Math.hypot(w.x - o.x + 46, w.y - o.y + 8) < 3) out.sent = Math.max(out.sent, w.w); return out.sent > 0.2; }, 9000);
    // It passes in two pictures of a slow machine, so one is held against the tuft. The breeze moves
    // it as well, now more, now less: hence pictures with and without in turn, and the middle one of each
    const shot = w => { for (const v of waves) v.w = 0; if (w) waves[0].set(o.x - 40, o.y, 0.16, 1); return snap(o.x, o.y, o.tall * 0.6, 2.5); }, middle = l => l.sort((a, b) => a - b)[l.length >> 1], still = [], bent = [];
    for (let i = 0; i < 9; i++) { const one = await shot(), two = await shot(); still.push(differs(two, one, 45)); bent.push(differs(await shot(true), two, 45)); }
    out.calm = middle(still); out.wave = middle(bent);
    out.burnt = treadAt(o.x - 46, o.y - 8).burnt; out.far = treadAt(o.x + 40, o.y).burnt;
    for (let i = 0; i < 12; i++) await skip(100); await look(o.x - 46, o.y - 8, SIDE);
    out.black = await covered(o.x - 46, o.y - 1, 0, 2, [o.x - 46, o.y + 34], 90);
    await look();
    return out;
  },
  rock: async ({ until, wait, skip, men, clear }) => {
    const out = {}, yard = () => __ewScene.getObjectByName('rocks')?.userData.yard, of = (x, y) => [...yard().stones.values()].find(s => s.t.x === x && s.t.y === y);
    const lying = (x, y, r) => yard().chips.filter(o => o.mode === 3 && Math.hypot(o.pos.x - x, o.pos.z - y) < r).length, flying = () => yard().chips.filter(o => o.mode === 1).length;
    const each = (s, f) => { for (let i = 0; i < s.pos.length; i += 3) f(s.pos[i] - s.t.x, s.pos[i + 1] - s.y, s.pos[i + 2] - s.t.y, i); };
    await until(yard, 9000);
    __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); await until(() => !yard().stones.size, 9000);
    const plant = async (x, y) => { __ewDebug.plant('rock', x, y); return until(() => of(x, y), 9000); };

    // Rounds for the man behind it take chips off it, on the side they come from
    out.fire = {};
    for (const [team, foe, s, X] of [['WEST', 'EAST', 1, 260], ['EAST', 'WEST', -1, 560]]) {
      const f = out.fire[team] = {}, Y = 300, r = await plant(X, Y), was = r.col.slice(), marked = () => r.col.some((c, i) => Math.abs(c - was[i]) > 0.02);
      __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold'); await wait(300); f.calm = r.col.every((c, i) => c === was[i]);
      for (const dy of [-12, 12]) __ewDebug.spawn(foe, 'JEEP', X + s * 62, Y + dy); // no grenades
      for (let i = 0; i < 90 && !marked(); i++) { if (!men(team).length) __ewDebug.spawn(team, 'MEDIC', X - s * 15, Y); await skip(i < 30 ? 8 : 24); }
      await clear(); await until(() => !flying(), 9000);
      let n = 0, side = 0; each(r, (x, y, z, i) => { if (Math.abs(r.col[i] - was[i]) > 0.02) { n++; side += x * s; } });
      f.marks = n; f.of = was.length / 3; f.side = side / (n || 1); f.chips = lying(X, Y, 60);
    }

    return out;
  },
  rubble: async ({ until, wait, look, snap, differs, skip, men, clear }) => {
    const out = {}, yard = () => __ewScene.getObjectByName('rocks')?.userData.yard, of = (x, y) => [...yard().stones.values()].find(s => s.t.x === x && s.t.y === y);
    const lying = (x, y, r) => yard().chips.filter(o => o.mode === 3 && Math.hypot(o.pos.x - x, o.pos.z - y) < r).length, flying = () => yard().chips.filter(o => o.mode === 1).length;
    const each = (s, f) => { for (let i = 0; i < s.pos.length; i += 3) f(s.pos[i] - s.t.x, s.pos[i + 1] - s.y, s.pos[i + 2] - s.t.y, i); };
    await until(yard, 9000); __ewDebug.flatten(); __ewDebug.setWeather('clear', 900); await until(() => !yard().stones.size, 9000);
    const plant = async (x, y) => { __ewDebug.plant('rock', x, y); return until(() => of(x, y), 9000); };

    // A blast to its east: a piece out of that side, black, and the piece lies about
    const [bx, by] = [220, 390], r = await plant(bx, by), reach = w => { let far = 0; each(r, (x, y, z) => { if (y > r.high * 0.3 && y < r.high * 0.75 && Math.abs(z) < 5) far = Math.max(far, x * w); }); return far; };
    const shaped = r.pos.slice(), had = lying(bx, by, 70), before = [reach(1), reach(-1)], n = __ewDebug.fxStats.fireballs;
    __ewDebug.plant('barrel', bx + 20, by); __ewDebug.ignite(bx + 20, by); await until(() => __ewDebug.fxStats.fireballs > n, 9000); await until(() => r.dents, 9000); await until(() => !flying(), 9000);
    let foot = 0; each(r, (x, y, z, i) => { if (shaped[i + 1] - r.y < 1) foot = Math.max(foot, y); }); // what stood on the ground still does
    out.blast = { east: before[0] - reach(1), west: before[1] - reach(-1), chips: lying(bx, by, 70) - had, foot };

    // Other effects build the scene anew, and it is as it was
    const mesh = () => __ewScene.getObjectByName('rocks').children[0], old = mesh(), chips = lying(bx, by, 70), dents = r.dents, shape = r.pos.slice();
    const switchFx = async () => { const o = mesh(); document.querySelector('button[title*="graphics"]').click(); await until(() => __ewScene.getObjectByName('rocks') && mesh() !== o, 15000); await wait(1000); };
    await switchFx(); const s = of(bx, by), drawn = mesh().geometry.getAttribute('position').array, stones = __ewScene.getObjectByName('rocks').children[1].instanceMatrix.array;
    out.anew = { flying: flying(), dents: s.dents - dents, same: shape.every((v, i) => Math.abs(drawn[s.from + i] - v) < 1e-3), chips: [chips, yard().chips.filter(o => o.mode === 3 && Math.hypot(o.pos.x - bx, o.pos.z - by) < 70 && Math.abs(stones[o.i * 16 + 12] - o.pos.x) < 0.1).length] };
    await switchFx();

    // The giant tank goes straight over it, and there is a heap
    const [lx, ly] = [250, 250], big = await plant(lx, ly); await look(lx, ly, [0.3, 0.5, 1], 90); const eye = () => snap(lx, ly, big.high * 0.6, 5), stood = await eye();
    __ewDebug.stance('WEST', 'advance'); __ewDebug.spawn('WEST', 'LEVIATHAN', lx - 70, ly);
    for (let i = 0; i < 90 && of(lx, ly); i++) await skip(10);
    const giant = men('WEST', 'LEVIATHAN')[0]; out.over = { gone: !of(lx, ly) }; await until(() => !flying(), 9000); out.over.heap = lying(lx, ly, 26);
    __ewDebug.shove(giant.id, 60, 420); await skip(1); await wait(300); out.over.seen = differs(stood, await eye());
    await clear(); await look();
    return out;
  },
}, {
  whole: (w, check) => {
    for (const k of ['trees', 'rocks']) check(w[k][0] === w[k][1] && w[k][0] > 3, `${w[k][1]} ${k} in the rules, ${w[k][0]} in the picture`);
    check(w.wide[0] > 8 && w.wide[1] < 14.5, `a man in the cover of a rock, at 15 px, stands in it, or it is no cover: ${w.wide} wide`);
    check(w.tall[1] > w.tall[0] + 3, `the biggest rock is no higher than the smallest: ${w.tall}`);
  },
  rock: (r, check) => {
    for (const team of ['WEST', 'EAST']) {
      const f = r.fire[team];
      check(f.calm && f.marks > 0 && f.marks < f.of * 0.4 && f.side > 2 && f.chips > 0, `the rounds for ${team}'s man behind it leave no marks on the side they come from: ${JSON.stringify(f)}`);
    }
  },
  rubble: (r, check) => {
    check(r.blast.east > 1 && Math.abs(r.blast.west) < 0.2 && r.blast.chips > 1 && r.blast.foot < 1.01, `a blast takes nothing out of the side it is on, or lifts it off the ground: ${JSON.stringify(r.blast)}`);
    check(r.anew.flying === 0 && r.anew.dents === 0 && r.anew.same && r.anew.chips[0] > 0 && r.anew.chips[1] === r.anew.chips[0], `with other effects it is whole again, or hit once more: ${JSON.stringify(r.anew)}`);
    check(r.over.gone && r.over.heap > 7 && r.over.seen > 0.4, `driven over, it leaves nothing or still stands: ${JSON.stringify(r.over)}`);
  },
  grass: (g, check) => {
    check(g.grows > 200 && g.again === 0, `the grass is sown again in the middle of a battle: ${g.grows} tufts, ${g.again} times`);
    for (const team of ['WEST', 'EAST']) {
      const f = g.trod[team];
      check(f.stood > 0.3 && f.clean === 0, `no fresh tuft of grass to drive over for ${team}: ${JSON.stringify(f)}`);
      check(f.flat > 0.5 && f.way > 0.7, `${team}'s tank does not lay the grass down the way it goes: ${JSON.stringify(f)}`);
      check(f.stands < f.stood * 0.4, `the grass stands where ${team}'s tank went: ${f.stands} of ${f.stood}`); // pressed flat some of it is still yellow
      check(f.trail > f.fresh + 0.4, `${team}'s tank leaves no trail: ${f.trail}, and ${f.fresh} before it came`);
    }
    check(g.man > 0.25 && g.man < 0.62, `a man treads as hard as a tank, or not at all: ${g.man}`);
    check(g.sent > 0.2 && g.wave > g.calm + 0.15, `no wave runs through the grass after a blast: ${g.sent}; ${g.calm} before, ${g.wave}`);
    check(g.burnt > 0.7 && g.far < 0.05 && g.black > 0.6, `a blast does not blacken the ground, or all of it: ${g.burnt}, ${g.far}, ${g.black}`);
  },
  tree: (t, check) => {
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
