/**
 * The gold mines. They pay whoever holds them, every second, and what one saw were five grey
 * lumps, four yellow ones and a door frame that led nowhere, the same whether somebody held
 * the place, fought over it or had blown it up.
 */
const field = require('./field.cjs');

const HELP = `
  const mines = () => __ewScene.getObjectByName('mines'), sites = () => mines().userData.sites, mesh = n => mines().getObjectByName(n);
  // Where the graphics card has it, from the middle of the mine, and how big
  const part = (n, i, k = i) => { const a = mesh(n).instanceMatrix.array, at = k * 16, s = sites()[i]; return { x: a[at + 12] - s.spot.x, up: a[at + 13] - s.y, z: a[at + 14] - s.spot.z, size: Math.hypot(a[at], a[at + 1], a[at + 2]), turn: [a[at], a[at + 1], a[at + 2]] }; };
  const gold = i => { let n = 0; for (let k = 0; k < 16; k++) if (part('nuggets', i, i * 16 + k).size > 0.1) n++; return n; };
  // What goes on there for so many pictures: how far the cart runs, the bucket and the wheel
  const watch = async (i, pictures, done = () => false) => {
    const f = { cart: [9e9, -9e9], bucket: [9e9, -9e9], turned: 0, loaded: 0, empty: 0 }; let was = null;
    for (let k = 0; k < pictures && !done(f); k++) {
      await t.frame(); const c = part('cart', i), b = part('bucket', i), w = part('wheel', i), l = part('load', i);
      f.cart = [Math.min(f.cart[0], c.x), Math.max(f.cart[1], c.x)]; f.bucket = [Math.min(f.bucket[0], b.up), Math.max(f.bucket[1], b.up)]; if (was) f.turned += Math.hypot(...w.turn.map((v, q) => v - was[q])); was = w.turn; if (l.size > 0.5) f.loaded++; else f.empty++;
    }
    return f;
  };
  const still = f => f.cart[1] - f.cart[0] < 0.01 && f.bucket[1] - f.bucket[0] < 0.01 && f.turned < 0.01, round = f => f.cart[1] - f.cart[0] > 9 && f.bucket[1] - f.bucket[0] > 15 && f.loaded && f.empty;
  const put = async (team, type, x, y) => { const had = new Set(t.men(team, type).map(u => u.id)); __ewDebug.stance(team, 'hold'); __ewDebug.spawn(team, type, x, y); const u = await t.until(() => t.men(team, type).find(u => !had.has(u.id)), 9000); for (const o of t.men(team, type)) __ewDebug.shove(o.id, x, y); return u; };
  const rests = i => t.until(() => mines().userData.gear[i].work === 0, 9000), programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey));
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const busy = f => f.cart[1] - f.cart[0] > 5 || f.bucket[1] - f.bucket[0] > 5;
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);

(async () => {
  await field({
    work: page(async t => {
      const out = {}; await t.until(() => mines() && sites().length, 9000); await t.wait(1500); out.n = sites().length;
      out.nobody = await watch(0, 20); const old = programs();
      for (const [i, team] of [[0, 'WEST'], [1, 'EAST']]) {
        const f = out[team] = { gold: gold(i) }, c = sites()[i].cap; __ewDebug.setFlag(3 + i, team);
        f.round = await watch(i, 700, round); await t.until(() => gold(i) > f.gold, 20000); f.more = gold(i); out.compiled ??= [...programs()].filter(k => !old.has(k)).length; // before anybody with a shader of his own comes
        // The enemy is in it: whoever worked there is gone. And back when he is
        const foe = team === 'WEST' ? 'EAST' : 'WEST'; await put(team, 'MEDIC', c.x - 30, c.y); await put(foe, 'MEDIC', c.x + 30, c.y); await rests(i); f.fought = await watch(i, 15);
        __ewDebug.kill(foe); await t.until(() => !t.men(foe).length, 9000); __ewDebug.setFlag(3 + i, team); f.again = await watch(i, 700, f => f.cart[1] - f.cart[0] > 5 || f.bucket[1] - f.bucket[0] > 5); await t.clear();
      }
      return out;
    }),

    shell: page(async t => {
      const out = {}, c = sites()[0], n = __ewDebug.fxStats.fireballs; __ewDebug.setFlag(3, 'WEST'); await t.until(() => part('wheel', 0).up > 30, 9000); out.before = part('wheel', 0).up;
      for (let i = 0; i < 90 && !__ewDebug.spawn('EAST', 'CRUISE', c.spot.x + 5, c.spot.z + 6); i++) await t.skip(100); await t.until(() => { if (__ewDebug.fxStats.fireballs > n) return true; __ewDebug.fastForward(2); return false; }, 20000);
      await t.until(() => part('wheel', 0).up < 3, 9000); out.hit = part('wheel', 0).up; out.stands = c.bits.filter(o => o.p.skin && o.mode === 0).length; await rests(0); out.down = await watch(0, 10);
      // Whoever holds it builds it up again and goes on
      await t.until(() => part('wheel', 0).up > 30 && c.bits.every(o => o.mode === 0), 30000); out.after = part('wheel', 0).up; out.again = await watch(0, 700, f => f.cart[1] - f.cart[0] > 5 || f.bucket[1] - f.bucket[0] > 5);
      return out;
    }),
  }, {
    work(out, check) {
      check(out.n === 2, `${out.n} mines`); check(out.nobody.turned < 0.01 && out.nobody.cart[1] - out.nobody.cart[0] < 0.01, 'somebody works where nobody is: ' + say(out.nobody));
      for (const k of ['WEST', 'EAST']) {
        const f = out[k]; check(f.round.cart[1] - f.round.cart[0] > 9 && f.round.bucket[1] - f.round.bucket[0] > 15 && f.round.turned > 2 && f.round.loaded && f.round.empty, `${k} holds it, and nobody works: ${say(f.round)}`);
        check(f.more > f.gold, `${k}: the heap stays at ${f.more}`); check(f.fought.turned < 0.01 && f.fought.cart[1] - f.fought.cart[0] < 0.01, `${k}: they go on working with the enemy beside them: ${say(f.fought)}`);
        check(busy(f.again), `${k}: and do not come back: ${say(f.again)}`);
      }
      check(out.compiled === 0, `the first shift compiled ${out.compiled} shaders`);
    },
    shell(out, check) {
      check(out.before > 30 && out.hit < 3 && out.stands === 0, `a shell into the tower: the wheel from ${out.before} to ${out.hit}, ${out.stands} pieces of it still stand`);
      check(out.down.cart[1] - out.down.cart[0] < 0.01, 'and work goes on'); check(out.after > 30 && busy(out.again), `nobody builds it up again: the wheel at ${out.after}, ${say(out.again)}`);
    },
  });

  await field({
    drill: page(async t => {
      const out = {}; await t.until(() => mines() && sites().length, 9000); await t.wait(1000); __ewDebug.setFlag(3, 'WEST'); out.w = await watch(0, 300, f => f.turned > 3); out.bucket = part('bucket', 0).size; return out;
    }),
  }, { drill(out, check) { check(out.w.turned > 3 && out.bucket < 0.01, 'on the Moon the drill does not turn, or a bucket hangs in it: ' + say(out)); } }, { map: 'MOON' });
})();
