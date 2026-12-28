/**
 * How hard the special operations (operations.ts) are: the computer fights each
 * of them from the player's side, at the level asked for, through
 * `__ewDebug.fastForward`.
 *
 *   node scripts/op-harness.cjs [--ops=line,convoy,endless:DESERT] [--levels=normal,hard]
 *                               [--seeds=0,1,2] [--crowd=1,1.5,2] [--jobs=4] [--url=http://localhost:3000/east-vs-west-game/]
 *
 * Seed 0 is the mission's own ground, the only one a player gets; the others say
 * whether a result is the mission or the map.
 * --crowd plays each with other numbers than its own, to find the right ones.
 *
 * The computer knows nothing of the order it is under: it buys and attacks like in
 * any battle, does not wait at a railway or hold a flag on purpose. So a number
 * here is a floor for a player who reads the brief, and what matters is that no
 * operation is a walkover for "normal" or out of reach for "hard".
 *
 * Point it at a frozen build, like the other harnesses.
 */
const puppeteer = require('puppeteer-core');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const BASE = args.url || 'http://localhost:3000/east-vs-west-game/';
// Every operation there is, read from the source: a list here would forget the next one
const ALL = [...require('fs').readFileSync(require('path').join(__dirname, '../operations.ts'), 'utf8').matchAll(/^ {4}id: '(\w+)'/gm)].map(m => m[1]);
const OPS = args.ops ? String(args.ops).split(',') : ALL;
const LEVELS = String(args.levels || 'normal,hard').split(','), SEEDS = String(args.seeds || '0,1,2').split(','), CROWDS = String(args.crowd || '').split(','), JOBS = Number(args.jobs || 4);

(async () => {
  const launch = () => puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const jobs = OPS.flatMap(op => CROWDS.flatMap(crowd => LEVELS.flatMap(level => SEEDS.map(seed => ({ op, crowd, level, seed }))))), done = [];
  const play = async ({ op, crowd, level, seed }) => {
    const b = await launch(), p = await b.newPage();
    p.setDefaultTimeout(180000);
    await p.setViewport({ width: 320, height: 240 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
    await p.goto(`${BASE}?op=${op}&auto=${level}${seed === '0' ? '' : '&seed=' + seed}${crowd && '&crowd=' + crowd}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__ewDebug?.op?.());
    const r = await p.evaluate(async () => {
      window.requestAnimationFrame = () => 0; // nobody is watching: drawing costs more than playing
      let s; do { s = __ewDebug.fastForward(150); await new Promise(r => setTimeout(r, 0)); } while (!s.decided && s.simSec < 1200);
      const o = __ewDebug.op();
      return { sec: Math.round(s.simSec), won: o.over?.won ?? false, stars: o.over?.stars ?? 0, why: o.over?.why ?? (s.decided ? 'The headquarters has fallen' : 'no end in 20 minutes'), line: o.line, note: o.standing.note, wave: o.run.wave };
    });
    await b.close();
    return r;
  };
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let j; (j = jobs.shift());) {
      const r = await play(j).catch(e => ({ why: 'ERROR ' + String(e).slice(0, 120) }));
      done.push({ ...j, ...r });
      console.log(`${j.op.padEnd(10)} ${j.crowd && 'x' + j.crowd.padEnd(4)}${j.level.padEnd(7)} seed ${j.seed}  ${r.won ? 'WON ' + '*'.repeat(r.stars).padEnd(3) : 'lost   '}  ${String(r.sec ?? '').padStart(4)}s  line ${r.line}  wave ${r.wave}  ${r.why}  (${r.note})`);
    }
  }));
  console.log('\noperation             ' + LEVELS.map(l => l.padEnd(22)).join(''));
  for (const op of OPS) for (const crowd of CROWDS) console.log((op + (crowd && ' x' + crowd)).padEnd(22) + LEVELS.map(l => {
    const r = done.filter(d => d.op === op && d.crowd === crowd && d.level === l), won = r.filter(d => d.won);
    if (op.startsWith('endless')) return `wave ${(r.reduce((n, d) => n + (d.wave ?? 0), 0) / r.length).toFixed(1)}, ${Math.round(r.reduce((n, d) => n + (d.sec ?? 0), 0) / r.length)} s`.padEnd(22);
    return `${won.length}/${r.length} won, ${won.length ? (won.reduce((n, d) => n + d.stars, 0) / won.length).toFixed(1) : '-'} stars`.padEnd(22);
  }).join(''));
})().catch(e => { console.error(e); process.exit(1); });
