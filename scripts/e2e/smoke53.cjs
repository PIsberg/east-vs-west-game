/**
 * Special operations (operations.ts): battles with an order of their own.
 *
 * What each assertion would have to see to fail:
 *   - A board with everything open, or nothing; a win that opens nothing.
 *   - A battle under orders that still shows the scoreboard, sells for the East,
 *     has a computer commanding it, or sells nukes.
 *   - Waves that do not come, that come without a headline, or that wait for the
 *     clock although the field has long been clear.
 *   - Enemies in a house that count as beaten.
 *   - A breakthrough that does not damage the headquarters, an own one that ends
 *     the battle, a headquarters at zero that does not.
 *   - An order that is carried out without the battle ending, or with the wrong
 *     number of stars: one case per kind of order.
 *   - A result that is not kept, a try that is not counted, or a mission that
 *     writes over the settings of the menu.
 *   - A medal for a comeback nobody had to make.
 *   - A last wave that sits in a house for ever, and a battle that never ends.
 *   - A column the flood does not count, a rocket that our own shells harm, that
 *     nobody shoots at, that leaves early or late, or whose loss is no defeat.
 *   - A fanfare for a defeat, or a headquarters blown up that nobody touched.
 */
const puppeteer = require('puppeteer-core');
const BASE = process.env.EW_URL || 'http://localhost:3000/east-vs-west-game/';

(async () => {
  const b = await puppeteer.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: 'new', protocolTimeout: 240000, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errors = [], fails = [], out = {};
  const check = (ok, what) => { if (!ok) fails.push(what); };
  const PREFS = JSON.stringify({ v: 2, playerSide: 'EAST', cpuLevel: 'hard', gameMode: 'flags', mapType: 'URBAN', cpuPersona: 'anna' });
  const open = async (query, log) => {
    const ctx = await b.createBrowserContext(), p = await ctx.newPage();
    p.setDefaultTimeout(60000);
    p.on('pageerror', e => errors.push(query + ': ' + String(e).slice(0, 200)));
    await p.setViewport({ width: 1200, height: 760 });
    await p.setRequestInterception(true);
    p.on('request', r => /crazygames/.test(r.url()) ? r.abort() : r.continue());
    await p.evaluateOnNewDocument((prefs, log) => {
      // Every pitch anything is set to: the fanfare ends on a high C, the lament on the one below middle
      window.__tones = [];
      const P = AudioParam.prototype, value = Object.getOwnPropertyDescriptor(P, 'value'), at = P.setValueAtTime;
      Object.defineProperty(P, 'value', { ...value, set(v) { __tones.push(v); value.set.call(this, v); } });
      P.setValueAtTime = function (v, t) { __tones.push(v); return at.call(this, v, t); };
      new MutationObserver(() => { if (document.querySelector('[data-testid=finale]')) window.__finale = true; }).observe(document, { childList: true, subtree: true });
      if (!localStorage.getItem('ewv-prefs')) localStorage.setItem('ewv-prefs', prefs);
      if (log && !localStorage.getItem('ewv-operations')) localStorage.setItem('ewv-operations', log);
      for (const [k, v] of Object.entries({ 'ewv-hint-troopctl': '1', 'ewv-music': '0', 'ewv-fx': 'low' })) localStorage.setItem(k, v);
    }, PREFS, log && JSON.stringify(log));
    await p.goto(BASE + query, { waitUntil: 'load' });
    return { p, done: () => ctx.close() };
  };
  const ready = async p => {
    await p.waitForFunction(() => window.__ewDebug?.op?.());
    await p.evaluate(() => {
      window.put = (team, type, x, y) => { const had = new Set(__ewDebug.roster().map(u => u.id)); __ewDebug.spawn(team, type, x, y); return __ewDebug.roster().find(u => !had.has(u.id))?.id; };
      window.go = n => __ewDebug.fastForward(n);
      window.op = () => __ewDebug.op();
      window.foes = () => __ewDebug.roster().filter(u => u.team === 'EAST');
    });
  };

  { // The board, a mission won from it, and what that leaves behind
    const { p, done } = await open('');
    await (await p.waitForSelector('[data-testid=operations-btn]')).evaluate(n => n.click());
    const cards = await p.$$eval('[data-testid=operation]', ns => ns.map(n => [n.dataset.op, n.dataset.open]));
    check(cards.length === 10 && cards.filter(c => c[1] === 'true').length === 2, `the board: ${JSON.stringify(cards)}`);
    await p.evaluate(() => document.querySelector('[data-op=line]').click());
    await ready(p);
    await p.waitForSelector('[data-testid=op-panel]');
    const hud = await p.evaluate(() => ({ score: !!document.querySelector('[data-testid=scoreboard]'), east: document.querySelectorAll('[data-unit][data-team=EAST]').length, west: document.querySelectorAll('[data-unit][data-team=WEST]').length, }));
    check(!hud.score && hud.east === 0 && hud.west > 10, `the HUD of a mission: ${JSON.stringify(hud)}`);
    out.sold = await p.evaluate(() => [__ewDebug.spawn('WEST', 'NUKE', 600, 250), __ewDebug.spawn('WEST', 'AIRSTRIKE', 600, 250)]);
    check(!out.sold[0] && out.sold[1], `nuke and air strike for sale: ${out.sold}`);
    const w = out.waves = await p.evaluate(() => {
      const r = { quiet: foes().length }; go(24 * 75); r.at24 = foes().length; go(3 * 75); r.at27 = foes().length; r.wave = op().run.wave;
      const t = go(0).simSec; __ewDebug.kill('EAST'); let n = 0; while (op().run.wave === 1 && n++ < 200) go(15); r.sooner = +(go(0).simSec - t).toFixed(1);
      return r;
    });
    await p.waitForFunction(() => __ewDebug.callout?.title === 'Second wave', { timeout: 15000 }).catch(() => check(false, 'no headline for the second wave'));
    check(w.quiet === 0 && w.at24 === 0 && w.at27 >= 12 && w.wave === 1, `the first wave: ${JSON.stringify(w)}`);
    check(w.sooner > 4 && w.sooner < 12, `with the field clear the next wave took ${w.sooner} s`);
    const line = await p.evaluate(() => { __ewDebug.kill('EAST'); go(3); const l = op().line, t = put('EAST', 'TANK', 25, 260); go(140); const after = op().line; put('WEST', 'TANK', 775, 260); go(140); return [l, after, op().line, go(0).decided]; });
    check(line[1] === line[0] - 3 && line[2] === line[1] && !line[3], `headquarters: ${line}`);
    out.won = await p.evaluate(() => { let n = 0; while (!op().over && n++ < 900) { __ewDebug.kill('EAST'); go(30); } return op(); });
    check(out.won.over?.won && out.won.over.stars === 2 && out.won.run.wave === 7, `beaten back with 17 of 20 left: ${JSON.stringify(out.won.over)}, wave ${out.won.run.wave}`);
    const card = await p.waitForSelector('[data-testid=operation-result]').then(e => e.evaluate(n => [n.dataset.stars, !!n.querySelector('[data-testid=next-operation]')]));
    check(card[0] === '2' && card[1], `the result card: ${card}`);
    const medals = await p.evaluate(() => JSON.parse(localStorage.getItem('ewv-career')).medals);
    check(!medals.some(m => ['comeback', 'shutout', 'lightning'].includes(m)), `medals of an ordinary battle: ${medals}`);
    const kept = await p.evaluate(() => [JSON.parse(localStorage.getItem('ewv-operations')), localStorage.getItem('ewv-prefs'), JSON.parse(localStorage.getItem('ewv-career')).battles]);
    check(kept[0].line?.stars === 2 && kept[0].line.tries === 1 && kept[2] === 1, `kept: ${JSON.stringify(kept[0])}, ${kept[2]} battles`);
    check(JSON.stringify(Object.entries(JSON.parse(kept[1])).sort()) === JSON.stringify(Object.entries(JSON.parse(PREFS)).sort()), `the menu's settings are now ${kept[1]}`);
    await Promise.all([p.waitForNavigation({ waitUntil: 'load' }), p.evaluate(() => document.querySelector('[data-testid=next-operation]').click())]);
    await ready(p);
    check(await p.evaluate(() => op().id) === 'robbery', 'Next does not lead to the next one');
    await done();
  }
  { // Lost: the headquarters falls
    const { p, done } = await open('?op=line');
    await ready(p);
    out.lost = await p.evaluate(() => { let n = 0; while (!go(0).decided && n++ < 40) { put('EAST', 'TANK', 25, 200 + (n % 5) * 30); go(60); } return { line: op().line, decided: go(0).decided }; });
    check(out.lost.line === 0 && out.lost.decided, `overrun: ${JSON.stringify(out.lost)}`);
    const card = await p.waitForSelector('[data-testid=operation-result]').then(e => e.evaluate(n => n.dataset.stars));
    const log = await p.evaluate(() => JSON.parse(localStorage.getItem('ewv-operations')));
    check(card === '0' && log.line.tries === 1 && log.line.stars === 0, `a lost one: ${card} stars, ${JSON.stringify(log)}`);
    await done();
  }
  // Time up with nobody through: a lament, no fireworks, and a headquarters that still stands
  for (const won of [false, true]) {
    const { p, done } = await open('?op=robbery');
    await ready(p);
    await p.mouse.click(600, 400); // sound needs a hand on the mouse first
    await p.evaluate(won => { if (won) __ewDebug.winTeam('WEST'); else while (!op().over && go(0).simSec < 400) { __ewDebug.kill('EAST'); go(75); } __tones.length = 0; }, won);
    await p.waitForSelector('[data-testid=end-screen]');
    await new Promise(r => setTimeout(r, 400));
    const e = await p.evaluate(() => ({ finale: !!window.__finale, high: __tones.some(v => Math.abs(v - 1046.5) < 1), low: __tones.some(v => Math.abs(v - 261.63) < 1), title: document.querySelector('[data-testid=end-screen] h2').textContent.trim(), rec: JSON.parse(localStorage.getItem('ewv-history'))[0] }));
    out[won ? 'wonEnd' : 'lostEnd'] = e;
    check(e.finale === won && e.high === won && e.low === !won && e.title === (won ? 'VICTORY' : 'DEFEAT'), `the end of a ${won ? 'won' : 'lost'} mission: ${JSON.stringify(e)}`);
    check(e.rec.op === 'The Great Train Robbery' && e.rec.how === (won ? 'won' : 'lost'), `in the list of battles: ${JSON.stringify(e.rec)}`);
    await done();
  }
  // One of each kind of order, straight from its address
  const each = async (id, run, flat) => { const { p, done } = await open('?op=' + id); await ready(p); await p.evaluate(flat => { if (flat) __ewDebug.flatten(); go(2); }, flat); const r = out[id] = await p.evaluate(run); await done(); return r; };
  let r = await each('robbery', () => {
    const at = () => __ewDebug.train();
    let n = 0; while (!at().now && n++ < 400) go(15);
    const came = +(go(0).simSec).toFixed(0); __ewDebug.stance('WEST', 'hold');
    const seen = [];
    while (!op().over && go(0).simSec < 320) { __ewDebug.kill('EAST'); const t = at().now; if (t && __ewDebug.roster().filter(u => u.team === 'WEST').length < 9) for (let y = 150; y < 400; y += 30) { put('WEST', 'SOLDIER', __ewDebug.railX(y) - 22, y); } go(30); }
    return { came, over: op().over, robbed: at().robbed.WEST, runs: at().runs, sec: go(0).simSec };
  });
  check(r.came <= 25 && r.over?.won && r.over.stars >= 1 && r.runs >= 2, `the robbery: ${JSON.stringify(r)}`);
  r = await each('robbery', () => { while (!op().over && go(0).simSec < 400) { __ewDebug.kill('EAST'); go(75); } return { over: op().over, sec: Math.round(go(0).simSec) }; });
  check(r.over && !r.over.won && Math.abs(r.sec - 300) < 3, `time up: ${JSON.stringify(r)}`);
  r = await each('convoy', () => {
    const guns = foes().length; let n = 0;
    const trucks = () => __ewDebug.roster().filter(u => u.type === 'TRANSPORT' && u.team === 'WEST');
    __ewDebug.kill('EAST');
    while (!op().over && n++ < 2500) { __ewDebug.kill('EAST'); __ewDebug.stance('WEST', __ewDebug.force().now ? 'hold' : 'advance'); if (trucks().length && !window.shot) { window.shot = true; __ewDebug.kill('WEST'); } go(15); }
    return { guns, over: op().over, gone: op().gone.filter(g => g.tag === 'truck').map(g => g.through) };
  }, true); // no houses: whoever slips into one shoots trucks, and `kill` cannot get at him
  check(r.guns >= 18, `the ambush has ${r.guns} in it`);
  check(r.over?.won && r.over.stars === 2 && r.gone.length === 4 && r.gone.filter(x => x).length === 3, `the convoy: ${JSON.stringify(r)}`);
  r = await each('leviathan', () => { let n = 0; while (!__ewDebug.bosses().up.length && n++ < 800) { __ewDebug.kill('EAST'); go(15); } const sec = Math.round(go(0).simSec); __ewDebug.kill('EAST'); go(30); return { sec, over: op().over }; });
  check(r.over?.won && r.over.stars === 3, `the battleship: ${JSON.stringify(r)}`);
  r = await each('leviathan', () => { let n = 0; while (!__ewDebug.bosses().up.length && n++ < 800) { __ewDebug.kill('EAST'); go(15); } __ewDebug.kill('WEST'); while (!go(0).decided && n++ < 3000) go(30); return { over: op().over, line: op().line, decided: go(0).decided }; });
  check(r.decided && !r.over?.won && r.line <= 1, `the battleship let through: ${JSON.stringify(r)}`);
  r = await each('bastion', () => { __ewDebug.stance('WEST', 'hold'); const theirs = foes().length; __ewDebug.kill('EAST'); for (let i = 0; i < 6; i++) put('WEST', 'SOLDIER', 360 + i * 16, 275); const idle = op().run.held; let n = 0; while (!op().over && n++ < 900) { __ewDebug.kill('EAST'); go(15); } return { theirs, idle, over: op().over, held: op().run.held }; }, true);
  check(r.theirs >= 5 && r.idle === 0 && r.over?.won && r.over.stars === 3 && r.held >= 150, `the flag: ${JSON.stringify(r)}`);
  // The house by the flag: the men in it are off the roster, not out of the battle
  r = await each('bastion', () => { go(150); const inside = __ewDebug.buildings.filter(b => b.occupant === 'EAST').reduce((n, b) => n + b.garrison, 0); __ewDebug.kill('EAST'); go(16); return { inside, on: foes().length, seen: op().seen }; });
  check(r.inside > 0 && r.seen === r.on + r.inside, `men in a house: ${JSON.stringify(r)}`);
  r = await each('caldera', () => { const guns = foes().filter(u => u.type === 'ARTILLERY').length, bunker = foes().find(u => u.type === 'BUNKER')?.health; go(75 * 20); const calm = foes().filter(u => u.type === 'ARTILLERY').length, planes = ['AIRSTRIKE', 'SATELLITE', 'HELICOPTER'].map(t => __ewDebug.spawn('WEST', t, 300, 250)); __ewDebug.kill('EAST', 'ARTILLERY'); go(30); return { guns, bunker, calm, planes, over: op().over }; });
  check(r.guns === 3 && r.calm === 3 && r.bunker > 300 && String(r.planes) === 'false,false,true' && r.over?.won && r.over.stars === 3, `the guns: ${JSON.stringify(r)}`);
  r = await each('zeppelins', () => { let n = 0, up = 0; while (!op().over && n++ < 1500) { const z = __ewDebug.bosses().up; up = Math.max(up, z.length); __ewDebug.kill('EAST'); go(15); } return { up, over: op().over, note: op().standing.note }; });
  check(r.up === 2 && r.over?.won && r.over.stars === 3, `the airships: ${JSON.stringify(r)}`);
  // The dam, broken while the column is at the bridges
  r = await each('highwater', () => {
    let n = 0; while (op().run.wave < 3 && n++ < 900) { __ewDebug.kill('EAST'); go(15); }
    __ewDebug.kill('WEST');
    const column = foes().length; go(300);
    const l = __ewDebug.landmark().now; __ewDebug.razeLandmark('WEST'); put('WEST', 'MISSILE_STRIKE', l.x, 104); go(670);
    const swept = __ewDebug.landmark().killed.EAST, note = op().standing.note;
    // Two of an early wave sat down in a house, where `kill` cannot get at them: they have to come out in the end
    while (!op().over && n++ < 2500) { __ewDebug.kill('EAST'); go(15); }
    return { column, swept, note, over: op().over };
  });
  check(r.column === 13 && r.swept >= 6 && / \d+ drowned/.test(r.note) && r.over?.won && r.over.stars === (r.swept >= 12 ? 3 : 2), `the flood: ${JSON.stringify(r)}`);
  // The rocket: their guns are on it, ours cannot harm it, and it leaves on time
  r = await each('liftoff', () => {
    const l = () => __ewDebug.landmark().now, mark = l().marked.EAST; __ewDebug.kill('EAST');
    put('WEST', 'MISSILE_STRIKE', l().x, l().y); go(260); const ours = l().hp; __ewDebug.kill('WEST');
    const id = put('EAST', 'TANK', l().x + 60, l().y); go(200); const theirs = l().hp;
    let n = 0; while (!l().away && n++ < 2500 && !op().over) { __ewDebug.kill('EAST'); go(15); }
    const at = Math.round(go(0).simSec); go(16); const note = op().standing.note; go(75 * 8);
    return { mark, ours, theirs, at, note, id: !!id, over: op().over };
  });
  check(r.mark && r.ours === 1800 && r.theirs < 1800 && r.theirs > 0 && r.at === 270 && r.note === 'It is away' && r.over?.won && r.over.stars === (r.theirs >= 1620 ? 3 : r.theirs >= 900 ? 2 : 1), `the rocket: ${JSON.stringify(r)}`);
  r = await each('liftoff', () => { const l = __ewDebug.landmark().now; __ewDebug.razeLandmark('EAST'); put('EAST', 'MISSILE_STRIKE', l.x, l.y); go(320); return { over: op().over, fell: __ewDebug.landmark().now.fell > 0 }; });
  check(r.fell && r.over && !r.over.won, `the rocket lost: ${JSON.stringify(r)}`);
  { // Stars open the rest
    const { p, done } = await open('', { line: { stars: 3, sec: 200, tries: 1 }, robbery: { stars: 1, sec: 280, tries: 4 }, convoy: { stars: 2, sec: 200, tries: 2 } });
    await (await p.waitForSelector('[data-testid=operations-btn]')).evaluate(n => n.click());
    const s = await p.$$eval('[data-testid=operation]', ns => ns.map(n => n.dataset.open === 'true'));
    check(s.filter(x => x).length === 5 && s[4] && !s[5], `three won open ${s}`);
    await done();
  }

  if (errors.length) fails.push('page errors: ' + errors.join(' | '));
  console.log(JSON.stringify(out));
  await b.close();
  if (fails.length) { console.log('FAIL\n' + fails.join('\n')); process.exit(1); }
  console.log('OK');
})().catch(e => { console.log('FAIL', e.stack.split('\n').slice(0, 5).join('\n')); process.exit(1); });
