'use client';

import {
  formatMoney,
  needsCost,
  parseQuantity,
  pickText,
  recipeNeeds,
  type IngredientView,
  type RecipeInput,
  type RecipeLine,
  type RecipeView,
} from '@qrpay/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Trash2 } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { Button, ErrorText, Notice, Sheet, Skeleton } from '@/components/ui';
import { authed } from '@/lib/api';
import { cardClass } from '../shell';
import { Buttons } from './ingredients';
import { useIngredients } from './shared';

const hasRecipe = (r: RecipeView) =>
  r.lines.length > 0 || r.options.some((o) => o.lines.length > 0);

/** Whole percent of the price that is left after the ingredients. */
const marginOf = (price: number, cost: number) =>
  price > 0 ? Math.round(((price - cost) / price) * 100) : 0;

const costOf = (ingredients: IngredientView[], ...parts: RecipeLine[][]) =>
  needsCost(recipeNeeds(parts), (id) => ingredients.find((i) => i.id === id)?.costPer1000 ?? 0);

export function Recipes() {
  const t = useTranslations('admin.stock');
  const locale = useLocale();
  const client = useQueryClient();
  const ingredients = useIngredients();
  const recipes = useQuery({
    queryKey: ['stock', 'recipes'],
    queryFn: () => authed<RecipeView[]>('GET', '/admin/stock/recipes'),
    staleTime: 0,
  });
  const [search, setSearch] = useState('');
  const [missingOnly, setMissingOnly] = useState(false);
  const [editing, setEditing] = useState<RecipeView | null>(null);

  const error = recipes.error ?? ingredients.error;
  if (!recipes.data || !ingredients.data) {
    return error ? <ErrorText error={error} /> : <Skeleton />;
  }
  if (ingredients.data.length === 0) {
    return <Notice title={t('empty')}>{t('recipesNeedIngredients')}</Notice>;
  }
  const missing = recipes.data.filter((r) => !hasRecipe(r)).length;
  const wanted = search.trim().toLocaleLowerCase(locale);
  const shown = recipes.data.filter(
    (r) =>
      (!missingOnly || !hasRecipe(r)) &&
      pickText(r.name, locale).toLocaleLowerCase(locale).includes(wanted),
  );
  return (
    <>
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          aria-label={t('search')}
          placeholder={t('search')}
          onChange={(e) => setSearch(e.target.value)}
          className="min-h-11 min-w-0 flex-1 basis-56 rounded-xl border border-line bg-surface px-3"
        />
        <Button
          variant={missingOnly ? 'primary' : 'secondary'}
          aria-pressed={missingOnly}
          onClick={() => setMissingOnly(!missingOnly)}
        >
          {t('missingOnly', { count: missing })}
        </Button>
      </div>
      {shown.length === 0 && <Notice title={t('nothingFound')} />}
      {shown.length > 0 && (
        <ul className={`divide-y divide-line ${cardClass}`}>
          {shown.map((r) => {
            const cost = costOf(ingredients.data, r.lines);
            return (
              <li key={r.menuItemId}>
                <button
                  type="button"
                  onClick={() => setEditing(r)}
                  className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left hover:bg-bg"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">
                      {pickText(r.name, locale)}
                    </span>
                    <span className="block text-sm text-muted">
                      {pickText(r.category, locale)} · {formatMoney(r.price)}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-sm tabular-nums">
                    {hasRecipe(r) ? (
                      <>
                        <span className="block font-semibold">
                          {t('cost')}: {formatMoney(cost)}
                        </span>
                        <span className="block text-muted">
                          {t('margin', { percent: marginOf(r.price, cost) })}
                        </span>
                      </>
                    ) : (
                      <span className="text-muted">{t('noRecipe')}</span>
                    )}
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <RecipeSheet
          recipe={editing}
          ingredients={ingredients.data}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void client.invalidateQueries({ queryKey: ['stock'] });
          }}
        />
      )}
    </>
  );
}

interface Row {
  key: string;
  ingredientId: string;
  text: string;
}
const rowsOf = (lines: RecipeLine[]): Row[] =>
  lines.map((l) => ({
    key: crypto.randomUUID(),
    ingredientId: l.ingredientId,
    text: String(l.quantity),
  }));

/** The lines typed so far. Null when one of them is not an amount. */
function linesOf(rows: Row[], allowNegative: boolean): RecipeLine[] | null {
  const lines: RecipeLine[] = [];
  for (const row of rows) {
    const quantity = parseQuantity(row.text, 1);
    if (!row.ingredientId || !quantity || (quantity < 0 && !allowNegative)) return null;
    lines.push({ ingredientId: row.ingredientId, quantity });
  }
  return lines;
}

function RecipeSheet({
  recipe,
  ingredients,
  onSaved,
  onClose,
}: {
  recipe: RecipeView;
  ingredients: IngredientView[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin.stock');
  const common = useTranslations('admin');
  const locale = useLocale();
  const [base, setBase] = useState(() => rowsOf(recipe.lines));
  const [options, setOptions] = useState<Record<string, Row[]>>(() =>
    Object.fromEntries(recipe.options.map((o) => [o.optionId, rowsOf(o.lines)])),
  );
  const lines = linesOf(base, false);
  const optionLines = recipe.options.map((o) => ({
    ...o,
    lines: linesOf(options[o.optionId] ?? [], true),
  }));
  const valid = lines !== null && optionLines.every((o) => o.lines !== null);
  const cost = costOf(ingredients, lines ?? []);
  const save = useMutation({
    mutationFn: (input: RecipeInput) =>
      authed('PUT', `/admin/stock/recipes/${recipe.menuItemId}`, input),
    onSuccess: onSaved,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!lines || !valid) return;
    save.mutate({
      lines,
      options: optionLines.flatMap(({ optionId, lines: own }) =>
        own && own.length > 0 ? [{ optionId, lines: own }] : [],
      ),
    });
  };
  const name = pickText(recipe.name, locale);
  return (
    <Sheet title={name} onClose={onClose} wide>
      <form className="grid gap-5 p-5" onSubmit={submit}>
        <div>
          <h2 className="text-xl font-bold break-words">{name}</h2>
          <p className="text-muted">{t('recipeHint')}</p>
        </div>
        <Lines label={t('ingredients')} rows={base} ingredients={ingredients} onChange={setBase} />
        <dl className="grid grid-cols-3 gap-3 rounded-xl bg-bg p-4">
          {[
            [t('price'), formatMoney(recipe.price)],
            [t('cost'), formatMoney(cost)],
            [t('marginTitle'), `${marginOf(recipe.price, cost)}%`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-muted">{label}</dt>
              <dd className="text-lg font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {optionLines.length > 0 && (
          <section className="grid gap-3">
            <div>
              <h3 className="font-bold">{t('options')}</h3>
              <p className="text-sm text-muted">{t('optionsHint')}</p>
            </div>
            {optionLines.map((o) => {
              const label = `${pickText(o.group, locale)}: ${pickText(o.name, locale)}`;
              const withOption = costOf(ingredients, lines ?? [], o.lines ?? []);
              return (
                <div key={o.optionId} className="grid gap-3 rounded-xl border border-line p-3">
                  <Lines
                    label={label}
                    rows={options[o.optionId] ?? []}
                    ingredients={ingredients}
                    onChange={(rows) => setOptions({ ...options, [o.optionId]: rows })}
                  />
                  {(o.lines?.length ?? 0) > 0 && (
                    <p className="text-sm text-muted tabular-nums">
                      {t('withOption', {
                        price: formatMoney(recipe.price + o.price),
                        cost: formatMoney(withOption),
                        percent: marginOf(recipe.price + o.price, withOption),
                      })}
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        )}
        <ErrorText error={save.error} />
        <Buttons disabled={save.isPending || !valid} label={common('save')} onClose={onClose} />
      </form>
    </Sheet>
  );
}

function Lines({
  label,
  rows,
  ingredients,
  onChange,
}: {
  label: string;
  rows: Row[];
  ingredients: IngredientView[];
  onChange: (rows: Row[]) => void;
}) {
  const t = useTranslations('admin.stock');
  const used = new Set(rows.map((r) => r.ingredientId));
  const change = (key: string, next: Partial<Row>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...next } : r)));
  return (
    <div role="group" aria-label={label} className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">{label}</span>
        <Button
          variant="secondary"
          disabled={rows.length >= Math.min(30, ingredients.length)}
          onClick={() =>
            onChange([...rows, { key: crypto.randomUUID(), ingredientId: '', text: '' }])
          }
        >
          <Plus size={18} aria-hidden /> {t('addLine')}
        </Button>
      </div>
      {rows.map((row) => {
        const ingredient = ingredients.find((i) => i.id === row.ingredientId);
        return (
          <div key={row.key} className="grid gap-1">
            <div className="flex items-center gap-2">
              <select
                required
                aria-label={t('ingredient')}
                value={row.ingredientId}
                onChange={(e) => change(row.key, { ingredientId: e.target.value })}
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-bg px-3"
              >
                <option value="" disabled>
                  {t('choose')}
                </option>
                {ingredients.map((i) => (
                  <option
                    key={i.id}
                    value={i.id}
                    disabled={used.has(i.id) && i.id !== row.ingredientId}
                  >
                    {i.name}
                  </option>
                ))}
              </select>
              <input
                required
                aria-label={t('quantity')}
                value={row.text}
                autoComplete="off"
                aria-invalid={row.text !== '' && !parseQuantity(row.text, 1)}
                onChange={(e) => change(row.key, { text: e.target.value })}
                className="min-h-11 w-20 rounded-xl border border-line bg-bg px-3 text-right tabular-nums"
              />
              <span className="w-9 text-muted">
                {ingredient ? t(`unit.${ingredient.unit}`) : ''}
              </span>
              <button
                type="button"
                aria-label={t('removeLine')}
                onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
                className="grid size-11 shrink-0 place-items-center rounded-xl text-danger hover:bg-bg"
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
            {ingredient?.costPer1000 === 0 && (
              <p className="text-sm text-muted">{t('noPriceHint')}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}
