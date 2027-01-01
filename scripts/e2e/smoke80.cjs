/**
 * The supply drop. It comes down over the middle, lies there for twenty seconds and belongs to
 * whoever is the first to stand beside it. It was a brown box under half a ball, its ring was
 * half as wide as the rules', it could lie inside a house, and whoever got it saw it vanish.
 */
const field = require('./field.cjs');

const HELP = `
  const drops = () => __ewScene.getObjectByName('supplies').userData.drops, mesh = n => __ewScene.getObjectByName('supplies').getObjectByName(n), slot = k => drops().find(d => d.kind === k && d.over);
  const AIR = 1, LIES = 3, HOME = 0, size = (n, i) => { const a = mesh(n).instanceMatrix.array, at = i * 16; return i < mesh(n).count ? Math.hypot(a[at], a[at + 1], a[at + 2]) : 0; }, tall = i => { const a = mesh('silk').instanceMatrix.array, at = i * 16; const l = Math.hypot(a[at + 4], a[at + 5], a[at + 6]); return l ? a[at + 5] / l : 0; };
  const smoke = i => mesh('plume').count ? mesh('plume').geometry.getAttribute('aSmoke').getW(i * 16) : 0, mine = d => d.bits.filter(o => o.p.of === d.kind), prize = d => mine(d).filter(o => o.p.prize && o.size > 0.5).length;
  const programs = () => new Set(__ewGL.info.programs.map(p => p.cacheKey)), none = async () => { for (const c of __ewDebug.crateList()) __ewDebug.endCrate(c.id); await t.until(() => drops().every(d => !d.over), 15000); };
`;
const page = f => { const s = String(f), at = s.indexOf('{') + 1; return s.slice(0, at) + HELP + s.slice(at); };
const say = f => JSON.stringify(f, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v), KINDS = ['cash', 'squad', 'medkit'];

(async () => {
  await field({
    falls: page(async t => {
      const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); await none(); const old = programs();
      const id = __ewDebug.callCrate(150, 380, 'cash'); await t.until(() => slot('cash')?.c?.id === id, 9000); const d = slot('cash'), i = drops().indexOf(d); await t.until(() => d.high < 150 && d.high > 10, 9000); out.air = { high: d.high, silk: size('silk', i), up: tall(i), smoke: smoke(i), lines: mine(d).filter(o => o.p.line && o.size > 0.5).length };
      await t.until(() => d.down > 2, 20000); await t.frame(); out.down = { y: d.y, up: tall(i), smoke: smoke(i), lines: mine(d).filter(o => o.p.line && o.size > 0.5).length }; out.compiled = [...programs()].filter(k => !old.has(k)).length;
      // Its time runs out: the smoke gets thin, and then it is gone without anybody breaking it open
      __ewDebug.fastForward(900); await t.until(() => smoke(i) < out.down.smoke * 0.6, 6000); out.late = smoke(i); let flew = 0; // the next one may get its place at once
      const gone = await t.until(() => { if (!d.over || d.c && d.c.id !== id) return true; flew = Math.max(flew, mine(d).filter(o => o.mode === AIR || o.mode === LIES).length); return false; }, 60000); out.over = { flew, left: gone && (d.over || !mine(d).some(o => o.size > 0)) ? 0 : 1 };
      return out;
    }),

    claim: page(async t => {
      const out = {}; await t.wait(1200); for (const k of ['WEST', 'EAST']) __ewDebug.stance(k, 'hold'); await none();
      for (const [team, kind, x] of [['WEST', 'cash', 140], ['EAST', 'squad', 150], ['WEST', 'medkit', 160]]) {
        __ewDebug.callCrate(x, 380, kind, 5); await t.until(() => slot(kind)?.down > 0.3, 20000); const d = slot(kind), f = out[kind] = { full: prize(d), others: d.bits.filter(o => o.p.of !== kind && o.size > 0).length };
        // Nobody within the ring, nobody has it. One step in, and it is his
        const u = new Set(t.men(team).map(u => u.id)); __ewDebug.spawn(team, 'MEDIC', x - 39, 380); const man = await t.until(() => t.men(team).find(m => !u.has(m.id)), 9000); for (let k = 0; k < 3; k++) { __ewDebug.shove(man.id, x - 37, 380); await t.frame(); } f.out = !d.open; __ewDebug.shove(man.id, x - 31, 380); await t.until(() => d.open > 0, 9000);
        await t.until(() => d.open > 1.9, 20000); f.flew = mine(d).filter(o => (o.mode === AIR || o.mode === LIES)).length; f.left = prize(d); f.lid = mine(d).filter(o => o.p.lid).every(o => o.mode !== HOME); await t.until(() => !d.over, 20000); f.over = !d.over; await t.clear(); await none();
      }
      return out;
    }),

    places: page(async t => {
      const out = {}; await t.wait(1200); await none(); const r = __ewDebug.riverSegs.slice().sort((a, b) => Math.abs(a.y - 400) - Math.abs(b.y - 400))[0];
      __ewDebug.callCrate(r.x, r.y, 'medkit', 5); await t.until(() => slot('medkit')?.down > 0.5, 9000); const w = slot('medkit'); out.river = { off: Math.hypot(w.x - r.x, w.z - r.y), wet: w.wet }; await none();
      const b = __ewScene.getObjectByName('houses').userData.houses.map(h => h.t).filter(t => t.occupiable).sort((a, b) => a.height - b.height)[0]; __ewDebug.callCrate(b.x, b.y, 'cash', 5); await t.until(() => slot('cash')?.down > 0.3, 9000); const c = slot('cash');
      out.house = { inside: Math.abs(c.x - b.x) < b.width / 2 && Math.abs(c.z - b.y) < b.height / 2, off: Math.hypot(c.x - b.x, c.z - b.y) }; return out;
    }),
  }, {
    falls(out, check) {
      check(out.air.silk > 0.8 && out.air.up > 0.9 && out.air.lines === 4 && !out.air.smoke, 'on its way down: ' + say(out.air)); check(Math.abs(out.down.up) < 0.5 && out.down.smoke > 0.4 && !out.down.lines, 'it is down: ' + say(out.down));
      check(out.late < out.down.smoke * 0.6, `its time runs out, and the smoke went from ${out.down.smoke} to ${out.late}`); check(!out.over.flew && !out.over.left, 'nobody came for it: ' + say(out.over)); check(!out.compiled, `the first one compiled ${out.compiled} shaders`);
    },
    claim(out, check) { for (const k of KINDS) { const f = out[k]; check(f.full > 4 && !f.others, `${k}: ${say(f)}`); check(f.out, `${k}: taken from outside the ring`); check(f.flew > 3 && f.lid && !f.left && f.over, `${k} is broken open: ${say(f)}`); } },
    places(out, check) { check(out.river.off < 1 && out.river.wet > 1, 'in the river it does not float: ' + say(out.river)); check(!out.house.inside && out.house.off <= 36.5, 'dropped into a house: ' + say(out.house)); },
  });

  // Without air: no canopy and no smoke, jets that burn until it stands
  await field({ moon: page(async t => {
    const out = {}; await t.wait(1200); await none(); const jet = i => { const a = mesh('jets').instanceMatrix.array, at = i * 16; return i < mesh('jets').count ? Math.hypot(a[at + 4], a[at + 5], a[at + 6]) : 0; };
    __ewDebug.callCrate(250, 380, 'squad', 120); await t.until(() => slot('squad')?.high < 100, 9000); const d = slot('squad'), i = drops().indexOf(d); out.air = [jet(i), size('silk', i)]; await t.until(() => d.down > 1.5, 20000); await t.frame(); out.down = [jet(i), smoke(i)]; return out;
  }) }, { moon(out, check) { check(out.air[0] > 0.4 && !out.air[1], 'on the Moon it comes down on ' + say(out.air)); check(!out.down[0] && !out.down[1], 'and stands there with ' + say(out.down)); } }, { map: 'MOON' });

  for (const map of ['URBAN', 'VOLCANO']) await field({ wall: page(async t => {
    await t.wait(1200); await none(); const r = __ewDebug.riverSegs.slice().sort((a, b) => Math.abs(a.y - 400) - Math.abs(b.y - 400))[0]; __ewDebug.callCrate(r.x, r.y, 'medkit', 5); await t.until(() => slot('medkit')?.down > 0.3, 9000); const d = slot('medkit');
    return { off: Math.hypot(d.x - r.x, d.z - r.y) };
  }) }, { wall(out, check) { check(out.off > 20 && out.off <= 36.5, `${map}: it lies ${out.off} px from the middle of the ${map === 'URBAN' ? 'wall' : 'lava'}`); } }, { map });
})();
