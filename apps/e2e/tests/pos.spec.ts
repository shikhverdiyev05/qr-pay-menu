import type { Page } from '@playwright/test';
import { expect, signIn, test } from './fixtures';

/** The register shows a table with its zone, which the test need not know. */
const tableLabel = async (page: Page, name: string): Promise<string> =>
  (await page.locator('option').allTextContents()).find((o) => o.split(' · ')[0] === name) ?? name;

test('the cashier opens a shift, sells, prints a receipt and counts the drawer', async ({
  page,
}) => {
  await signIn(page, 'owner@demo.test');
  await page.getByRole('link', { name: 'Kassa', exact: true }).click();
  await page.getByLabel('Kassadakı nağd pul (₼)').fill('50');
  await page.getByRole('button', { name: 'Növbəni aç' }).click();
  const ticket = page.getByRole('region', { name: 'Satış' });

  await test.step('takeaway in cash, with change and a receipt', async () => {
    await page.getByRole('searchbox').fill('darçınlı');
    await page.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    // Looking at the shift keeps the half-entered sale.
    await page.getByRole('button', { name: 'Növbə', exact: true }).click();
    await page.getByRole('button', { name: 'Satış', exact: true }).click();
    // Takeaway carries no service fee.
    await expect(ticket.getByText('Xidmət haqqı')).toHaveCount(0);
    await ticket.getByRole('button', { name: 'Nağd', exact: true }).click();
    const sheet = page.locator('dialog');
    await sheet.getByLabel('Müştəridən alındı (₼)').fill('4');
    await expect(sheet.getByRole('button', { name: 'Satışı tamamla' })).toBeDisabled();
    await sheet.getByRole('button', { name: '20,00 ₼' }).click();
    await expect(sheet.getByText('15,50 ₼')).toBeVisible();
    await sheet.getByRole('button', { name: 'Satışı tamamla' }).click();
    await expect(sheet.getByRole('heading', { name: 'Satış tamamlandı' })).toBeVisible();
    await expect(sheet.getByText('15,50 ₼')).toBeVisible();
    await sheet.getByRole('button', { name: 'Çeki çap et' }).click();
    const receipt = page.getByRole('article');
    await expect(receipt).toContainText('Demo Coffee');
    await expect(receipt).toContainText('Özünlə');
    await expect(receipt).toContainText('fiskal sənəd deyil');
    await page.getByRole('button', { name: 'Geri' }).click();
  });

  await test.step('an order for a table goes to the kitchen unpaid', async () => {
    await page.getByRole('button', { name: /^Kapuçino/ }).click();
    await page
      .locator('dialog')
      .getByRole('button', { name: /Səbətə at/ })
      .click();
    await ticket.getByLabel('Harada').selectOption({ label: await tableLabel(page, 'Masa 4') });
    await expect(ticket.getByText('Xidmət haqqı')).toBeVisible();
    await ticket.getByRole('button', { name: /^Mətbəxə göndər/ }).click();
    await page.getByRole('button', { name: 'Yeni satış' }).click();
  });

  await test.step('the drawer is counted and the difference stays in the history', async () => {
    await page.getByRole('button', { name: 'Növbə', exact: true }).click();
    await expect(page.getByText('54,50 ₼')).toBeVisible();
    await page.getByRole('button', { name: 'Növbəni bağla' }).click();
    const sheet = page.locator('dialog');
    await sheet.getByLabel('Kassadakı nağd pul (₼)').fill('54');
    await sheet.getByRole('button', { name: 'Növbəni bağla' }).click();
    await expect(page.getByRole('heading', { name: 'Növbə bağlandı' })).toBeVisible();
    await page.getByRole('button', { name: 'Növbə tarixçəsi' }).click();
    await expect(page.getByRole('listitem').filter({ hasText: 'Bağlı' })).toContainText('−0,50 ₼');
  });

  await test.step('the unpaid order gets a discount and is paid in two ways', async () => {
    await page.getByRole('link', { name: 'Sifarişlər', exact: true }).click();
    const card = page
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Masa 4' }) });
    // 5,50 less 10% is 4,95; with the 10% service fee 5,45.
    await card.getByRole('button', { name: 'Endirim et' }).click();
    const sheet = page.locator('dialog');
    await sheet.getByRole('button', { name: '10%' }).click();
    await sheet.getByLabel('Səbəb').fill('Daimi müştəri');
    await sheet.getByRole('button', { name: 'Təsdiqlə' }).click();
    await expect(card.getByText('5,45 ₼')).toBeVisible();
    await card.getByRole('button', { name: 'Ödəniş al' }).click();
    await sheet.getByRole('button', { name: 'Nağd + kart' }).click();
    await sheet.getByLabel('Nağd hissə (₼)').fill('2');
    await expect(sheet.getByText('3,45 ₼')).toBeVisible();
    await sheet.getByRole('button', { name: 'Ödəniş alındı' }).click();
    await expect(card).toContainText('Nağd + kart · Ödənilib');
    await expect(
      page
        .getByRole('listitem')
        .filter({ has: page.getByRole('heading', { name: 'Özünlə' }) })
        .getByRole('link', { name: 'Çek' }),
    ).toBeVisible();
  });
});
