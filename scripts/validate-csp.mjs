import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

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
  for (const directive of requiredDirectives) {
    if (!csp.includes(directive)) throw new Error(`${name}: missing CSP directive ${directive}`);
  }
  if (csp.includes("script-src 'unsafe-inline'") || csp.includes("script-src 'unsafe-eval'")) {
    throw new Error(`${name}: unsafe script policy`);
  }
  const inlineScripts = source.match(/<script(?![^>]*\ssrc=)[^>]*>/gi) ?? [];
  if (inlineScripts.length > 0) throw new Error(`${name}: inline script is not allowed`);
  const externalScripts = [...source.matchAll(/<script[^>]+src="([^"]+)"/gi)].map((match) => match[1]);
  if (externalScripts.some((url) => /^https?:/i.test(url ?? '')))
    throw new Error(`${name}: external script is not allowed`);
  const expectedScriptPolicy = externalScripts.length > 0 ? "script-src 'self'" : "script-src 'none'";
  if (!csp.includes(expectedScriptPolicy)) throw new Error(`${name}: unexpected script policy`);
}

process.stdout.write(`Validated restrictive CSP for ${htmlFiles.length} pages.\n`);
