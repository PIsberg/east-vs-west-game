/**
 * What a War Card is worth: one side gets it 36 seconds (tick 2700, or --at) into a battle between two
 * computers, the other gets nothing, and then the other way round on the same seed.
 *
 *   node scripts/card-harness.cjs [--cards=bonds,trench] [--seeds=31,32] [--maps=COUNTRYSIDE,URBAN]
 *                                 [--jobs=4] [--query=depots] [--json=out.json] [--at=5850]
 *                                 [--url=http://localhost:3000/east-vs-west-game/]
 *
 * Prints the margin for whoever holds the card. Two seeds on every map are 28 battles
 * a card and tell about 25 points apart. Fewer will not do: with twelve, Head Hunters
 * at 60% showed 27 points; with 28 it was 53, and it won 22 of them.
 * Compare with an old card (War Bonds: 12 ± 10), not with zero. The bad ones of a hard
 * choice (`WOES`) go through the same mill with --at=5850, when the first of them comes,
 * and ought to come out below zero. What hurts once does not: a loss early on brings the
 * counter-offensive sooner, and $400 for the enemy won 25 of 32 battles. What lasts does.
 * A result of exactly 0 ± 0 means that the card did nothing at all.
 * Point it at a frozen build, like the other harnesses.
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = a.match(/^--([^=]+)(?:=(.*))?$/); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const BASE = args.url || 'http://localhost:3000/east-vs-west-game/';
const CARDS = String(args.cards || 'bonds').split(','), SEEDS = String(args.seeds || '31,32').split(','), QUERY = args.query === undefined ? 'depots' : String(args.query);
const MAPS = String(args.maps || 'COUNTRYSIDE,URBAN,DESERT,ARCHIPELAGO,WINTER,VOLCANO,MOON').split(',');

const AT = Number(args.at || 2700);
const play = async ({ card, seed, map, side }) => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 600000, args: ['--no-sandbox', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(180000);
    await p.setViewport({ width: 320, height: 240 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument(() => { localStorage.setItem('ewv-fx', 'low'); localStorage.setItem('ewv-music', '0'); });
    await p.goto(`${BASE}?spectate&map=${map}&seed=${seed}${QUERY && '&' + QUERY}`, { waitUntil: 'load' });
    await p.waitForFunction(() => window.__ewDebug?.fastForward && window.__ewCards);
    return await p.evaluate(async (card, side, map, at) => {
      if (!__ewCards.WAR_CARDS[card] && !__ewCards.WOES[card]) throw new Error('no such card: ' + card);
      if (__ewCards.barredCards(map, !!__ewDebug.depots().length || /[?&]depots/.test(location.search)).includes(card)) return null; // never dealt here
      window.requestAnimationFrame = () => 0; // no pictures: the tick is called below
      let s = __ewDebug.fastForward(at); __ewDebug.giveCard(side, card);
      for (let i = 0; !s.decided && i < 700; i++) { s = __ewDebug.fastForward(150); if (i % 4 === 0) await new Promise(r => setTimeout(r, 0)); }
      return { west: s.score.WEST, east: s.score.EAST };
    }, card, side, map, AT);
  } finally { await b.close().catch(() => {}); }
};

(async () => {
  const jobs = SEEDS.flatMap(seed => MAPS.flatMap(map => CARDS.flatMap(card => ['WEST', 'EAST'].map(side => ({ card, seed, map, side }))))), done = [];
  let bad = 0;
  await Promise.all(Array.from({ length: Number(args.jobs || 4) }, async () => {
    for (let j; (j = jobs.shift());) {
      const r = await play(j).catch(e => ({ err: String(e.message).slice(0, 160) }));
      if (!r) continue;
      if (r.err) { bad++; console.log(j.card.padEnd(12), j.map, r.err); continue; }
      done.push({ ...j, ...r, margin: Math.max(-100, Math.min(100, (r.west - r.east) * (j.side === 'WEST' ? 1 : -1))) });
      if (args.json) fs.writeFileSync(String(args.json), JSON.stringify(done));
    }
  }));
  console.log('\ncard          won    margin');
  for (const card of CARDS) {
    const m = done.filter(d => d.card === card).map(d => d.margin), n = m.length || 1, avg = m.reduce((a, x) => a + x, 0) / n, se = Math.sqrt(m.reduce((a, x) => a + (x - avg) ** 2, 0) / n / n);
    console.log(card.padEnd(13), (m.filter(x => x > 0).length + '/' + m.length).padEnd(6), avg.toFixed(0) + ' ± ' + se.toFixed(0));
  }
  if (bad) { console.log(bad + ' did not finish'); process.exitCode = 1; }
})();
