/**
 * A contact sheet of one unit in the real scene, to judge how it looks and moves.
 *
 *   node scripts/unit-studio.cjs SNIPER [out.png]      (dev server running)
 *   --then="js"   one more row: runs that (id: the unit), then eight pictures
 *   --team=EAST  --map=COUNTRYSIDE  --foe=TRANSPORT:150  --near=1  --grade=3 (upgrades)  --query=...
 *
 * First row: standing, from the front, the side, the back, and as the player sees
 * it. Second row: on the move. Then the shot, one picture after the other from the
 * moment it goes off, and the same from the player's camera. --near=0.6 moves in.
 * The game's own camera is turned to each view, so the pictures have everything in
 * them that the player gets: bloom, grading, shadows.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const arg = (n, d) => process.argv.find(a => a.startsWith('--' + n + '='))?.split('=').slice(1).join('=') ?? d;
const [type = 'SOLDIER', file = path.join(process.cwd(), type.toLowerCase() + '.png')] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const p = await b.newPage();
  p.on('pageerror', e => console.log('page error:', String(e).slice(0, 300)));
  await p.setViewport({ width: 960, height: 720 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(m => { for (const [k, v] of Object.entries({ 'ewv-music': '0', 'ewv-fx': 'high', 'ewv-hint-troopctl': '1', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ v: 2, playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: m }) })) localStorage.setItem(k, v); }, arg('map', 'COUNTRYSIDE'));
  await p.goto(BASE + '?seed=' + arg('seed', '7') + (arg('query') ? '&' + arg('query') : ''), { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });
  await new Promise(r => setTimeout(r, 3500)); // models
  const [foe, away = '150'] = arg('foe', 'TRANSPORT:150').split(':');
  p.on('console', m => { if (/^studio/.test(m.text())) console.log(m.text()); });
  const url = await p.evaluate(async ({ type, team, foe, away, near, then, far, grade }) => {
    const frame = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms));
    const s = team === 'WEST' ? 1 : -1, other = team === 'WEST' ? 'EAST' : 'WEST', gl = __ewGL, cam = __ewCamObj;
    const W = 360, H = 270, rows = [], sheet = [];
    const put = (t, ty, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(t, ty, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
    const who = id => __ewDebug.roster().find(u => u.id === id);
    const hull = id => __ewScene.getObjectByName('hull:' + id);
    // The camera belongs to OrbitControls; only the matrices the renderer reads are ours
    const eye = cam.clone(); let view = null, wanted = null;
    const own = cam.updateMatrixWorld;
    cam.updateMatrixWorld = function (f) { if (!view) return own.call(this, f); this.projectionMatrix.copy(eye.projectionMatrix); this.projectionMatrixInverse.copy(eye.projectionMatrixInverse); this.matrixWorld.copy(eye.matrixWorld); this.matrixWorldInverse.copy(eye.matrixWorld).invert(); };
    const draw = gl.render;
    gl.render = function (scene, c) { draw.call(this, scene, c); if (wanted && !gl.getRenderTarget() && !--wanted.skip) { const w = wanted; wanted = null; w.take(); } };
    const passes = await new Promise(ok => { let n = 0, seen = 0; const count = gl.render; gl.render = function (scene, c) { count.call(this, scene, c); if (!gl.getRenderTarget()) n++; }; const tick = () => { if (n) seen = n; n = 0; if (++tries > 6) { gl.render = count; ok(seen); } else requestAnimationFrame(tick); }; let tries = 0; requestAnimationFrame(tick); });
    console.log('studio passes ' + passes);
    let last = null;
    const aim = (id, ahead, up, side, far) => {
      const h = hull(id), at = h ? h.parent.position.clone() : last; if (!at) return; last = at;
      eye.clearViewOffset(); eye.fov = 26; eye.aspect = gl.domElement.width / gl.domElement.height; eye.near = 1; eye.far = 4000; eye.updateProjectionMatrix();
      const k = far * (far < 200 ? near : 1) / Math.hypot(ahead, up, side);
      eye.position.set(at.x + s * ahead * k, at.y + 9 + up * k, at.z + side * k); eye.lookAt(at.x, at.y + 9, at.z); eye.updateMatrixWorld(true); view = eye;
    };
    const shoot = async (id, ahead, up, side, far, label) => {
      aim(id, ahead, up, side, far);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; sheet.push(c);
      await new Promise(take => { wanted = { skip: passes, take: () => { g.drawImage(gl.domElement, 0, 0, W, H); take(); } }; });
      g.font = '12px sans-serif'; g.fillStyle = '#000a'; g.fillRect(0, 0, g.measureText(label).width + 8, 17); g.fillStyle = '#fff'; g.fillText(label, 4, 12);
    };
    const row = () => { rows.push(sheet.splice(0)); };
    const FRONT = [0.85, 0.4, 0.8], SIDE = [0, 0.22, 1], BACK = [-0.85, 0.5, 0.8], GAME = [0, 0.75, 1];
    const y = type === 'GUNBOAT' ? 330 : 312, boat = __ewDebug.riverSegs.find(r => Math.abs(r.y - y) < 12);
    if (type !== 'GUNBOAT') __ewDebug.flatten();
    __ewDebug.setWeather('clear', 600); __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    for (let i = 0; i < grade; i++) { __ewDebug.setMoney(team, 5000); __ewDebug.upgrade(team, type); __ewDebug.fastForward(1); }
    let id = put(team, type, type === 'GUNBOAT' ? boat.x : 400 - s * 165, y); await wait(1200);
    // Paratroopers come by plane, four at a time: the first one down has the stage
    if (type === 'AIRBORNE') { while (!__ewDebug.roster().length) __ewDebug.fastForward(10); __ewDebug.fastForward(330); id = __ewDebug.roster()[0].id; await wait(900); }
    if (type === 'BUNKER') { __ewDebug.fastForward(900); await wait(600); }
    await shoot(id, ...FRONT, 95, 'standing'); await shoot(id, ...SIDE, 95, 'side'); await shoot(id, ...BACK, 95, 'back'); await shoot(id, ...GAME, 330, 'in play'); row();
    __ewDebug.stance(team, 'advance'); await wait(900);
    for (const [v, l] of [[FRONT, 'on the move'], [SIDE, ''], [SIDE, ''], [BACK, '']]) { await wait(130); await frame(); await shoot(id, ...v, 95, l); } row();
    __ewDebug.stance(team, 'hold'); await wait(300);
    const from = who(id); if (from) put(other, foe, from.x + s * +away, from.y); __ewDebug.stance(other, 'hold');
    const fired = async () => { let was = who(id)?.cooldown ?? 0; for (let i = 0; i < 260; i++) { await frame(); const now = who(id)?.cooldown; if (now === undefined) return false; if (now > was + 3) return true; was = now; } return false; };
    for (const [v, d, l] of [[FRONT, 95, 'fires'], [SIDE, 95, 'fires, side'], [GAME, 330, 'fires, in play']]) { const ok = (aim(id, ...v, d), await fired()); console.log('studio ' + l + ' ' + ok + ' ' + JSON.stringify(who(id))); for (let i = 0; i < 4; i++) { await shoot(id, ...v, d, (i ? '' : l + (ok ? '' : ' (NO SHOT)')) + ' +' + i); } row(); }
    if (then) { new Function('id', 'who', 'put', then)(id, who, put); for (let i = 0; i < 4; i++) { await shoot(id, ...SIDE, far, 'then +' + i); await wait(110); } row(); for (let i = 0; i < 4; i++) { await shoot(id, ...FRONT, far, '+' + (i + 4)); await wait(160); } row(); }
    const out = document.createElement('canvas'); out.width = W * 4; out.height = H * rows.length; const g = out.getContext('2d');
    rows.forEach((r, j) => r.forEach((c, i) => g.drawImage(c, i * W, j * H)));
    return out.toDataURL('image/png');
  }, { type, team: arg('team', 'WEST'), foe, away, near: +arg('near', 1), then: arg('then', ''), far: +arg('far', 95), grade: +arg('grade', 0) });
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(file);
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
