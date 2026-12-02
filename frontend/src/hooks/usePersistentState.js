import { useCallback, useState } from 'react';

/** `useState` that survives reloads. Storage can be blocked (private mode, policy), so failures are ignored. */
export const usePersistentState = (key, initial) => {
  const [value, setValue] = useState(() => {
    try {
      const stored = localStorage.getItem(key);
      return stored === null ? initial : JSON.parse(stored);
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (next) => {
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Not persisted; the in-memory value still applies.
      }
    },
    [key],
  );

  return [value, update];
};
