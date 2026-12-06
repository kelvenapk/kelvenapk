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
  const imageDirective = directives.find((directive) => directive.startsWith('img-src '))?.split(/\s+/);
  if (Boolean(imageDirective?.includes("'self'")) !== (name === 'portfolio.html')) {
    throw new Error(`${name}: unexpected same-origin image permissions`);
  }
  const localOnly = name === 'privacy.html' || name === '404.html';
  if (localOnly && (!directives.includes('img-src data:') || !directives.includes("media-src 'none'"))) {
    throw new Error(`${name}: unnecessary external media permissions`);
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
