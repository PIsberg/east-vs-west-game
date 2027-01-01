/**
 * Who beats whom, measured: every pair of combat units fights over a bare
 * plain with the same money on both sides.
 *
 *   node scripts/duel-matrix.cjs                 (dev server running, ~3 min)
 *   node scripts/duel-matrix.cjs TANK,JEEP       only pairs with these units
 *   TANK,JEEP --only                             only between these units
 *   --seeds=1,2  --budget=480  --url=http://...  --raw (every single duel)
 *   --bar=0.35                                   what counts as a counter
 *
 * Each cell is the row's share of value left minus the column's, from -1 (wiped
 * out for nothing) to 1, averaged over two seeds, three lanes and both sides of
 * the field. (On real ground the same riflemen beat each other 12:0, depending
 * on who had the hill, and that drowned everything else.) Beyond +-0.35 it counts as a counter. components/UnitCards.tsx
 * tells players what beats what; run this after touching a unit's stats and
 * correct the tips it proves wrong (it lists them).
 *
 * What it does not measure: escorts, cover, mines, strikes and anything that
 * has no gun. A mortar behind a line of riflemen is worth more than here.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');
const arg = (name, dflt) => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=') ?? dflt;
const BASE = arg('url', 'http://localhost:3000/east-vs-west-game/');
const SEEDS = arg('seeds', '11,12').split(',').map(Number), BUDGET = Number(arg('budget', 480)), BAR = Number(arg('bar', 0.35)), JOBS = 6;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const UNITS = ['SOLDIER', 'SNIPER', 'SPECIAL_FORCES', 'FLAMETHROWER', 'MORTAR', 'JEEP', 'TANK', 'MAMMOTH', 'APC', 'TESLA', 'ARTILLERY', 'ROCKET_LAUNCHER', 'ANTI_AIR', 'HELICOPTER', 'FIGHTER', 'DRONE'];
const config = read('constants.ts').split('export const UNIT_CONFIG')[1];
const COST = Object.fromEntries(UNITS.map(u => [u, Number(new RegExp(`\\[UnitType\\.${u}\\]: \\{[^}]*?cost: (\\d+)`).exec(config)[1]) / (u === 'SOLDIER' ? 3 : 1)])); // a squad is three
const only = process.argv.slice(2).filter(a => !a.startsWith('--')).flatMap(a => a.split(','));const pairs = UNITS.flatMap((a, i) => UNITS.slice(i + 1).map(b => [a, b])).filter(p => !only.length || (process.argv.includes('--only') ? p.every(u => only.includes(u)) : p.some(u => only.includes(u))));

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 900000, args: ['--no-sandbox', '--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const fight = async (seed, jobs) => {
    const tab = await b.createBrowserContext(); // a process of its own: the duels block their page's
    const p = await tab.newPage();
    await p.setViewport({ width: 500, height: 520 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-music', '0'); localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-cards', '0'); localStorage.setItem('ewv-hint-troopctl', '1'); localStorage.setItem('ewv-prefs', JSON.stringify({ playerSide: 'WEST', cpuLevel: 'off', gameMode: 'points', mapType: 'DESERT' })); });
    await p.goto(BASE + '?mode=points&seed=' + seed, { waitUntil: 'load', timeout: 90000 });
    await p.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.textContent.includes('DEPLOY FORCES')), { timeout: 90000 });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('DEPLOY FORCES')).click());
    await p.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 90000 });
    const out = await p.evaluate((jobs, COST, BUDGET) => {
      window.requestAnimationFrame = () => 0; // the duels run in this loop, not in frames
      const d = window.__ewDebug, res = [];
      const lost = (team, type) => (d.typeStats[team].lost[type] || 0) * COST[type];
      for (const [A, B] of jobs) for (const flip of [false, true]) for (const lane of [130, 230, 330]) {
        d.kill('WEST'); d.kill('EAST'); d.fastForward(1000); d.flatten(); // the last one's wrecks fade; no hills, houses or woods
        const field = (team, type) => {
          const n = Math.max(1, Math.round(BUDGET / COST[type]));
          for (let i = 0; i < n; i++) d.spawn(team, type, team === 'WEST' ? 250 - i % 4 * 14 : 550 + i % 4 * 14, lane - 40 + Math.floor(i / 4) * 17 % 90);
          return n * COST[type];
        };
        const west = flip ? B : A, east = flip ? A : B, vw = field('WEST', west), ve = field('EAST', east), w0 = lost('WEST', west), e0 = lost('EAST', east);
        d.stance('WEST', 'advance'); d.stance('EAST', 'advance');
        let w = 1, e = 1;
        for (let t = 0; t < 80 && w > 0 && e > 0; t++) {
          d.fastForward(30); d.setScore('WEST', 0); d.setScore('EAST', 0); // nobody wins the match meanwhile
          w = 1 - (lost('WEST', west) - w0) / vw; e = 1 - (lost('EAST', east) - e0) / ve;
        }
        res.push([A, B, flip ? e - w : w - e, `${west} ${w.toFixed(2)} left, ${east} ${e.toFixed(2)} left, lane ${lane}`]);
      }
      return res;
    }, jobs, COST, BUDGET);
    await tab.close();
    return out;
  };
  const work = SEEDS.flatMap(s => Array.from({ length: JOBS }, (_, i) => [s, pairs.filter((_, j) => j % JOBS === i)])).filter(w => w[1].length);
  const all = [];
  await Promise.all(Array.from({ length: JOBS }, async () => { for (let w; (w = work.shift());) all.push(...await fight(...w)); }));
  await b.close();

  if (process.argv.includes('--raw')) for (const [a, c, v, how] of all) console.log(a, c, v.toFixed(2), how);
  const cell = {};
  for (const [a, c, v] of all) { (cell[a + c] ??= []).push(v); (cell[c + a] ??= []).push(-v); }
  const mean = (a, c) => cell[a + c] && cell[a + c].reduce((s, v) => s + v, 0) / cell[a + c].length;
  console.log(' '.repeat(15) + UNITS.map(u => u.slice(0, 6).padStart(7)).join(''));
  for (const a of UNITS) console.log(a.padEnd(15) + UNITS.map(c => { const m = mean(a, c); return (m === undefined ? '.' : m.toFixed(2)).padStart(7); }).join(''));
  // The tips against the measurement
  let wrong = 0;
  for (const m of read('components/UnitCards.tsx').matchAll(/\[T\.(\w+)\]: \{ role: '.*?'(?:, beats: \[(.*?)\])?(?:, fears: \[(.*?)\])? \}/g))
    for (const [word, list, sign] of [['beats', m[2], 1], ['fears', m[3], -1]])
      for (const t of (list ?? '').matchAll(/T\.(\w+)/g)) {
        const v = mean(m[1], t[1]);
        if (v !== undefined && v * sign < BAR) { wrong++; console.log(`tip not borne out: ${m[1]} ${word} ${t[1]} (${v.toFixed(2)})`); }
      }
  console.log(`${all.length} duels, ${wrong} tips not borne out`);
  process.exit(wrong ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
