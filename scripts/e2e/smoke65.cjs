/**
 * What is picked in the menu reaches the battle.
 *
 * The battlefield is already standing behind the menu while the player chooses, so
 * whatever it works out when it mounts belongs to the settings of the last visit.
 *
 * What each assertion would have to see to fail:
 *   - A battle for the flags picked in the menu that has no flags. It had none: only
 *     whoever had played it the time before got the nine, everybody else a 0-0 that
 *     went into overtime and could not end.
 *   - Flags left over in a battle for points.
 *   - A forecast from another map: rain on the Moon, or in Winter.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';
const RAINY = 1; // with this seed the Countryside's first weather is rain

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  // `saved`: what the last visit left behind. `picks`: the buttons pressed now
  const battle = async (saved, picks) => {
    const tab = await b.createBrowserContext(), p = await tab.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setViewport({ width: 1300, height: 800 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(prefs => { for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify(prefs) })) localStorage.setItem(k, v); }, { playerSide: 'WEST', cpuLevel: 'off', cpuPersona: 'anna', ...saved });
    await p.goto(BASE + '?seed=' + RAINY, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.waitForFunction(() => window.__ewCam, { timeout: 60000 }); // the field is up behind the menu
    for (const label of picks) {
      const there = await p.evaluate(t => { const x = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === t); x?.click(); return !!x; }, label);
      check(there, 'the menu has no button ' + label);
    }
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    const r = await p.evaluate(async () => {
      const first = __ewDebug.weatherNext;
      const flags = __ewDebug.flagClock?.flags ?? [];
      // A man on one of them, and it is his
      if (flags.length) { __ewDebug.stance('WEST', 'hold'); __ewDebug.spawn('WEST', 'MEDIC', flags[0].x, flags[0].y); __ewDebug.fastForward(5); await new Promise(r => setTimeout(r, 400)); __ewDebug.fastForward(1); }
      return { first, flags: flags.length, taken: (__ewDebug.flagClock?.flags ?? []).filter(f => f.owner === 'WEST').length };
    });
    await tab.close();
    return r;
  };

  out.flags = await battle({ mapType: 'COUNTRYSIDE', gameMode: 'points' }, ['Flags']);
  check(out.flags.flags === 9 && out.flags.taken === 1, `Flags picked in the menu: ${JSON.stringify(out.flags)}, want nine and one taken`);
  out.both = await battle({ mapType: 'COUNTRYSIDE', gameMode: 'points' }, ['Flags', 'Asymmetric']);
  check(out.both.flags === 9, `Flags and Asymmetric picked in the menu: ${out.both.flags} flags`);
  // What the menu saved when the nine flags were still called 'ctf'
  out.saved = await battle({ mapType: 'COUNTRYSIDE', gameMode: 'ctf' }, []);
  check(out.saved.flags === 9, `an old saved choice of the flags: ${out.saved.flags} flags`);
  out.points = await battle({ mapType: 'COUNTRYSIDE', gameMode: 'flags' }, ['Points']);
  check(out.points.flags === 0, `Points picked after a battle for the flags: ${out.points.flags} flags left over`);
  check(out.points.first === 'rain', `the seed no longer rains on the Countryside (${out.points.first}): the two below prove nothing`);
  for (const map of ['The Moon', 'Winter']) {
    const r = out[map] = await battle({ mapType: 'COUNTRYSIDE', gameMode: 'points' }, [map]);
    check(r.first !== 'rain', `rain is forecast for ${map}`);
  }

  await b.close();
  console.log(JSON.stringify(out));
  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
