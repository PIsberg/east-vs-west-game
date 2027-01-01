/**
 * A contact sheet of the ground: real pictures out of the running game, of what stands on
 * the field and what the war does to it.
 *
 *   node scripts/terrain-studio.cjs trees out.jpg --map=WINTER
 *   node scripts/terrain-studio.cjs my-plan.js out.jpg --map=URBAN --cols=4 --w=480 --h=320
 *
 * The first argument is a sheet from SHEETS below or a file with the body of an async
 * function of (S, D). D() is __ewDebug; S knows
 *   shot(label, x, y, [ahead, up, side], far, height)  a picture of that spot from there
 *   home(label)                                        the player's opening view
 *   wait(ms), row(), pick(x, y, test)                  the nearest place from x, y on that passes
 *
 * Options: --map, --seed, --fx=low, --cols, --w, --h, --query=…; EW_URL for a frozen build.
 * Like scripts/unit-studio.cjs it needs a dev server, puppeteer-core and Edge.
 */
const fs = require('fs');
const puppeteer = require('puppeteer-core');
const arg = (n, d) => process.argv.find(a => a.startsWith('--' + n + '='))?.split('=').slice(1).join('=') ?? d;
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

const SHEETS = {
  // Felled by a tank, burnt, and beside a blast
  trees: `
    D().flatten(); D().setWeather('clear', 9999); await S.wait(400);
    const kind = (x, y, m) => Math.abs((x * 73856093) ^ (y * 19349663)) % m;
    const row = (x0, y) => [0, 1, 2].map(k => { const p = S.pick(x0 + k * 62, y, (x, y) => kind(x, y, 3) === k); D().plant('tree', ...p); return p; });
    row(150, 250); await S.wait(500); await S.shot('standing', 215, 250, [0, 0.45, 1], 330, 30);
    D().spawn('WEST', 'TANK', 85, 252);
    for (let i = 0; i < 5; i++) { await S.wait(i ? 700 : 1800); await S.shot('run over', 205, 250, [0, 0.45, 1], 330, 20); }
    await S.wait(12000); await S.shot('stumps', 205, 250, [0, 0.45, 1], 330, 20); S.row();
    const fire = row(500, 150); await S.wait(300); for (const t of fire) D().ignite(...t);
    for (let i = 0; i < 8; i++) { await S.wait(900); await S.shot('on fire', 565, 150, [0, 0.45, 1], 250, 34); } S.row();
    row(500, 330); D().plant('barrel', 532, 340); await S.wait(500); D().ignite(532, 340);
    for (let i = 0; i < 4; i++) { await S.wait(i ? 200 : 40); await S.shot('blast', 545, 330, [0, 0.35, 1], 190, 30); }`,
  // Driven over, blown about and burnt; and the wash of a helicopter
  grass: `
    await S.home('the field'); D().setWeather('clear', 9999); D().flatten(); await S.wait(500);
    await S.shot('untouched', 260, 280, [0, 0.35, 1], 120, 5);
    D().spawn('WEST', 'TANK', 60, 270); D().spawn('WEST', 'SOLDIER', 60, 330);
    await S.wait(7000); await S.shot('driven over', 140, 285, [-0.3, 0.5, 1], 230, 5); await S.shot('prints', 110, 272, [0, 0.8, 1], 90, 2); S.row();
    D().plant('barrel', 430, 250); await S.wait(300); D().ignite(430, 250);
    const from = performance.now(); while (performance.now() - from < 9000 && !D().fxStats.fireballs) await S.frame();
    for (let i = 0; i < 3; i++) { await S.shot('blast', 430, 265, [0, 0.5, 1], 190, 5); await S.wait(110); }
    D().spawn('WEST', 'HELICOPTER', 200, 180); await S.wait(1400); const u = D().roster().find(u => u.type === 'HELICOPTER'); await S.shot('wash', u.x, u.y, [0, 0.45, 1], 190, 10);`,
  // Crossed, shot to pieces, down and laid again; the terrain object is the rules' own
  bridge: `
    D().setWeather('clear', 9999); const t = __ewScene.getObjectByName('bridges').userData.bridges[0].t;
    const look = (label, high = 3) => S.shot(label, t.x, t.y, [0.25, 0.55, 1], 190, high);
    await S.home('the field'); await look('whole');
    D().spawn('WEST', 'TANK', t.x - 80, t.y); for (let i = 0; i < 200 && !(D().roster()[0]?.x > t.x - 22); i++) await S.wait(60);
    await S.shot('crossed', t.x, t.y, [0.25, 0.4, 1], 170, 5); await S.wait(6000);
    t.health = 200; await S.wait(2500); await look('200 of 320'); S.row();
    t.health = 70; await S.wait(700); await look('70 of 320');
    t.state = 'broken'; t.health = 0; for (const ms of [120, 250, 450]) { await S.wait(ms); await look('falls', 8); } S.row();
    await S.wait(6000); await look('down'); t.health = 80; await S.wait(1200); await look('half mended');
    t.health = 170; t.state = 'normal'; await S.wait(900); await look('open again'); t.health = 320; await S.wait(3500); await look('whole again');`,
  // Three sizes, under fire, scarred, beside a blast and driven over
  rock: `
    D().flatten(); D().setWeather('clear', 9999); D().stance('WEST', 'hold'); D().stance('EAST', 'hold');
    const spots = []; for (let i = 0; i < 8; i++) { const x = 130 + (i % 4) * 60, y = 220 + (i >> 2) * 90; D().plant('rock', x, y); spots.push([x, y]); }
    await S.wait(600); const yard = () => __ewScene.getObjectByName('rocks').userData.yard, all = [...yard().stones.keys()];
    all.forEach((t, i) => { t.size = 10 + i * 2.6; }); yard().stones.clear(); await S.wait(500);
    for (const i of [0, 4, 7]) await S.shot('size ' + Math.round(10 + i * 2.6), spots[i][0], spots[i][1], [0.5, 0.55, 1], 62, 6);
    const [rx, ry] = spots[3], t = all[3]; D().spawn('WEST', 'SOLDIER', rx - 15, ry); await S.wait(300); for (const d of [-10, 10]) D().spawn('EAST', 'JEEP', rx + 62, ry + d);
    for (let i = 0; i < 60 && !t.hit; i++) await S.wait(60); await S.shot('under fire', rx, ry, [0.7, 0.4, 0.8], 80, 7); D().kill('EAST');
    for (let i = 0; i < 14; i++) { t.hit = { x: rx + 11, y: ry }; await S.wait(80); } await S.shot('scars', rx, ry, [1, 0.45, 0.5], 50, 6); S.row();
    const [bx, by] = spots[6], n = D().fxStats.fireballs; D().plant('barrel', bx + 16, by + 12); await S.wait(200); D().ignite(bx + 16, by + 12); for (let i = 0; i < 300 && D().fxStats.fireballs === n; i++) await S.wait(30);
    for (const ms of [350, 2500]) { await S.wait(ms); await S.shot('a blast', bx, by, [0.5, 0.5, 1], 70, 6); }
    const [lx, ly] = spots[1]; D().stance('WEST', 'advance'); D().spawn('WEST', 'LEVIATHAN', lx - 60, ly); for (let i = 0; i < 90 && yard().stones.has(all[1]); i++) await S.wait(100);
    for (const u of D().roster()) D().shove(u.id, 40, 420); for (const ms of [150, 2000]) { await S.wait(ms); await S.shot('driven over', lx, ly, [0.4, 0.6, 1], 95, 5); }`,
  // A crater: fresh, a man in cover in it, a tank going through, and full of rain
  crater: `
    D().setWeather('clear', 9999); const old = D().craters().find(c => c.natural); if (old) await S.shot('an old one', old.x, old.y, [0.3, 0.5, 1], 90, 0);
    D().flatten(); D().stance('WEST', 'hold'); D().stance('EAST', 'hold'); await S.wait(300); D().spawn('WEST', 'MISSILE_STRIKE', 300, 300);
    const dug = () => D().craters().find(c => !c.natural); for (let i = 0; i < 600 && !dug(); i++) await S.wait(20); const c = dug(); await S.wait(300); await S.shot('thrown out', c.x, c.y, [0.3, 0.6, 1], 150, 10); await S.wait(5000);
    await S.shot('from above', c.x, c.y, [0.02, 1, 0.3], 150, 0); await S.shot('low', c.x, c.y, [0.2, 0.25, 1], 85, 2); S.row();
    D().spawn('WEST', 'SOLDIER', c.x, c.y); D().spawn('EAST', 'TRANSPORT', c.x + 170, c.y); await S.wait(2500); await S.shot('in cover', c.x, c.y, [0.75, 0.35, 0.7], 90, 5); D().kill('EAST'); D().kill('WEST'); await S.wait(200);
    D().spawn('WEST', 'TANK', c.x - 70, c.y); await S.wait(300); const id = D().roster()[0].id; for (const d of [-0.8, 0, 0.8]) { D().shove(id, c.x + d * c.size, c.y); await S.wait(600); await S.shot('tank ' + d, c.x + d * c.size, c.y, [0.15, 0.22, 1], 95, 6); } S.row();
    D().shove(id, 40, 420); D().setWeather('rain', 9999); await S.wait(12000); await S.shot('rain', c.x, c.y, [0.3, 0.6, 1], 100, 0);`,
  // The river: from the player's height, men wading, a shell in it. In Winter the ice and a hole in it
  river: `
    D().setWeather('clear', 9999); D().stance('WEST', 'hold'); D().stance('EAST', 'hold'); await S.wait(500); await S.home('the field');
    const at = D().riverSegs.filter(s => s.y > 395 && s.y < 420)[0], up = D().riverSegs.filter(s => s.y > 200 && s.y < 222)[0];
    await S.shot('from above', up.x, up.y, [0, 0.9, 1], 300, 0); await S.shot('river', at.x, at.y, [0.15, 0.45, 1], 190, 0); await S.shot('west bank', at.x - 24, at.y, [0.8, 0.3, 0.8], 80, 2); S.row();
    for (const b of __ewScene.getObjectByName('bridges').userData.bridges) if (!b.t.natural) { b.t.state = 'broken'; b.t.health = 0; }
    for (const [t, dx, dy] of [['SOLDIER', -12, 2], ['SNIPER', -4, -14], ['MEDIC', -14, 16]]) D().spawn('WEST', t, at.x + dx, at.y + dy); D().stance('WEST', 'advance');
    for (let i = 0; i < 2; i++) { await S.wait(700); await S.shot('wading', at.x, at.y + 2, [0.4, 0.3, 1], 90, 4); } D().kill('WEST');
    const n = D().fxStats.fireballs; D().spawn('WEST', 'MISSILE_STRIKE', at.x, at.y); for (let i = 0; i < 900 && D().fxStats.fireballs === n; i++) await S.frame();
    await S.wait(450); await S.shot('shell', at.x, at.y, [0.1, 0.35, 1], 190, 12); await S.wait(3500); await S.shot('after it', at.x, at.y, [0.1, 0.5, 1], 150, 0);`,
  // Crates and a fuel dump, driven over, blown up, and what is left
  stores: `
    D().flatten(); D().setWeather('clear', 9999); D().stance('WEST', 'advance'); D().stance('EAST', 'hold');
    for (let i = 0; i < 4; i++) D().plant('crate', 180 + i * 40, 250 + (i % 2) * 6);
    for (const [x, y] of [[-11, -8], [11, -9], [-10, 10], [12, 9]]) D().plant('barrel', 420 + x, 300 + y); D().plant('crate', 392, 300);
    await S.wait(600); await S.shot('crates', 200, 252, [0.2, 0.5, 1], 90, 5); await S.shot('dump', 415, 300, [-0.2, 0.55, 1], 95, 5);
    D().spawn('WEST', 'TANK', 150, 252); await S.wait(300); const id = D().roster()[0].id;
    for (const x of [172, 212]) { D().shove(id, x, 252); for (let i = 0; i < 40 && D().solids().filter(o => o.type === 'crate' && Math.abs(o.x - x - 8) < 3).length; i++) await S.wait(30); await S.wait(120); await S.shot('run over', x + 5, 250, [0.2, 0.55, 1], 120, 6); }
    await S.wait(1800); D().shove(id, 40, 420); await S.wait(300); await S.shot('left', 200, 252, [0.2, 0.7, 1], 90, 3); S.row();
    let n = D().fxStats.fireballs; D().ignite(409, 292); for (let i = 0; i < 300 && D().fxStats.fireballs === n; i++) await S.wait(15);
    for (const ms of [200, 500, 5000]) { await S.wait(ms); await S.shot('dump ' + ms, 410, 300, [-0.2, 0.55, 1], 150, ms > 1000 ? 4 : 20); }
    const h = __ewScene.getObjectByName('stores').userData.store.bits.husk.filter(o => o.mode === 3)[0]; if (h) { await S.shot('husk', h.pos.x, h.pos.z, [0.4, 0.5, 1], 45, 4); D().shove(id, h.pos.x - 10, h.pos.z); await S.wait(500); D().shove(id, 40, 420); await S.wait(300); await S.shot('squashed', h.pos.x, h.pos.z, [0.4, 0.7, 1], 45, 2); }`,
  // --map=URBAN: a shell in the street, and the giant tank straight through
  city: `
    D().setWeather('clear', 9999); const L = __ewScene.getObjectByName('houses').userData.houses.filter(b => !b.t.occupiable);
    await S.home('the city'); for (const b of L.slice(0, 7)) await S.shot('a block', b.t.x, b.t.y, [0.6, 0.55, 1], Math.max(b.t.width, b.t.height) * 3.6, 24); S.row();
    const free = b => Math.min(...D().buildings.map(o => Math.hypot(o.x - b.t.x, o.y - b.t.y - 40))), t = L.sort((p, q) => free(q) - free(p))[0].t, far = Math.max(t.width, t.height), front = t.y + t.height / 2;
    D().plant('barrel', t.x + 10, front + 12); await S.wait(300); await S.shot('the street', t.x, front, [0.3, 0.3, 1], far * 1.6, 20);
    const n = D().fxStats.fireballs; D().ignite(t.x + 10, front + 12); for (let i = 0; i < 300 && D().fxStats.fireballs === n; i++) await S.wait(30);
    for (const ms of [60, 400, 1500]) { await S.wait(ms); await S.shot('a shell', t.x, front, [0.3, 0.3, 1], far * 1.6, 20); } S.row();
    D().stance('WEST', 'advance'); D().spawn('WEST', 'LEVIATHAN', t.x - t.width / 2 - 70, t.y); for (let i = 0; i < 80 && t.state !== 'burnt'; i++) await S.wait(200);
    for (const ms of [30, 250, 300, 400, 600, 1500, 4000, 100]) { await S.wait(ms); await S.shot('driven through', t.x, t.y, [0.3, 0.5, 1], far * 4, 24); }`,
  // Manned, under fire, burning, down, held once more and pounded to dust
  house: `
    D().setWeather('clear', 9999); D().stance('WEST', 'hold'); D().stance('EAST', 'hold');
    const b = __ewScene.getObjectByName('houses').userData.houses[0], t = b.t, far = Math.max(t.width, t.height), side = t.x + t.width / 2;
    const look = (label, v = [0.6, 0.5, 1], k = 3, h = 16) => S.shot(label, t.x, t.y, v, far * k, h);
    await S.home('the field'); await look('empty');
    for (let i = 0; i < 8; i++) D().spawn('WEST', 'SOLDIER', t.x - t.width / 2 - 20, t.y + (i % 4 - 1.5) * 9);
    await S.wait(4000); await look('manned'); await look('from behind', [-0.7, 0.5, -1]); S.row();
    D().spawn('EAST', 'TANK', side + 100, t.y + 30);
    for (let i = 0; i < 8; i++) { await S.wait(300); await S.shot('under fire', side, t.y, [1, 0.3, 0.7], far * 1.6, 14); } S.row();
    D().kill('EAST'); t.health = t.maxHealth * 0.2; await S.wait(3500); await look('burning');
    t.health = 0; for (const ms of [250, 300, 400]) { await S.wait(ms); await look('comes down'); } S.row();
    await S.wait(3000); await look('ruin'); for (let i = 0; i < 2; i++) D().spawn('EAST', 'SOLDIER', side + 20, t.y + i * 12);
    await S.wait(3000); await look('held once more', [0.3, 0.4, 1], 2, 8); t.health = 0; await S.wait(2500); await look('dust');`,
};

const page = async ({ plan, W, H, cols }) => {
  const frame = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
  const gl = __ewGL, cam = __ewCamObj, rows = [], sheet = [], eye = cam.clone();
  let view = null, wanted = null;
  // The game keeps its camera; only the matrices it draws with are ours
  const own = cam.updateMatrixWorld;
  cam.updateMatrixWorld = function (f) {
    if (!view) return own.call(this, f);
    this.projectionMatrix.copy(eye.projectionMatrix); this.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    this.matrixWorld.copy(eye.matrixWorld); this.matrixWorldInverse.copy(eye.matrixWorld).invert();
  };
  const draw = gl.render;
  let n = 0, passes = 0;
  gl.render = function (s, c) { draw.call(this, s, c); if (gl.getRenderTarget()) return; n++; if (wanted && !--wanted.skip) { const w = wanted; wanted = null; w.take(); } };
  for (let i = 0; i < 8; i++) { n = 0; await frame(); if (n) passes = n; } // how often one picture reaches the canvas
  const grab = async label => {
    const c = document.createElement('canvas'); c.width = W; c.height = H; sheet.push(c);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
    await new Promise(done => { wanted = { skip: passes || 1, take: () => { const cw = gl.domElement.width, ch = gl.domElement.height, k = Math.min(cw / W, ch / H); g.drawImage(gl.domElement, (cw - W * k) / 2, (ch - H * k) / 2, W * k, H * k, 0, 0, W, H); done(); } }; });
    g.font = '12px sans-serif'; g.fillStyle = '#000a'; g.fillRect(0, 0, g.measureText(label).width + 8, 17); g.fillStyle = '#fff'; g.fillText(label, 4, 12);
  };
  const S = {
    wait, frame, row: () => rows.push(sheet.splice(0)),
    pick: (x, y, test) => { for (let i = 0; i < 400; i++) { const p = [x + i % 20, y + Math.floor(i / 20)]; if (test(...p)) return p; } return [x, y]; },
    home: async l => { view = null; await frame(); await frame(); await grab(l); },
    shot: async (label, x, z, [ahead, up, side], far, high = 8) => {
      eye.clearViewOffset(); eye.fov = 30; eye.aspect = gl.domElement.width / gl.domElement.height; eye.near = 1; eye.far = 6000; eye.updateProjectionMatrix();
      const k = far / Math.hypot(ahead, up, side);
      eye.position.set(x + ahead * k, high + up * k, z + side * k); eye.lookAt(x, high, z); eye.updateMatrixWorld(true);
      view = eye; await grab(label);
    },
  };
  await new (Object.getPrototypeOf(async function () {}).constructor)('S', 'D', plan)(S, () => __ewDebug);
  if (sheet.length) S.row();
  const wide = cols || Math.max(...rows.map(r => r.length)), all = [];
  for (const r of rows) for (let i = 0; i < r.length; i += wide) all.push(r.slice(i, i + wide));
  const out = document.createElement('canvas'); out.width = W * wide; out.height = H * all.length;
  all.forEach((r, j) => r.forEach((c, i) => out.getContext('2d').drawImage(c, i * W, j * H)));
  return out.toDataURL('image/jpeg', 0.92);
};

(async () => {
  const [what, to] = process.argv.slice(2).filter(a => !a.startsWith('--'));
  if (!what || !to) { console.log('node scripts/terrain-studio.cjs <' + Object.keys(SHEETS).join('|') + '|plan.js> out.jpg [--map=WINTER]'); process.exit(1); }
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('page error:', String(e).slice(0, 400)));
  await p.setViewport({ width: 1280, height: 800 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument((m, fx) => { for (const [k, v] of Object.entries({ 'ewv-music': '0', 'ewv-fx': fx, 'ewv-hint-troopctl': '1', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, arg('map', 'COUNTRYSIDE'), arg('fx', 'high'));
  await p.goto(BASE + '?seed=' + arg('seed', '7') + (arg('query') ? '&' + arg('query') : ''), { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });
  await new Promise(r => setTimeout(r, 3000));
  const url = await p.evaluate(page, { plan: SHEETS[what] ?? fs.readFileSync(what, 'utf8'), W: +arg('w', 480), H: +arg('h', 320), cols: +arg('cols', 4) });
  fs.writeFileSync(to, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', to);
  await b.close();
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
