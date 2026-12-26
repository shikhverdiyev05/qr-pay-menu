'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Visitors who asked their device for less motion get none. */
export const motionAllowed = (): boolean => !matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls back once per frame while the page scrolls, and once at the start. */
export function useOnScroll(callback: () => void): void {
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  });
  useEffect(() => {
    let frame = 0;
    const run = () => {
      frame = 0;
      latest.current();
    };
    const queue = () => {
      frame ||= requestAnimationFrame(run);
    };
    queue();
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('scroll', queue);
      removeEventListener('resize', queue);
    };
  }, []);
}

/**
 * The id of the section being read: the last one whose top has passed `offset`. After a click on
 * a link the choice stays put until the page stops, instead of running through those between.
 */
export function useActiveSection(
  ids: readonly string[],
  offset: number,
): [active: string | undefined, pick: (id: string) => void] {
  const [active, setActive] = useState(ids[0]);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hold = useCallback((ms: number) => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => (settle.current = undefined), ms);
  }, []);
  useEffect(() => () => clearTimeout(settle.current), []);
  useOnScroll(() => {
    if (settle.current) return hold(150);
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const passed = ids.filter((id) => {
      const top = document.getElementById(id)?.getBoundingClientRect().top;
      return top !== undefined && top <= offset;
    });
    setActive((atEnd && scrollY > 0 ? ids.at(-1) : passed.at(-1)) ?? ids[0]);
  });
  const pick = useCallback(
    (id: string) => {
      setActive(id);
      hold(500);
    },
    [hold],
  );
  return [active, pick];
}
