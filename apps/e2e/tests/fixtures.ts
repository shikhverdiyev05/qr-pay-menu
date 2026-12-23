import { readFileSync } from 'node:fs';
import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { Secret, TOTP } from 'otpauth';
import { PASSWORD } from '../settings';

/** A demo table's QR addresses, written by scripts/start-api.mjs. */
const demoTable = (name: string): { token: string; path: string } => {
  const tables = JSON.parse(readFileSync('.e2e/tables.json', 'utf8')) as Record<
    string,
    { token: string; path: string }
  >;
  const table = tables[name];
  if (!table) throw new Error(`No demo table called ${name}`);
  return table;
};

/** The address printed on a table's QR code: /masa/<number>/<code>. */
export const tableUrl = (name: string): string => demoTable(name).path;

/** The first QR address, /t/<token>, which printed codes still carry. */
export const tableToken = (name: string): string => demoTable(name).token;

/**
 * Fails the test on a script error, anything the Content-Security-Policy blocked or a missing
 * translation. Failed
 * requests are not counted: the tests cause 401, 404 and 409 answers on purpose.
 */
function watch(page: Page, problems: string[]): Page {
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
  page.on('console', (message) => {
    const text = message.text();
    if (/Content Security Policy|Refused to/i.test(text)) problems.push(`blocked: ${text}`);
    if (text.includes('MISSING_MESSAGE')) problems.push(`missing text: ${text}`);
  });
  return page;
}

/** The cookie notice floats over the page until it is closed, as a returning visitor has done. */
const seenCookieNotice = (target: Page | BrowserContext) =>
  target.addInitScript(() => localStorage.setItem('qp_cookie_notice', '1'));

export const test = base.extend<{ problems: string[]; openPhone: () => Promise<Page> }>({
  // Playwright reads the fixtures a function needs from its first parameter.
  // eslint-disable-next-line no-empty-pattern
  problems: async ({}, use) => {
    const problems: string[] = [];
    await use(problems);
    expect(problems).toEqual([]);
  },
  page: async ({ page, problems }, use) => {
    await seenCookieNotice(page);
    await use(watch(page, problems));
  },
  /** A second, phone-sized browser: the guest, while `page` is the staff. */
  openPhone: async ({ browser, problems }, use) => {
    const contexts: Awaited<ReturnType<Browser['newContext']>>[] = [];
    await use(async () => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
        locale: 'az-AZ',
      });
      contexts.push(context);
      await seenCookieNotice(context);
      return watch(await context.newPage(), problems);
    });
    await Promise.all(contexts.map((c) => c.close()));
  },
});
export { expect };

export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/admin/login');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(PASSWORD);
  await page.getByRole('button', { name: 'Daxil ol' }).click();
}

/** First sign-in of an owner or platform admin: 2FA must be set up before anything else. */
export async function setUpTwoFactor(page: Page): Promise<void> {
  await page.waitForURL('**/admin/two-factor');
  await page.getByRole('button', { name: 'Başla' }).click();
  const secret = (await page.locator('p.break-all').textContent()) ?? '';
  const code = new TOTP({ secret: Secret.fromBase32(secret.replace(/\s/g, '')) }).generate();
  await page.getByLabel(/kod/i).fill(code);
  await page.getByRole('button', { name: 'Aktiv et' }).click();
}
