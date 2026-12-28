/**
 * How far the computer gets on the Long March (march.ts): it fights every battle
 * from the player's side at the level asked for and chooses its roads, spoils and
 * answers at random (--wise: battles first, the headquarters when it could not take
 * another lost battle, and another road than the one it was driven back on).
 *
 *   node scripts/march-harness.cjs [--levels=normal,hard] [--runs=12] [--from=1] [--wise]
 *                                  [--crowd=1.5] [--oaths=walls,hunted] [--jobs=4] [--url=http://localhost:3000/east-vs-west-game/]
 *
 * It buys and attacks like in any battle and does not nurse its veterans, so what it
 * reaches is a floor for a player. Per stage: how many got there, how many went on,
 * what was left of the headquarters and how large the army was. Behind a battle that
 * cost points: the most lost within one second, and the seconds from the first loss to
 * the end. A headquarters that goes in one blow was not worn down, it was run over.
 * --crowd sends that many times the enemies, to find the right number.
 * Point it at a frozen build, like the other harnesses.
 */
const puppeteer = require('puppeteer-core');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const BASE = args.url || 'http://localhost:3000/east-vs-west-game/';
const LEVELS = String(args.levels || 'normal,hard').split(','), RUNS = Number(args.runs || 12), FROM = Number(args.from || 1), JOBS = Number(args.jobs || 4), WISE = !!args.wise, OATHS = args.oaths ? String(args.oaths).split(',') : [], CROWD = args.crowd ? '&crowd=' + args.crowd : '';

(async () => {
  const jobs = LEVELS.flatMap(level => Array.from({ length: RUNS }, (_, i) => ({ level, seed: FROM + i }))), done = [];
  const play = async ({ level, seed }) => {
    const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const p = await b.newPage(), steps = [];
    p.setDefaultTimeout(180000);
    await p.setViewport({ width: 320, height: 240 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
    await p.goto(BASE, { waitUntil: 'load' });
    for (;;) {
      // Everything up to the next battle, without the board
      const s = await p.evaluate((seed, wise, oaths, lost) => {
        const M = __ewMarch; let m = M.loadMarch();
        let r = (seed * 7919 + (m?.stage ?? 0) * 104729) % 2147483647; const rnd = n => (r = r * 48271 % 2147483647) % n;
        if (!m) { m = M.newMarch(seed); m = M.enlist(m, M.COMPANIES[seed % M.COMPANIES.length].id, oaths); }
        for (let i = 0; i < 20 && m.phase !== 'over'; i++) {
          if (m.phase === 'spoils') {
            const s = M.spoils(m), low = s.findIndex(x => x.kind === 'mend');
            m = M.take(m, wise && low >= 0 && m.line <= 12 ? low : wise ? 0 : rnd(s.length));
          } else if (m.phase === 'road') {
            const all = M.openRoads(m), other = all.filter(s => !wise || s.stage !== lost?.stage || s.row !== lost.row), open = other.length ? other : all, depot = open.find(s => s.kind === 'depot'), fight = open.find(s => s.kind === 'battle');
            m = M.goTo(m, (wise ? (m.line <= 12 && depot) || fight || open[rnd(open.length)] : open[rnd(open.length)]).row);
          } else {
            const c = M.choices(m);
            if (!c.length) break;
            const can = c.map((x, i) => i).filter(i => !c[i].can || c[i].can(m));
            m = M.decide(m, wise && M.stopOf(m).kind === 'depot' && m.line < 14 ? 0 : can[rnd(can.length)]);
          }
        }
        M.saveMarch(m);
        const at = M.stopOf(m);
        return { over: m.phase === 'over', won: m.won, stage: m.stage, row: at?.row, line: m.line, army: m.army.length, room: M.roomOf(m.army), cards: m.cards.length, cash: m.cash, kind: at?.kind, map: at?.map, foe: at?.foe, twist: at?.twist, company: m.company };
      }, seed, WISE, OATHS, steps.length && steps[steps.length - 1].back ? steps[steps.length - 1] : null);
      if (steps.length) Object.assign(steps[steps.length - 1], { after: s.over && !s.won ? 0 : s.line, left: s.army });
      if (s.over) { await b.close(); return { won: !!s.won, stage: s.stage, company: s.company, steps }; }
      steps.push(s);
      await p.goto(`${BASE}?op=march&auto=${level}${CROWD}`, { waitUntil: 'load' });
      await p.waitForFunction(() => window.__ewDebug?.op?.());
      const f = await p.evaluate(async () => {
        const raf = window.requestAnimationFrame;
        window.requestAnimationFrame = () => 0; // nobody is watching: drawing costs more than playing
        let s, line = __ewDebug.op().line, blow = 0, first = 0;
        do {
          s = __ewDebug.fastForward(75); await new Promise(r => setTimeout(r, 0));
          const now = Math.max(0, __ewDebug.op().line);
          if (now < line) { first ||= s.simSec; blow = Math.max(blow, line - now); line = now; }
        } while (!s.decided && s.simSec < 1200);
        const fade = first ? Math.round(s.simSec - first) : 0;
        window.requestAnimationFrame = raf;
        for (let i = 0; i < 200 && __ewMarch.loadMarch().phase === 'stop'; i++) await new Promise(r => setTimeout(r, 50)); // React files it
        return { sec: Math.round(s.simSec), blow, fade, phase: __ewMarch.loadMarch().phase };
      });
      Object.assign(steps[steps.length - 1], { sec: f.sec, blow: f.blow, fade: f.fade, back: f.phase === 'road' });
      if (f.phase === 'stop') { await b.close(); return { won: false, stage: s.stage, company: s.company, steps, stuck: true }; }
      await p.goto(BASE, { waitUntil: 'load' });
    }
  };
  await Promise.all(Array.from({ length: JOBS }, async () => {
    for (let j; (j = jobs.shift());) {
      const r = await play(j).catch(e => ({ error: String(e).slice(0, 160), steps: [] }));
      done.push({ ...j, ...r });
      console.log(`${j.level.padEnd(7)} seed ${String(j.seed).padEnd(3)} ${(r.company ?? '').padEnd(7)} ${r.error ?? (r.won ? 'WON' : r.stuck ? 'NO END at ' + (r.stage + 1) : 'fell at ' + (r.stage + 1))}  ${r.steps.map(s => `${s.stage + 1}:${s.kind}/${s.map?.slice(0, 4)}${s.twist ? '/' + s.twist : ''} hq ${s.line}>${s.after ?? '?'} army ${s.army}>${s.left ?? '?'} $${s.cash} ${s.sec}s${s.back ? ' DRIVEN BACK' : ''}${s.blow ? ` (blow ${s.blow}, ${s.fade}s)` : ''}`).join(' | ')}`);
    }
  }));
  for (const level of LEVELS) {
    const runs = done.filter(d => d.level === level && !d.error);
    console.log(`\n${level}: ${runs.filter(r => r.won).length} of ${runs.length} took the capital, on average ${(runs.reduce((n, r) => n + (r.won ? 8 : r.stage), 0) / runs.length).toFixed(1)} stages behind them, ${Math.round(runs.reduce((n, r) => n + r.steps.reduce((k, s) => k + (s.sec ?? 0), 0), 0) / runs.length / 60)} minutes of fighting`);
    const fell = runs.filter(r => !r.won), whole = fell.filter(r => r.steps[r.steps.length - 1].line >= r.steps[0].line - 1);
    if (fell.length) console.log(`  ${whole.length} of ${fell.length} falls began that battle with a headquarters as good as whole`);
    for (let st = 0; st < 8; st++) {
      const at = runs.flatMap(r => r.steps.filter(s => s.stage === st)), on = at.filter(s => s.after > 0 && !s.back), back = at.filter(s => s.back), avg = f => at.length ? (at.reduce((n, s) => n + f(s), 0) / at.length).toFixed(1) : '-';
      console.log(`  stage ${st + 1}: fought ${String(at.length).padStart(2)}, held ${String(on.length).padStart(2)}, driven back ${String(back.length).padStart(2)}, hq before ${avg(s => s.line)}, lost ${avg(s => s.line - (s.after ?? s.line))}, army ${avg(s => s.army)}, cards ${avg(s => s.cards)}, ${avg(s => s.sec ?? 0)} s`);
    }
  }
})().catch(e => { console.error(e); process.exit(1); });
