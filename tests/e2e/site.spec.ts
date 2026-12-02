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
