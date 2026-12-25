'use client';

import { hasPermission } from '@qrpay/shared';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Gate, PageBody, useUser } from '@/components/admin/shell';
import { Tabs } from '@/components/admin/tabs';
import { RangePicker, monthStart, useRange } from '@/components/admin/stats';
import { MyTime } from '@/components/admin/work/my-time';
import { Payroll } from '@/components/admin/work/payroll';
import { Team } from '@/components/admin/work/team';

type Tab = 'mine' | 'team' | 'payroll';

export default function WorkPage() {
  return (
    <Gate permission="work:use">
      <Work />
    </Gate>
  );
}

function Work() {
  const t = useTranslations('admin.work');
  const { role } = useUser();
  const tabs: Tab[] = [
    // The owner and the platform admin are not on the clock.
    ...(role === 'staff' || role === 'manager' ? (['mine'] as const) : []),
    ...(hasPermission(role, 'work:manage') ? (['team'] as const) : []),
    ...(hasPermission(role, 'finance:manage') ? (['payroll'] as const) : []),
  ];
  const [tab, setTab] = useState(tabs[0] ?? 'mine');
  const range = useRange(monthStart());
  const { from, to } = range;
  return (
    <PageBody
      title={t('title')}
      actions={
        tabs.length > 1 && (
          <Tabs
            label={t('title')}
            options={tabs.map((key) => ({ key, label: t(`tabs.${key}`) }))}
            value={tab}
            onChange={setTab}
          />
        )
      }
    >
      {tab === 'mine' && <MyTime />}
      {tab !== 'mine' && <RangePicker range={range} months />}
      {tab === 'team' && from && to && <Team from={from} to={to} />}
      {tab === 'payroll' && from && to && <Payroll from={from} to={to} />}
    </PageBody>
  );
}
