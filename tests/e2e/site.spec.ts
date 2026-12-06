import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const publicPages = ['index.html', 'portfolio.html', 'privacy.html'] as const;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const violations: string[] = [];
    window.addEventListener('securitypolicyviolation', (event) => {
      violations.push(`${event.violatedDirective}: ${event.blockedURI}`);
    });
    Object.defineProperty(window, '__cspViolations', { value: violations });
  });
});

for (const route of publicPages) {
  test(`${route} is accessible, responsive and policy-clean`, async ({ page }) => {
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(response?.ok()).toBe(true);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /\S+/);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      /^https:\/\/kelvenapk\.github\.io\/kelvenapk\//,
    );

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);

    const motion = page.locator('#motion');
    if ((await motion.count()) > 0) await motion.click();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
    const cspViolations = await page.evaluate(
      () => (window as unknown as { __cspViolations: string[] }).__cspViolations,
    );
    expect(cspViolations).toEqual([]);
  });
}

for (const [route, mobileSize, desktopSize] of [
  ['index.html', 336, 256],
  ['portfolio.html', 224, 224],
] as const) {
  test(`${route} picks a profile image that fits the display`, async ({ page, isMobile }) => {
    const requests: number[] = [];
    await page.route('https://avatars.githubusercontent.com/u/187192562?**', (route) => {
      const size = Number(new URL(route.request().url()).searchParams.get('s'));
      requests.push(size);
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"/>`,
      });
    });
    await page.goto(route);
    const avatar = page.locator('#avatar');
    await expect(avatar).toBeVisible();
    await expect
      .poll(() => avatar.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
    const expected = isMobile ? mobileSize : desktopSize;
    expect(requests).toEqual([expected]);
  });
}

test('interactive pages keep motion enabled by default and allow pausing', async ({ page }) => {
  await page.goto('index.html');
  const motion = page.locator('#motion');
  await expect(motion).toHaveAccessibleName('Motion on — Pausar movimento');
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('body')).not.toHaveClass(/motion-off/);
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
  await expect(motion).toHaveAccessibleName('Motion off — Ativar movimento');
  await expect(page.locator('body')).toHaveClass(/motion-off/);
});

test('project cards use real local previews with links to the official sites', async ({ page }) => {
  await page.goto('portfolio.html');
  const demos = page.locator('[data-case-demo]');
  const expected = [
    ['kt-wirzade-app', 'https://kt-wirzade-site.vercel.app/'],
    ['kt-game-booster', 'https://kt-game-booster.vercel.app/'],
    ['kt-apbx', 'https://kt-tweaks-apbx.vercel.app/#catalogo'],
    ['kt-wirzade-site', 'https://kt-wirzade-site.vercel.app/'],
  ] as const;
  await expect(demos).toHaveCount(expected.length);
  for (const [index, [asset, url]] of expected.entries()) {
    const demo = demos.nth(index);
    await expect(demo).toHaveAttribute('href', url);
    await expect(demo).toHaveAttribute('rel', 'noopener noreferrer');
    const thumbnail = demo.locator('img');
    await expect(thumbnail).toHaveAttribute('src', `/kelvenapk/demos/${asset}.webp`);
    await expect(thumbnail).toHaveAttribute('loading', 'lazy');
    await thumbnail.scrollIntoViewIfNeeded();
    await expect
      .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
  await page.goto('index.html');
  await expect(page.locator('[data-case-demo]')).toHaveCount(0);
});

test('project filters preserve the portfolio interaction', async ({ page }) => {
  await page.goto('portfolio.html');
  await page.getByRole('button', { name: 'Web', exact: true }).click();
  await expect(page.locator('.case:not([hidden])')).toHaveCount(2);
  await expect(page.locator('#filter-status')).toHaveText('2 projetos exibidos');
  await page.getByRole('button', { name: 'Desktop', exact: true }).click();
  await expect(page.locator('.case:not([hidden])')).toHaveCount(2);
});

test('all local links resolve', async ({ page, request }) => {
  for (const route of publicPages) {
    await page.goto(route);
    const links = await page
      .locator('a[href]')
      .evaluateAll((anchors) => anchors.map((anchor) => (anchor as HTMLAnchorElement).href));
    const local = [...new Set(links)].filter((href) => {
      const url = new URL(href);
      return url.origin === 'http://127.0.0.1:4321' && url.pathname.startsWith('/kelvenapk/');
    });
    for (const href of local) {
      const response = await request.get(href.split('#')[0] ?? href);
      expect(response.ok(), `${href} must resolve`).toBe(true);
    }
  }
});

test('motion remains enabled with reduced-motion preference', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('index.html');
  await expect(page.locator('#motion')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('body')).not.toHaveClass(/motion-off/);
});

test('privacy dialog opens and returns focus', async ({ page }) => {
  await page.goto('index.html');
  const link = page.locator('#privacy-open');
  await link.click();
  await expect(page.locator('#privacy')).toBeVisible();
  await page.locator('#privacy-close').click();
  await expect(page.locator('#privacy')).not.toBeVisible();
  await expect(link).toBeFocused();
});

test('Canvas fallback keeps the motion control functional', async ({ page }) => {
  await page.addInitScript(() => {
    // The original receiver is supplied explicitly through Reflect.apply below.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, ...args: unknown[]) {
        if (kind === 'webgl' || kind === 'webgl2') return null;
        return Reflect.apply(original, this, [kind, ...args]) as unknown;
      },
    });
  });
  await page.goto('index.html');
  await expect(page.locator('#contours')).toBeVisible();
  await page.locator('#motion').click();
  await expect(page.locator('body')).toHaveClass(/motion-off/);
});

test('privacy motion is enabled, pausable and keeps policy text visible', async ({ page }) => {
  await page.goto('privacy.html');
  const motion = page.locator('#motion');
  await expect(page.locator('#contours')).toBeVisible();
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('body')).not.toHaveClass(/motion-off/);
  await expect(page.locator('.toc a[aria-current="location"]')).toHaveCount(1);
  await motion.click();
  await expect(page.locator('body')).toHaveClass(/motion-off/);
  await expect(page.locator('#responsavel')).toBeVisible();
  await motion.click();
  await expect(page.locator('body')).not.toHaveClass(/motion-off/);
});

test('privacy loads without third-party requests or runtime errors', async ({ page }) => {
  const external: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== 'http://127.0.0.1:4321') {
      external.push(url.origin);
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('privacy.html');
  await page.locator('#motion').click();
  await expect(page.locator('#responsavel')).toBeVisible();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test('Spotify shows a readable fallback if the provider fails', async ({ page }) => {
  await page.route('https://spotify-recently-played.jeffreyca.workers.dev/**', (route) => route.abort());
  await page.goto('index.html');
  await page.locator('#motion').click();
  await page.locator('#music-widget').scrollIntoViewIfNeeded();
  await expect(page.locator('#music-fallback')).toBeVisible();
  await expect(page.locator('#music-status')).toHaveText('Não foi possível carregar agora');
});

test('Spotify displays a valid image without an external script', async ({ page }) => {
  await page.route('https://spotify-recently-played.jeffreyca.workers.dev/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="180"><rect width="480" height="180" fill="#101419"/></svg>',
    }),
  );
  await page.goto('portfolio.html');
  await page.locator('#motion').click();
  await page.locator('#music-widget').scrollIntoViewIfNeeded();
  await expect(page.locator('#spotify-recent')).toBeVisible();
  await expect(page.locator('#spotify-recent')).toHaveJSProperty('naturalWidth', 480);
  await expect(page.locator('#music-fallback')).toBeHidden();
});

test('paused motion does not recreate an unchanged canvas on resize', async ({ page }) => {
  await page.goto('privacy.html');
  await page.locator('#motion').click();
  const mutations = await page.evaluate(async () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#contours');
    if (!canvas) throw new Error('Canvas missing');
    let changes = 0;
    const observer = new MutationObserver((records) => {
      changes += records.length;
    });
    observer.observe(canvas, { attributes: true, attributeFilter: ['width', 'height'] });
    window.dispatchEvent(new Event('resize'));
    await new Promise<void>((resolve) => window.setTimeout(resolve, 250));
    observer.disconnect();
    return changes;
  });
  expect(mutations).toBe(0);
});
