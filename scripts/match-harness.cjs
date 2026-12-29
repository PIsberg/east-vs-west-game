/*
 * Match-outcome harness: plays whole CPU-vs-CPU matches and reports how they
 * went, not how single units did (that is balance-harness.cjs).
 *
 *   node scripts/match-harness.cjs [--seeds=6] [--from=1] [--maps=COUNTRYSIDE,DESERT]
 *                                  [--mode=points|basehp] [--cards] [--forces] [--landmarks] [--depots] [--jobs=4]
 *                                  [--url=http://localhost:3000/east-vs-west-game/]
 *                                  [--json=out.json] [--query=extra=url&params=1] [--units]
 *
 * Needs the dev server and puppeteer-core, like the e2e suite. The matches run
 * through __ewDebug.fastForward, so a six-minute battle takes seconds and the
 * same seed always gives the same match: run it on two checkouts to compare.
 *
 * What the columns mean:
 *   loser%   the loser's final score as a share of the winner's (100 = photo finish)
 *   leads    times the lead changed hands
 *   settled  how far into the match the winner took the lead for good
 *            (0% = led from the first point to the last, higher = more of a fight)
 *   mp-lost  the side that reached match point first went on to lose
 *   trains   gold trains per match, how many of them were derailed, dollars of
 *            gold taken per match and the winner's share of it
 *   forces   with --forces: how often a force of nature came, and how many units
 *            of each side it killed, per match
 *   fell     with --landmarks: in how many matches the landmark went, how far into
 *            them, who had done most of it, whom it killed, and holes in the ice
 *   came     with --depots: purchases that arrived at a flag, the winner's share of
 *            them, and how many depots went up, per match
 *
 * --units adds what every unit type did in all those matches together: how many
 * were bought, and the value it destroyed per dollar it cost (0.5 to 1.5 is
 * healthy; Anti-Air trades up by design, medics and engineers do not kill).
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] ?? true] : [a, true];
}));
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = args.url || 'http://localhost:3000/east-vs-west-game/';
const MAPS = (args.maps || 'COUNTRYSIDE,URBAN,DESERT,ARCHIPELAGO,WINTER,VOLCANO,MOON').split(',');
const SEEDS = Number(args.seeds || 6), FROM = Number(args.from || 1); // --seeds=20 --from=15: 15 to 34
const JOBS = Number(args.jobs || 4);
const MODE = args.mode || 'points';
const LIMIT_SEC = 1500; // a match this long is reported as undecided, not waited for

const playMatch = async (map, seed) => {
  const browser = await puppeteer.launch({
    executablePath: EDGE, headless: true, protocolTimeout: 600000,
    args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 320, height: 240 });
    await page.setRequestInterception(true);
    page.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await page.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
    await page.goto(`${BASE}?spectate&speed=1&map=${map}&seed=${seed}&mode=${MODE}${args.cards ? '&cards' : ''}${args.forces ? '&forces' : ''}${args.landmarks ? '&landmarks' : ''}${args.depots ? '&depots' : ''}${args.query ? '&' + args.query : ''}`, { waitUntil: 'load', timeout: 120000 });
    await page.waitForFunction(() => window.__ewDebug?.fastForward, { timeout: 120000 });
    return await page.evaluate(async (limit, basehp) => {
      // Nobody is watching: drawing the battle in software costs more than playing it
      window.requestAnimationFrame = () => 0;
      const track = [];
      let s;
      do {
        // a second or so at a time, then let React commit what piled up
        for (let i = 0; i < 10; i++) {
          s = window.__ewDebug.fastForward(150);
          track.push(basehp ? { t: s.simSec, w: 100 - s.baseHP.EAST, e: 100 - s.baseHP.WEST } : { t: s.simSec, w: s.score.WEST, e: s.score.EAST });
          if (s.decided) break;
        }
        await new Promise(r => setTimeout(r, 0));
      } while (!s.decided && s.simSec < limit);
      return { track, end: s, train: window.__ewDebug.train?.(), force: window.__ewDebug.force?.(), mark: window.__ewDebug.landmark?.(), depots: window.__ewDebug.depotStats?.(), types: window.__ewDebug.typeStats };
    }, LIMIT_SEC, MODE === 'basehp');
  } finally { await browser.close(); }
};

const digest = ({ track, end, train, force, mark, depots }) => {
  const last = track[track.length - 1];
  const winner = !end.decided ? null : last.w > last.e ? 'WEST' : 'EAST';
  const sign = winner === 'EAST' ? -1 : 1;
  let leads = 0, lead = 0, settled = 0, worst = 0;
  for (const p of track) {
    const d = Math.sign(p.w - p.e);
    if (d && lead && d !== lead) leads++;
    if (d) lead = d;
    if (d * sign <= 0) settled = p.t;            // not ahead yet (or level again)
    worst = Math.max(worst, -(p.w - p.e) * sign); // deepest hole the winner climbed out of
  }
  const mp = end.matchPoint;
  const firstMp = mp.WEST == null && mp.EAST == null ? null : mp.EAST == null || (mp.WEST != null && mp.WEST <= mp.EAST) ? 'WEST' : 'EAST';
  return {
    winner, w: last.w, e: last.e, sec: Math.round(last.t), leads,
    loser: Math.round(100 * Math.min(last.w, last.e) / Math.max(1, Math.max(last.w, last.e))),
    settled: Math.round(100 * settled / last.t), comeback: Math.round(worst),
    mpLost: !!winner && !!firstMp && firstMp !== winner,
    trains: train?.runs ?? 0, derailed: train?.derailed ?? 0, crushed: train?.crushed ?? 0,
    gold: train ? train.robbed.WEST + train.robbed.EAST : 0,
    winnerGold: train && winner ? train.robbed[winner] : 0,
    forces: force?.came ?? 0, forceW: force?.killed.WEST ?? 0, forceE: force?.killed.EAST ?? 0,
    // The landmark: when it went (as a share of the match), who had done more of it, what it cost each side
    fell: mark?.now?.fell ? mark.now.fell / 75 / last.t : null, feller: mark?.now?.fell ? (mark.now.hurt.WEST >= mark.now.hurt.EAST ? 'WEST' : 'EAST') : null,
    lmW: mark?.killed.WEST ?? 0, lmE: mark?.killed.EAST ?? 0, holes: mark?.holes ?? 0,
    came: depots ? depots.WEST.came + depots.EAST.came : 0, cameWinner: depots && winner ? depots[winner].came : 0, blown: depots ? depots.WEST.blown + depots.EAST.blown : 0,
  };
};

(async () => {
  const todo = [];
  for (const map of MAPS) for (let seed = FROM; seed < FROM + SEEDS; seed++) todo.push({ map, seed });
  const done = [];
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let job; (job = todo.shift());) {
      try {
        const run = await playMatch(job.map, job.seed);
        done.push({ ...job, ...digest(run), track: run.track, types: run.types });
        const d = done[done.length - 1];
        console.log(`${d.map.padEnd(12)} seed ${String(d.seed).padStart(2)}  ${d.winner ?? 'undecided'}  ${d.w}-${d.e}  ${d.sec}s  loser ${d.loser}%  leads ${d.leads}  settled ${d.settled}%  climbed ${d.comeback}`);
      } catch (e) { console.log(`${job.map} seed ${job.seed} FAILED: ${e.message}`); process.exitCode = 1; }
    }
  }));
  const mean = (rows, k) => rows.length ? rows.reduce((n, r) => n + r[k], 0) / rows.length : 0;
  console.log('\nmap           n  west-wins  sec  loser%  leads  settled%  mp-lost  loser<15%  trains derailed  gold  to-winner');
  for (const map of [...MAPS, 'ALL']) {
    const r = done.filter(d => map === 'ALL' || d.map === map);
    if (!r.length) continue;
    console.log([map.padEnd(12), String(r.length).padStart(2), String(r.filter(d => d.winner === 'WEST').length).padStart(9),
      String(Math.round(mean(r, 'sec'))).padStart(5), mean(r, 'loser').toFixed(0).padStart(6), mean(r, 'leads').toFixed(1).padStart(6),
      mean(r, 'settled').toFixed(0).padStart(8), String(r.filter(d => d.mpLost).length).padStart(8), String(r.filter(d => d.loser < 15).length).padStart(9),
      mean(r, 'trains').toFixed(1).padStart(8), (100 * mean(r, 'derailed') / Math.max(0.01, mean(r, 'trains'))).toFixed(0).padStart(7) + '%', ('$' + Math.round(mean(r, 'gold'))).padStart(6),
      (100 * mean(r, 'winnerGold') / Math.max(1, mean(r, 'gold'))).toFixed(0).padStart(6) + '%',
      ...(args.forces ? [`   ${mean(r, 'forces').toFixed(1)} forces, killed W ${mean(r, 'forceW').toFixed(1)} E ${mean(r, 'forceE').toFixed(1)}`] : []),
      ...(args.landmarks ? [(f => `   fell in ${f.length}/${r.length} at ${(100 * mean(f, 'fell')).toFixed(0)}%, by West ${f.filter(d => d.feller === 'WEST').length}, by the winner ${f.filter(d => d.feller === d.winner).length}, killed W ${mean(r, 'lmW').toFixed(1)} E ${mean(r, 'lmE').toFixed(1)}, holes ${mean(r, 'holes').toFixed(1)}`)(r.filter(d => d.fell !== null))] : []),
      ...(args.depots ? [`   ${mean(r, 'came').toFixed(1)} came by depot, ${(100 * mean(r, 'cameWinner') / Math.max(1, mean(r, 'came'))).toFixed(0)}% the winner's, ${mean(r, 'blown').toFixed(1)} went up`] : [])].join(' '));
  }
  if (args.units) {
    // One purchase puts several men on the field: a squad is 3, a paradrop 4
    const men = { SOLDIER: 3, AIRBORNE: 4 }, config = fs.readFileSync(path.join(__dirname, '../constants.ts'), 'utf8').split('export const UNIT_CONFIG')[1];
    const cost = u => Number(new RegExp(`\\[UnitType\\.${u}\\]: \\{[^}]*?cost: (\\d+)`).exec(config)?.[1] ?? 0) / (men[u] ?? 1);
    const sum = {};
    for (const d of done) for (const side of Object.values(d.types)) for (const k of ['spawned', 'lost', 'killValue']) for (const [u, n] of Object.entries(side[k])) (sum[u] ??= { spawned: 0, lost: 0, killValue: 0 })[k] += n;
    console.log('\nunit             spawned/match  lost  destroyed per $');
    for (const [u, s] of Object.entries(sum).sort((a, b) => b[1].spawned * cost(b[0]) - a[1].spawned * cost(a[0])))
      if (s.spawned) console.log(`${u.padEnd(16)} ${(s.spawned / done.length).toFixed(1).padStart(13)} ${(100 * s.lost / s.spawned).toFixed(0).padStart(4)}% ${cost(u) ? (s.killValue / s.spawned / cost(u)).toFixed(2).padStart(14) : ''}`);
  }
  if (args.json) fs.writeFileSync(args.json, JSON.stringify(done));
})();
