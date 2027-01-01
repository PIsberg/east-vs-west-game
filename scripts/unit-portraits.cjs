/**
 * Photographs every unit as the game draws it, for the buy panel.
 *
 *   node scripts/unit-portraits.cjs          (dev server running)
 *
 * Writes public/units.webp: one 128x96 cell per unit, West in the upper row,
 * East in the lower one, in the order of UNIT_SHEET in components/UnitPicture.tsx.
 * Run it again when a model, a paint or that list changes.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const src = fs.readFileSync(path.join(__dirname, '../components/UnitPicture.tsx'), 'utf8');
const SHEET = [...src.match(/UNIT_SHEET = \[([\s\S]*?)\]/)[1].matchAll(/UnitType\.(\w+)/g)].map(m => m[1]);

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1200, height: 800 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'ARCHIPELAGO' })); });
  await p.goto(BASE + '?seed=3', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewScene, { timeout: 60000 });
  await new Promise(r => setTimeout(r, 4000)); // models
  const url = await p.evaluate(async SHEET => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const W = 128, H = 96, out = document.createElement('canvas');
    out.width = W * SHEET.length; out.height = H * 2;
    const g = out.getContext('2d');
    g.imageSmoothingQuality = 'high';
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    const gl = __ewGL, stage = new __ewScene.constructor(), cam = __ewCamObj.clone();
    __ewScene.traverse(o => { if (o.isLight) { const l = o.clone(); l.castShadow = false; l.intensity *= o.isAmbientLight || o.isHemisphereLight ? 1.5 : 1.2; stage.add(l); if (l.target) stage.add(l.target); } });
    const cells = ['WEST', 'EAST'].flatMap((team, row) => SHEET.map((type, col) => [row, team, col, type])).sort((a, b) => (b[3] === 'GUNBOAT') - (a[3] === 'GUNBOAT'));
    for (const [row, team, col, type] of cells) {
      if (type !== 'GUNBOAT') __ewDebug.flatten(); // once the boats are done with the river: a sniper would slip off into the trees
      const boat = __ewDebug.riverSegs.find(s => (s.x < 400) === (row === 0) && s.y > 300);
      const [x, y] = type === 'GUNBOAT' ? [boat.x, boat.y] : [row ? 740 : 60, 300];
      const spots = type === 'SOLDIER' ? [[0, 0], [-9, -8], [-10, 9]] : [[0, 0]];
      for (const [dx, dy] of spots) __ewDebug.spawn(team, type, x + (row ? -dx : dx), y + dy);
      if (type === 'BUNKER' || type === 'OBSTACLE') __ewDebug.fastForward(900); // the concrete has to set
      await wait(2000); // he comes to a halt
      const laid = type === 'OBSTACLE'; // terrain, and one mesh for all of them: nothing else of it may stand on the field
      const units = laid ? [] : __ewDebug.unitList.filter(u => u.type === type && u.team === team).slice(-spots.length);
      // By name, not by place: a drone is long gone from where the last snapshot had it
      const groups = laid ? [__ewScene.getObjectByName('obstacles')] : units.map(u => __ewScene.getObjectByName('hull:' + u.id)?.parent).filter(Boolean);
      if (!groups.length) throw new Error('cannot find ' + team + ' ' + type);
      const homes = groups.map(o => o.parent);
      groups.forEach(o => stage.add(o));
      const at = laid ? { x, y: 0, z: y } : groups[0].position, far = 420;
      // From the side for the tank: head on, its gun lies over the far track, blue on blue
      const [ahead, up] = type === 'TANK' || type === 'MAMMOTH' ? [0.2, 0.36] : type === 'SNIPER' ? [0.55, 0.62] : [0.72, 0.52], dir = [(row ? -1 : 1) * ahead, up, 1.0];
      const labels = []; groups.forEach(q => q.traverse(o => { if (o.isSprite && o.visible) { o.visible = false; labels.push(o); } }));
      cam.clearViewOffset(); cam.fov = 22; cam.aspect = gl.domElement.width / gl.domElement.height; cam.near = 1; cam.far = 2000; cam.updateProjectionMatrix();
      cam.position.set(at.x + dir[0] * far, at.y + 8 + dir[1] * far, at.z + dir[2] * far); cam.lookAt(at.x, at.y + 8, at.z); cam.updateMatrixWorld(true);
      const shot = document.createElement('canvas'); shot.width = gl.domElement.width; shot.height = gl.domElement.height;
      const s = shot.getContext('2d', { willReadFrequently: true });
      const snap = () => { gl.setRenderTarget(null); gl.setClearColor(0, 0); gl.clear(); gl.render(stage, cam); s.clearRect(0, 0, shot.width, shot.height); s.drawImage(gl.domElement, 0, 0); };
      snap();
      const d = s.getImageData(0, 0, shot.width, shot.height).data;
      let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 40) { const px = (i >> 2) % shot.width, py = (i >> 2) / shot.width | 0; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      if (x1 <= x0) throw new Error('empty picture of ' + team + ' ' + type);
      // Again, but only the part with the unit in it, shaped like a cell and filling the canvas
      const ch = Math.max(y1 - y0, (x1 - x0) * H / W) * 1.08, cw = ch * W / H, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      cam.setViewOffset(shot.width, shot.height, mx - cw / 2, my - ch / 2, cw, ch);
      snap();
      g.drawImage(shot, col * W, row * H, W, H);
      labels.forEach(o => { o.visible = true; });
      groups.forEach((o, i) => homes[i].add(o));
      __ewDebug.kill(team); __ewDebug.fastForward(900); await wait(300); // the fallen are cleared away
    }
    return out.toDataURL('image/webp', 0.86);
  }, SHEET);
  const file = path.join(__dirname, '../public/units.webp');
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log(SHEET.length + ' units, ' + Math.round(fs.statSync(file).size / 1024) + ' KB');
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
