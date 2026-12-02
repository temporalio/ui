// PROTOTYPE (throwaway, do not merge): three styling approaches for the
// "Headless vs styled baseline" wayfinder ticket.
import { twJoin, twMerge } from 'tailwind-merge';

export type Shape =
  | 'tooltip'
  | 'menu'
  | 'menuItem'
  | 'panel'
  | 'listbox'
  | 'option';

export type VariantKey = 'A' | 'B' | 'C';

export type StylingVariant = {
  name: string;
  summary: string;
  shared?: string;
  classes: Record<Shape, string>;
  written: Record<Shape, string>;
};

const optionRow = twJoin(
  'flex w-full cursor-default select-none items-center gap-2 rounded px-2 py-1.5 text-sm',
  'data-[active]:bg-interactive-tertiary-hover aria-selected:font-medium',
  'outline-none focus-visible:bg-interactive-tertiary-hover',
);

const baseline = twJoin(
  'rounded-lg border border-primary bg-surface-primary text-primary shadow-lg',
  'p-2',
  'max-h-[var(--available-height)] max-w-[min(20rem,var(--available-width))] overflow-auto',
);

const baselineOverrides: Record<Shape, string> = {
  tooltip:
    'rounded border-transparent bg-neutral-7 text-white shadow-none px-2 py-1 text-xs max-h-none overflow-visible',
  menu: 'p-1 min-w-40',
  menuItem: '',
  panel: 'p-4 w-80 max-w-[var(--available-width)]',
  listbox: 'p-1 min-w-[var(--anchor-width)]',
  option: '',
};

const variantA: StylingVariant = {
  name: 'One shared baseline',
  summary:
    'popoverBaselineRecipe() owns surface, padding, radius, shadow, max size and scroll; each shape overrides through twMerge.',
  shared: baseline,
  classes: {
    tooltip: twMerge(baseline, baselineOverrides.tooltip),
    menu: twMerge(baseline, baselineOverrides.menu),
    menuItem: optionRow,
    panel: twMerge(baseline, baselineOverrides.panel),
    listbox: twMerge(baseline, baselineOverrides.listbox),
    option: optionRow,
  },
  written: {
    tooltip: `override: ${baselineOverrides.tooltip}`,
    menu: `override: ${baselineOverrides.menu}`,
    menuItem: 'own row recipe',
    panel: `override: ${baselineOverrides.panel}`,
    listbox: `override: ${baselineOverrides.listbox}`,
    option: 'own row recipe',
  },
};

const headless: Record<Shape, string> = {
  tooltip: twJoin(
    'rounded bg-neutral-7 px-2 py-1 text-xs text-white',
    'max-w-64 border-0',
  ),
  menu: twJoin(
    'min-w-44 overflow-auto rounded-md border border-primary bg-surface-primary text-primary shadow-md',
    'max-h-[var(--available-height)] p-0 py-1 divide-y divide-primary',
  ),
  menuItem: twJoin(
    'flex w-full cursor-default select-none items-center gap-3 px-3 py-2 text-sm',
    'outline-none focus-visible:bg-interactive-tertiary-hover hover:bg-interactive-tertiary-hover',
  ),
  panel: twJoin(
    'w-96 max-w-[var(--available-width)] rounded-xl border border-secondary bg-surface-secondary text-primary shadow-xl',
    'p-5',
  ),
  listbox: twJoin(
    'min-w-[var(--anchor-width)] max-h-[min(16rem,var(--available-height))] overflow-auto',
    'rounded border border-primary bg-surface-primary text-primary shadow p-1',
  ),
  option: optionRow,
};

const variantB: StylingVariant = {
  name: 'Fully headless',
  summary:
    'No shared styles. Each shape writes its own recipe from scratch, including resetting the UA [popover] padding, background and colour.',
  classes: headless,
  written: {
    tooltip: headless.tooltip,
    menu: headless.menu,
    menuItem: headless.menuItem,
    panel: headless.panel,
    listbox: headless.listbox,
    option: headless.option,
  },
};

const surface = twJoin(
  'rounded-lg border border-primary bg-surface-primary text-primary shadow-lg',
);

const perShape: Record<Shape, string> = {
  tooltip: twJoin(
    'rounded bg-neutral-7 px-2 py-1 text-xs text-white border-0 max-w-64',
  ),
  menu: twJoin('min-w-40 p-1 max-h-[var(--available-height)] overflow-auto'),
  menuItem: optionRow,
  panel: twJoin('w-80 max-w-[var(--available-width)] p-4'),
  listbox: twJoin(
    'min-w-[var(--anchor-width)] p-1 max-h-[min(16rem,var(--available-height))] overflow-auto',
  ),
  option: optionRow,
};

const variantC: StylingVariant = {
  name: 'Shared surface only',
  summary:
    'popoverSurfaceRecipe() is colour, border, radius and shadow only. Each shape adds its own padding, size and scroll. The tooltip opts out of the surface.',
  shared: surface,
  classes: {
    tooltip: perShape.tooltip,
    menu: twJoin(surface, perShape.menu),
    menuItem: optionRow,
    panel: twJoin(surface, perShape.panel),
    listbox: twJoin(surface, perShape.listbox),
    option: optionRow,
  },
  written: {
    tooltip: `own (no surface): ${perShape.tooltip}`,
    menu: `surface + ${perShape.menu}`,
    menuItem: 'own row recipe',
    panel: `surface + ${perShape.panel}`,
    listbox: `surface + ${perShape.listbox}`,
    option: 'own row recipe',
  },
};

export const variants: Record<VariantKey, StylingVariant> = {
  A: variantA,
  B: variantB,
  C: variantC,
};

export const variantKeys = Object.keys(variants) as VariantKey[];

export function toVariantKey(value: string | null): VariantKey {
  return value === 'B' || value === 'C' ? value : 'A';
}
