'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { ApiError } from '@/lib/api';

const VARIANTS = {
  primary: 'border border-accent bg-accent text-on-accent',
  secondary: 'border border-line bg-surface text-ink hover:border-ink',
  danger: 'border border-danger text-danger bg-surface',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANTS }) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 font-semibold transition-[opacity,border-color] hover:opacity-90 disabled:opacity-45 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

/** Full-screen message for empty, error and closed states. */
export function Notice({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto grid min-h-[60dvh] max-w-sm place-content-center justify-items-center gap-3 p-6 text-center">
      {icon && <div className="text-muted">{icon}</div>}
      <h1 className="text-xl font-semibold text-balance">{title}</h1>
      {children && <p className="text-muted">{children}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  const t = useTranslations('common');
  return (
    <div role="status" aria-label={t('loading')} className="grid gap-3 p-4">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-20 rounded-2xl bg-header motion-safe:animate-pulse" />
      ))}
    </div>
  );
}

/** Native dialog: focus trap, Escape and background blocking come with the browser. */
export function Sheet({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`sheet m-auto mb-0 max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-surface text-ink sm:mb-auto sm:rounded-3xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}
    >
      {children}
    </dialog>
  );
}

export function useErrorText() {
  const t = useTranslations('errors');
  return (err: unknown): string => {
    const code = err instanceof ApiError ? err.code : 'INTERNAL_ERROR';
    return t.has(code) ? t(code) : t('INTERNAL_ERROR');
  };
}

export function ErrorText({ error }: { error: unknown }) {
  const text = useErrorText();
  return error ? (
    <p role="alert" className="text-sm font-medium text-danger">
      {text(error)}
    </p>
  ) : null;
}

/** Asks before something that cannot be undone. */
export function ConfirmSheet({
  title,
  text,
  confirmLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  pending: boolean;
  error: unknown;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('admin');
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="grid gap-4 p-5">
        <h2 className="text-xl font-bold">{title}</h2>
        <p>{text}</p>
        <ErrorText error={error} />
        <div className="flex gap-2">
          <Button variant="secondary" className="flex-1" onClick={onClose}>
            {t('back')}
          </Button>
          <Button variant="danger" className="flex-1" disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
