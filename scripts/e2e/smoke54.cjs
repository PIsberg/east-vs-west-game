/**
 * Endless (endless.ts): the director of the Special Operations without a last wave.
 *
 * What each assertion would have to see to fail:
 *   - No way in from the board, or a battle on another field than the one picked.
 *   - A wave that is not the kind the panel announced, a fifth that is no boss, a
 *     later wave that is no bigger than an early one.
 *   - Hands of War Cards on other waves than every third, dealt to the East, or
 *     running out after the three of an ordinary match.
 *   - No pay with a wave, no repairs after a boss, or repairs beyond the whole.
 *   - A defeat that says Defeat instead of the wave, breaks a row of wins, or
 *     whose record is lost, lowered by a worse run or kept for the wrong field.
 *   - A rematch that leads anywhere but back to the same field.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const p = await b.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(String(e).slice(0, 200)));
  await p.setViewport({ width: 1200, height: 760 });
  await p.setRequestInterception(true);
  p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
  await p.evaluateOnNewDocument(() => {
    const seed = { 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low', 'ewv-endless': JSON.stringify({ WINTER: { wave: 9, sec: 300, tries: 2 } }), 'ewv-career': JSON.stringify({ xp: 500, battles: 7, wins: 5, streak: 3, bestStreak: 3, kills: 100, mapsWon: [], medals: [], dailies: 0 }) };
    for (const [k, v] of Object.entries(seed)) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
  });
  const ready = async () => {
    await p.waitForFunction(() => window.__ewDebug?.op?.());
    await p.evaluate(() => { window.go = n => __ewDebug.fastForward(n); window.op = () => __ewDebug.op(); window.foes = () => __ewDebug.roster().filter(u => u.team === 'EAST'); });
  };
  /** Fight on, with the enemy struck down as it comes, until wave n is on the field */
  const until = n => p.evaluate(async n => {
    const seen = [];
    for (let i = 0; i < 4000 && op().run.wave < n; i++) {
      const before = op(), purse = go(0).money.WEST, line = before.line;
      __ewDebug.kill('EAST'); go(15);
      if (op().run.wave === before.run.wave) continue;
      const paid = Math.round(go(0).money.WEST - purse), men = foes();
      await new Promise(r => setTimeout(r, 250)); go(1); // the cards are read off a snapshot that follows the clock on the wall
      seen.push({ wave: op().run.wave, said: before.standing.note, health: Math.round(men.reduce((n, u) => n + u.health, 0)), bosses: __ewDebug.bosses().up.filter(x => x.team === 'EAST').map(x => x.type), paid, mended: op().line - line, hand: __ewDebug.cards.WEST.offer?.stage ?? -1, east: !!__ewDebug.cards.EAST.offer });
    }
    return seen;
  }, n);

  await p.goto(BASE, { waitUntil: 'load' });
  await (await p.waitForSelector('[data-testid=operations-btn]')).evaluate(n => n.click());
  const row = await p.$$eval('[data-testid=endless-map]', ns => ns.map(n => [n.dataset.map, n.querySelector('[data-testid=endless-best]')?.textContent ?? '']));
  check(row.length === 7 && row.filter(r => r[1]).length === 1 && row.find(r => r[0] === 'WINTER')[1] === '9', `the row of fields: ${JSON.stringify(row)}`);
  await p.evaluate(() => document.querySelector('[data-testid=endless-map][data-map=DESERT]').click());
  await ready();
  check(await p.evaluate(() => op().id) === 'endless:DESERT', 'another field than the one picked');

  const waves = out.waves = await until(6);
  check(waves.length === 6 && waves[4].bosses.length === 1 && waves.every((w, i) => i === 4 || !w.bosses.length), `bosses: ${JSON.stringify(waves.map(w => w.bosses))}`);
  const NAMES = { ZEPPELIN: 'Zeppelin', LEVIATHAN: 'Leviathan', MOLE: 'Iron Mole', WALKER: 'Storm Walker' };
  check(waves[4].said === 'Next: ' + NAMES[waves[4].bosses[0]], `the fifth was announced as ${waves[4].said}`);
  check(waves[1].paid >= 70 && waves[3].paid > waves[1].paid, `paid ${waves.map(w => w.paid)}`);
  // What the panel says is what the headline says when it comes
  await p.waitForSelector('[data-testid=op-wave]');
  const said = [];
  for (let i = 0; i < 3; i++) said.push(await p.evaluate(async () => {
    const next = op().standing.note.replace('Next: ', ''), at = op().run.wave;
    for (let k = 0; k < 400 && op().run.wave === at; k++) { __ewDebug.kill('EAST'); go(15); }
    for (let k = 0; k < 100 && !(__ewDebug.callout?.title ?? '').startsWith(`Wave ${at + 1}`); k++) await new Promise(r => setTimeout(r, 50));
    return [next, __ewDebug.callout?.title];
  }));
  out.said = said;
  check(said.every(([a, b]) => b?.endsWith(': ' + a)), `announced and come: ${JSON.stringify(said)}`);
  // The panel is drawn a few frames after the sim has moved on, which is seconds on a loaded machine
  const panel = await p.evaluate(async () => {
    const read = () => [document.querySelector('[data-testid=op-wave]').textContent, String(op().run.wave)];
    for (let k = 0; k < 400 && read()[0] !== read()[1]; k++) await new Promise(r => setTimeout(r, 50));
    return read();
  });
  check(panel[0] === panel[1], `the panel says wave ${panel[0]}, it is ${panel[1]}`);

  // On with it, past the three hands of an ordinary match and the first repairs
  await p.evaluate(() => { __ewDebug.kill('EAST'); __ewDebug.spawn('EAST', 'TANK', 25, 260); go(140); });
  const more = out.more = await until(16);
  const all = [...waves, ...more];
  // Nobody plays them here, so a hand lies there until the next one: 4 to 6 the first, 7 to 9 the second...
  check(all.every(w => w.hand === Math.floor((w.wave - 1) / 3) - 1), `hands by wave: ${all.map(w => w.wave + ':' + w.hand)}`);
  check(!all.some(w => w.east), 'the East holds cards');
  const owned = await p.evaluate(() => __ewDebug.cards.WEST.owned.length);
  check(owned >= 4, `${owned} cards in play after sixteen waves`);
  check(more.find(w => w.wave === 11)?.mended === 3, `repairs after the second boss: ${more.find(w => w.wave === 11)?.mended} of 3 missing`);
  const second = more.find(w => w.wave === 10).bosses, third = more.find(w => w.wave === 15).bosses;
  check(second.length === 1 && second[0] !== waves[4].bosses[0] && third.length === 2 && third[0] !== third[1], `later bosses: ${JSON.stringify(more.map(w => w.bosses))}`);
  check(more.find(w => w.wave === 12).health > waves[1].health * 2, `wave 2 has ${waves[1].health} HP in all, wave 12 ${more.find(w => w.wave === 12).health}`);

  const fall = () => p.evaluate(() => { let n = 0; while (!go(0).decided && n++ < 60) { for (let k = 0; k < 4; k++) __ewDebug.spawn('EAST', 'TANK', 25, 180 + k * 50); go(60); } return op().run.wave; });
  const fell = await fall();
  await p.waitForSelector('[data-testid=endless-result]');
  const end = out.end = await p.evaluate(() => ({ title: document.querySelector('[data-testid=end-screen] h2').textContent.trim(), rec: document.querySelector('[data-testid=endless-result]').dataset.record, log: JSON.parse(localStorage.getItem('ewv-endless')), career: JSON.parse(localStorage.getItem('ewv-career')) }));
  check(end.title === `Wave ${fell}` && end.rec === 'true', `the end screen: ${end.title}, record ${end.rec}`);
  check(end.log.DESERT?.wave === fell && end.log.DESERT.tries === 1 && end.log.WINTER.wave === 9, `the record: ${JSON.stringify(end.log)}`);
  check(end.career.battles === 8 && end.career.wins === 5 && end.career.streak === 3 && end.career.xp >= 650, `the service record: ${JSON.stringify(end.career)}`);

  await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => [...document.querySelectorAll('[data-testid=end-screen] button')].find(x => /Rematch/.test(x.textContent)).click())]);
  await ready();
  check(await p.evaluate(() => op().id) === 'endless:DESERT', 'the rematch is another battle');
  await p.evaluate(() => go(75 * 26));
  await fall();
  await p.waitForSelector('[data-testid=endless-result]');
  const again = await p.evaluate(() => [document.querySelector('[data-testid=endless-result]').dataset.record, JSON.parse(localStorage.getItem('ewv-endless')).DESERT]);
  check(again[0] === 'false' && again[1].wave === fell && again[1].tries === 2, `a worse run: ${JSON.stringify(again)}`);

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
