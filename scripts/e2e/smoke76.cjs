/**
 * The river and whoever is in it. Before this test:
 *   - Men walked ON the water: the rules slow whoever fords to half his pace and shorten his
 *     reach, and what one saw was a man taking his time on a blue ribbon.
 *   - A shell in the river was a ball of fire and a scorch mark, like anywhere else.
 *   - The bank was a brown stripe, level with the water, and broken ice two flat polygons.
 * The line between bank and water is worked out twice, for the land in utils/relief.ts and in the
 * shader of the water (Water.tsx). Only the picture knows whether they agree.
 */
const field = require('./field.cjs');

const HELP = `
  const spray = () => __ewScene.getObjectByName('spray').userData, segs = () => __ewDebug.riverSegs, near = l => l.slice().sort((a, b) => Math.abs(a.y - 405) - Math.abs(b.y - 405))[0];
  const feet = id => t.at(t.hull(id).parent)[1];
  // A man at a spot, told to stay there
  const man = async (team, x, y, type = 'SOLDIER') => { __ewDebug.stance(team, 'hold'); const had = new Set(t.men(team, type).map(u => u.id)); __ewDebug.spawn(team, type, x, y); const u = await t.until(() => t.men(team, type).find(u => !had.has(u.id) && t.hull(u.id)), 9000);
    for (const o of t.men(team, type)) if (o.id !== u.id && !had.has(o.id)) __ewDebug.shove(o.id, team === 'WEST' ? 40 : 760, 420); return u; };
  // Measured when the picture has caught up: on a busy machine two pictures later he may still stand where he was
  const put = async (u, x, y) => { __ewDebug.shove(u.id, x, y); await t.frame(); await t.frame(); await t.until(() => { const p = t.at(t.hull(u.id).parent); return Math.hypot(p[0] - x, p[2] - y) < 3; }, 3000); return feet(u.id); };
  const strike = async (team, type, x, y) => { for (let i = 0; i < 90 && !__ewDebug.spawn(team, type, x, y); i++) await t.skip(100); }; // the planes have to come home first
  const bridges = () => __ewScene.getObjectByName('bridges').userData.bridges;
  // The shaders written here: a sign that says a bridge is down brings one of its own, and that is another matter
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey).filter(k => /^\\d/.test(k) || !k.endsWith('onBeforeCompile(){}')));
  const mean = (l, k) => l.reduce((s, c) => s + c[k], 0) / l.length;
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const no = u => u.toFixed(1);

(async () => {
  await field({
    ford: page(async t => {
      const out = {}, s = near(segs()), half = s.w / 2;
      for (const team of ['WEST', 'EAST']) {
        const ashore = s.x + (team === 'WEST' ? -1 : 1) * (half + 40), u = await man(team, ashore, s.y), f = out[team] = {};
        // The very first one to get his feet wet must not stop the picture
        await put(u, ashore, s.y); await t.wait(1500); const old = programs(), dry = !spray().splashes;
        f.middle = await put(u, s.x, s.y); await t.until(() => spray().splashes, 6000); await t.wait(600); if (dry) out.compiled = [...programs()].filter(k => !old.has(k)).length;
        // Down the bank and in, a pixel at a time: no step anywhere. He takes one or the other by himself, for he wants to the bridge
        let was = null, jump = 0; for (let d = half + 12; d > 2; d -= 1) { await put(u, s.x + (team === 'WEST' ? -d : d), s.y); const p = t.at(t.hull(u.id).parent); if (was) jump = Math.max(jump, Math.abs(p[1] - was[1]) / Math.max(1, Math.hypot(p[0] - was[0], p[2] - was[2]))); was = p; f.bank = Math.max(f.bank ?? -9, p[1]); }
        f.jump = jump;
        const b = bridges()[0]; f.bridge = await put(u, b.t.x, b.t.y);
        await put(u, s.x + (team === 'WEST' ? 3 : -3), s.y); f.stands = await t.until(() => t.clip(u.id) === 'WadeStand', 6000) ? 'WadeStand' : t.clip(u.id); await t.wait(800); f.still = t.clip(u.id);
        await t.clear();
      }
      // The way across, with nothing to cross on: rings all the way, his rifle over his head
      for (const b of bridges()) { b.t.state = 'broken'; b.t.health = 0; }
      const u = await man('WEST', s.x - half - 8, s.y); await put(u, s.x - half - 8, s.y); await t.wait(1500); out.ashore = spray().rings;
      __ewDebug.stance('WEST', 'advance'); const clips = {}; let gun = 0; out.across = await t.until(() => { __ewDebug.fastForward(1); const m = t.men('WEST').find(m => m.id === u.id); if (!m) return 'gone'; const c = t.clip(u.id); clips[c] = (clips[c] ?? 0) + 1; if (c === 'Wade') gun = Math.max(gun, t.at(t.bone(u.id, 'Gun'))[1] - t.at(t.bone(u.id, 'Chest'))[1]); return m.x > s.x + half + 12; }, 30000);
      out.rings = spray().rings - out.ashore; out.clips = clips; out.gun = gun; await t.clear();
      return out;
    }),

    shore: page(async t => {
      // From above, where the shader ends and where the land begins
      const out = { water: 0, bank: 0, of: 0 }, wig = (z, s) => 2 * Math.sin(z * 0.113 + s * 2.1) + 1.5 * Math.sin(z * 0.047 + s * 5.3), blue = l => mean(l, 2) - mean(l, 0);
      const all = segs().slice().sort((a, b) => a.y - b.y), xAt = z => { const i = all.findIndex(s => s.y > z), a = all[i - 1], b = all[i]; return a.x + (b.x - a.x) * (z - a.y) / (b.y - a.y); };
      const free = z => bridges().every(b => Math.abs(b.t.y - z) > 45), w = all[0].w / 2; out.miss = [];
      const hidden = ['meadow', 'spray', 'flags', 'supplies'].map(n => __ewScene.getObjectByName(n)).filter(Boolean); for (const o of hidden) o.visible = false;
      for (let z = 345; z < 445; z += 7) if (free(z)) {
        const x = xAt(z); await t.look(x, z, [0, 1, 0.12], 150);
        for (const s of [-1, 1]) { const edge = w - 2.4 - wig(z, s), a = blue(await t.snap(x + s * (edge - 5), z, 0, 0.8)), b = blue(await t.snap(x + s * (edge + 4), z, 1.5, 0.8)); out.of++; if (a > -10) out.water++; else out.miss.push([Math.round(z), s, 'in', Math.round(a)]); if (b < -10) out.bank++; else out.miss.push([Math.round(z), s, 'out', Math.round(b)]); }
      }
      for (const o of hidden) o.visible = true; await t.look();
      return out;
    }),

    shell: page(async t => {
      const out = {}, s = near(segs()), fire = () => __ewScene.getObjectByName('fire'), blasts = () => __ewDebug.fxStats.fireballs;
      // The flames of a blast there, by the widest one that is drawn
      const burst = async (x, y) => {
        await t.skip(200); const n = blasts(), had = spray().splashes; await strike('WEST', 'CRUISE', x, y);
        await t.until(() => { if (blasts() > n) return true; __ewDebug.fastForward(2); return false; }, 20000); let wide = 0, high = 0;
        const from = Date.now(); while (Date.now() - from < 1500) { await t.frame(); const m = fire(), a = m.instanceMatrix.array, d = m.geometry.getAttribute('aData').array; for (let i = 0; i < m.count; i++) if (Math.hypot(a[i * 16 + 12] - x, a[i * 16 + 14] - y) < 45 && d[i * 4] !== 0) { wide = Math.max(wide, a[i * 16]); } high = Math.max(high, spray().dropsTill - spray().now); }
        return { wide, high, splashes: spray().splashes - had };
      };
      const h = __ewDebug.hills, x = [560, 600, 640, 220, 180].find(x => h.every(o => Math.hypot(o.x - x, o.y - 400) > o.size + 40)) ?? 600;
      out.land = await burst(x, 400);
      out.water = await burst(s.x, s.y);
      return out;
    }),

    dry: page(async t => {
      const out = {}, l = () => __ewDebug.landmark().now, s = near(segs()); __ewDebug.razeLandmark('WEST'); await strike('WEST', 'MISSILE_STRIKE', l().x, Math.max(101, l().y));
      for (let i = 0; i < 600 && !l().fell; i++) __ewDebug.fastForward(1);
      out.fell = !!l().fell; await t.skip(620); await t.wait(400); out.left = segs().length;
      const u = await man('WEST', s.x, s.y); await put(u, s.x, s.y); const f = []; for (let i = 0; i < 9; i++) { f.push(feet(u.id)); await t.frame(); } out.feet = f.sort((a, b) => a - b)[4]; // the whole picture still shakes from the fall
      const n = spray().rings; await t.wait(2500); out.rings = spray().rings - n;
      return out;
    }),
  }, {
    ford(out, check) {
      for (const k of ['WEST', 'EAST']) {
        const f = out[k];
        check(f.middle < -7 && f.middle > -10, `${k}: in the middle of the river his boots are at ${no(f.middle)}, he does not stand in it`);
        check(f.jump < 1.1, `${k}: on his way in he drops ${no(f.jump)} in one step`);
        check(f.bridge > 2, `${k}: on a bridge he stands at ${no(f.bridge)}`);
        check(f.stands === 'WadeStand' && f.still === 'WadeStand', `${k}: up to his hips in water he is in ${f.stands}, then ${f.still}`);
      }
      check(Math.max(out.WEST.bank, out.EAST.bank) > 1.5 && Math.min(out.WEST.bank, out.EAST.bank) > 0.3, `the banks are ${no(out.WEST.bank)} and ${no(out.EAST.bank)} high`);
      check(out.compiled === 0, `the first splash compiled ${out.compiled} shaders`);
      check(out.across === true, 'nobody got across: ' + out.across);
      check(out.rings >= 5, `he made ${out.rings} rings on his way`);
      check(out.clips.Wade > 20 && out.gun > 2, `he waded in ${JSON.stringify(out.clips)}, the gun ${no(out.gun)} above his chest`);
    },
    shore(out, check) {
      check(out.of >= 14, `only ${out.of} places looked at`);
      check(out.water >= out.of * 0.85 && out.bank >= out.of * 0.85, `of ${out.of} places, water where it should be at ${out.water} and land at ${out.bank}: ${JSON.stringify(out.miss)}`);
    },
    shell(out, check) {
      check(out.water.splashes > 0 && out.water.high > 0.8, `a shell in the river made ${out.water.splashes} splashes, drops for ${no(out.water.high)} s`);
      check(out.water.wide < out.land.wide * 0.65, `the fire over the water is ${no(out.water.wide)} wide, on land ${no(out.land.wide)}`);
      check(out.land.high < out.water.high * 0.6, `a shell on land threw drops for ${no(out.land.high)} s, one in the river for ${no(out.water.high)}`); // planks of a bridge nearby may fall in
    },
    dry(out, check) {
      check(out.fell && !out.left, 'the dam did not fall, or the river is still there');
      check(out.feet > -0.5 && !out.rings, `in the dry bed he stands at ${no(out.feet)} and makes ${out.rings} rings`);
    },
  });

  await field({
    ice: page(async t => {
      const out = {}, s = near(segs()), light = async () => { const l = await t.snap(s.x, s.y, 0, 9); return (mean(l, 0) + mean(l, 1) + mean(l, 2)) / 3; };
      await t.look(s.x, s.y, [0, 1, 0.25], 130); out.whole = await light();
      const u = await man('WEST', s.x, s.y); out.on = await put(u, s.x, s.y); await t.wait(1200); out.dry = spray().rings; await t.clear();
      await strike('EAST', 'MISSILE_STRIKE', 620, 420); await t.skip(300); await t.wait(1500); // what a missile needs is there now
      const old = programs(), closed = () => segs().every(o => o.frozen);
      for (let i = 0; i < 6 && closed(); i++) { await strike('EAST', 'MISSILE_STRIKE', s.x, s.y); for (let k = 0; k < 90 && closed(); k++) await t.skip(5); }
      out.open = segs().filter(o => !o.frozen).length; await t.skip(400); await t.wait(1500); out.hole = await light();
      const h = near(segs().filter(o => !o.frozen)), v = await man('WEST', h.x, h.y); out.in = await put(v, h.x, h.y); await t.wait(1500); out.wet = spray().rings - out.dry;
      const far = segs().filter(o => o.frozen && o.y > 60 && o.y < 440 && segs().every(q => q.frozen || Math.abs(q.y - o.y) > 30))[0]; out.beside = far && await put(v, far.x, far.y);
      await t.clear(); out.compiled = [...programs()].filter(k => !old.has(k)).length;
      await t.skip(3900); await t.until(closed, 9000); for (let i = 0; i < 60 && !(out.again > out.whole * 0.85); i++) { await t.wait(300); out.again = await light(); } await t.look();
      const w = await man('WEST', h.x, h.y); await t.until(() => { __ewDebug.shove(w.id, h.x, h.y); return feet(w.id) > -0.3; }, 9000); out.after = feet(w.id);
      return out;
    }),
  }, {
    ice(out, check) {
      check(out.on > -0.5 && !out.dry, `on the ice he stands at ${no(out.on)} and makes ${out.dry} rings`);
      check(out.open > 0, 'the ice did not break');
      check(out.in < -5, `in the hole he stands at ${no(out.in)}`); check(out.wet > 0, 'and makes no rings');
      check(out.beside === undefined || out.beside > -0.5, `beside the hole he stands at ${no(out.beside ?? 0)}`);
      check(out.hole < out.whole * 0.7, `the hole is as light as the ice: ${no(out.hole)} against ${no(out.whole)}`);
      check(out.again > out.whole * 0.85 && out.after > -0.5, `frozen over it is ${no(out.again)} light against ${no(out.whole)}, and he stands at ${no(out.after)}`);
      check(out.compiled === 0, `breaking it compiled ${out.compiled} shaders`);
    },
  }, { map: 'WINTER' });

  await field({
    wadi: page(async t => {
      const out = {}, s = near(segs()), u = await man('EAST', s.x, s.y); out.feet = await put(u, s.x, s.y); await t.wait(1500); out.rings = spray().rings; out.splashes = spray().splashes;
      return out;
    }),
  }, {
    wadi(out, check) { check(out.feet < -2 && out.feet > -5, `in the sand of the wadi he stands at ${no(out.feet)}`); check(!out.rings && !out.splashes, `the sand made ${out.rings} rings and ${out.splashes} splashes`); },
  }, { map: 'DESERT' });
})();
