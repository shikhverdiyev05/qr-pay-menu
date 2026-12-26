'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { motionAllowed } from '@/lib/motion';

/**
 * Rises into place when it is scrolled to. What is on the screen at the start is never hidden,
 * and without scripts everything simply stands there.
 */
export function Reveal({
  as: Tag = 'div',
  delay = 0,
  className = '',
  children,
}: {
  as?: 'div' | 'li';
  /** Milliseconds, so the cards of a row follow each other. */
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element || !motionAllowed()) return;
    if (element.getBoundingClientRect().top < innerHeight) return;
    element.dataset.reveal = 'wait';
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        element.dataset.reveal = 'in';
        observer.disconnect();
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      delete element.dataset.reveal;
    };
  }, []);
  return (
    <Tag
      ref={(node: HTMLElement | null) => {
        ref.current = node;
      }}
      className={className}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </Tag>
  );
}
