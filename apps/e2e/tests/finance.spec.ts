import { expect, openPage, signIn, test } from './fixtures';

test('the owner enters expenses and sees what is left of the sales', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await openPage(page, 'Mənfəət');
  const sheet = page.locator('dialog');
  const expenses = page.getByRole('region', { name: 'Xərclər', exact: true });
  const total = page
    .getByRole('row', { name: /^Xərclər/ })
    .getByRole('cell')
    .first();

  await test.step('an expense lowers the profit', async () => {
    await expenses.getByRole('button', { name: 'Xərc əlavə et' }).click();
    await sheet.getByLabel('Növ').selectOption({ label: 'İcarə' });
    await sheet.getByLabel('Məbləğ (₼)').fill('1500');
    await sheet.getByLabel('Qeyd').fill('Bu ayın icarəsi');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(expenses.getByRole('listitem')).toContainText('Bu ayın icarəsi');
    await expect(total).toHaveText('−1 500,00 ₼');
    await expect(page.getByRole('row', { name: /^Zərər/ })).toBeVisible();
  });

  await test.step('it is repeated, corrected and deleted', async () => {
    await expenses.getByRole('button', { name: /^Təkrarla/ }).click();
    await sheet.getByLabel('Növ').selectOption({ label: 'Reklam' });
    await sheet.getByLabel('Məbləğ (₼)').fill('100,50');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(total).toHaveText('−1 600,50 ₼');
    await expenses.getByRole('button', { name: /^Xərci dəyiş: Reklam/ }).click();
    await sheet.getByLabel('Məbləğ (₼)').fill('200');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(total).toHaveText('−1 700,00 ₼');
    await expenses.getByRole('button', { name: /^Xərci sil: Reklam/ }).click();
    await sheet.getByRole('button', { name: 'Xərci sil' }).click();
    await expect(total).toHaveText('−1 500,00 ₼');
  });

  await test.step('another month does not hold it', async () => {
    await page.getByRole('button', { name: 'Keçən ay' }).click();
    await expect(expenses.getByText('Bu müddətdə xərc yazılmayıb')).toBeVisible();
  });
});

test('the owner sets up the daily report and sees what it says', async ({ page, request }) => {
  await signIn(page, 'owner@demo.test');
  await openPage(page, 'Mənfəət');
  const report = page.getByRole('region', { name: 'Gündəlik hesabat' });
  // The test server has no e-mail service.
  await expect(report.getByText('E-poçt xidməti hələ qoşulmayıb')).toBeVisible();
  await expect(report.getByLabel('E-poçt ünvanı')).toHaveValue('owner@demo.test');
  await report.getByLabel('Hər gün göndər').check();
  await report.getByLabel('E-poçt ünvanı').fill('owner@demo.test, partner@demo.test');
  // The button is also off while saving, so wait for the answer before leaving the page.
  const saved = page.waitForResponse(
    (r) => r.url().endsWith('/daily-report') && r.request().method() !== 'GET' && r.ok(),
  );
  await report.getByRole('button', { name: 'Yadda saxla' }).click();
  await saved;
  await expect(report.getByRole('button', { name: 'Yadda saxla' })).toBeDisabled();
  await page.reload();
  await expect(report.getByLabel('Hər gün göndər')).toBeChecked();
  await expect(report.getByLabel('E-poçt ünvanı')).toHaveValue(
    'owner@demo.test, partner@demo.test',
  );

  await report.getByRole('button', { name: 'Bugünkü hesabata bax' }).click();
  const sheet = page.locator('dialog');
  await expect(
    sheet.getByRole('heading', { name: /^Gündəlik hesabat: Demo Coffee/ }),
  ).toBeVisible();
  await expect(sheet.getByText('Ödənilmiş sifariş')).toBeVisible();

  // What the nightly job calls to wake the API.
  const wake = await request.get('/api/wake');
  expect(await wake.json()).toEqual({ awake: true });
});

test('a manager does not see salaries and the profit', async ({ page }) => {
  await signIn(page, 'manager@demo.test');
  await openPage(page, 'Statistika');
  // Neither the profit nor the stock.
  for (const name of ['Mənfəət', 'Anbar', 'Alış']) {
    await expect(page.getByRole('link', { name })).toHaveCount(0);
  }
  await page.goto('/admin/finance');
  await expect(page.getByText('Bu bölməyə icazəniz yoxdur')).toBeVisible();
});
