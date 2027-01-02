/**
 * Headless e2e suite — runs every smoke test in this directory in sequence
 * against a dev server and reports a summary.
 *
 * Usage:
 *   npm run dev                       # in another terminal, port 3000
 *   node scripts/e2e/run-all.cjs      # all of them, one after the other
 *   node scripts/e2e/run-all.cjs smoke38 smoke47
 *
 * Against a frozen build, so that you can go on editing, and several at once:
 *   npx vite build --outDir <dir> && npx vite preview --outDir <dir> --port 3100
 *   node scripts/e2e/run-all.cjs --url=http://localhost:3100/east-vs-west-game/ --jobs=4
 * The tests in ALONE measure frame rates, sound or real time, or play with a real mouse, and always run by themselves.
 *
 * Requires `puppeteer-core` on the resolve path (intentionally not a game
 * dependency) and Edge at its standard Windows install path — each test
 * hardcodes both, mirroring scripts/balance-harness.cjs.
 *
 * What each test covers, and what to know before writing one: TESTING.md.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => a.slice(2).split('=')));
const names = process.argv.slice(2).filter(a => !a.startsWith('--')).map(a => a.replace(/\.cjs$/, ''));
const jobs = Math.max(1, Number(opt.jobs) || 1);
if (opt.url) process.env.EW_URL = opt.url;
const ALONE = ['smoke15', 'smoke17', 'smoke21', 'smoke23', 'smoke36', 'smoke39', 'smoke43'];
const all = fs.readdirSync(dir).filter(f => f.endsWith('.cjs') && f !== 'run-all.cjs' && f !== 'field.cjs').map(f => f.slice(0, -4)).sort();
const unknown = names.filter(n => !all.includes(n));
if (unknown.length) { console.log('no such test: ' + unknown.join(', ')); process.exit(1); }
const tests = names.length ? all.filter(t => names.includes(t)) : all;
let failed = 0;

const run = t => new Promise(done => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.join(dir, t + '.cjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', late = false;
  const timer = setTimeout(() => { late = true; p.kill(); }, 1800000); // smoke81 and smoke82 take eleven minutes alone, and more beside another one
  for (const s of [p.stdout, p.stderr]) s.on('data', d => { out += d; });
  p.on('close', code => {
    clearTimeout(timer);
    console.log(`${t.padEnd(16)} ${code === 0 ? 'PASS' : 'FAIL'}  ${Math.round((Date.now() - t0) / 1000)}s${late ? '  (half an hour and no end)' : ''}`);
    if (code !== 0) {
      failed++;
      // Edge's shutdown chatter would otherwise push the test's own message out
      const said = out.split('\n').filter(l => l.trim() && !/could not be terminated|no running instance of the task/.test(l)), faults = said.filter(l => l !== 'OK' && !l.startsWith('{'));
      console.log((faults.length ? faults.slice(-20) : said.slice(-6)).join('\n')); // a test of many parts can be red in the first of them
    }
    done();
  });
});

(async () => {
  const together = jobs > 1 ? tests.filter(t => !ALONE.includes(t)) : [];
  const queue = [...together];
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await run(queue.shift()); }));
  for (const t of tests) if (!together.includes(t)) await run(t);
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exit(failed ? 1 : 0);
})();
