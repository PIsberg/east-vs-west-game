/**
 * The depots. A flag one holds is where the next men arrive, as long as there are loads at it,
 * the road is open and nobody has hit what lies there. What one saw was a stack that changed
 * from one picture to the next, in the middle of a gold mine if that was where the rules had it.
 */
const field = require('./field.cjs');

const HELP = `
  const camps = () => __ewScene.getObjectByName('depots')?.userData.camps, mesh = n => __ewScene.getObjectByName('depots').getObjectByName(n), D = () => __ewDebug.depots(), GONE = 4;
  const HOME = 0, loads = c => new Set(c.bits.filter(o => o.p.slot !== undefined && o.mode === HOME && o.size > 0.9).map(o => o.p.slot)).size, boards = c => c.bits.filter(o => o.p.slot === undefined);
  const size = (n, i) => { const a = mesh(n).instanceMatrix.array, at = i * 16; return [Math.hypot(a[at], a[at + 1], a[at + 2]), Math.hypot(a[at + 4], a[at + 5], a[at + 6])]; };
  const lamp = i => { const a = mesh('lamp').instanceColor.array; return [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]; }, tone = i => { const [r, g] = lamp(i); return g > r * 1.5 ? 'green' : r > g * 2.5 ? 'red' : r > g ? 'amber' : 'out'; };
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey));
  // The land where they pitched it: how uneven, and how far from where the men arrive
  const spot = i => { const c = camps()[i], d = D()[i]; return { off: Math.hypot(c.x - d.gx, c.z - d.gy), x: c.x, z: c.z }; };
  const fill = async (n = 5) => { for (let k = 0; k < n; k++) { __ewDebug.fastForward(430); await t.frame(); } };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);

(async () => {
  await field({
    supply: page(async t => {
      const out = {}; await t.until(() => camps(), 9000); await t.wait(1000); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); const old = programs(); out.none = [0, 2].map(i => size('tent', i)[0]);
      __ewDebug.setFlag(0, 'WEST'); __ewDebug.setFlag(2, 'EAST'); await t.until(() => [0, 2].every(i => camps()[i].key && boards(camps()[i]).every(o => o.mode === HOME)), 40000);
      for (const [i, team] of [[0, 'WEST'], [2, 'EAST']]) out[team] = { ...spot(i), tent: size('tent', i), lamp: tone(i), empty: loads(camps()[i]) };
      out.compiled = [...programs()].filter(k => !old.has(k)).length; // before a supply drop or a man brings one of his own
      await fill();
      for (const [i, team] of [[0, 'WEST'], [2, 'EAST']]) {
        const c = camps()[i], f = out[team]; await t.until(() => loads(c) === D()[i].stock, 20000); f.full = loads(c); f.stock = D()[i].stock;
        // Whoever arrives takes one with him
        __ewDebug.addMoney?.(team, 500); __ewDebug.issue({ kind: 'spawn', team, type: 'SOLDIER', front: true, lane: i ? 'bot' : 'top' }); await t.until(() => loads(c) === f.full - 1, 9000); f.taken = loads(c); f.rules = D()[i].stock; await t.clear();
        // Enemy near: a net over it, and the lamp
        const foe = team === 'WEST' ? 'EAST' : 'WEST'; __ewDebug.spawn(foe, 'MEDIC', D()[i].x + (team === 'WEST' ? 45 : -45), D()[i].gy); await t.until(() => D()[i].state === 'shut' && c.net > 0.98, 20000); f.net = c.net; f.shut = D()[i].state; f.red = tone(i);
        __ewDebug.kill(foe); await t.until(() => D()[i].state === 'open' && c.net < 0.02, 20000); f.off_ = c.net; f.green = tone(i); await t.clear();
      }
      return out;
    }),

    blown: page(async t => {
      const out = {}; await t.until(() => camps(), 9000); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); __ewDebug.setFlag(0, 'WEST'); await t.frame(); await fill(); const c = camps()[0]; await t.until(() => loads(c) === D()[0].stock && loads(c) > 2, 30000); out.before = loads(c);
      const was = c.bits.filter(o => o.mode === HOME).length; for (let i = 0; i < 90 && !__ewDebug.spawn('EAST', 'MISSILE_STRIKE', D()[0].gx, D()[0].gy); i++) await t.skip(100); await t.until(() => { if (D()[0].state === 'blown') return true; __ewDebug.fastForward(2); return false; }, 20000);
      await t.until(() => c.blown && c.bits.filter(o => o.mode === HOME).length < was * 0.3, 9000); out.left = c.bits.filter(o => o.mode === HOME && !o.p.firm).length; await t.until(() => size('tent', 0)[1] < 0.25, 9000); out.tent = size('tent', 0)[1]; await t.until(() => c.flames.length && c.flames[0].heat > 0.3, 9000); out.heat = c.flames[0]?.heat; out.lamp = tone(0);
      __ewDebug.setFlag(0, 'WEST'); await t.skip(1600); await t.until(() => !c.blown && boards(c).every(o => o.mode === HOME) && size('tent', 0)[1] > 0.95, 40000); out.again = boards(c).every(o => o.mode === HOME); out.up = size('tent', 0)[1]; await t.until(() => !c.flames.length, 30000); out.fire = c.flames.length;
      return out;
    }),

    lost: page(async t => {
      const out = {}; await t.until(() => camps(), 9000); __ewDebug.setFlag(0, 'WEST'); await t.until(() => camps()[0].key, 9000); await t.until(() => size('tent', 0)[1] > 0.95, 9000); out.west = [camps()[0].m, size('tent', 0)[1]];
      __ewDebug.setFlag(0, 'EAST'); await t.until(() => camps()[0].key.startsWith('EAST') && size('tent', 0)[1] > 0.95, 9000); out.east = [camps()[0].m, size('tent', 0)[1]]; __ewDebug.setFlag(0, null); await t.until(() => !camps()[0].key, 9000); await t.frame(); out.none = size('tent', 0)[0]; return out;
    }),
  }, {
    supply(out, check) {
      check(out.none.every(s => s < 0.01), 'a tent at a flag that is nobody\'s: ' + say(out.none));
      for (const k of ['WEST', 'EAST']) {
        const f = out[k]; check(f.tent[0] > 0.9 && f.tent[1] > 0.9 && f.lamp === 'green' && f.empty === 0, `${k} moves in: ${say(f)}`); check(f.off <= 36.5, `${k}: the camp is ${f.off.toFixed(0)} px from where the men arrive`);
        check(f.full > 2 && f.full === f.stock, `${k}: ${f.full} loads lie there, ${f.stock} by the rules`); check(f.taken === f.full - 1 && f.rules <= f.full, `${k}: somebody arrives, and ${f.taken} of ${f.full} are left, ${f.rules} by the rules`); check(f.shut === 'shut' && f.net > 0.98 && f.red === 'red', `${k}: the enemy is near, and the net ${f.net}, the lamp ${f.red}`); check(f.off_ < 0.02 && f.green === 'green', `${k}: he is gone, and the net ${f.off_}, the lamp ${f.green}`);
      }
      check(out.compiled === 0, `the first depot compiled ${out.compiled} shaders`);
    },
    blown(out, check) {
      check(out.before > 2 && out.left === 0, `hit, and ${out.left} pieces of it lie where they lay`); check(out.tent < 0.25 && out.heat > 0.3 && out.lamp !== 'green', 'it went up: ' + say(out)); check(out.again && out.up > 0.95 && !out.fire, 'nobody puts it up again: ' + say(out));
    },
    lost(out, check) { check(out.west[0] === 1 && out.east[0] === -1 && out.east[1] > 0.95, 'taken from the other side: ' + say(out)); check(out.none < 0.01, 'nobody holds it, and the tent stands'); },
  });

  // Seven grounds: never in a house, on the rails, in a mine or up a slope if it can be helped
  for (const map of ['COUNTRYSIDE', 'DESERT', 'MOON']) await field({
    ground: page(async t => {
      await t.until(() => camps(), 9000); __ewDebug.setFlag(0, 'WEST'); __ewDebug.setFlag(1, 'WEST'); __ewDebug.setFlag(2, 'EAST'); await t.until(() => camps().every(c => c.key), 9000);
      const mines = __ewScene.getObjectByName('mines').userData.sites.map(s => s.spot);
      return camps().map((c, i) => ({ off: spot(i).off, mine: Math.min(...mines.map(m => Math.hypot(m.x - c.x, m.z - c.z))) }));
    }),
  }, { ground(out, check) { for (const c of Object.values(out)) check(c.mine > 26 && c.off <= 36.5, `${map}: pitched ${say(c)}`); } }, { map });
})();
