'use client';

import { moneyInput, type LocalizedText, type ModifierGroupView } from '@qrpay/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui';
import { Field } from './auth-form';
import { LocalizedFields } from './localized-fields';

export interface DraftOption {
  key: string;
  id?: string;
  name: LocalizedText;
  price: string;
  isAvailable: boolean;
}
export interface DraftGroup {
  key: string;
  id?: string;
  name: LocalizedText;
  minSelect: number;
  maxSelect: number;
  options: DraftOption[];
}

let counter = 0;
const newKey = () => `new-${counter++}`;
const newOption = (): DraftOption => ({
  key: newKey(),
  name: { az: '' },
  price: '0,00',
  isAvailable: true,
});

export const toDraftGroups = (groups: ModifierGroupView[]): DraftGroup[] =>
  groups.map((g) => ({
    ...g,
    key: g.id,
    options: g.options.map((o) => ({ ...o, key: o.id, price: moneyInput(o.price) })),
  }));

export function ModifierEditor({
  groups,
  onChange,
}: {
  groups: DraftGroup[];
  onChange: (groups: DraftGroup[]) => void;
}) {
  const t = useTranslations('admin.menu');
  const patch = (key: string, change: Partial<DraftGroup>) =>
    onChange(groups.map((g) => (g.key === key ? { ...g, ...change } : g)));

  return (
    <div className="grid gap-4">
      <h3 className="font-semibold">{t('options')}</h3>
      {groups.map((group) => {
        const patchOption = (key: string, change: Partial<DraftOption>) =>
          patch(group.key, {
            options: group.options.map((o) => (o.key === key ? { ...o, ...change } : o)),
          });
        return (
          <fieldset key={group.key} className="grid gap-4 rounded-xl border border-line p-4">
            <LocalizedFields
              label={t('groupName')}
              value={group.name}
              maxLength={80}
              onChange={(name) => patch(group.key, { name })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field
                label={t('minSelect')}
                type="number"
                min={0}
                max={group.options.length}
                value={group.minSelect}
                onChange={(e) => patch(group.key, { minSelect: e.target.valueAsNumber || 0 })}
              />
              <Field
                label={t('maxSelect')}
                type="number"
                min={Math.max(1, group.minSelect)}
                max={group.options.length}
                value={group.maxSelect}
                onChange={(e) => patch(group.key, { maxSelect: e.target.valueAsNumber || 1 })}
              />
            </div>
            {group.options.map((option) => (
              <div key={option.key} className="grid gap-3 border-t border-line pt-4">
                <LocalizedFields
                  label={t('optionName')}
                  value={option.name}
                  maxLength={80}
                  onChange={(name) => patchOption(option.key, { name })}
                />
                <div className="flex flex-wrap items-end gap-3">
                  <Field
                    label={t('extraPrice')}
                    inputMode="decimal"
                    pattern="\d{1,5}([.,]\d{1,2})?"
                    value={option.price}
                    onChange={(e) => patchOption(option.key, { price: e.target.value })}
                  />
                  <label className="flex min-h-11 items-center gap-2">
                    <input
                      type="checkbox"
                      className="size-5 accent-(--accent)"
                      checked={option.isAvailable}
                      onChange={(e) => patchOption(option.key, { isAvailable: e.target.checked })}
                    />
                    {t('available')}
                  </label>
                  <Button
                    variant="secondary"
                    disabled={group.options.length === 1}
                    onClick={() =>
                      patch(group.key, {
                        options: group.options.filter((o) => o.key !== option.key),
                      })
                    }
                  >
                    <Trash2 size={18} /> {t('removeOption')}
                  </Button>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => patch(group.key, { options: [...group.options, newOption()] })}
              >
                <Plus size={18} /> {t('addOption')}
              </Button>
              <Button
                variant="danger"
                onClick={() => onChange(groups.filter((g) => g.key !== group.key))}
              >
                <Trash2 size={18} /> {t('removeGroup')}
              </Button>
            </div>
          </fieldset>
        );
      })}
      <Button
        variant="secondary"
        className="justify-self-start"
        onClick={() =>
          onChange([
            ...groups,
            {
              key: newKey(),
              name: { az: '' },
              minSelect: 0,
              maxSelect: 1,
              options: [newOption()],
            },
          ])
        }
      >
        <Plus size={18} /> {t('addGroup')}
      </Button>
    </div>
  );
}
