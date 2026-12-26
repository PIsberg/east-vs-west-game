/**
 * Readable units and real explosions.
 *
 * What each assertion would have to see to fail:
 *   - A soldier's or tank's on-screen colour does not lean toward its own team:
 *     the team paint stopped reaching the material. (The GLBs ship 0.4 metalness
 *     and the scene has no environment map, so before the paint shader both
 *     sides rendered as near-black silhouettes and only the ground ring told
 *     them apart. This test fails on that build.)
 *   - A dying tank throws no fireball: the blast stopped being spawned.
 *   - A dying helicopter throws no fireball: aircraft are back to blinking out
 *     of existence, which is what they did before.
 *   - The fire layer draws nothing while napalm burns: the anchors or the
 *     instanced mesh came unhooked.
 * Colours are read from the composited page, not from material values, so the
 * lighting, tone curve and shader all have to cooperate.
 */
const puppeteer = require('puppeteer-core');

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 900, height: 640 });
  await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'high'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'WINTER' })); });
  const port = process.env.EW_PORT || 3000;
  await p.goto(`http://localhost:${port}/east-vs-west-game/?seed=101`, { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => Array.from(document.querySelectorAll('button')).some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => { Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('DEPLOY FORCES')).click(); });
  await p.waitForFunction(() => window.__ewDebug && window.__ewCam && window.__ewCamObj, { timeout: 60000 });

  // Two parade grounds far apart, everyone told to stand still. Several spots per
  // side because a boulder or dune can hide any one of them from the camera.
  await p.evaluate(() => {
    __ewDebug.stance('WEST', 'hold'); __ewDebug.stance('EAST', 'hold');
    for (const y of [170, 235, 300]) {
      __ewDebug.spawn('WEST', 'TANK', 60, y); __ewDebug.spawn('EAST', 'TANK', 740, y);
    }
    for (const [x, y] of [[25, 225], [25, 265], [95, 245], [130, 225], [130, 265]]) {
      __ewDebug.spawn('WEST', 'SOLDIER', x, y); __ewDebug.spawn('EAST', 'SOLDIER', 800 - x, y);
    }
  });
  await new Promise(r => setTimeout(r, 4000));

  // How far the strongest fifth of the pixels on each unit's projected body leans
  // toward its own team colour (blue minus red for West, red minus blue for
  // East); returns the best of the team's spots, i.e. the clearest view.
  // A percentile, not a mean: a soldier covers only part of his box.
  // The box is sized from the unit's height on screen. It used to be a fixed 14px
  // around a soldier 14px tall, mostly snow, and the result hung on his pose.
  const sample = async (team, type) => {
    await p.evaluate((t, z) => { __ewCam.reset(); __ewCam.panTo(t === 'WEST' ? 80 : 720); __ewCam.zoom(z); }, team, type === 'TANK' ? 0.45 : 0.25);
    await new Promise(r => setTimeout(r, 1500));
    // Everybody stands on 'hold', but a man still finds himself cover first, and he
    // walks out of the box while the others are being photographed: aim at each one anew
    const spots = () => p.evaluate((team, type) => {
      const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0].getBoundingClientRect();
      return __ewDebug.unitList.filter(u => u.team === team && u.type === type).map(u => {
        const v = __ewCamObj.position.clone().set(u.position.x, type === 'TANK' ? 8 : 11, u.position.y).project(__ewCamObj);
        const edge = h => __ewCamObj.position.clone().set(u.position.x, h, u.position.y).project(__ewCamObj).y / 2 * c.height;
        return { r: type === 'TANK' ? 11 : Math.max(5, Math.round((edge(22) - edge(0)) * 0.3)), x: c.left + (v.x + 1) / 2 * c.width, y: c.top + (1 - v.y) / 2 * c.height, on: Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.9 };
      }).filter(s => s.on);
    }, team, type);
    let best = null;
    for (let i = 0, n = (await spots()).length; i < 3 * n && !(best >= MIN_LEAN); i++) {
      const at = (await spots())[i % n];
      if (!at) continue;
      const lean = await leanAt(at, at.r, team === 'WEST' ? 1 : -1);
      if (best === null || lean > best) best = lean;
    }
    return best;
  };
  const leanAt = async (at, r, sign) => {
    const shot = await p.screenshot({ encoding: 'base64', clip: { x: Math.round(at.x) - r, y: Math.round(at.y) - r, width: 2 * r, height: 2 * r } });
    return p.evaluate(async (src, sign) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + src)).blob());
      const cv = new OffscreenCanvas(img.width, img.height), g = cv.getContext('2d');
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      const leans = [];
      for (let i = 0; i < d.length; i += 4) leans.push((d[i + 2] - d[i]) * sign);
      leans.sort((a, b) => b - a);
      return leans[Math.floor(leans.length * 0.2)];
    }, shot, sign);
  };

  const fails = [];
  const colours = {};
  const MIN_LEAN = 60;
  for (const type of ['TANK', 'SOLDIER']) {
    const w = await sample('WEST', type), e = await sample('EAST', type);
    colours[type] = { west: w, east: e };
    if (w === null || e === null) { fails.push(`${type} not found on the field`); continue; }
    // Snow is near neutral, so the ground contributes almost nothing either way
    if (w < MIN_LEAN) fails.push(`West ${type} does not read as blue (b-r ${w}, want ${MIN_LEAN}+)`);
    if (e < MIN_LEAN) fails.push(`East ${type} does not read as red (r-b ${e}, want ${MIN_LEAN}+)`);
  }

  // Blasts
  const blast = async (type) => {
    const before = await p.evaluate(() => __ewDebug.fxStats.fireballs ?? 0);
    await p.evaluate(t => { __ewDebug.spawn('EAST', t, 600, 380); }, type);
    await p.waitForFunction(t => __ewDebug.unitList.some(u => u.type === t && u.team === 'EAST'), { timeout: 60000 }, type);
    await p.evaluate(t => (__ewDebug.kill ?? (() => 0))('EAST', t), type);
    await p.waitForFunction(n => (__ewDebug.fxStats.fireballs ?? 0) > n, { timeout: 30000 }, before).catch(() => {});
    return (await p.evaluate(() => __ewDebug.fxStats.fireballs ?? 0)) - before;
  };
  const heli = await blast('HELICOPTER');
  const tank = await blast('TANK');
  if (heli < 1) fails.push('a helicopter died without a fireball');
  if (tank < 1) fails.push('a tank died without a fireball');

  await p.evaluate(() => __ewDebug.spawn('WEST', 'NAPALM', 400, 300));
  const flames = await p.waitForFunction(() => {
    let n = 0;
    __ewScene.traverse(o => { if (o.isInstancedMesh && o.geometry.getAttribute('aData')) n = Math.max(n, o.count); });
    return n >= 10 ? n : false;
  }, { timeout: 30000 }).then(h => h.jsonValue()).catch(() => 0);
  if (!flames) fails.push('napalm is burning but the fire layer draws no flames');

  if (errors.length) fails.push(`page errors: ${errors.join(' | ')}`);
  await b.close();
  console.log(JSON.stringify({ colours, heli, tank, flames }));
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.error(e); process.exit(1); });
