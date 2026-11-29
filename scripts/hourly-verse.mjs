import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { bumpVersion } from '../lib/store.js';

async function shortPoems(lineCount) {
  const url = 'https://poetrydb.org/linecount/' + lineCount + '/author,title,lines';
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error('PoetryDB returned ' + res.status);
  const poems = await res.json();
  if (Number(poems.status) === 404) return [];
  return poems.flatMap(({ author, title, lines }) => {
    const verse = lines.map(line => line.trim()).filter(Boolean);
    if (!author || !title || verse.length !== lineCount || verse.some(line => line.length > 47)) return [];
    return [{ author, title, lines: verse }];
  });
}

const path = 'plan/hourly-verse.json';
const hour = Math.floor(Date.now() / 3600000);
let previous;
try { previous = JSON.parse(await readFile(path, 'utf8')); }
catch (err) { if (err.code !== 'ENOENT') throw err; }

if (previous?.hour !== hour || previous?.selection !== 'short-poems') {
  const poems = (await Promise.all([1, 2, 3].map(shortPoems))).flat();
  if (!poems.length) throw Error('No poems fit the dashboard');
  const key = poem => JSON.stringify([poem.author, poem.title]);
  const recent = previous?.selection === 'short-poems' ? previous.recent : [];
  const ranked = poems.toSorted((a, b) => recent.indexOf(key(a)) - recent.indexOf(key(b)));
  const oldest = recent.indexOf(key(ranked[0]));
  const candidates = ranked.filter(poem => recent.indexOf(key(poem)) === oldest);
  const differentAuthors = candidates.filter(poem => poem.author !== previous?.verse?.author);
  const pool = differentAuthors.length ? differentAuthors : candidates;
  const verse = pool[randomInt(pool.length)];
  const history = [...recent.filter(id => id !== key(verse)), key(verse)].slice(-24);
  await writeFile(path + '.next', JSON.stringify({ hour, verse, selection: 'short-poems', recent: history }));
  await rename(path + '.next', path);
}
await bumpVersion();
