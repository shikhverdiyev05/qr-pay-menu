import { expect, signIn, test } from './fixtures';

test('a regular guest earns bonus, spends it and is deleted on request', async ({ page }) => {
  await signIn(page, 'manager@demo.test');
  const sheet = page.locator('dialog');
  const ticket = page.getByRole('region', { name: 'Satış' });
  const guests = page.getByRole('region', { name: 'Daimi qonaqlar' });

  await test.step('the manager turns the programme on', async () => {
    await page.getByRole('link', { name: 'Bonuslar', exact: true }).click();
    const rules = page.getByRole('form', { name: 'Qaydalar' });
    await rules.getByLabel('Bonus proqramı aktivdir').check();
    await rules.getByLabel('Ödənişdən yığılan bonus, %').fill('10');
    await rules.getByRole('button', { name: 'Yadda saxla' }).click();
    await expect(rules.getByRole('button', { name: 'Yadda saxla' })).toBeDisabled();
  });

  await test.step('a new guest is signed up at the register and earns', async () => {
    await page.getByRole('link', { name: 'Kassa', exact: true }).click();
    await page.getByLabel('Kassadakı nağd pul (₼)').fill('0');
    await page.getByRole('button', { name: 'Növbəni aç' }).click();
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    await ticket.getByRole('button', { name: 'Qonaq və bonus' }).click();
    await sheet.getByLabel('Telefon nömrəsi').fill('050 123 45 67');
    await sheet.getByRole('button', { name: 'Tap', exact: true }).click();
    await sheet.getByLabel('Ad', { exact: true }).fill('Aysel');
    await sheet.getByRole('button', { name: 'Proqrama yaz' }).click();
    await expect(sheet.getByText('+994 50 123 45 67')).toBeVisible();
    await sheet.getByRole('button', { name: 'Seç', exact: true }).click();
    await expect(ticket.getByRole('button', { name: 'Aysel' })).toBeVisible();
    await ticket.getByRole('button', { name: 'Kart', exact: true }).click();
    await sheet.getByRole('button', { name: 'Kartdan çəkildi' }).click();
    // 10% of 4,50.
    await expect(sheet.getByText('Qazanılan bonus: 0,45 ₼')).toBeVisible();
    await sheet.getByRole('button', { name: 'Yeni satış' }).click();
  });

  await test.step('the next visit is partly paid with it', async () => {
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    await ticket.getByRole('button', { name: 'Qonaq və bonus' }).click();
    // The same number, typed another way.
    await sheet.getByLabel('Telefon nömrəsi').fill('+994501234567');
    await sheet.getByRole('button', { name: 'Tap', exact: true }).click();
    await sheet.getByRole('button', { name: 'Hamısı: 0,45 ₼' }).click();
    await sheet.getByRole('button', { name: 'Seç', exact: true }).click();
    await expect(ticket.getByText('−0,45 ₼')).toBeVisible();
    await expect(ticket.getByText('4,05 ₼')).toBeVisible();
    await ticket.getByRole('button', { name: 'Kart', exact: true }).click();
    await sheet.getByRole('button', { name: 'Kartdan çəkildi' }).click();
    await sheet.getByRole('button', { name: 'Çeki çap et' }).click();
    const receipt = page.getByRole('article');
    await expect(receipt).toContainText('Bonus−0,45 ₼');
    await expect(receipt).toContainText('Bonus qalığı0,40 ₼');
    await page.getByRole('button', { name: 'Geri' }).click();
  });

  await test.step('a guest is put on an order at a table', async () => {
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    const table = ticket.getByLabel('Harada').locator('option', { hasText: /^Masa 9/ });
    await ticket.getByLabel('Harada').selectOption(await table.getAttribute('value'));
    await ticket.getByRole('button', { name: /^Mətbəxə göndər/ }).click();
    await sheet.getByRole('button', { name: 'Yeni satış' }).click();
    await page.getByRole('link', { name: 'Sifarişlər', exact: true }).click();
    const card = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Masa 9' }) });
    await card.getByRole('button', { name: 'Qonaq və bonus' }).click();
    await sheet.getByLabel('Telefon nömrəsi').fill('0501234567');
    await sheet.getByRole('button', { name: 'Tap', exact: true }).click();
    await sheet.getByLabel('İstifadə olunacaq bonus (₼)').fill('0,41');
    await expect(sheet.getByRole('button', { name: 'Seç', exact: true })).toBeDisabled();
    await sheet.getByLabel('İstifadə olunacaq bonus (₼)').fill('0,40');
    await sheet.getByRole('button', { name: 'Seç', exact: true }).click();
    // 4,50 less 0,40, with the 10% service fee.
    await expect(card.getByText('4,51 ₼')).toBeVisible();
    await expect(card.getByText('Bonus: −0,40 ₼')).toBeVisible();
    // The chosen guest is remembered, and comes off again.
    await card.getByRole('button', { name: 'Qonağı dəyiş' }).click();
    await expect(sheet.getByText('Aysel')).toBeVisible();
    await sheet.getByRole('button', { name: 'Qonağı sifarişdən çıxar' }).click();
    await expect(card.getByText('4,95 ₼')).toBeVisible();
    await card.getByRole('button', { name: 'Ödəniş al' }).click();
    await sheet.getByRole('button', { name: 'Kartla alındı' }).click();
    await expect(card.getByRole('link', { name: 'Çek' })).toBeVisible();
  });

  await test.step('the manager gives a gift, then deletes the guest', async () => {
    await page.getByRole('link', { name: 'Bonuslar', exact: true }).click();
    await page.getByRole('searchbox').fill('050123');
    await guests.getByRole('button', { name: /^Aysel/ }).click();
    await sheet.getByRole('button', { name: 'Bonusu dəyiş' }).click();
    await sheet.getByLabel('Məbləğ (₼)').fill('5');
    await sheet.getByLabel('Səbəb').fill('Ad günü');
    await sheet.getByRole('button', { name: 'Yadda saxla' }).click();
    const history = sheet.getByRole('region', { name: 'Bonus tarixçəsi' });
    await expect(history.getByRole('listitem').first()).toContainText('+5,00 ₼');
    await expect(history.getByRole('listitem')).toHaveCount(4);
    await sheet.getByRole('button', { name: 'Qonağı sil' }).click();
    await sheet.getByRole('button', { name: 'Qonağı sil' }).click();
    await expect(guests.getByText('Heç nə tapılmadı')).toBeVisible();
  });

  await test.step('the shift is closed for the next cashier', async () => {
    await page.getByRole('link', { name: 'Kassa', exact: true }).click();
    await page.getByRole('button', { name: 'Növbə', exact: true }).click();
    await page.getByRole('button', { name: 'Növbəni bağla' }).click();
    await sheet.getByLabel('Kassadakı nağd pul (₼)').fill('0');
    await sheet.getByRole('button', { name: 'Növbəni bağla' }).click();
    await expect(page.getByRole('heading', { name: 'Növbə bağlandı' })).toBeVisible();
  });
});
