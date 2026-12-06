import { access, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { URL } from 'node:url';

const dist = path.resolve('dist');
const htmlFiles = (await readdir(dist)).filter((name) => name.endsWith('.html'));
const requiredDirectives = [
  "default-src 'none'",
  "script-src-attr 'none'",
  "style-src 'self'",
  "style-src-attr 'unsafe-inline'",
  "connect-src 'none'",
  "font-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
];

for (const name of htmlFiles) {
  const source = await readFile(path.join(dist, name), 'utf8');
  const csp = source.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i)?.[1];
  if (!csp) throw new Error(`${name}: missing CSP meta tag`);
  const directives = csp
    .split(';')
    .map((directive) => directive.trim())
    .filter(Boolean);
  const keys = directives.map((directive) => directive.split(/\s+/)[0]);
  if (new Set(keys).size !== keys.length) throw new Error(`${name}: duplicate CSP directive`);
  for (const directive of requiredDirectives) {
    if (!directives.includes(directive)) throw new Error(`${name}: invalid CSP directive ${directive}`);
  }
  const localOnly = name === 'privacy.html' || name === '404.html';
  const expectedImages = [
    'img-src',
    'data:',
    ...(name === 'portfolio.html' ? ["'self'"] : []),
    ...(localOnly
      ? []
      : ['https://avatars.githubusercontent.com', 'https://spotify-recently-played.jeffreyca.workers.dev']),
    ...(name === 'portfolio.html' ? ['https://skillicons.dev', 'https://github.githubassets.com'] : []),
  ].join(' ');
  if (!directives.includes(expectedImages)) throw new Error(`${name}: unexpected image permissions`);
  if (!directives.includes(localOnly ? "media-src 'none'" : "media-src 'self'")) {
    throw new Error(`${name}: unexpected media permissions`);
  }
  if (directives.length !== requiredDirectives.length + 3) {
    throw new Error(`${name}: unexpected CSP directive`);
  }
  if (!source.includes('<meta name="referrer" content="no-referrer">')) {
    throw new Error(`${name}: missing referrer policy`);
  }
  const inlineScripts = source.match(/<script(?![^>]*\ssrc=)[^>]*>/gi) ?? [];
  if (inlineScripts.length > 0) throw new Error(`${name}: inline script is not allowed`);
  const externalScripts = [...source.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((match) => match[1]);
  for (const src of externalScripts) {
    const url = new URL(src ?? '', `https://kelvenapk.github.io/kelvenapk/${name}`);
    if (url.origin !== 'https://kelvenapk.github.io' || !url.pathname.startsWith('/kelvenapk/_assets/')) {
      throw new Error(`${name}: script must be a local build asset`);
    }
    await access(path.join(dist, url.pathname.slice('/kelvenapk/'.length)));
  }
  const expectedScriptPolicy = externalScripts.length > 0 ? "script-src 'self'" : "script-src 'none'";
  if (!directives.includes(expectedScriptPolicy)) throw new Error(`${name}: unexpected script policy`);
}

process.stdout.write(`Validated restrictive CSP for ${htmlFiles.length} pages.\n`);
