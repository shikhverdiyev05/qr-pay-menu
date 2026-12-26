import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { Secret, TOTP } from 'otpauth';
import { PASSWORD } from '../settings';
import { clearLimits } from './clear-limits';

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

export const test = base.extend<{
  freshLimits: void;
  problems: string[];
  openPhone: () => Promise<Page>;
}>({
  /** A fixture, not a beforeEach: a hook in a shared file runs only for the first test file. */
  freshLimits: [
    // eslint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await clearLimits();
      await use();
    },
    { auto: true },
  ],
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

const PERIOD_MS = 30_000;
/** Each account's authenticator, kept between tests: scripts/start-api.mjs clears it per run. */
const TOTP_FILE = '.e2e/totp.json';
type TotpStore = Record<string, { secret: string; step: number }>;
const readTotp = (): TotpStore =>
  existsSync(TOTP_FILE) ? (JSON.parse(readFileSync(TOTP_FILE, 'utf8')) as TotpStore) : {};
const saveTotp = (email: string, secret: string, step: number) =>
  writeFileSync(TOTP_FILE, JSON.stringify({ ...readTotp(), [email]: { secret, step } }));
const codeAt = (secret: string, step: number) =>
  new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: step * PERIOD_MS });

/**
 * Signs in to the panel. Every role needs 2FA: the first sign-in sets it up and remembers the
 * secret, later ones type the code. A code works once per 30-second step, so a quick second
 * sign-in uses the next step, or waits for it.
 */
export async function signIn(page: Page, email: string): Promise<void> {
  await page.goto('/admin/login');
  await page.getByLabel('E-poçt').fill(email);
  await page.getByLabel('Parol').fill(PASSWORD);
  await page.getByRole('button', { name: 'Daxil ol' }).click();
  const codeField = page.getByLabel('6 rəqəmli kod');
  const next = await Promise.race([
    page.waitForURL('**/admin/two-factor').then(() => 'setup' as const),
    codeField.waitFor().then(() => 'code' as const),
  ]);
  if (next === 'setup') return setUpTwoFactor(page, email);

  const saved = readTotp()[email];
  if (!saved) throw new Error(`No authenticator saved for ${email}`);
  const now = Math.floor(Date.now() / PERIOD_MS);
  const step = Math.max(now, saved.step + 1);
  // The server accepts one step either side of its clock.
  if (step > now + 1) await page.waitForTimeout((step - 1) * PERIOD_MS - Date.now() + 500);
  await codeField.fill(codeAt(saved.secret, step));
  saveTotp(email, saved.secret, step);
  await page.getByRole('button', { name: 'Daxil ol' }).click();
}

/** The first sign-in: the panel asks for an authenticator before anything else. */
async function setUpTwoFactor(page: Page, email: string): Promise<void> {
  await page.getByRole('button', { name: 'Başla' }).click();
  const secret = ((await page.locator('p.break-all').textContent()) ?? '').replace(/\s/g, '');
  const step = Math.floor(Date.now() / PERIOD_MS);
  await page.getByLabel(/kod/i).fill(codeAt(secret, step));
  saveTotp(email, secret, step);
  await page.getByRole('button', { name: 'Aktiv et' }).click();
}

/** Opens a page from the menu, looking into the other half of the panel when it is not there. */
export async function openPage(page: Page, name: string | RegExp): Promise<void> {
  const nav = page.getByRole('navigation', { name: 'Bölmələr' });
  await nav.getByRole('link').first().waitFor();
  const link = nav.getByRole('link', {
    name,
    ...(typeof name === 'string' ? { exact: true } : {}),
  });
  if ((await link.count()) === 0) {
    await nav.getByRole('button', { pressed: false }).click();
  }
  await link.click();
}
