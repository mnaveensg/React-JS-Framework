import { useEffect, useRef } from 'react';

/** Shared behaviour of dialogs, drawers and palettes: scroll lock, focus in and back out, Esc to close. */
export const useOverlay = (open, onClose, panelRef, busy = false) => {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose; // callers usually pass a fresh function each render; keep effects independent of it
  });

  // Focus and scroll lock run once per open, not on every parent render.
  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open, panelRef]);

  useEffect(() => {
    if (!open || busy) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, busy]);
};
