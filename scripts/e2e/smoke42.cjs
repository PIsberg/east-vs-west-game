/**
 * The buy panel tells the truth: whom a unit beats and whom it fears.
 *
 * Runs scripts/duel-matrix.cjs, which lets every pair of combat units fight for
 * the same money on a bare plain and compares the outcome with the tips in
 * components/UnitCards.tsx. Before December 2026, 28 of them were wrong: three
 * fighters lost to three helicopters every time, the one fight they are bought
 * for, and a Tesla coil never fired at the flamethrower burning it down.
 *
 * The bar here is lower than the tool's own (0.2 against 0.35), so a stat that
 * moves a counter a little does not turn the suite red, and one that turns a
 * counter around does.
 */
const { spawnSync } = require('child_process');
const path = require('path');

const run = spawnSync(process.execPath, [path.join(__dirname, '../duel-matrix.cjs'), '--bar=0.2', ...(process.env.EW_URL ? ['--url=' + process.env.EW_URL] : [])], { encoding: 'utf8', timeout: 580000 });
console.log(run.stdout);
const duels = Number(/(\d+) duels/.exec(run.stdout)?.[1] ?? 0);
const ok = run.status === 0 && duels >= 1000;
if (!ok) console.log(run.stderr);
console.log(ok ? 'OK' : 'FAIL');
process.exit(ok ? 0 : 1);
