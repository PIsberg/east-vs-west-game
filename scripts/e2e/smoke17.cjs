/**
 * Movement: vehicles get where they are going, and the APC puts its squad on
 * the ground while it is still alive.
 *
 * Plays computer-against-computer battles through __ewDebug.fastForward and
 * counts windows of 880 ticks (about 12 s of battle) in which a vehicle went
 * nowhere (net travel under 6 px). Velocity would not do: a wedged vehicle
 * jitters on the spot. Seeds are fixed, so the same code always gives the same
 * number. It used to watch unseeded battles in real time, and read 0% or 14%
 * on the same build depending on the ground it was dealt.
 *
 * The first four grounds are the worst twelve were searched for in December 2026:
 * 6.6% of windows wedged, from squads shoving their own jeep against the edge
 * of the map and vehicles treading on the spot at a river bank. 0.3% after.
 *
 * Then the roads: a tank from every row, on both sides, on four grounds where a
 * house stood on a bridgehead or right on the bank. In the third city that stopped
 * tanks from 7 of 17 rows for good, until the end of December 2026.
 *
 * ARTILLERY and MORTAR are excluded (they stop to fire by design), and so are
 * vehicles that were ordered back and stand at their own edge.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

const GROUNDS = [['COUNTRYSIDE', 3], ['WINTER', 2], ['DESERT', 2], ['URBAN', 3], ['VOLCANO', 5], ['MOON', 5]];
const VEHICLES = ['TANK', 'APC', 'ANTI_AIR', 'TESLA', 'JEEP', 'TRANSPORT'];
const ROADS = [['URBAN', 3], ['URBAN', 4], ['URBAN', 5], ['ARCHIPELAGO', 8]];
const STEP = 40, STEPS = 220;  // 8800 ticks, about two minutes of battle
const WINDOW = 22;             // steps
const MIN_TRAVEL = 6, MAX_WEDGED_PCT = 4;

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fail = [];
  let windows = 0, wedged = 0, apcs = 0, deployed = 0, diedLoaded = 0;

  for (const [map, seed] of GROUNDS) {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => localStorage.setItem('ewv-fx', 'low'));
    await p.goto(BASE + `?spectate&map=${map}&seed=${seed}&speed=1`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForFunction('window.__ewDebug?.roster', { timeout: 60000 });
    const r = await p.evaluate(async (VEHICLES, STEP, STEPS, WINDOW, MIN_TRAVEL) => {
      const tracks = {}, apcs = {}, out = { windows: 0, wedged: 0, who: {} };
      for (let n = 0; n < STEPS; n++) {
        const s = __ewDebug.fastForward(STEP), field = __ewDebug.roster();
        for (const u of field) {
          if (u.type === 'APC') apcs[u.id] = { deployed: u.deployed, at: n };
          if (VEHICLES.includes(u.type)) (tracks[u.id] ??= { type: u.type, west: u.team === 'WEST', s: [] }).s.push([u.x, u.y]);
        }
        if (s.decided) break;
        if (n % 20 === 0) await new Promise(r => setTimeout(r, 0));
      }
      for (const t of Object.values(tracks)) for (let i = WINDOW; i < t.s.length; i++) {
        const [x, y] = t.s[i], [x0, y0] = t.s[i - WINDOW];
        if (t.west ? x < 20 : x > 780) continue; // back at his own edge, as ordered
        out.windows++;
        if (Math.hypot(x - x0, y - y0) < MIN_TRAVEL) { out.wedged++; out.who[t.type] = (out.who[t.type] ?? 0) + 1; }
      }
      const live = new Set(__ewDebug.roster().map(u => u.id));
      const all = Object.entries(apcs);
      return { ...out, apcs: all.length, deployed: all.filter(([, a]) => a.deployed).length, diedLoaded: all.filter(([id, a]) => !a.deployed && !live.has(id)).length };
    }, VEHICLES, STEP, STEPS, WINDOW, MIN_TRAVEL);
    console.log(`${map.padEnd(12)} seed ${seed}: ${r.wedged}/${r.windows} wedged ${JSON.stringify(r.who)}, APCs ${r.deployed}/${r.apcs} deployed`);
    windows += r.windows; wedged += r.wedged; apcs += r.apcs; deployed += r.deployed; diedLoaded += r.diedLoaded;
    await p.close();
  }

  for (const [map, seed] of ROADS) {
    const p = await b.newPage();
    p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(map => { for (const [k, v] of Object.entries({ 'ewv-fx': 'low', 'ewv-hint-troopctl': '1', 'ewv-cards': '0', 'ewv-forces': '0', 'ewv-prefs': JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: map }) })) localStorage.setItem(k, v); }, map);
    await p.goto(BASE + '?seed=' + seed, { waitUntil: 'load', timeout: 60000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.textContent.includes('DEPLOY FORCES')), { timeout: 60000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 60000 });
    const stuck = await p.evaluate(far => {
      window.requestAnimationFrame = () => 0;
      const out = [];
      for (const [team, s] of [['WEST', 1], ['EAST', -1]]) for (let y = 120; y <= 440; y += 20) {
        __ewDebug.kill('WEST'); __ewDebug.kill('EAST'); __ewDebug.fastForward(5); __ewDebug.stance(team, 'advance');
        const had = new Set(__ewDebug.roster().map(u => u.id));
        __ewDebug.spawn(team, 'TANK', 400 - s * (far + 10), y);
        const id = __ewDebug.roster().find(u => !had.has(u.id)).id;
        let at = null;
        for (let i = 0; i < 80; i++) { __ewDebug.fastForward(50); at = __ewDebug.roster().find(u => u.id === id); if (!at || (at.x - 400) * s > far) { at = null; break; } }
        if (at) out.push(`${team} from y ${y}: at ${Math.round(at.x)},${Math.round(at.y)}`);
      }
      return out;
    }, map === 'ARCHIPELAGO' ? 230 : 130);
    console.log(`${map.padEnd(12)} seed ${seed}: ${stuck.length} of 34 tanks never got across`);
    if (stuck.length) fail.push(`${map} seed ${seed}: ${stuck.join('; ')}`);
    await p.close();
  }
  await b.close();

  const pct = windows ? 100 * wedged / windows : 0;
  console.log(`all: ${pct.toFixed(1)}% of ${windows} windows`);
  if (windows < 300) fail.push(`only ${windows} windows sampled: did the battles start?`);
  if (pct > MAX_WEDGED_PCT) fail.push(`${pct.toFixed(1)}% of windows wedged (max ${MAX_WEDGED_PCT}%): vehicles get stuck`);
  if (!deployed) fail.push('no APC put its squad down while alive');
  if (diedLoaded > deployed) fail.push(`${diedLoaded} APCs died with the squad aboard, against ${deployed} that put it down`);
  if (errors.length) fail.push('page errors: ' + errors.join(' | '));
  if (fail.length) { console.log('FAIL\n- ' + fail.join('\n- ')); process.exit(1); }
  console.log('PASS');
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
