/* The library is the mp4s on disk, not a hand-kept list.
 * A weekly push of new files into public/factory-science or factory-science-videos
 * is picked up on the next build. */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(root, 'public', 'factory-science');
const inbox = join(root, 'factory-science-videos');
const out = join(root, 'src', 'colleague', 'factoryFilms.json');
mkdirSync(pub, { recursive: true });

const idOf = (filename) => {
  const stem = filename.replace(/\.mp4$/i, '');
  const cut = stem.indexOf(' - ');
  if (cut > 0 && /^[a-z0-9][a-z0-9-]{0,40}$/i.test(stem.slice(0, cut))) return { id: stem.slice(0, cut), title: stem.slice(cut + 3).trim() };
  return { id: stem, title: stem };
};

const files = new Map();
const take = (dir, copy) => {
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const name of names) {
    if (!name.toLowerCase().endsWith('.mp4')) continue;
    const from = join(dir, name);
    if (!statSync(from).isFile()) continue;
    const { id, title } = idOf(name);
    const dest = join(pub, `${id}.mp4`);
    if (copy && from !== dest) copyFileSync(from, dest);
    const prev = files.get(id);
    const chosen = !prev || title.length > prev.title.length ? title : prev.title;
    files.set(id, { id, title: chosen, about: chosen });
  }
};
take(inbox, true);
take(pub, false);

let previous = [];
try { previous = JSON.parse(readFileSync(out, 'utf8')); } catch { /* first run */ }
for (const old of previous) {
  const cur = files.get(old.id);
  if (cur && cur.title === cur.id && old.title && old.title !== old.id) files.set(old.id, { ...cur, title: old.title, about: old.about || old.title });
}

const films = [...files.values()].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(out, JSON.stringify(films, null, 2) + '\n');
console.log(`Factory Science library: ${films.length} films`);
