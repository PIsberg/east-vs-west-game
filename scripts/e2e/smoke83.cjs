/**
 * The coast of the archipelago, where the field ends and the country begins. Before this test:
 *   - Beside the railway the land had two holes one saw the sea through: whatever lay at height 0
 *     was taken for the field and left out, and the ground of the field ended 15 px earlier.
 *   - A strait ended in a straight line, light water against dark, with square bits of turf in it.
 *   - The sea was the same dark blue up to the sand, without a wave.
 *
 * Now the land, the water in the straits and the sea all work with one `COAST` (utils/channels.ts),
 * and the sea reads from the grid of the land how deep it is, so the surf lies where the beach is.
 * Names on the command line run only those parts.
 */
const field = require('./field.cjs');

const HELP = `
  const V = __ewCamObj.position.constructor, lands = ['ground', 'country', 'bank'].flatMap(n => { const l = []; __ewScene.traverse(o => { if (o.name === n && o.isMesh) { o.updateWorldMatrix(true, false); l.push(o); } }); return l; });
  // The highest land under a spot, null where there is none at all
  const high = (x, y) => { __ewRaycaster.set(new V(x, 300, y), new V(0, -1, 0)); return __ewRaycaster.intersectObjects(lands, false)[0]?.point.y ?? null; };
  const mean = l => [0, 1, 2].map(k => l.reduce((s, c) => s + c[k], 0) / l.length), SEA = -3.15;
  const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  // The straits, west to east: the middle at a height of the map, carried on a little past the last piece the rules have
  const straits = () => { const all = __ewDebug.riverSegs, left = Math.min(...all.map(s => s.x)), two = [all.filter(s => s.x - left < 150), all.filter(s => s.x - left >= 150)].filter(l => l.length > 1);
    return two.map(l => { l.sort((a, b) => a.y - b.y); return { w: l[0].w, at: z => { let i = l.findIndex(s => s.y > z); if (i < 1) i = i ? l.length - 1 : 1; const a = l[i - 1], b = l[i]; return a.x + (b.x - a.x) * (z - a.y) / (b.y - a.y); } }; }); };
  // Where its edge is, by the sum that the shader and the land do as well
  const edge = (s, z, side) => s.at(z) + side * (s.w / 2 + 26 * smooth(-14, 40, Math.max(10 - z, z - 505)) - 2 * Math.sin(z * 0.113 + side * 2.1) - 1.5 * Math.sin(z * 0.047 + side * 5.3));
  const bare = f => { const l = ['meadow', 'spray', 'flags', 'supplies', 'forest', 'rocks', 'railway', 'birds', 'herd'].map(n => __ewScene.getObjectByName(n)).filter(Boolean); for (const o of l) o.visible = f; };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v);
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), part = async (name, look, judge, more = {}) => { if (!only.length || only.includes(name)) await field({ [name]: page(look) }, { [name]: judge }, { map: 'ARCHIPELAGO', ...more }); };

(async () => {
  for (const seed of [7, 11, 23]) await part('holes', async t => {
    await t.wait(900); const out = { meshes: lands.length, of: 0, none: [] };
    for (let x = -120; x <= 920; x += 7) for (let z = -60; z <= 590; z += 7) { if (x > -24 && x < 824 && z > 40 && z < 488) continue; out.of++; if (high(x, z) === null) out.none.push([x, z]); }
    out.holes = out.none.length; out.none = out.none.slice(0, 6); return out;
  }, (out, check) => { check(out.meshes >= 3 && out.of > 5000, 'looked at too little: ' + say(out)); check(out.holes === 0, `seed: ${seed}, spots beside the field with no land under them: ${say(out)}`); }, { seed });

  await part('mouth', async t => {
    await t.wait(900); bare(false); const out = { ashore: 0, of: 0, miss: [], step: [] };
    for (const s of straits()) for (const [from, to] of [[478, 622], [36, -108]]) {
      const way = Math.sign(to - from); let was = null, most = 0;
      for (let z = from; way * (to - z) >= 0; z += way * 6) {
        // Over the whole width, or one measures the streaks in the water
        await t.look(s.at(z), z, [0, 1, 0.12], 260); const l = []; for (let k = -3; k <= 3; k++) l.push(mean(await t.snap(s.at(z) + k * s.w * 0.11, z, 0, 3))); const c = mean(l); if (was) most = Math.max(most, Math.hypot(...c.map((v, k) => v - was[k]))); was = c;
        if (Math.max(10 - z, z - 505) < 45) for (const side of [-1, 1]) { const x = edge(s, z, side) + side * 7, b = mean(await t.snap(x, z, 0, 1.2)); out.of++; if (b[2] < b[0]) out.ashore++; else out.miss.push([x, z, ...b].map(Math.round)); }
      }
      out.step.push(most);
    }
    bare(true); await t.look(); out.miss = out.miss.slice(0, 6); return out;
  }, (out, check) => {
    check(out.of >= 60 && out.ashore >= out.of * 0.95, 'water where the beach should be: ' + say(out)); check(Math.max(...out.step) < 22, 'the strait ends in a line: colours jump by ' + say(out.step));
  });

  await part('surf', async t => {
    await t.wait(900); bare(false); const out = { foam: 0, clear: 0, moves: 0, of: 0, miss: [] };
    for (let z = 90; z <= 440; z += 50) for (const side of [-1, 1]) {
      // Out from the field until the land goes under, and there it has to be white; further out dark, and lighter in between
      let x = side < 0 ? -32 : 832; while (Math.abs(x - 400) < 760 && (high(x, z) ?? -9) > SEA) x += side * 0.5; if (Math.abs(x - 400) >= 760) continue;
      await t.look(x, z, [0, 1, 0.12], 150); const at = async d => mean(await t.snap(x + side * d, z, SEA, 1)), lap = [], near = await at(9), far = await at(70);
      for (const d of [0.5, 2, 3.5]) { const c = await at(d); lap.push(Math.min(...c)); } out.of++;
      const before = await t.snap(x + side * 6, z, SEA, 7); let moved = false; for (let i = 0; i < 8 && !moved; i++) { await t.wait(500); moved = t.differs(before, await t.snap(x + side * 6, z, SEA, 7), 12) > 0.05; }
      if (Math.max(...lap) > Math.min(...far) + 60) out.foam++; else out.miss.push([z, side, ...lap, ...far].map(Math.round)); if (near[0] > far[0] + 15) out.clear++; if (moved) out.moves++;
    }
    bare(true); await t.look(); out.miss = out.miss.slice(0, 5); return out;
  }, (out, check) => {
    check(out.of >= 12, 'found hardly any beach: ' + say(out)); check(out.foam >= out.of * 0.8, 'no surf at the waterline: ' + say(out)); check(out.clear >= out.of * 0.8, 'one does not see the sand through the shallows: ' + say(out)); check(out.moves >= out.of * 0.8, 'it stands still: ' + say(out));
  });
})();
