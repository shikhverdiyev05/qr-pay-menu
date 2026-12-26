'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type HTMLAttributes } from 'react';
import { motionAllowed } from '@/lib/motion';

/**
 * A row that scrolls sideways: it fades out where there is more, brings the chosen child
 * (`data-active="true"`) to the middle, and has arrows for people with a mouse.
 */
export function ScrollRow({
  active,
  className = '',
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & { active?: string | undefined }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 4;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  }, []);
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    return () => observer.disconnect();
  }, [measure, children]);

  const slide = (left: number) =>
    row.current?.scrollTo({ left, behavior: motionAllowed() ? 'smooth' : 'instant' });
  // Only the row moves. scrollIntoView would also stop the page on its way to the section.
  useEffect(() => {
    const el = row.current;
    const chosen = el?.querySelector<HTMLElement>('[data-active="true"]');
    if (el && chosen) slide(chosen.offsetLeft - (el.clientWidth - chosen.offsetWidth) / 2);
  }, [active]);

  const arrow =
    'absolute top-1/2 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface text-ink shadow-md shadow-ink/15 transition hover:border-ink pointer-fine:grid';
  const step = (direction: 1 | -1) => {
    const el = row.current;
    if (el) slide(el.scrollLeft + direction * el.clientWidth * 0.8);
  };
  return (
    <div className="relative min-w-0">
      <div
        ref={row}
        onScroll={measure}
        data-left={more.left}
        data-right={more.right}
        className={`scroll-row no-scrollbar relative flex overflow-x-auto overscroll-x-contain ${className}`}
        {...props}
      >
        {children}
      </div>
      {/* Keyboards and screen readers reach the children themselves. */}
      {more.left && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => step(-1)}
          className={`${arrow} left-1`}
        >
          <ChevronLeft size={20} />
        </button>
      )}
      {more.right && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          onClick={() => step(1)}
          className={`${arrow} right-1`}
        >
          <ChevronRight size={20} />
        </button>
      )}
    </div>
  );
}
