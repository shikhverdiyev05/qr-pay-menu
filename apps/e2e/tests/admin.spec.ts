import { expect, signIn, tableToken, test } from './fixtures';

test('the owner manages the menu and tables, and the guest sees it', async ({
  page: owner,
  openPhone,
}) => {
  const phone = await openPhone();
  const nav = owner.getByRole('navigation', { name: 'Bölmələr' });
  const dialog = owner.locator('dialog');

  await test.step('every account sets up 2FA first', async () => {
    await signIn(owner, 'owner@demo.test');
    await expect(owner.getByText('Canlı', { exact: true })).toBeVisible();
  });

  await test.step('a new item with an option appears on the phone', async () => {
    await nav.getByText('Menyu', { exact: true }).click();
    await owner.getByRole('button', { name: 'Kateqoriya əlavə et' }).click();
    await dialog.getByLabel('Ad (AZ)').fill('E2E şirniyyat');
    await dialog.getByRole('button', { name: 'Yadda saxla' }).click();
    const section = owner.getByRole('region', { name: 'E2E şirniyyat' });
    await section.getByRole('button', { name: 'Məhsul əlavə et' }).click();
    await dialog.getByLabel('Ad (AZ)').fill('Tort');
    await dialog.getByLabel('Qiymət, ₼').fill('6,50');
    await dialog.getByRole('button', { name: 'Qrup əlavə et' }).click();
    await dialog.getByLabel('Qrup (AZ)').fill('Sous');
    await dialog.getByLabel('Seçim (AZ)').fill('Şokolad');
    await dialog.getByLabel('Əlavə qiymət, ₼').fill('0,70');
    await dialog.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(section.getByText('6,50')).toBeVisible();

    await phone.goto(`/t/${tableToken('Masa 1')}`);
    await phone.getByRole('button', { name: /^Tort/ }).click();
    await expect(phone.getByText('Şokolad', { exact: true })).toBeVisible();
  });

  await test.step('a new QR code makes the printed one stop working', async () => {
    await nav.getByText('Masalar və QR', { exact: true }).click();
    await owner
      .locator('main ul > li')
      // Exact, because "Masa 1" is also the start of "Masa 10".
      .filter({ has: owner.getByRole('heading', { name: 'Masa 1', exact: true }) })
      .getByRole('button', { name: 'QR-ı yenilə' })
      .click();
    await dialog.getByRole('button', { name: 'QR-ı yenilə' }).click();
    await expect(dialog).toHaveCount(0);
    await phone.goto(`/t/${tableToken('Masa 1')}`);
    await expect(phone.getByText('Bu QR kod etibarsızdır')).toBeVisible();
  });
});

test('staff see only the order panel, the kitchen, the register and the bookings', async ({
  page,
}) => {
  await signIn(page, 'staff@demo.test');
  await expect(page.getByText('Canlı', { exact: true })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Bölmələr' }).getByRole('link')).toHaveText([
    'Sifarişlər',
    'Mətbəx',
    'Kassa',
    /^Rezervasiyalar/,
  ]);
  await page.goto('/admin/reports');
  await expect(page.getByText('Bu bölməyə icazəniz yoxdur')).toBeVisible();
});

test('system pages answer in every language', async ({ page }) => {
  const missing = await page.goto('/en/no-such-page');
  expect(missing?.status()).toBe(404);
  await expect(page.getByText('Page not found')).toBeVisible();
  await page.goto('/ru/legal/privacy');
  await expect(page.getByRole('heading', { name: 'Политика конфиденциальности' })).toBeVisible();
  const headers = (await page.request.get('/menu')).headers();
  expect(headers['content-security-policy']).toMatch(
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
  );
  expect(headers['content-security-policy']).not.toContain('unsafe-eval');
});

test('the cookie notice floats until it is closed, once', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'az-AZ' });
  const page = await context.newPage();
  await page.goto('/legal/about');
  const notice = page.getByRole('complementary', { name: 'Cookie bildirişi' });
  await expect(notice).toBeVisible();
  await notice.getByRole('button', { name: 'Anladım' }).click();
  await expect(notice).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(notice).toBeHidden();
  await context.close();
});
