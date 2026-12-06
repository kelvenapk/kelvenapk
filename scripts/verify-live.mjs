import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { setTimeout as delay } from 'node:timers/promises';
import { URL } from 'node:url';

const base = new URL('https://kelvenapk.github.io/kelvenapk/');
const routes = [
  { path: '', interactive: true },
  { path: 'portfolio.html', interactive: true },
  { path: 'privacy.html', interactive: true },
];

async function get(url) {
  const response = await globalThis.fetch(url, {
    cache: 'no-store',
    signal: globalThis.AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const final = new URL(response.url);
  if (final.origin !== base.origin || !final.pathname.startsWith(base.pathname)) {
    throw new Error(`Unexpected redirect: ${final}`);
  }
  return response;
}

function cspOf(html) {
  return html.match(/<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i)?.[1];
}

async function verify() {
  const assets = new Set();
  for (const route of routes) {
    const url = new URL(route.path, base);
    const response = await get(url);
    const html = await response.text();
    if (!response.headers.get('content-type')?.includes('text/html')) {
      throw new Error(`${url}: expected HTML`);
    }
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
    if (canonical !== url.href) throw new Error(`${url}: invalid canonical`);
    const csp = cspOf(html);
    if (!csp) throw new Error(`${url}: missing CSP`);
    if (!html.includes('<meta name="referrer" content="no-referrer">')) {
      throw new Error(`${url}: missing referrer policy`);
    }
    if (!response.headers.get('strict-transport-security')?.match(/\bmax-age=[1-9]\d*/i)) {
      throw new Error(`${url}: missing active HTTPS enforcement (HSTS)`);
    }
    if (process.argv.includes('--compare-build')) {
      const built = await readFile(new URL(`../dist/${route.path || 'index.html'}`, import.meta.url), 'utf8');
      if (csp !== cspOf(built)) throw new Error(`${url}: published CSP differs from the build`);
    }
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/gi)];
    const hasScripts = scripts.length > 0;
    if (route.interactive !== hasScripts) throw new Error(`${url}: unexpected scripts`);
    if (route.interactive && !html.includes('id="motion"')) {
      throw new Error(`${url}: missing motion control`);
    }
    for (const match of scripts) {
      const asset = new URL(match[1], url);
      assets.add(asset.href);
    }
    const styles = [...html.matchAll(/<link[^>]*rel="stylesheet"[^>]*>/gi)];
    if (styles.length === 0) throw new Error(`${url}: missing stylesheet`);
    for (const match of styles) {
      const href = match[0].match(/href="([^"]+)"/i)?.[1];
      if (!href) throw new Error(`${url}: missing stylesheet URL`);
      assets.add(new URL(href, url).href);
    }
    process.stdout.write(`Verified public route: ${url}\n`);
  }
  for (const href of assets) {
    const asset = new URL(href);
    if (asset.origin !== base.origin || !asset.pathname.startsWith(`${base.pathname}_assets/`)) {
      throw new Error(`Unexpected asset URL: ${href}`);
    }
    const response = await get(asset);
    const contentType = response.headers.get('content-type') ?? '';
    if (asset.pathname.endsWith('.js') && !/javascript|ecmascript/.test(contentType)) {
      throw new Error(`Unexpected JavaScript content type: ${href}`);
    }
    if (asset.pathname.endsWith('.css') && !contentType.includes('text/css')) {
      throw new Error(`Unexpected CSS content type: ${href}`);
    }
    await response.arrayBuffer();
  }
  process.stdout.write(`Verified ${assets.size} published assets.\n`);
}

for (let attempt = 1; attempt <= 6; attempt += 1) {
  try {
    await verify();
    break;
  } catch (error) {
    if (attempt === 6) throw error;
    process.stderr.write(`Attempt ${attempt}: ${String(error)}\n`);
    await delay(10_000);
  }
}
