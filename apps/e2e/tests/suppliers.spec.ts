import { expect, signIn, test } from './fixtures';

test('goods are ordered, received and paid for', async ({ page }) => {
  await signIn(page, 'owner@demo.test');
  await page
    .getByRole('navigation', { name: 'Bölmələr' })
    .getByRole('link', { name: /^Anbar/ })
    .click();
  const sheet = page.locator('dialog');
  const tab = (name: string) => page.getByRole('button', { name, exact: true }).click();
  const row = (name: string) =>
    page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });

  await test.step('honey has run out', async () => {
    await page.getByRole('button', { name: 'İnqrediyent əlavə et' }).click();
    await sheet.getByLabel('Ad').fill('Bal');
    await sheet.getByLabel('Xəbərdarlıq həddi (kq)').fill('2');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row('Bal')).toContainText('Bitib');
  });

  await test.step('an order is written from what runs low', async () => {
    await tab('Alış sifarişləri');
    await page.getByRole('button', { name: 'Təchizatçı əlavə et' }).click();
    await page.getByRole('button', { name: 'Təchizatçı əlavə et' }).click();
    await sheet.getByLabel('Ad').fill('Arıçı');
    await sheet.getByLabel('Telefon').fill('050 123 45 67');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row('Arıçı')).toContainText('0,00 ₼');

    await tab('Alış sifarişləri');
    await page.getByRole('button', { name: 'Yeni sifariş' }).click();
    await sheet.getByRole('button', { name: /^Azalanları əlavə et/ }).click();
    // An earlier test may have left flour low as well.
    const flour = sheet.getByRole('button', { name: /: Un$/ });
    if (await flour.count()) await flour.click();
    // Twice the warning amount.
    await expect(sheet.getByLabel('Miqdar')).toHaveValue('4');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row('Arıçı')).toContainText('4 kq');
    await expect(row('Arıçı').getByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
      'href',
      /^https:\/\/wa\.me\/994501234567\?text=/,
    );
  });

  await test.step('less arrives, and a part of the bill is paid', async () => {
    await row('Arıçı').getByRole('button', { name: 'Malı qəbul et' }).click();
    await sheet.getByLabel('Gəldi (kq)').fill('3,5');
    await sheet.getByLabel('Məbləğ (₼)').fill('70');
    await sheet.getByLabel('İndi ödənilir (₼)').fill('20');
    await expect(sheet.getByText('Borc qalacaq: 50,00 ₼')).toBeVisible();
    await sheet.getByRole('button', { name: 'Anbara əlavə et' }).click();
    await expect(page.getByText('Gözlənilən sifariş yoxdur')).toBeVisible();
    await tab('Bağlanmış');
    await expect(row('Arıçı')).toContainText('sifariş: 4 kq');
    await tab('Ehtiyat');
    await expect(row('Bal')).toContainText('3,5 kq');
    await expect(row('Bal')).toContainText('20,00 ₼ / kq');
  });

  await test.step('the rest is paid later', async () => {
    await tab('Təchizatçılar');
    await expect(row('Arıçı')).toContainText('50,00 ₼');
    await row('Arıçı').getByRole('button', { name: 'Ödəniş yaz' }).click();
    await expect(sheet.getByLabel('Məbləğ (₼)')).toHaveValue('50,00');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(row('Arıçı')).toContainText('0,00 ₼');
    await row('Arıçı').getByRole('button', { name: 'Hesab tarixçəsi' }).click();
    await expect(sheet.getByRole('listitem')).toHaveCount(3);
    await expect(sheet.getByRole('listitem').first()).toContainText('−50,00 ₼');
  });
});
