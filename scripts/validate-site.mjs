import { access, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

const dist = path.resolve('dist');
const required = [
  'index.html',
  'portfolio.html',
  'privacy.html',
  '404.html',
  'sitemap.xml',
  'security.txt',
  '.nojekyll',
];
await Promise.all(required.map((name) => access(path.join(dist, name))));
if ((await readFile(path.join(dist, '.nojekyll'))).length !== 0) throw new Error('.nojekyll must be empty');

async function inspectDirectory(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    const relative = path.relative(dist, filename);
    if (entry.name.startsWith('.') && relative !== '.nojekyll') {
      throw new Error(`Unexpected hidden path: ${relative}`);
    }
    if (entry.isSymbolicLink()) throw new Error(`Symlink in build: ${relative}`);
    if (entry.isDirectory()) await inspectDirectory(filename);
    else if (!entry.isFile()) throw new Error(`Unexpected file type: ${relative}`);
  }
}

await inspectDirectory(dist);

const expectedCanonicals = new Map([
  ['index.html', 'https://kelvenapk.github.io/kelvenapk/'],
  ['portfolio.html', 'https://kelvenapk.github.io/kelvenapk/portfolio.html'],
  ['privacy.html', 'https://kelvenapk.github.io/kelvenapk/privacy.html'],
]);

const pageIds = new Map();
for (const name of required.filter((entry) => entry.endsWith('.html'))) {
  const source = await readFile(path.join(dist, name), 'utf8');
  const ids = [...source.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length > 0) throw new Error(`${name}: duplicate ids: ${duplicates.join(', ')}`);
  pageIds.set(name, new Set(ids));
  if (/\son[a-z]+=/i.test(source)) throw new Error(`${name}: inline event handler`);
  for (const anchor of source.matchAll(/<a\b([^>]*)>/gi)) {
    const attributes = anchor[1] ?? '';
    if (/target="_blank"/i.test(attributes) && !/rel="[^"]*noopener[^"]*noreferrer[^"]*"/i.test(attributes)) {
      throw new Error(`${name}: unprotected external link`);
    }
  }
  const canonical = source.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
  if (expectedCanonicals.has(name) && canonical !== expectedCanonicals.get(name)) {
    throw new Error(`${name}: invalid canonical ${canonical ?? 'missing'}`);
  }
}

for (const name of pageIds.keys()) {
  const source = await readFile(path.join(dist, name), 'utf8');
  for (const match of source.matchAll(/href="([^"]+)"/gi)) {
    const href = (match[1] ?? '').replaceAll('&amp;', '&');
    if (!href || /^(?:https?:|mailto:|tel:|data:)/i.test(href)) continue;
    const url = new URL(href, `https://kelvenapk.github.io/kelvenapk/${name}`);
    if (!url.pathname.startsWith('/kelvenapk/')) continue;
    const relative = decodeURIComponent(url.pathname.slice('/kelvenapk/'.length)) || 'index.html';
    const target = relative.endsWith('/') ? `${relative}index.html` : relative;
    await access(path.join(dist, target));
    if (url.hash && target.endsWith('.html')) {
      const id = decodeURIComponent(url.hash.slice(1));
      if (!pageIds.get(target)?.has(id)) throw new Error(`${name}: missing fragment ${href}`);
    }
  }
}

const sitemap = await readFile(path.join(dist, 'sitemap.xml'), 'utf8');
for (const canonical of expectedCanonicals.values()) {
  if (!sitemap.includes(canonical)) throw new Error(`sitemap.xml: missing ${canonical}`);
}

const assetsDirectory = path.join(dist, '_assets');
const assetNames = await readdir(assetsDirectory);
const sizes = await Promise.all(
  assetNames.map(async (name) => ({ name, size: (await stat(path.join(assetsDirectory, name))).size })),
);
const javascript = sizes
  .filter(({ name }) => name.endsWith('.js'))
  .reduce((sum, asset) => sum + asset.size, 0);
const css = sizes.filter(({ name }) => name.endsWith('.css')).reduce((sum, asset) => sum + asset.size, 0);
if (javascript > 35_000) throw new Error(`JavaScript budget exceeded: ${javascript} bytes`);
if (css > 100_000) throw new Error(`CSS budget exceeded: ${css} bytes`);

process.stdout.write(
  `Validated routes, links, SEO, sitemap and budgets (${javascript} B JS, ${css} B CSS).\n`,
);
