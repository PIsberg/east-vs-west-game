/**
 * The enemy commanders: portraits, radio and the last word.
 *
 * What each assertion would have to see to fail:
 *   - The menu has no portrait for a commander, or picking one does not change
 *     who is fought.
 *   - Nobody speaks when the battle opens, or the one who speaks is not the one
 *     running the computer's army.
 *   - Match point does not cut off a lesser remark, or the commander cheers for
 *     the wrong side: the cue lost track of who did it.
 *   - Small talk every few seconds: the silence between lines is gone.
 *   - A hushed radio speaks, or it forgets after a reload.
 *   - Anybody speaks in a hotseat battle, where there is no commander.
 *   - The end screen has no verdict, or a winner's words after a defeat.
 *   - Picking a commander is silent, or Ivan and Anna sound alike. An analyser
 *     hangs on the loudspeaker and measures the pitch of what comes out.
 *   - They talk although the radio is switched off.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [];
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const menu = async (prefs, ls = {}) => {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1100, height: 760 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => {
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...more) {
        if (to instanceof AudioDestinationNode && !window.__ear) { window.__ear = this.context.createAnalyser(); window.__ear.fftSize = 4096; connect.call(this, window.__ear); }
        return connect.call(this, to, ...more);
      };
      // Listens for a while: the loudest moment, and the median pitch of what was voiced
      window.hear = async ms => {
        const buf = new Float32Array(4096), rate = window.__ear.context.sampleRate, pitches = [];
        let loud = 0;
        for (const t0 = performance.now(); performance.now() - t0 < ms;) {
          await new Promise(r => setTimeout(r, 40));
          window.__ear.getFloatTimeDomainData(buf);
          const rms = Math.sqrt(buf.reduce((s, v) => s + v * v, 0) / buf.length);
          loud = Math.max(loud, rms);
          if (rms < 0.004) continue;
          const like = [];
          for (let lag = Math.floor(rate / 320); lag <= rate / 34; lag++) { let a = 0, e = 0; for (let i = 0; i < 2600; i += 2) { a += buf[i] * buf[i + lag]; e += buf[i] ** 2 + buf[i + lag] ** 2; } like.push([lag, 2 * a / e]); }
          const best = Math.max(...like.map(l => l[1]));
          if (best > 0.6) pitches.push(rate / like.find(l => l[1] > best * 0.92)[0]);
        }
        pitches.sort((a, b) => a - b);
        return { loud: +loud.toFixed(4), hz: Math.round(pitches[pitches.length >> 1] ?? 0), voiced: pitches.length };
      };
    });
    await p.evaluateOnNewDocument((prefs, ls) => {
      if (localStorage.getItem('seeded')) return; // a reload keeps what the page saved
      const all = { seeded: '1', 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-cards': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'easy', gameMode: 'points', mapType: 'DESERT', cpuPersona: 'ivan', ...prefs }), ...ls };
      for (const k in all) localStorage.setItem(k, all[k]);
    }, prefs, ls);
    await p.goto(BASE + '?seed=5', { waitUntil: 'load', timeout: 60000 });
    await ready(p);
    return p;
  };
  const ready = p => p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
  const deploy = async p => {
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
  };
  const radio = p => p.evaluate(() => { const r = document.querySelector('[data-testid=commander-radio]'); return r && { who: r.dataset.who, moment: r.dataset.moment, text: r.querySelector('[data-testid=radio-line]').textContent, face: !!r.querySelector('svg') }; });
  const speaks = async (p, moment) => { await p.waitForFunction(m => document.querySelector('[data-testid=commander-radio]')?.dataset.moment === m, { timeout: 20000 }, moment).catch(() => { }); return radio(p); };

  // Portraits in the menu; picking one counts
  let p = await menu({});
  const faces = await p.evaluate(() => [...document.querySelectorAll('[data-persona]')].map(x => [x.dataset.persona, !!x.querySelector('svg')]));
  check(faces.length === 6 && faces.every(([id, face]) => face === (id !== 'random')), 'portraits in the menu: ' + JSON.stringify(faces));
  const voices = {};
  await p.click('[data-persona=kenji]'); // the first sound wakes the audio engine, which takes its time
  await p.waitForFunction(() => window.__ear?.context.state === 'running' && window.__ear.context.currentTime > 3, { timeout: 30000 }).catch(() => { });
  for (const who of ['ivan', 'anna']) { await p.click(`[data-persona=${who}]`); voices[who] = await p.evaluate(() => hear(1900)); await new Promise(r => setTimeout(r, 1500)); }
  check(voices.ivan.loud > 0.01 && voices.anna.loud > 0.01, 'picking a commander is silent: ' + JSON.stringify(voices));
  check(voices.ivan.hz > 30 && voices.anna.hz > voices.ivan.hz * 1.6, 'Ivan and Anna sound alike: ' + JSON.stringify(voices));
  await deploy(p);
  let r = await speaks(p, 'open');
  check(r?.who === 'anna' && r.face && r.text.length > 5, 'opening words from Anna: ' + JSON.stringify(r));
  check(await p.evaluate(() => __ewDebug.cpuPersona) === 'anna', 'Anna was picked, but does not command');

  // Small talk waits its turn; match point does not
  await p.evaluate(() => { __ewDebug.stance('WEST', 'hold'); __ewDebug.fastForward(200); __ewDebug.callTrain(); __ewDebug.fastForward(3); });
  await new Promise(r => setTimeout(r, 700));
  r = await radio(p);
  check(r?.moment !== 'train', 'spoke about the train seconds after the opening line');
  await p.evaluate(() => { __ewDebug.setScore('WEST', 90); __ewDebug.fastForward(2); });
  r = await speaks(p, 'matchYours');
  check(r?.moment === 'matchYours', 'match point for the player drew: ' + JSON.stringify(r));

  // Click to hush: gone now, and still gone after a reload
  await p.click('[data-testid=commander-radio]');
  await new Promise(r => setTimeout(r, 400));
  check(!await radio(p), 'the radio is still up after a click on it');
  await p.reload({ waitUntil: 'load' }); await ready(p); await deploy(p);
  await new Promise(r => setTimeout(r, 1500));
  check(!await radio(p), 'the hushed radio speaks after a reload');
  const hushed = await menu({}, { 'ewv-radio': '0' });
  await hushed.click('[data-persona=ivan]');
  await hushed.waitForFunction(() => window.__ear, { timeout: 5000 }).catch(() => { });
  const silence = await hushed.evaluate(() => window.__ear ? hear(1200) : { loud: 0 });
  check(silence.loud < 0.004, 'a commander talks in the menu with the radio off: ' + JSON.stringify(silence));
  await hushed.click('[data-persona=anna]'); // the menu remembers across pages
  await hushed.close();

  // The last word fits the result
  const last = async side => { await p.evaluate(s => __ewDebug.winTeam(s), side); await p.waitForSelector('[data-testid=verdict]', { timeout: 20000 }).catch(() => { }); return p.evaluate(() => { const v = document.querySelector('[data-testid=verdict]'); return v && { who: v.dataset.who, text: v.textContent }; }); };
  const beaten = await last('WEST');
  await p.reload({ waitUntil: 'load' }); await ready(p); await deploy(p);
  const gloats = await last('EAST');
  check(beaten?.who === 'anna' && /Engine trouble|You win the ground/.test(beaten.text), 'beaten Anna says: ' + JSON.stringify(beaten));
  check(gloats?.who === 'anna' && /Clean sweep|landing/.test(gloats.text), 'winning Anna says: ' + JSON.stringify(gloats));
  await p.close();

  // Two players on one keyboard: no commander, nobody on the radio
  p = await menu({ cpuLevel: 'off' });
  await deploy(p);
  await new Promise(r => setTimeout(r, 1500));
  check(!await radio(p), 'somebody is on the radio in a hotseat battle');
  await p.close();

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log('voices and verdicts:', JSON.stringify([voices, beaten?.text, gloats?.text]));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
