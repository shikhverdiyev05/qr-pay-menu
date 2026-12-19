'use client';

import { useEffect, useRef, useState } from 'react';

function ring(context: AudioContext): void {
  [880, 1175].forEach((frequency, i) => {
    const start = context.currentTime + i * 0.18;
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.35, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
    tone.connect(volume).connect(context.destination);
    tone.start(start);
    tone.stop(start + 0.5);
  });
}

/** Browsers allow sound only after a click, so staff turn it on with a button. */
export function useChime() {
  const audio = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);
  useEffect(
    () => () => {
      void audio.current?.close();
      audio.current = null;
    },
    [],
  );
  return {
    enabled,
    toggle: () => {
      if (!enabled) ring((audio.current ??= new AudioContext()));
      setEnabled(!enabled);
    },
    play: () => {
      if (enabled && audio.current) ring(audio.current);
    },
  };
}
