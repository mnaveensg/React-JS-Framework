import { useEffect } from 'react';
import { useAppSelector } from '@/store/hooks';

/** Applies the chosen theme to <html>. "system" follows the OS and reacts when the OS setting changes. */
export const useThemeEffect = () => {
  const theme = useAppSelector((state) => state.ui.theme);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && media.matches));
    apply();

    if (theme !== 'system') return undefined;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
};
