import { twJoin } from 'tailwind-merge';

export const popupRecipe = () => {
  return twJoin(
    'border border-primary rounded shadow',
    'bg-surface-secondary text-primary',
    'starting:opacity-0 [&[popover]:not(:popover-open)]:opacity-0',
    'motion-safe:transition-[opacity,display,overlay] motion-safe:duration-100 motion-safe:ease-out',
    'motion-safe:[transition-behavior:allow-discrete]',
  );
};
