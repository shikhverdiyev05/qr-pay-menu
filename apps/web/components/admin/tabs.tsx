'use client';

/** A few views of one page, or presets of one choice. The chosen one lies on top. */
export function Tabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { key: T; label: string }[];
  /** Null when none of them is chosen. */
  value: T | null;
  onChange: (key: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-xl border border-line bg-header p-1"
    >
      {options.map(({ key, label: text }) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`min-h-10 shrink-0 rounded-xl px-3.5 text-sm font-semibold transition-colors focus-visible:-outline-offset-2 ${
            value === key
              ? 'bg-surface text-ink shadow-sm shadow-ink/15'
              : 'text-muted hover:text-ink'
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
