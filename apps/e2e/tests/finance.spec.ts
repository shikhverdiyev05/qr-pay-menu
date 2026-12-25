import { expect, signIn, test } from './fixtures';

test('the owner enters expenses and sees what is left of the sales', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page.getByRole('link', { name: 'Mənfəət', exact: true }).click();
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

test('a manager does not see salaries and the profit', async ({ page }) => {
  await signIn(page, 'manager@demo.test');
  await expect(page.getByRole('link', { name: 'Statistika' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mənfəət' })).toHaveCount(0);
  await page.goto('/admin/finance');
  await expect(page.getByText('Bu bölməyə icazəniz yoxdur')).toBeVisible();
});
