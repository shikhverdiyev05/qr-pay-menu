'use client';

import {
  ALLERGENS,
  moneyInput,
  parseMoney,
  pickText,
  type AdminCategoryView,
  type Allergen,
  type LocalizedText,
  type MenuItemInput,
  type MenuItemView,
} from '@qrpay/shared';
import { useMutation } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText, Sheet } from '@/components/ui';
import { authed } from '@/lib/api';
import { Field } from './auth-form';
import { ImageUpload } from './image-upload';
import { LocalizedFields } from './localized-fields';
import { ModifierEditor, toDraftGroups } from './modifier-editor';

const price = (text: string) => parseMoney(text) ?? 0;

export function ItemForm({
  item,
  categoryId,
  categories,
  onClose,
  onSaved,
}: {
  item: MenuItemView | null;
  categoryId: string;
  categories: AdminCategoryView[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.menu');
  const common = useTranslations('admin');
  const allergen = useTranslations('allergens');
  const locale = useLocale();
  const [category, setCategory] = useState(categoryId);
  const [name, setName] = useState<LocalizedText>(item?.name ?? { az: '' });
  const [description, setDescription] = useState<LocalizedText>(item?.description ?? { az: '' });
  const [amount, setAmount] = useState(item ? moneyInput(item.price) : '');
  const [allergens, setAllergens] = useState<Allergen[]>(item?.allergens ?? []);
  const [groups, setGroups] = useState(() => toDraftGroups(item?.modifierGroups ?? []));
  const [inStock, setInStock] = useState(item?.inStock ?? true);

  const save = useMutation({
    mutationFn: (body: MenuItemInput) =>
      item
        ? authed('PUT', `/admin/menu/items/${item.id}`, body)
        : authed('POST', '/admin/menu/items', body),
    onSuccess: () => {
      onSaved();
      onClose();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({
      categoryId: category,
      name,
      description: description.az.trim() ? description : null,
      price: price(amount),
      allergens,
      inStock,
      modifierGroups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        minSelect: g.minSelect,
        maxSelect: g.maxSelect,
        options: g.options.map((o) => ({
          id: o.id,
          name: o.name,
          price: price(o.price),
          isAvailable: o.isAvailable,
        })),
      })),
    });
  }

  return (
    <Sheet title={item ? t('editItem') : t('addItem')} onClose={onClose} wide>
      <form onSubmit={submit} className="grid gap-5 p-5">
        <h2 className="text-xl font-bold">{item ? t('editItem') : t('addItem')}</h2>
        {item ? (
          <ImageUpload
            url={item.imageUrl}
            path={`/admin/menu/items/${item.id}/image`}
            onUploaded={onSaved}
          />
        ) : (
          <p className="text-sm text-muted">{t('imageAfterSave')}</p>
        )}
        <LocalizedFields label={t('name')} value={name} onChange={setName} maxLength={120} />
        <LocalizedFields
          label={t('description')}
          value={description}
          onChange={setDescription}
          maxLength={1000}
          required={Boolean(description.en || description.ru)}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label={t('price')}
            inputMode="decimal"
            pattern="\d{1,5}([.,]\d{1,2})?"
            placeholder="5,50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <label className="grid gap-2 font-semibold">
            {t('category')}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
            >
              {categories.map((c) => {
                const parent = categories.find((p) => p.id === c.parentId);
                return (
                  <option key={c.id} value={c.id}>
                    {parent ? `${pickText(parent.name, locale)} › ` : ''}
                    {pickText(c.name, locale)}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <fieldset>
          <legend className="mb-2 font-semibold">{t('allergens')}</legend>
          <div className="flex flex-wrap gap-2">
            {ALLERGENS.map((a) => (
              <label
                key={a}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 has-checked:border-accent has-checked:bg-bg"
              >
                <input
                  type="checkbox"
                  className="size-4 accent-(--accent)"
                  checked={allergens.includes(a)}
                  onChange={(e) =>
                    setAllergens((list) =>
                      e.target.checked ? [...list, a] : list.filter((x) => x !== a),
                    )
                  }
                />
                {allergen(a)}
              </label>
            ))}
          </div>
        </fieldset>
        <ModifierEditor groups={groups} onChange={setGroups} />
        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-(--accent)"
            checked={inStock}
            onChange={(e) => setInStock(e.target.checked)}
          />
          {t('inStock')}
        </label>
        <div className="sticky bottom-0 -mx-5 -mb-5 grid gap-3 border-t border-line bg-surface p-4">
          <ErrorText error={save.error} />
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={onClose}>
              {common('back')}
            </Button>
            <Button type="submit" className="flex-1" disabled={save.isPending}>
              {common('save')}
            </Button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
