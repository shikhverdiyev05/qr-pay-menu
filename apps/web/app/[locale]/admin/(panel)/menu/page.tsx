'use client';

import {
  formatMoney,
  pickText,
  type AdminCategoryView,
  type LocalizedText,
  type MenuItemInput,
  type MenuItemView,
} from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ItemForm } from '@/components/admin/item-form';
import { LocalizedFields } from '@/components/admin/localized-fields';
import { Gate, PageBody, cardClass } from '@/components/admin/shell';
import { Button, ConfirmSheet, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';

export default function MenuAdminPage() {
  return (
    <Gate permission="menu:manage">
      <MenuAdmin />
    </Gate>
  );
}

type Editing =
  | { type: 'item'; itemId: string | null; categoryId: string }
  | { type: 'category'; category: AdminCategoryView | null; parentId: string | null }
  | { type: 'delete'; path: string; name: string };

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-xl hover:bg-bg disabled:opacity-25';

/** The list with two neighbours swapped. */
function moved(ids: string[], index: number, step: 1 | -1): string[] {
  const next = [...ids];
  const [id] = next.splice(index, 1);
  if (id) next.splice(index + step, 0, id);
  return next;
}

function MenuAdmin() {
  const t = useTranslations('admin.menu');
  const locale = useLocale();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Editing | null>(null);
  const menu = useQuery({
    queryKey: ['admin-menu'],
    queryFn: () => authed<AdminCategoryView[]>('GET', '/admin/menu'),
  });
  const reload = () => client.invalidateQueries({ queryKey: ['admin-menu'] });
  const close = () => setEditing(null);
  const change = useMutation({
    mutationFn: ({ method, path, body }: { method: string; path: string; body?: object }) =>
      authed(method, `/admin/menu${path}`, body),
    onSuccess: reload,
  });
  const reorder = (kind: 'categories' | 'items', ids: string[]) =>
    change.mutate({ method: 'PUT', path: `/${kind}/order`, body: { ids } });

  function setStock(item: MenuItemView, categoryId: string) {
    const body: MenuItemInput = {
      categoryId,
      name: item.name,
      description: item.description,
      price: item.price,
      allergens: item.allergens,
      modifierGroups: item.modifierGroups,
      inStock: !item.inStock,
    };
    change.mutate({ method: 'PUT', path: `/items/${item.id}`, body });
  }

  const categories = menu.data ?? [];
  const parents = categories.filter((c) => !c.parentId);
  const siblingsOf = (category: AdminCategoryView) =>
    categories.filter((c) => c.parentId === category.parentId).map((c) => c.id);
  // Read from the fresh list, so a new picture shows while the form is open.
  const editedItem =
    editing?.type === 'item'
      ? (categories.flatMap((c) => c.items).find((i) => i.id === editing.itemId) ?? null)
      : null;

  return (
    <PageBody
      title={t('title')}
      actions={
        <Button onClick={() => setEditing({ type: 'category', category: null, parentId: null })}>
          <Plus size={18} /> {t('addCategory')}
        </Button>
      }
    >
      <ErrorText error={menu.error ?? (editing?.type === 'delete' ? null : change.error)} />
      {!menu.data && !menu.error && <Skeleton />}
      {menu.data?.length === 0 && <Notice title={t('empty')} />}
      {categories.map((category) => {
        const name = pickText(category.name, locale);
        const itemIds = category.items.map((i) => i.id);
        const siblings = siblingsOf(category);
        const index = siblings.indexOf(category.id);
        const parent = parents.find((p) => p.id === category.parentId);
        return (
          <section
            key={category.id}
            aria-label={name}
            className={`${cardClass} ${parent ? 'ml-6 sm:ml-10' : ''}`}
          >
            <div className="flex flex-wrap items-center gap-1 p-3">
              <h2 className={`mr-auto px-1 font-semibold ${parent ? '' : 'text-lg'}`}>
                {name}
                {!category.isActive && (
                  <span className="ml-2 text-sm font-normal text-muted">{t('hidden')}</span>
                )}
                {parent && (
                  <span className="block text-sm font-normal text-muted">
                    {t('subcategoryOf', { name: pickText(parent.name, locale) })}
                  </span>
                )}
              </h2>
              <MoveButtons
                name={name}
                first={index === 0}
                last={index === siblings.length - 1}
                disabled={change.isPending}
                onMove={(step) => reorder('categories', moved(siblings, index, step))}
              />
              <button
                type="button"
                className={iconButton}
                aria-label={t('editNamed', { name })}
                onClick={() =>
                  setEditing({ type: 'category', category, parentId: category.parentId })
                }
              >
                <Pencil size={18} />
              </button>
              <button
                type="button"
                className={iconButton}
                aria-label={t('deleteNamed', { name })}
                onClick={() =>
                  setEditing({ type: 'delete', path: `/categories/${category.id}`, name })
                }
              >
                <Trash2 size={18} />
              </button>
              {!parent && (
                <Button
                  variant="secondary"
                  onClick={() =>
                    setEditing({ type: 'category', category: null, parentId: category.id })
                  }
                >
                  <Plus size={18} /> {t('addSubcategory')}
                </Button>
              )}
              <Button
                variant="secondary"
                onClick={() => setEditing({ type: 'item', itemId: null, categoryId: category.id })}
              >
                <Plus size={18} /> {t('addItem')}
              </Button>
            </div>
            <ul className="divide-y divide-line border-t border-line">
              {category.items.map((item, i) => {
                const itemName = pickText(item.name, locale);
                return (
                  <li key={item.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    {item.imageUrl && (
                      <img src={item.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                    )}
                    <div className="mr-auto px-1">
                      <p className={item.inStock ? 'font-medium' : 'text-muted line-through'}>
                        {itemName}
                      </p>
                      <p className="text-sm text-muted tabular-nums">{formatMoney(item.price)}</p>
                    </div>
                    <label className="flex min-h-11 items-center gap-2 px-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-5 accent-(--accent)"
                        checked={item.inStock}
                        disabled={change.isPending}
                        onChange={() => setStock(item, category.id)}
                      />
                      {t('inStock')}
                    </label>
                    <MoveButtons
                      name={itemName}
                      first={i === 0}
                      last={i === itemIds.length - 1}
                      disabled={change.isPending}
                      onMove={(step) => reorder('items', moved(itemIds, i, step))}
                    />
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t('editNamed', { name: itemName })}
                      onClick={() =>
                        setEditing({ type: 'item', itemId: item.id, categoryId: category.id })
                      }
                    >
                      <Pencil size={18} />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t('deleteNamed', { name: itemName })}
                      onClick={() =>
                        setEditing({ type: 'delete', path: `/items/${item.id}`, name: itemName })
                      }
                    >
                      <Trash2 size={18} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {editing?.type === 'item' && (
        <ItemForm
          item={editedItem}
          categoryId={editing.categoryId}
          categories={categories}
          onClose={close}
          onSaved={() => void reload()}
        />
      )}
      {editing?.type === 'category' && (
        <CategoryForm
          category={editing.category}
          parentId={editing.parentId}
          parents={parents.filter((p) => p.id !== editing.category?.id)}
          hasChildren={categories.some((c) => c.parentId === editing.category?.id)}
          onClose={close}
          onSaved={() => {
            close();
            void reload();
          }}
        />
      )}
      {editing?.type === 'delete' && (
        <ConfirmSheet
          title={t('deleteTitle', { name: editing.name })}
          text={t('deleteText')}
          confirmLabel={t('delete')}
          pending={change.isPending}
          error={change.error}
          onClose={() => {
            change.reset();
            close();
          }}
          onConfirm={() =>
            change.mutate({ method: 'DELETE', path: editing.path }, { onSuccess: close })
          }
        />
      )}
    </PageBody>
  );
}

function MoveButtons({
  name,
  first,
  last,
  disabled,
  onMove,
}: {
  name: string;
  first: boolean;
  last: boolean;
  disabled: boolean;
  onMove: (step: 1 | -1) => void;
}) {
  const t = useTranslations('admin.menu');
  return (
    <>
      <button
        type="button"
        className={iconButton}
        aria-label={t('moveUp', { name })}
        disabled={first || disabled}
        onClick={() => onMove(-1)}
      >
        <ArrowUp size={18} />
      </button>
      <button
        type="button"
        className={iconButton}
        aria-label={t('moveDown', { name })}
        disabled={last || disabled}
        onClick={() => onMove(1)}
      >
        <ArrowDown size={18} />
      </button>
    </>
  );
}

function CategoryForm({
  category,
  parentId: initialParent,
  parents,
  hasChildren,
  onClose,
  onSaved,
}: {
  category: AdminCategoryView | null;
  parentId: string | null;
  parents: AdminCategoryView[];
  hasChildren: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('admin.menu');
  const common = useTranslations('admin');
  const locale = useLocale();
  const [name, setName] = useState<LocalizedText>(category?.name ?? { az: '' });
  const [isActive, setIsActive] = useState(category?.isActive ?? true);
  const [parentId, setParentId] = useState(initialParent ?? '');
  const save = useMutation({
    mutationFn: () => {
      const body = { name, isActive, parentId: parentId || null };
      return category
        ? authed('PUT', `/admin/menu/categories/${category.id}`, body)
        : authed('POST', '/admin/menu/categories', body);
    },
    onSuccess: onSaved,
  });
  const sub = Boolean(initialParent);
  const title = category
    ? t(sub ? 'editSubcategory' : 'editCategory')
    : t(sub ? 'addSubcategoryTitle' : 'addCategory');
  return (
    <Sheet title={title} onClose={onClose} wide>
      <form
        className="grid gap-4 p-5"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2 className="text-xl font-bold">{title}</h2>
        <LocalizedFields label={t('name')} value={name} onChange={setName} maxLength={80} />
        <label className="grid gap-2 font-semibold">
          {t('parent')}
          <select
            value={parentId}
            disabled={hasChildren}
            onChange={(e) => setParentId(e.target.value)}
            className="min-h-11 rounded-xl border border-line bg-bg px-3 font-normal"
          >
            <option value="">{t('noParent')}</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {pickText(p.name, locale)}
              </option>
            ))}
          </select>
          {hasChildren && (
            <span className="text-sm font-normal text-muted">{t('parentLocked')}</span>
          )}
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5 accent-(--accent)"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          {t('visible')}
        </label>
        <ErrorText error={save.error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {common('back')}
          </Button>
          <Button type="submit" className="flex-1" disabled={save.isPending}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
