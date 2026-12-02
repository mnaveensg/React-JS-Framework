import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names and resolves Tailwind conflicts, so callers can safely override component defaults. */
export const cn = (...inputs) => twMerge(clsx(inputs));
