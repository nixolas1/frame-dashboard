import { readFile, writeFile, rename } from 'node:fs/promises';
import { randomInt } from 'node:crypto';
import { bumpVersion } from '../lib/store.js';

const path = 'plan/hourly-verse.json';
const hour = Math.floor(Date.now() / 3600000);
let previous;
try { previous = JSON.parse(await readFile(path, 'utf8')); }
catch (err) { if (err.code !== 'ENOENT') throw err; }
if (previous?.hour !== hour) {
  const source = 'https://poetrydb.org/author,title/Shakespeare;Sonnet/author,title,lines';
  const res = await fetch(source, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw Error('PoetryDB returned ' + res.status);
  const used = previous?.recent || [];
  const choices = (await res.json()).flatMap(poem => {
    const title = poem.title.split(':')[0];
    const lines = poem.lines.map(line => line.trim()).filter(Boolean).slice(-2);
    if (!/^Sonnet \d+$/.test(title) || used.includes(title) || lines.length !== 2 ||
        lines.some(line => line.length > 47)) return [];
    return [{ title, author: poem.author, lines }];
  });
  if (!choices.length) throw Error('No suitable couplet received');
  const verse = choices[randomInt(choices.length)];
  await writeFile(path + '.next', JSON.stringify({ hour, verse, recent: [...used, verse.title].slice(-24) }));
  await rename(path + '.next', path);
}
await bumpVersion();
