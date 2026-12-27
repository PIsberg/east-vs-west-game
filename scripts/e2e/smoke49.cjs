/**
 * The weather you see and hear.
 *
 * What each assertion would have to see to fail:
 *   - R switches the rain on in a battle, as it did for any player who hit it.
 *   - Rain that arrives from one frame to the next, or falls out of sunny light.
 *   - Rain without drops, without rings on the ground, or without a sound; or one
 *     that goes on when the sky is clear again.
 *   - A storm without lightning, or lightning that lights nothing up.
 *   - A light mounted or unmounted on the way: that recompiles every shader.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  p.on('console', m => { if (m.type() === 'error' && /shader|THREE/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await p.setViewport({ width: 900, height: 600 });
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => {
    for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'high', 'ewv-cards': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'COUNTRYSIDE' }) })) localStorage.setItem(k, v);
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...more) {
      if (to instanceof AudioDestinationNode && !window.__ear) { window.__ear = this.context.createAnalyser(); window.__ear.fftSize = 8192; connect.call(this, window.__ear); }
      return connect.call(this, to, ...more);
    };
    // The quiet level: a gust or a stray effect in between does not count
    window.hear = async ms => {
      const buf = new Float32Array(8192), all = [];
      for (const t0 = performance.now(); performance.now() - t0 < ms;) {
        await new Promise(r => setTimeout(r, 60));
        window.__ear.getFloatTimeDomainData(buf);
        all.push(Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length));
      }
      return +all.sort((x, y) => x - y)[all.length >> 1].toFixed(5);
    };
  });
  await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
  await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
  await p.waitForFunction(() => window.__ewDebug?.setWeather && window.__ewScene?.getObjectByName('weather'), { timeout: 90000 });
  await p.evaluate(() => {
    __ewDebug.setWeather('clear', 600);
    window.mood = () => __ewScene.getObjectByName('weather').userData.mood;
    window.lights = () => { const l = { n: 0 }; __ewScene.traverse(o => { if (o.isLight) { l.n++; l[o.type] = o.intensity; } }); return l; };
    window.sky = () => { const d = document.body.innerText.match(/\b(RAIN|STORM|SNOW|FOG)\b(?! IN)/); return d ? d[1] : 'CLEAR'; };
  });
  await new Promise(r => setTimeout(r, 2500));

  await p.keyboard.press('r');
  await new Promise(r => setTimeout(r, 1500));
  check(await p.evaluate(() => mood().rain === 0 && sky() === 'CLEAR'), 'R makes it rain');

  const dry = await p.evaluate(async () => ({ ...lights(), loud: await hear(1500) }));
  const steps = await p.evaluate(async () => {
    __ewDebug.setWeather('rain', 600);
    const seen = [];
    let last = -1;
    for (const t0 = performance.now(); performance.now() - t0 < 60000 && mood().rain < 0.6;) {
      await new Promise(r => requestAnimationFrame(r));
      const sun = lights().DirectionalLight;
      if (sun !== last) seen.push(last = sun);
    }
    return seen;
  });
  const wet = await p.evaluate(async () => {
    await new Promise(r => setTimeout(r, 6000));
    const g = __ewScene.getObjectByName('weather'), up = [];
    g.traverse(o => { if (o !== g && o.visible) up.push([o.type, o.geometry.instanceCount ?? o.geometry.drawRange.count]); });
    return { ...lights(), up, soaked: g.userData.wet.uWet.value, loud: await hear(1500), sky: sky() };
  });
  const jump = Math.max(...steps.slice(1).map((s, i) => Math.abs(s - steps[i]))), way = Math.abs(steps[0] - steps[steps.length - 1]);
  check(steps.length > 10 && jump < way * 0.2, `the sun went from ${steps[0]?.toFixed(2)} to ${steps[steps.length - 1]?.toFixed(2)} in ${steps.length} steps, one of them ${jump.toFixed(2)}`);
  check(wet.sky === 'RAIN' && wet.DirectionalLight < dry.DirectionalLight * 0.6 && wet.HemisphereLight > dry.HemisphereLight * 1.5, 'it rains in sunshine: ' + JSON.stringify([dry, wet]));
  check(wet.up.some(u => u[0] === 'LineSegments' && u[1] > 1000) && wet.up.some(u => u[0] === 'Mesh' && u[1] > 200), 'no drops or no rings on the ground: ' + JSON.stringify(wet.up));
  check(wet.soaked > 0.5, 'the ground stays dry: ' + wet.soaked);
  check(wet.loud > 0.003 && wet.loud > dry.loud * 3, `rain makes no sound: ${wet.loud} against ${dry.loud}`);

  const storm = await p.evaluate(async () => {
    __ewDebug.setWeather('storm', 600);
    await new Promise(r => setTimeout(r, 6000));
    const was = mood().strikes;
    let calm = Infinity, lit = 0;
    for (const t0 = performance.now(); performance.now() - t0 < 60000;) {
      await new Promise(r => requestAnimationFrame(r));
      const a = lights().AmbientLight;
      calm = Math.min(calm, a); lit = Math.max(lit, a);
      if (mood().strikes > was && lit > calm * 1.15) break;
    }
    return { strikes: mood().strikes - was, calm, lit, n: lights().n };
  });
  check(storm.strikes > 0 && storm.lit > storm.calm * 1.15, 'no lightning in a storm, or a dark one: ' + JSON.stringify(storm));
  check(storm.n === dry.n && wet.n === dry.n, `lights came or went: ${[dry.n, wet.n, storm.n]}`);

  await p.evaluate(() => __ewDebug.setWeather('clear', 600));
  await p.waitForFunction(() => mood().rain === 0 && lights().DirectionalLight > 1, { timeout: 90000 }).catch(() => { });
  await new Promise(r => setTimeout(r, 5000));
  const after = await p.evaluate(async () => { const g = __ewScene.getObjectByName('weather'); return { drops: g.children.filter(o => o.visible).length, rain: mood().rain, loud: await hear(1500) }; });
  check(after.drops === 0 && after.rain === 0, 'it still rains under a clear sky: ' + JSON.stringify(after));
  check(after.loud < wet.loud / 3, `the rain is still to be heard: ${after.loud}`);

  console.log(JSON.stringify({ steps: steps.length, jump: +jump.toFixed(3), dry, wet, storm, after }));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'OK');
  await b.close();
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
