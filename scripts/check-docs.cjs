/**
 * Keeps the documents true to the repo and CLAUDE.md small. `lat-core check` follows
 * the links inside lat.md/ and the @lat: comments; this looks after the rest.
 *
 *   npm run docs:check                     both, as CI does (.github/workflows/docs.yml)
 *   node scripts/check-docs.cjs            this one alone
 *   node scripts/check-docs.cjs --write    renew the table in ARCHITECTURE.md first
 *   node scripts/check-docs.cjs --self-test    break every rule once and see it go red
 *
 * The rules are the functions in RULES. Each gets the repo as a map from path to text
 * (null for a file nobody reads here) and returns what is wrong. A new rule needs a line
 * in BREAK as well, or the self-test complains.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CAP = 16000; // bytes of CLAUDE.md: every session pays for them. It had grown to 130,545
const DOCS = ['CLAUDE.md', 'HARNESS.md', 'TESTING.md', 'CAPABILITIES.md', 'GLOSSARY.md', 'ARCHITECTURE.md'];
const NO_SECTION = ['css.d.ts', 'vite.config.ts']; // configuration, there is nothing to say about them
const BEGIN = '<!-- where:begin (node scripts/check-docs.cjs --write) -->', END = '<!-- where:end -->';

const load = () => {
  const names = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean);
  const repo = new Map();
  for (const n of names) {
    const p = path.join(ROOT, n);
    if (fs.existsSync(p)) repo.set(n, /\.(md|tsx?|cjs|yml|json)$/.test(n) && !n.startsWith('east-vs-west-crazygames') ? fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n') : null);
  }
  return repo;
};

// What is inside a fence is an example, not a heading and not a link
const prose = text => text.replace(/^```[^]*?^```/gm, '');
const bare = text => prose(text).replace(/`[^`\n]*`/g, '');
const headings = text => [...prose(text).matchAll(/^(#{1,6}) +(.+?) *$/gm)].map(m => ({ depth: m[1].length, title: m[2] }));
const slug = title => title.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
const docs = repo => DOCS.filter(d => repo.has(d));
const latFiles = repo => [...repo.keys()].filter(f => /^lat\.md\/.+\.md$/.test(f));
const sources = repo => [...repo.keys()].filter(f => /^(components|services|utils)\/.+\.tsx?$|^[^/]+\.tsx?$/.test(f) && !NO_SECTION.includes(f));
const pointers = text => [...text.matchAll(/^\s*\/\/ @lat: \[\[lat\.md\/([^\]#]+)#([^\]]+)\]\]/gm)].map(m => ({ file: m[1], title: m[2].split('#').pop() }));
const members = (text, name) => [...text.match(new RegExp('export enum ' + name + ' \\{([^}]*)\\}'))[1].matchAll(/^\s*(\w+) =/gm)].map(m => m[1]);

/** The table in ARCHITECTURE.md: for each section, the files whose @lat: comments name it */
const where = repo => {
  const by = new Map();
  for (const f of sources(repo)) for (const p of pointers(repo.get(f))) {
    const k = p.file + '#' + p.title;
    by.set(k, (by.get(k) || new Set()).add(f));
  }
  const out = [];
  for (const f of latFiles(repo).sort()) {
    const name = f.slice(7, -3);
    if (name === 'lat') continue;
    const rows = headings(repo.get(f)).filter(h => by.has(name + '#' + h.title)).map(h => `| [${h.title}](${f}#${slug(h.title)}) | ${[...by.get(name + '#' + h.title)].sort().map(s => `\`${s}\``).join(', ')} |`);
    if (rows.length) out.push(`### ${name}\n\n| Section | Code |\n|---|---|\n${rows.join('\n')}`);
  }
  return out.join('\n\n');
};
const between = text => { const a = text.indexOf(BEGIN), b = text.indexOf(END); return a < 0 || b < a ? null : [a + BEGIN.length, b]; };

const RULES = {
  size: repo => {
    const n = Buffer.byteLength(repo.get('CLAUDE.md'));
    return n > CAP ? [`CLAUDE.md has ${n} bytes, ${CAP} are allowed. What is about one system belongs into its section in lat.md/, and the trap list only names it`] : [];
  },
  present: repo => DOCS.filter(d => !repo.has(d)).map(d => d + ' is missing'),
  sections: repo => docs(repo).flatMap(d => [...bare(repo.get(d)).matchAll(/\[\[([^\]#]+)#([^\]]+)\]\]/g)].flatMap(m => {
    const text = repo.get(`lat.md/${m[1]}.md`);
    return text && headings(text).some(h => h.title === m[2]) ? [] : [`${d}: there is no section ${m[0]}`];
  })),
  links: repo => [...docs(repo), ...latFiles(repo), 'README.md'].flatMap(d => [...bare(repo.get(d)).matchAll(/\]\(([^)\s]+)\)/g)].flatMap(m => {
    if (/^[a-z]+:/.test(m[1])) return [];
    const [to, anchor] = decodeURI(m[1]).split('#');
    const target = to ? path.posix.join(path.posix.dirname(d), to) : d;
    const folder = target.replace(/\/$/, '') + '/';
    if (!repo.has(target) && ![...repo.keys()].some(k => k.startsWith(folder))) return [`${d}: ${m[1]} leads nowhere`];
    return anchor && d !== 'README.md' && !(repo.get(target) && headings(repo.get(target)).some(h => slug(h.title) === anchor)) ? [`${d}: ${m[1]}, there is no such heading`] : [];
  })),
  paths: repo => [...docs(repo), ...latFiles(repo)].flatMap(d => [...prose(repo.get(d)).matchAll(/`((?:components|services|utils|scripts|public|\.github)\/[\w./-]+\.\w+|[\w-]+\.tsx?)`/g)]
    .flatMap(m => repo.has(m[1]) || (!m[1].includes('/') && [...repo.keys()].some(k => k.endsWith('/' + m[1]))) ? [] : [`${d}: there is no file ${m[1]}`])),
  tests: repo => {
    const there = [...repo.keys()].map(f => (f.match(/^scripts\/e2e\/([^/]+)\.cjs$/) || [])[1]).filter(n => n && !['run-all', 'field'].includes(n));
    const rows = [...(repo.get('TESTING.md') || '').split('## What is covered').pop().matchAll(/^\| `([\w-]+)` \|/gm)].map(m => m[1]);
    return [...there.filter(n => !rows.includes(n)).map(n => `TESTING.md has no row for scripts/e2e/${n}.cjs`),
      ...rows.filter((n, i) => !there.includes(n) || rows.indexOf(n) < i).map(n => `TESTING.md: the row ${n} has no test or is there twice`)];
  },
  capabilities: repo => {
    const text = repo.get('CAPABILITIES.md') || '', types = repo.get('types.ts');
    const modes = [...types.match(/export type GameMode = ([^;]+);/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
    return [...members(types, 'MapType'), ...members(types, 'UnitType'), ...modes].filter(n => !text.includes('`' + n + '`')).map(n => `CAPABILITIES.md does not mention \`${n}\` of types.ts`);
  },
  pointers: repo => sources(repo).filter(f => !pointers(repo.get(f)).length).map(f => `${f} has no "// @lat: [[lat.md/file#Title#Section]]" line that says where it is written about`),
  index: repo => {
    const text = repo.get('lat.md/lat.md') || '';
    return latFiles(repo).filter(f => f !== 'lat.md/lat.md' && !(repo.get('CLAUDE.md').includes(f.slice(7, -3)) && text.includes(`[[${f.slice(7, -3)}`))).map(f => `${f} is not listed in CLAUDE.md and lat.md/lat.md`);
  },
  table: repo => {
    const text = repo.get('ARCHITECTURE.md') || '', at = between(text);
    return !at || text.slice(...at).trim() !== where(repo).trim() ? ['ARCHITECTURE.md: the table of sections and files is out of date, run node scripts/check-docs.cjs --write'] : [];
  },
};

const all = repo => Object.entries(RULES).flatMap(([name, rule]) => rule(repo).map(what => ({ name, what })));

// One way to break each rule. The self-test does it to a copy in memory
const BREAK = {
  size: r => r.set('CLAUDE.md', r.get('CLAUDE.md') + 'x'.repeat(CAP)),
  present: r => r.delete('GLOSSARY.md'),
  sections: r => r.set('CLAUDE.md', r.get('CLAUDE.md') + '\n[[units#No such thing]]\n'),
  links: r => r.set('GLOSSARY.md', r.get('GLOSSARY.md') + '\n[x](lat.md/units.md#no-such-thing)\n'),
  paths: r => r.delete('components/Dam.tsx'),
  tests: r => r.set('scripts/e2e/smoke999.cjs', ''),
  capabilities: r => r.set('types.ts', r.get('types.ts').replace('export enum MapType {', "export enum MapType {\n  SWAMP = 'SWAMP',")),
  pointers: r => r.set('components/New.tsx', 'export const x = 1;\n'),
  index: r => r.set('lat.md/newfile.md', '# New\n'),
  table: r => r.set('ctf.ts', '// @lat: [[lat.md/units#Units#Bunkers]]\n' + r.get('ctf.ts')),
};

const repo = load();
if (process.argv.includes('--write')) {
  const text = repo.get('ARCHITECTURE.md'), at = between(text);
  if (!at) { console.error('ARCHITECTURE.md has lost its markers'); process.exit(1); }
  const next = text.slice(0, at[0]) + '\n\n' + where(repo) + '\n\n' + text.slice(at[1]);
  if (next !== text) fs.writeFileSync(path.join(ROOT, 'ARCHITECTURE.md'), next);
  repo.set('ARCHITECTURE.md', next);
}
const wrong = all(repo);
for (const w of wrong) console.log(`${w.name.padEnd(13)} ${w.what}`);
let blind = [];
if (process.argv.includes('--self-test')) {
  if (wrong.length) { console.log('\nNo self-test before the repo itself is clean.'); process.exit(1); }
  blind = Object.keys(RULES).filter(name => {
    if (!BREAK[name]) return true;
    const copy = new Map(repo);
    BREAK[name](copy);
    return !RULES[name](copy).length;
  });
  for (const b of blind) console.log(`self-test: the rule "${b}" did not notice what was broken for it`);
  if (!blind.length) console.log(`self-test: all ${Object.keys(RULES).length} rules go red when they should`);
}
if (!wrong.length) console.log(`docs ok: ${Object.keys(RULES).length} rules, CLAUDE.md ${Buffer.byteLength(repo.get('CLAUDE.md'))} of ${CAP} bytes`);
process.exit(wrong.length || blind.length ? 1 : 0);
