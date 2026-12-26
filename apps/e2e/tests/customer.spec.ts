import { expect, openPage, signIn, tableToken, tableUrl, test } from './fixtures';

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
    await phone.goto('/masa/3/aaaaaa');
    await expect(phone.getByText('Bu QR kod etibarsızdır')).toBeVisible();
  });

  await test.step('the QR code opens the menu, priced with options', async () => {
    await phone.goto(tableUrl('Masa 3'));
    expect(tableUrl('Masa 3')).toMatch(/^\/masa\/3\/[a-z2-9]{6}$/);
    await expect(phone.getByRole('heading', { name: 'Demo Coffee' })).toBeVisible();
    await phone.getByRole('button', { name: /^Kapuçino/ }).click();
    await phone.getByText('Böyük', { exact: true }).click();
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
      // Nothing sticks out of the card at the width of a small laptop.
      expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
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

  await test.step('the payment shows its order and what happened to it', async () => {
    await staff.goto('/admin/payments');
    const row = staff.getByRole('listitem').filter({ hasText: 'Masa 3' });
    await row.getByRole('button', { name: 'Sifarişə bax' }).click();
    const sheet = staff.locator('dialog');
    await expect(sheet.getByText('şəkərsiz')).toBeVisible();
    await expect(sheet.locator('ol > li > p:first-of-type')).toHaveText([
      'Gözləyir',
      'Təsdiqləndi',
      'Hazırlanır',
      'Hazırdır',
      'Təqdim olundu',
      /21,45.*ödənildi · Kart \(POS\)/,
      'Tamamlandı',
    ]);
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

test('the home page is the café site, with its menu, prices and contact details', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('təzə qovrulmuş qəhvə');
  const menu = page.locator('#menu');
  await expect(menu.getByRole('tab', { name: 'Qəhvə' })).toHaveAttribute('aria-selected', 'true');
  await expect(menu.getByText('Kapuçino', { exact: true })).toBeVisible();
  await expect(menu.getByText('5,50 ₼').first()).toBeVisible();
  await menu.getByRole('tab', { name: 'Desertlər' }).click();
  await expect(menu.getByText('Tiramisu', { exact: true })).toBeVisible();
  await expect(
    page.locator('#visit').getByRole('link', { name: '+994 50 000 00 00' }),
  ).toBeVisible();
  // Guests cannot order here: ordering starts from a table's QR code.
  await expect(menu.getByRole('button', { name: /Səbətə at/ })).toHaveCount(0);
});

test('a guest books a table on the site and the staff confirm it', async ({
  page: staff,
  openPhone,
}) => {
  const page = await openPhone();
  await page.goto('/#reserve');
  const form = page.getByRole('form', { name: 'Masa rezervasiyası' });
  await form.getByLabel('Ad, soyad').fill('Nigar Əliyeva');
  await form.getByLabel('Telefon').fill('+994 55 222 33 44');
  await form.getByLabel('Qonaq sayı').selectOption('4');
  await form.getByLabel('Qeyd (istəyə görə)').fill('Pəncərə kənarı');
  await form.getByRole('button', { name: 'Rezervasiya et' }).click();
  await expect(page.getByRole('heading', { name: 'Təşəkkürlər, Nigar Əliyeva!' })).toBeVisible();
  const code = (await page.locator('dd.font-mono').textContent()) ?? '';
  expect(code).toMatch(/^[A-Z2-9]{6}$/);

  await signIn(staff, 'staff@demo.test');
  await expect(staff.getByText('Canlı', { exact: true })).toBeVisible();
  await openPage(staff, /^Rezervasiyalar/);
  const card = staff.getByRole('listitem').filter({ hasText: code });
  await expect(card).toContainText('Nigar Əliyeva');
  await expect(card).toContainText('4 nəfər');
  await expect(card).toContainText('Gözləyir');
  await card.getByRole('button', { name: 'Təsdiqlə' }).click();
  await expect(card).toContainText('Təsdiqlənib');
  await expect(card.getByRole('button', { name: 'Gəldi' })).toBeVisible();
});

test('a category tapped on the phone menu is chosen at once and read from its beginning', async ({
  openPhone,
}) => {
  const phone = await openPhone();
  await phone.goto(tableUrl('Masa 2'));
  const strip = phone.getByRole('navigation', { name: 'Kateqoriyalar' });
  await strip.getByRole('link', { name: 'Desertlər' }).click();
  const chosen = strip.locator('[aria-current]');
  await expect(chosen).toHaveText('Desertlər');
  // The row brings the choice to the middle without stopping the page on its way.
  await expect(chosen).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const bar = await strip.boundingBox();
      const heading = await phone.getByRole('heading', { name: 'Desertlər' }).boundingBox();
      return bar && heading ? Math.round(heading.y - bar.y - bar.height) : null;
    })
    .toBeLessThan(40);
  await expect(chosen).toHaveText('Desertlər');
});
