/**
 * The flags one fights over. Before this test:
 *   - A flag was a stiff plate of two boxes at the top of its pole, in the colour of whoever held
 *     it. The rules take it down little by little and put the other one up the same way, over ten
 *     seconds, and all one saw of that was an arc on the ground.
 *   - It stood in the middle of its circle whatever was there: in a house, on a bridge, in the river.
 *   - A shell beside it left every bag where it was, and a tank drove through them.
 */
const field = require('./field.cjs');

const HELP = `
  const flags = () => __ewScene.getObjectByName('flags'), sites = () => flags().userData.sites, mesh = n => flags().getObjectByName(n);
  // A flag as the graphics card gets it: how high over the foot, which way it flies, whose colour
  const cloth = i => { const m = mesh('cloth'), a = m.instanceMatrix.array, k = i * 16, c = m.instanceColor.array, size = Math.hypot(a[k], a[k + 1], a[k + 2]); return { up: a[k + 13] - sites()[i].y, size, x: a[k] / size, z: a[k + 2] / size, side: size < 0.05 ? null : c[i * 3 + 2] > c[i * 3] * 1.5 ? 'WEST' : 'EAST' }; };
  const calm = async i => { await t.until(() => Math.abs(sites()[i].s - sites()[i].cap.progress / 300) < 0.002, 15000); await t.frame(); await t.frame(); await t.wait(200); return cloth(i); };
  const lean = i => { const a = mesh('poles').instanceMatrix.array, k = i * 16, s = Math.hypot(a[k + 4], a[k + 5], a[k + 6]); return [a[k + 4] / s, a[k + 6] / s]; };
  // How many of its bags and boxes are not in their place
  const away = i => { const l = sites()[i]; let n = 0, of = 0; for (const o of l.bits) if (!o.p.firm) { const a = mesh(o.p.shape).instanceMatrix.array, k = o.i * 16; of++; if (Math.hypot(a[k + 12] - l.spot.x - o.p.at[0], a[k + 13] - l.y - o.p.at[1], a[k + 14] - l.spot.z - o.p.at[2]) > 2) n++; } return n / of; };
  const strike = async (team, x, y) => { const n = __ewDebug.fxStats.fireballs; for (let i = 0; i < 90 && !__ewDebug.spawn(team, 'CRUISE', x, y); i++) await t.skip(100); await t.until(() => { if (__ewDebug.fxStats.fireballs > n) return true; __ewDebug.fastForward(2); return false; }, 20000); };
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey)), other = s => s === 'WEST' ? 'EAST' : 'WEST';
  const put = async (team, type, x, y) => { const had = new Set(t.men(team, type).map(u => u.id)); __ewDebug.stance(team, 'hold'); __ewDebug.spawn(team, type, x, y); const u = await t.until(() => t.men(team, type).find(u => !had.has(u.id)), 9000); for (const o of t.men(team, type)) __ewDebug.shove(o.id, x, y); return u; };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const no = u => u.toFixed(2);

(async () => {
  await field({
    hoist: page(async t => {
      const out = { steps: {} }; await t.until(() => flags() && mesh('cloth').instanceColor, 9000); await t.wait(1500);
      out.bare = sites().map((_, i) => cloth(i).side); const old = programs();
      // By the numbers of the rules, both ways
      for (const team of ['WEST', 'EAST']) {
        const l = out.steps[team] = [];
        for (const [who, share] of [[team, 0.25], [team, 0.5], [team, 0.75], [team, 1], [team, 0.5], [other(team), 0.25]]) { __ewDebug.setFlag(1, who, share); const c = await calm(0); l.push([c.side, c.up]); }
        __ewDebug.setFlag(1, null); await calm(0);
      }
      out.compiled = [...programs()].filter(k => !old.has(k)).length;
      // And by a man of each side who stands there
      out.men = {}; const s = sites()[0].cap; __ewDebug.flatten(); await t.wait(600);
      for (const team of ['WEST', 'EAST']) {
        __ewDebug.setFlag(1, null); await calm(0); const u = await put(team, 'MEDIC', s.x, s.y), f = out.men[team] = {};
        await t.until(() => { __ewDebug.fastForward(5); return Math.abs(s.progress) >= 140; }, 20000); await t.until(() => cloth(0).side, 9000); f.half = [cloth(0).side, s.owner];
        await t.until(() => { __ewDebug.fastForward(5); return s.owner; }, 20000); const c = await calm(0); f.won = [c.side, c.up]; await t.clear();
      }
      return out;
    }),

    wind: page(async t => {
      const out = {}; __ewDebug.setFlag(1, 'WEST'); await calm(0);
      for (const a of [0, 0.7, 3.14, -2.4]) { const dot = () => { __ewDebug.wind(a, 1); const c = cloth(0); return c.x * Math.cos(a) + c.z * Math.sin(a); }; out[a] = await t.until(() => dot() > 0.94, 6000) ? 1 : dot(); }
      // Straight towards the player one still has to see whose it is
      out.edge = {}; for (const a of [1.57, -1.57]) { await t.until(() => { __ewDebug.wind(a, 1); return cloth(0).z * Math.sin(a) > 0.7; }, 6000); await t.wait(2500); const c = cloth(0); out.edge[a] = [Math.abs(c.x), c.z * Math.sin(a)]; }
      const s = sites()[0], y = s.y + 50; await t.look(s.spot.x, s.spot.z, [0, 0.5, 1], 150); let most = 0, was = null;
      for (let i = 0; i < 6; i++) { __ewDebug.wind(0, 1); const p = await t.snap(s.spot.x + 7, s.spot.z, y, 6); if (was) most = Math.max(most, t.differs(p, was)); was = p; await t.wait(150); } await t.look();
      out.moves = most; return out;
    }),

    both: page(async t => {
      // One of each side in it: nobody gets on, and the dial beats in the colour of the one who is behind
      const s = sites()[0].cap, out = {}; __ewDebug.setFlag(1, 'WEST', 0.5); await calm(0); const dial = () => { const c = mesh('dial').geometry.getAttribute('color'); return [c.getX(38 * 4), c.getZ(38 * 4), c.getW(38 * 4)]; }; out.quiet = dial();
      for (const team of ['WEST', 'EAST']) await put(team, 'MEDIC', s.x + (team === 'WEST' ? -22 : 22), s.y);
      const seen = []; await t.until(() => { seen.push(dial()); return seen.length > 120 && Math.max(...seen.map(c => c[2])) - Math.min(...seen.slice(40).map(c => c[2])) > 0.3; }, 9000);
      out.red = seen.filter(c => c[0] > c[1] * 2 && c[0] > 0.1).length / seen.length; out.low = Math.min(...seen.slice(40).map(c => c[2])); out.high = Math.max(...seen.map(c => c[2])); await t.clear(); __ewDebug.setFlag(1, null);
      return out;
    }),

    shell: page(async t => {
      const out = {}, s = sites(); __ewDebug.setFlag(1, 'WEST'); await t.until(() => away(0) === 0 && away(1) === 0, 20000);
      const rag = () => mesh('cloth').geometry.getAttribute('aRag').getX(0); await calm(0); out.whole = rag();
      await strike('EAST', s[1].spot.x + 9, s[1].spot.z + 4); await t.until(() => away(1) > 0.15, 5000); await t.wait(2500); out.nobody = away(1); // nobody holds that one
      await strike('EAST', s[0].spot.x + 9, s[0].spot.z + 4); await t.until(() => away(0) > 0.15, 5000); await t.wait(1500); out.hit = away(0); out.torn = rag();
      // Not with the enemy among them
      const c = s[0].cap; for (const team of ['WEST', 'EAST']) await put(team, 'MEDIC', c.x + (team === 'WEST' ? -30 : 30), c.y); await t.wait(11000); out.fought = away(0); await t.clear();
      __ewDebug.setFlag(1, 'WEST'); await t.until(() => away(0) === 0, 20000); out.again = away(0); out.left = away(1);
      // A new flag is a whole one
      __ewDebug.setFlag(1, 'EAST'); await calm(0); out.fresh = rag(); __ewDebug.setFlag(1, null);
      return out;
    }),

    hull: page(async t => {
      const out = {};
      for (const [team, s] of [['WEST', 1], ['EAST', -1]]) {
        __ewDebug.setFlag(1, team); await t.until(() => away(0) === 0 && Math.abs(lean(0)[0]) < 0.01, 20000); const l = sites()[0].spot, u = await put(team, 'TANK', l.x - s * 46, l.z), f = out[team] = { before: away(0), lean: 0 };
        for (let d = -46; d <= 46; d += 5) { __ewDebug.shove(u.id, l.x + s * d, l.z); for (let k = 0; k < 4; k++) await t.frame(); f.lean = Math.max(f.lean, lean(0)[0] * s); }
        f.after = away(0); await t.clear();
      }
      return out;
    }),

    effects: page(async t => {
      // What lies about still does when the scene is built anew
      const out = { was: away(1), scene: __ewScene.uuid }; [...document.querySelectorAll('button')].find(b => /FX/.test(b.textContent)).click();
      await t.until(() => __ewScene.uuid !== out.scene && flags()?.userData.sites?.length && mesh('cloth').instanceColor, 20000); await t.wait(1500); out.is = away(1); return out;
    }),
  }, {
    hoist(out, check) {
      check(out.bare.every(s => !s), 'a flag is up where nobody has been yet: ' + out.bare);
      for (const k of ['WEST', 'EAST']) {
        const l = out.steps[k], say = k + ': ' + l.map(([s, u]) => s + ' ' + no(u)).join(', ');
        check(l.slice(0, 5).every(([s]) => s === k) && l[5][0] !== k && l[5][0], 'the wrong colours on the pole: ' + say);
        check(l[0][1] < l[1][1] - 5 && l[1][1] < l[2][1] - 5 && l[2][1] < l[3][1] - 5 && l[3][1] > 45, 'it does not go up with the capture: ' + say);
        check(l[4][1] < l[3][1] - 12 && l[5][1] < l[4][1] - 5, 'it does not come down: ' + say);
        const m = out.men[k]; check(m.half[0] === k && !m.half[1], `${k}: half won, the pole shows ${m.half}`); check(m.won[0] === k && m.won[1] > 45, `${k}: won, the flag is ${m.won}`);
      }
      check(out.compiled === 0, `the first flag compiled ${out.compiled} shaders`);
    },
    wind(out, check) {
      for (const a of Object.keys(out.edge)) check(out.edge[a][0] > 0.55 && out.edge[a][1] > 0.7, `with the wind at ${a} one sees it from its edge: ${out.edge[a].map(no)}`);
      for (const a of ['0', '0.7', '3.14', '-2.4']) check(out[a] > 0.9, `with the wind at ${a} it flies ${no(out[a])} that way`);
      check(out.moves > 0.02, `the cloth does not move: ${no(out.moves)}`);
    },
    both(out, check) {
      check(out.quiet[0] < 0.01, 'the dial is lit beyond what was won: ' + out.quiet.map(no)); check(out.red > 0.5 && out.high - out.low > 0.3, `contested, and the dial does not beat: ${no(out.red)} red, ${no(out.low)} to ${no(out.high)}`);
    },
    shell(out, check) {
      check(!out.whole && out.torn > 0.05 && !out.fresh, `the cloth: torn ${no(out.whole)}, after a shell ${no(out.torn)}, the next one ${no(out.fresh)}`);
      check(out.hit > 0.15, `a shell beside it moved ${no(out.hit)} of the bags`); check(out.fought > 0.15, `with the enemy in it they stack up bags: ${no(out.fought)} still lie about`);
      check(out.again === 0, `${no(out.again)} still lie about, and nobody puts them back`); check(out.nobody > 0.15 && out.left > 0.15, `where nobody holds it ${no(out.nobody)}, later ${no(out.left)} lie about`);
    },
    hull(out, check) {
      for (const k of ['WEST', 'EAST']) { const f = out[k]; check(!f.before && f.after > 0.1, `${k}: a tank right through it moved ${no(f.after)} of the bags`); check(f.lean > 0.04, `${k}: and bent the pole by ${no(f.lean)}`); }
    },
    effects(out, check) { check(out.was > 0.15 && Math.abs(out.is - out.was) < 0.02, `before the switch of the effects ${no(out.was)} lay about, afterwards ${no(out.is)}`); },
  });

  // Where it stands. What the rules have there, and what must not be under its foot
  const stands = page(async t => {
    await t.until(() => flags() && mesh('poles'), 9000); await t.wait(800); const a = mesh('poles').instanceMatrix.array, out = { on: [] };
    sites().forEach((l, i) => {
      const x = a[i * 16 + 12], z = a[i * 16 + 14], r = Math.hypot(x - l.cap.x, z - l.cap.y); if (r > l.cap.radius - 4) out.on.push('outside its circle');
      for (const b of __ewDebug.buildings) if (Math.abs(b.x - x) < (b.width ?? 57) / 2 && Math.abs(b.y - z) < (b.height ?? 44) / 2) out.on.push('a house');
      for (const b of __ewScene.getObjectByName('bridges').userData.bridges) if (Math.abs(b.t.x - x) < (b.t.width || 85) / 2 && Math.abs(b.t.y - z) < (b.t.height || 40) / 2) out.on.push('a bridge');
      for (const s of __ewDebug.solids()) if (s.type !== 'building' && Math.hypot(s.x - x, s.y - z) < 9) out.on.push(s.type);
      const rail = __ewDebug.railX(z); if (rail !== null && Math.abs(rail - x) < 14) out.on.push('the rails');
    });
    // The cloth in a place without air
    __ewDebug.setFlag(1, 'WEST'); await calm(0); const s = sites()[0], y = s.y + 50; await t.look(s.spot.x, s.spot.z, [0, 0.5, 1], 150); let most = 0, was = null;
    for (let i = 0; i < 6; i++) { const p = await t.snap(s.spot.x + 7, s.spot.z, y, 6); if (was) most = Math.max(most, t.differs(p, was)); was = p; await t.wait(150); } await t.look(); out.moves = most;
    return out;
  });
  for (const map of ['DESERT', 'URBAN', 'VOLCANO', 'MOON']) await field({ stands }, { stands(out, check) { check(!out.on.length, `${map}: a flag stands on ${out.on}`); if (map === 'MOON') check(out.moves < 0.01, `${map}: the cloth waves without air: ${no(out.moves)}`); } }, { map });

  // The nine: theirs the moment somebody is there, and still somebody has to pull it up
  await field({
    nine: page(async t => {
      await t.until(() => flags() && mesh('cloth').instanceColor, 9000); await t.wait(1200); const out = { n: sites().length }, i = sites().findIndex(l => l.cap.x === 160), c = sites()[i].cap;
      await put('WEST', 'MEDIC', c.x, c.y); await t.until(() => { __ewDebug.fastForward(1); return c.owner; }, 9000); await t.frame(); out.first = cloth(i).up; const d = await calm(i); out.up = d.up; out.side = d.side; return out;
    }),
  }, { nine(out, check) { check(out.n === 9, `${out.n} flags`); check(out.side === 'WEST' && out.up > 35 && out.first < out.up - 8, `taken, it is at ${no(out.first)} and then at ${no(out.up)}, ${out.side}`); } }, { mode: 'flags' });

  // The two one steals: down the wind at home, behind whoever runs with it
  await field({
    stolen: page(async t => {
      const sheet = team => { let s = null; __ewScene.getObjectByName('banner:' + team)?.traverse(o => { if (o.geometry?.getAttribute('aRag')) s = o; }); s.updateWorldMatrix(true, false); const e = s.matrixWorld.elements, l = Math.hypot(e[0], e[1], e[2]); return [e[0] / l, e[2] / l, s.material.color.b > s.material.color.r ? 'WEST' : 'EAST']; }, out = {};
      await t.until(() => __ewScene.getObjectByName('banner:WEST'), 9000); __ewDebug.flatten();
      for (const team of ['WEST', 'EAST']) {
        const f = out[team] = {}, foe = other(team); f.home = await t.until(() => { __ewDebug.wind(3.14, 1); return sheet(team)[0] < -0.94; }, 6000); f.side = sheet(team)[2];
        const b = () => __ewDebug.banners().flags.find(q => q.team === team), s = foe === 'WEST' ? -1 : 1, at = b(); __ewDebug.stance(foe, 'advance'); __ewDebug.spawn(foe, 'SOLDIER', at.x + s * 30, at.y);
        await t.until(() => { __ewDebug.fastForward(2); return b().state === 'taken'; }, 15000); await t.skip(60); const x = b().x; await t.skip(40); f.ran = (b().x - x) * s; f.behind = -sheet(team)[0] * s; await t.clear(); await t.skip(1300);
      }
      return out;
    }),
  }, { stolen(out, check) { for (const k of ['WEST', 'EAST']) { const f = out[k]; check(f.home && f.side === k, `${k}: on its stand it does not fly down the wind, or is ${f.side}`); check(f.ran > 2 && f.behind > 0.7, `${k}: whoever ran ${no(f.ran)} with it has it ${no(f.behind)} behind him`); } } }, { mode: 'ctf' });
})();
