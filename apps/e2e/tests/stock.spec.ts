import { expect, signIn, test } from './fixtures';

test('a sale takes the ingredients of its recipe out of stock', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  const nav = page.getByRole('navigation', { name: 'Bölmələr' });
  const sheet = page.locator('dialog');
  const row = (name: string) =>
    page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

  await test.step('ingredients arrive with their price', async () => {
    await nav.getByRole('link', { name: /^Anbar/ }).click();
    for (const [name, unit, low, amount, paid] of [
      ['Un', 'g', '1', '10', '20'],
      ['Darçın', 'g', '', '0,5', '15'],
    ] as const) {
      await page.getByRole('button', { name: 'İnqrediyent əlavə et' }).click();
      await sheet.getByLabel('Ad').fill(name);
      await sheet.getByLabel('Ölçü vahidi').selectOption(unit);
      await sheet.getByLabel('Xəbərdarlıq həddi (kq)').fill(low);
      await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
      await expect(row(name)).toContainText('Bitib');
      await row(name).getByRole('button', { name: 'Alış' }).click();
      await sheet.getByLabel('Alınan miqdar (kq)').fill(amount);
      await sheet.getByLabel('Cəmi ödənildi (₼)').fill(paid);
      await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
      await expect(sheet).toHaveCount(0);
    }
    await expect(row('Un')).toContainText('10 kq');
    await expect(row('Un')).toContainText('2,00 ₼ / kq');
    await expect(page.getByText('35,00 ₼')).toBeVisible();
  });

  await test.step('the recipe shows the cost and the margin', async () => {
    await page.getByRole('button', { name: 'Reseptlər' }).click();
    await page.getByRole('searchbox').fill('darçınlı');
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    const base = sheet.getByRole('group', { name: 'Tərkib' });
    for (const [i, [name, amount]] of [
      ['Un', '100'],
      ['Darçın', '10'],
    ].entries()) {
      await base.getByRole('button', { name: 'Sətir əlavə et' }).click();
      await base.getByLabel('İnqrediyent').nth(i).selectOption({ label: name });
      await base.getByLabel('Miqdar').nth(i).fill(amount!);
    }
    // 100 g at 2,00 a kilo and 10 g at 30,00: 0,50 of a price of 4,50.
    await expect(sheet.getByText('0,50 ₼')).toBeVisible();
    await expect(sheet.getByText('89%')).toBeVisible();
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(page.getByRole('button', { name: /^Darçınlı bulka/ })).toContainText('Marja 89%');
  });

  await test.step('the kitchen starts a sale and the stock goes down', async () => {
    await nav.getByRole('link', { name: 'Kassa', exact: true }).click();
    await page.getByLabel('Kassadakı nağd pul (₼)').fill('0');
    await page.getByRole('button', { name: 'Növbəni aç' }).click();
    await page.getByRole('searchbox').fill('darçınlı');
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    const ticket = page.getByRole('region', { name: 'Satış' });
    await ticket.getByRole('button', { name: 'Kart', exact: true }).click();
    await sheet.getByRole('button', { name: 'Kartdan çəkildi' }).click();
    await expect(sheet.getByRole('heading', { name: 'Satış tamamlandı' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Yeni satış' }).click();

    await nav.getByRole('link', { name: 'Mətbəx', exact: true }).click();
    await page
      .getByRole('main')
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Özünlə' }) })
      // Oldest first: an earlier test may have left one.
      .last()
      .getByRole('button', { name: 'Hazırlamağa başla' })
      .click();
    await expect(page.getByRole('button', { name: 'Hazırdır' }).first()).toBeVisible();

    await nav.getByRole('link', { name: /^Anbar/ }).click();
    await expect(row('Un')).toContainText('9,9 kq');
    await page.getByRole('button', { name: 'Hərəkətlər' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Satış' }).first()).toContainText(
      '−10 q',
    );
  });

  await test.step('a count below the limit raises the warning', async () => {
    await page.getByRole('button', { name: 'Ehtiyat' }).click();
    await row('Un').getByRole('button', { name: 'Sayım' }).click();
    await sheet.getByLabel('Faktiki qalıq (kq)').fill('0,8');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row('Un')).toContainText('Azalıb');
    await expect(nav.getByLabel('1 inqrediyent azalıb')).toBeVisible();
  });

  await test.step('the shift is closed for the next test', async () => {
    await nav.getByRole('link', { name: 'Kassa', exact: true }).click();
    await page.getByRole('button', { name: 'Növbə', exact: true }).click();
    await page.getByRole('button', { name: 'Növbəni bağla' }).click();
    await sheet.getByLabel('Kassadakı nağd pul (₼)').fill('0');
    await sheet.getByRole('button', { name: 'Növbəni bağla' }).click();
    await expect(page.getByRole('heading', { name: 'Növbə bağlandı' })).toBeVisible();
  });
});
