import { expect, signIn, tableToken, test } from './fixtures';

test('a guest orders from the table and the staff serve and settle it live', async ({
  page: staff,
  openPhone,
}) => {
  const phone = await openPhone();

  await test.step('staff panel is live', async () => {
    await signIn(staff, 'manager@demo.test');
    await expect(staff.getByText('Canlı', { exact: true })).toBeVisible();
  });

  await test.step('an unknown QR code is refused', async () => {
    await phone.goto(`/t/${'x'.repeat(32)}`);
    await expect(phone.getByText('Bu QR kod etibarsızdır')).toBeVisible();
  });

  await test.step('the QR code opens the menu, priced with options', async () => {
    await phone.goto(`/t/${tableToken('Masa 3')}`);
    await expect(phone.getByRole('heading', { name: 'Demo Coffee' })).toBeVisible();
    await phone.getByRole('button', { name: /^Kapuçino/ }).click();
    await phone.getByText('Böyük').click();
    await phone.locator('dialog input:not([type])').fill('şəkərsiz');
    await phone.getByRole('button', { name: 'Sayı artır' }).click();
    // 2 x (5,50 + 2,00 for the large size)
    await phone.getByRole('button', { name: /Səbətə at · 15,00/ }).click();
    await phone.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    await phone.getByRole('button', { name: /Səbətə at/ }).click();
  });

  await test.step('the cart survives a reload and adds the 10% service fee', async () => {
    await phone.reload();
    await phone.getByText('Səbət (3)').click();
    await expect(phone.getByText('21,45').first()).toBeVisible();
    await expect(phone.getByRole('button', { name: 'Ödəniş üsulunu seçin' })).toBeDisabled();
    // No online provider is connected yet.
    await expect(phone.getByText('Onlayn ödəniş')).toHaveCount(0);
    await phone.getByText('Kart (POS terminal)').click();
    await phone.getByRole('button', { name: 'Sifarişi göndər' }).click();
    await expect(phone.getByRole('heading', { name: 'Gözləyir' })).toBeVisible();
  });

  const card = staff.locator('li', { has: staff.getByRole('heading', { name: 'Masa 3' }) });
  await test.step('the order reaches the panel and each step reaches the phone', async () => {
    await expect(card.getByText('şəkərsiz')).toBeVisible();
    for (const [button, status] of [
      ['Təsdiqlə', 'Təsdiqləndi'],
      ['Hazırlamağa başla', 'Hazırlanır'],
      ['Hazırdır', 'Hazırdır'],
      ['Təqdim olundu', 'Təqdim olundu'],
    ] as const) {
      await card.getByRole('button', { name: button }).click();
      await expect(phone.getByRole('heading', { name: status, exact: true })).toBeVisible();
    }
  });

  await test.step('payment is taken after the meal, then the order closes', async () => {
    await expect(card.getByRole('button', { name: 'Tamamla' })).toHaveCount(0);
    await card.getByRole('button', { name: 'Ödəniş al' }).click();
    await staff.getByRole('button', { name: 'Kartla alındı' }).click();
    await expect(phone.getByText('Ödənilib')).toBeVisible();
    await card.getByRole('button', { name: 'Tamamla' }).click();
    await expect(card).toHaveCount(0);
  });
});

test('a rejected order shows the reason to the guest, in Russian', async ({
  page: staff,
  openPhone,
}) => {
  const phone = await openPhone();
  await signIn(staff, 'manager@demo.test');
  await phone.goto(`/t/${tableToken('Masa 5')}`);
  // The scan page opens the session in the browser, so wait for it before leaving.
  await phone.waitForURL('**/menu');
  await phone.goto('/ru/menu');
  await phone.getByRole('button', { name: /^Омлет/ }).click();
  await phone.getByRole('button', { name: /В корзину/ }).click();
  await phone.getByText('Корзина (1)').click();
  await phone.getByText('Наличные').click();
  await phone.getByRole('button', { name: 'Отправить заказ' }).click();

  const card = staff.locator('li', { hasText: 'Omlet' });
  await card.getByRole('button', { name: 'Rədd et' }).click();
  await staff.locator('dialog [name=reason]').fill('Yumurta bitib');
  await staff.locator('dialog').getByRole('button', { name: 'Rədd et' }).click();
  await expect(phone.getByRole('heading', { name: 'Отклонён' })).toBeVisible();
  await expect(phone.getByText('Yumurta bitib')).toBeVisible();
});
