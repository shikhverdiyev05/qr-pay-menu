import { expect, signIn, tableUrl, test } from './fixtures';

test('the kitchen makes an order, takes back a wrong tap and sends it out', async ({
  page: kitchen,
  openPhone,
}) => {
  const phone = await openPhone();
  const queue = kitchen.getByRole('main').getByRole('listitem');
  const ticket = queue.filter({ has: kitchen.getByRole('heading', { name: 'Masa 6' }) });
  const totals = kitchen.getByRole('region', { name: 'Cəmi hazırlanacaq' });
  const ready = kitchen.getByRole('region', { name: 'Hazır, aparılmalıdır' });

  await test.step('an order is not in the queue until the staff accept it', async () => {
    await signIn(kitchen, 'staff@demo.test');
    await kitchen.getByRole('link', { name: 'Mətbəx', exact: true }).click();
    await expect(kitchen.getByText('Canlı', { exact: true })).toBeVisible();

    await phone.goto(tableUrl('Masa 6'));
    await phone.getByRole('button', { name: /^Kapuçino/ }).click();
    await phone.getByText('Böyük', { exact: true }).click();
    await phone.locator('dialog input:not([type])').fill('şəkərsiz');
    await phone.getByRole('button', { name: 'Sayı artır' }).click();
    await phone.getByRole('button', { name: /Səbətə at/ }).click();
    await phone.getByRole('button', { name: /^Darçınlı bulka/ }).click();
    await phone.getByRole('button', { name: /Səbətə at/ }).click();
    await phone.getByText('Səbət (3)').click();
    await phone.getByText('Kart (POS terminal)').click();
    await phone.getByRole('button', { name: 'Sifarişi göndər' }).click();
    await expect(phone.getByRole('heading', { name: 'Gözləyir' })).toBeVisible();

    await kitchen.getByRole('link', { name: /sifariş təsdiq gözləyir/ }).click();
    await kitchen
      .getByRole('listitem')
      .filter({ has: kitchen.getByRole('heading', { name: 'Masa 6' }) })
      .getByRole('button', { name: 'Təsdiqlə' })
      .click();
    await expect(phone.getByRole('heading', { name: 'Təsdiqləndi' })).toBeVisible();
    await kitchen.getByRole('link', { name: 'Mətbəx', exact: true }).click();
  });

  await test.step('made lines are crossed off and survive a reload', async () => {
    await expect(ticket).toContainText('Böyük');
    await expect(ticket).toContainText('şəkərsiz');
    await expect(totals).toContainText('2 × Kapuçino');
    await ticket.getByRole('button', { name: 'Hazırlamağa başla' }).click();
    await expect(phone.getByRole('heading', { name: 'Hazırlanır' })).toBeVisible();
    await ticket.getByRole('button', { name: /Kapuçino/ }).click();
    await expect(totals).not.toContainText('Kapuçino');
    await kitchen.reload();
    await expect(ticket.getByRole('button', { name: /Kapuçino/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(totals).toContainText('1 × Darçınlı bulka');
  });

  await test.step('a wrong "ready" is taken back on the phone too', async () => {
    const readyStep = phone.getByRole('listitem').filter({ hasText: 'Hazırdır' });
    await ticket.getByRole('button', { name: 'Hazırdır' }).click();
    await expect(phone.getByRole('heading', { name: 'Hazırdır' })).toBeVisible();
    await expect(readyStep.locator('time')).toHaveCount(1);
    await ready
      .getByRole('listitem')
      .filter({ hasText: 'Masa 6' })
      .getByRole('button', { name: 'Geri qaytar' })
      .click();
    await expect(phone.getByRole('heading', { name: 'Hazırlanır' })).toBeVisible();
    await expect(readyStep.locator('time')).toHaveCount(0);
  });

  await test.step('an order past the limit is marked late', async () => {
    await expect(ticket.getByText('Gecikir', { exact: true })).toHaveCount(0);
    await kitchen.clock.setFixedTime(Date.now() + 6 * 60_000);
    await kitchen.reload();
    await expect(ticket).toBeVisible();
    await expect(ticket.getByText('Gecikir', { exact: true })).toHaveCount(0);
    await kitchen.getByLabel('Gecikmə həddi').selectOption('5');
    await expect(ticket.getByText('Gecikir', { exact: true })).toBeVisible();
  });

  await test.step('it is made and carried out', async () => {
    await ticket.getByRole('button', { name: 'Hazırdır' }).click();
    const waiting = ready.getByRole('listitem').filter({ hasText: 'Masa 6' });
    await expect(waiting).toBeVisible();
    await waiting.getByRole('button', { name: 'Təqdim olundu' }).click();
    await expect(waiting).toHaveCount(0);
    await expect(phone.getByRole('heading', { name: 'Təqdim olundu' })).toBeVisible();
  });
});
