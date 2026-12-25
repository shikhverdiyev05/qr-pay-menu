'use client';

import { useEffect, useState, type RefObject } from 'react';

/** Keeps a wall tablet from going dark. Browsers drop the lock whenever the page is hidden. */
export function useWakeLock(): void {
  useEffect(() => {
    if (!('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let left = false;
    const keep = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (left) await next.release();
        else lock = next;
      } catch {
        // Refused, for example on low battery: the screen follows the device setting.
      }
    };
    void keep();
    document.addEventListener('visibilitychange', keep);
    return () => {
      left = true;
      document.removeEventListener('visibilitychange', keep);
      void lock?.release();
    };
  }, []);
}

export function useFullscreen(target: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const update = () => setActive(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  return {
    active,
    /** iPhones cannot show a page element full screen. */
    supported: document.fullscreenEnabled,
    toggle: () =>
      void (active ? document.exitFullscreen() : target.current?.requestFullscreen())?.catch(
        () => undefined,
      ),
  };
}

/** A setting of this device, such as the tablet in the kitchen. Use only after sign-in loads. */
export function useStored<T>(key: string, fallback: T, isValid: (value: unknown) => value is T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return isValid(saved) ? saved : fallback;
    } catch {
      return fallback;
    }
  });
  const save = (next: T) => {
    setValue(next);
    localStorage.setItem(key, JSON.stringify(next));
  };
  return [value, save] as const;
}
