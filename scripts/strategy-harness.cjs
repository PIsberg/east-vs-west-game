/**
 * Does it matter where you send your men? A script that knows one plan plays the
 * West against the computer, through the same commands a player gives, and this
 * prints how far each plan gets.
 *
 *   node scripts/strategy-harness.cjs [--plans=mix,front,lane] [--level=normal] [--seeds=61,62]
 *                                     [--maps=COUNTRYSIDE,URBAN] [--jobs=4] [--query=depots] [--json=out.json]
 *                                     [--url=http://localhost:3000/east-vs-west-game/]
 *
 * The plans that buy the same army (tank, squad, jeep, squad) and differ only in
 * where it goes:
 *   mix    any lane, from the home edge
 *   front  any lane, from the depot furthest forward
 *   lane   all down one lane, from its depot: take that post, then push from it
 *   hold   like lane, but it stands by its post until it is worth an army
 * And two that come all at once, with an army that can use the depots (squads, a
 * jeep, special forces): they save up for five purchases, and one brings them to
 * the depot, the other to the home edge:
 *   burst, save
 * And some others: idle, squads, tanks, apc, eco (two upgrades first).
 * MIRROR lets the computer play the West as well: what a plan has to be compared with.
 *
 * A single battle says next to nothing: 14 a plan (two seeds on every map) tell 20
 * points of margin apart, not 10. Point it at a frozen build, like the other harnesses.
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const BASE = args.url || 'http://localhost:3000/east-vs-west-game/';
const MAPS = String(args.maps || 'COUNTRYSIDE,URBAN,DESERT,ARCHIPELAGO,WINTER,VOLCANO,MOON').split(','), SEEDS = String(args.seeds || '61,62').split(',');
const PLANS = String(args.plans || 'MIRROR,mix,front,lane').split(','), LEVEL = args.level || 'normal', QUERY = args.query === undefined ? 'depots' : String(args.query);

const play = async ({ plan, map, seed }) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(180000);
    await p.setViewport({ width: 320, height: 240 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
    await p.goto(`${BASE}?spectate&west=${LEVEL}&east=${LEVEL}&map=${map}&seed=${seed}${QUERY && '&' + QUERY}${plan === 'MIRROR' ? '' : '&script'}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__ewDebug?.fastForward);
    return await p.evaluate(async plan => {
      const ARMY = ['TANK', 'SOLDIER', 'JEEP', 'SOLDIER'], cost = t => __ewDebug.unitConfig(t).cost;
      let s = __ewDebug.fastForward(1), bought = 0, order = 'advance', tick = 0;
      // The post it goes for: the upper flag, which lies nearer to the West
      const buy = (list, o = {}) => { const type = list[bought % list.length]; if (s.money.WEST >= cost(type)) { __ewDebug.issue({ kind: 'spawn', team: 'WEST', type, front: false, ...o }); bought++; } };
      const stance = v => { if (order !== v) { order = v; __ewDebug.issue({ kind: 'stance', team: 'WEST', stance: v }); } };
      const worth = () => __ewDebug.roster().filter(u => u.team === 'WEST').reduce((n, u) => n + (cost(u.type) || 0) / (u.type === 'SOLDIER' ? 3 : 1), 0);
      const FAST = ['SOLDIER', 'JEEP', 'SOLDIER', 'SPECIAL_FORCES', 'SOLDIER'];
      let wave = 0;
      const together = o => { // all five within a few seconds, once the money and the goods are there
        const d = __ewDebug.depots?.()[0], ready = !o.front || !d || d.owner !== 'WEST' || d.stock >= 4;
        if (!wave && s.money.WEST >= FAST.reduce((n, t) => n + cost(t), 0) && ready) wave = FAST.length;
        if (wave) { __ewDebug.issue({ kind: 'spawn', team: 'WEST', type: FAST[--wave], lane: 'top', front: false, ...o }); bought++; }
      };
      const PLAN = {
        burst: () => together({ front: true }), save: () => together({}),
        idle: () => {}, mix: () => buy(ARMY), front: () => buy(ARMY, { front: true }), lane: () => buy(ARMY, { front: true, lane: 'top' }),
        hold: () => { buy(ARMY, { front: true, lane: 'top' }); const w = worth(); if (w > 900) stance('advance'); else if (w < 300) stance('hold'); },
        squads: () => buy(['SOLDIER']), tanks: () => buy(['TANK']), apc: () => buy(['APC']),
        eco: () => { if (s.income.WEST < 2) { if (s.money.WEST >= 250 * (s.income.WEST + 1)) __ewDebug.issue({ kind: 'command', team: 'WEST', cmd: 'income' }); } else buy(ARMY); },
      }[plan] ?? (() => {});
      while (!s.decided && s.simSec < 1500) {
        PLAN(); s = __ewDebug.fastForward(40); tick += 40;
        if (tick % 800 === 0) await new Promise(r => setTimeout(r, 0));
      }
      return { west: s.score.WEST, east: s.score.EAST, sec: Math.round(s.simSec), decided: s.decided, bought, depots: __ewDebug.depotStats?.() };
    }, plan);
  } finally { await b.close().catch(() => {}); }
};

(async () => {
  const jobs = SEEDS.flatMap(seed => MAPS.flatMap(map => PLANS.map(plan => ({ plan, map, seed })))), done = [];
  await Promise.all(Array.from({ length: Number(args.jobs || 4) }, async () => {
    for (let j; (j = jobs.shift());) {
      const r = await play(j).catch(e => ({ err: String(e.message).slice(0, 160) }));
      done.push({ ...j, ...r });
      console.log(j.plan.padEnd(8), j.map.padEnd(12), 'seed', j.seed, r.err ?? `${r.west}-${r.east}  ${r.sec}s  bought ${r.bought}`);
      if (args.json) fs.writeFileSync(String(args.json), JSON.stringify(done));
    }
  }));
  console.log('\nplan      won    margin        s   arrived by depot');
  for (const plan of PLANS) {
    const r = done.filter(d => d.plan === plan && !d.err), n = r.length || 1, mean = f => r.reduce((s, d) => s + f(d), 0) / n;
    const m = r.map(d => Math.max(-100, Math.min(100, d.west - d.east))), avg = m.reduce((a, x) => a + x, 0) / n, se = Math.sqrt(m.reduce((a, x) => a + (x - avg) ** 2, 0) / n / n);
    console.log(plan.padEnd(9), (r.filter(d => d.west > d.east).length + '/' + r.length).padEnd(6), (avg.toFixed(0) + ' ± ' + se.toFixed(0)).padEnd(12), mean(d => d.sec).toFixed(0).padStart(4), mean(d => d.depots?.WEST?.came ?? 0).toFixed(1).padStart(8));
  }
  const bad = done.filter(d => d.err); if (bad.length) { console.log(bad.length + ' did not finish: ' + bad[0].err); process.exitCode = 1; }
})();
