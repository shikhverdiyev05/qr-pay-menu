import { expect, signIn, test } from './fixtures';

/** A day of this month that is over, or yesterday's month on the first. */
const yesterday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(
  Date.now() - 86_400_000,
);
const monthStart = `${yesterday.slice(0, 7)}-01`;

test('hours are recorded, corrected and turned into wages', async ({ page, browser }) => {
  await test.step('a worker comes to work', async () => {
    const context = await browser.newContext({ locale: 'az-AZ', timezoneId: 'Asia/Baku' });
    const worker = await context.newPage();
    await signIn(worker, 'staff@demo.test');
    await worker.getByRole('link', { name: 'İş saatları' }).click();
    await worker.getByRole('button', { name: 'İşə başla' }).click();
    await expect(worker.getByRole('button', { name: 'İşi bitir' })).toBeVisible();
    // The worker sees neither the team nor the wages.
    await expect(worker.getByRole('button', { name: 'Komanda' })).toHaveCount(0);
    await context.close();
  });

  await signIn(page, 'owner@demo.test');
  await page.getByRole('link', { name: 'İş saatları' }).click();
  const sheet = page.locator('dialog');

  await test.step('the owner sees who is there and writes a forgotten day', async () => {
    await expect(page.getByRole('list', { name: 'Komanda' })).toContainText('İşdədir:');
    await page.getByLabel('Başlanğıc').fill(monthStart);
    await page.getByRole('button', { name: 'Vaxt əlavə et' }).click();
    await sheet.getByLabel('İşçi').selectOption({ label: 'Demo Staff' });
    await sheet.getByLabel('Tarix').fill(yesterday);
    await sheet.getByLabel('Gəldi').fill('09:00');
    await sheet.getByLabel('Getdi').fill('17:30');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    const entries = page.getByRole('region', { name: 'İş qeydləri' });
    await expect(entries.getByText('8 saat 30 dəq')).toBeVisible();
  });

  await test.step('hours become wages, and a payment lowers the debt', async () => {
    await page.getByRole('button', { name: 'Əməkhaqqı' }).click();
    const row = page
      .getByRole('list', { name: 'Əməkhaqqı' })
      .getByRole('listitem')
      .filter({ hasText: 'Demo Staff' });
    await row.getByRole('button', { name: 'Maaşı təyin et' }).click();
    await sheet.getByLabel('Bir saat üçün (₼)').fill('6');
    await sheet.getByLabel('Hansı tarixdən').fill(monthStart);
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    // 8,5 hours at 6,00.
    await expect(row.getByText('51,00 ₼')).toHaveCount(2);
    await row.getByRole('button', { name: 'Ödəniş yaz' }).click();
    await expect(sheet.getByLabel('Məbləğ (₼)')).toHaveValue(/^51/);
    await sheet.getByLabel('Məbləğ (₼)').fill('20');
    await sheet.getByLabel('Qeyd').fill('Avans');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row.getByText('31,00 ₼')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Maaş və avans ödənişləri' })).toContainText(
      'Avans',
    );
  });

  await test.step('the profit takes the wages off', async () => {
    await page.getByRole('link', { name: 'Mənfəət', exact: true }).click();
    await page.getByLabel('Başlanğıc').fill(monthStart);
    await expect(
      page
        .getByRole('row', { name: /^Əməkhaqqı/ })
        .getByRole('cell')
        .first(),
    ).toHaveText('−51,00 ₼');
  });
});
