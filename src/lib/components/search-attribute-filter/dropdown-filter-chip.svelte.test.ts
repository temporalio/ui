import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SearchAttributeFilter } from '$lib/models/search-attribute-filters';
import { createFilter } from '$lib/utilities/query/to-list-workflow-filters';

import DropdownFilterChip from './dropdown-filter-chip.svelte';

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: () => ({ cancel() {} }) as Animation,
  });
});

let component: ReturnType<typeof mount> | undefined;

const mountChip = (
  filter: SearchAttributeFilter,
  { onRemove = vi.fn(), onUpdate = vi.fn(), readOnly = false } = {},
) => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(DropdownFilterChip, {
    target,
    props: { filter, onUpdate, onRemove, readOnly },
  });
  flushSync();
  return target;
};

const openChip = (target: HTMLElement) => {
  target.querySelector('button')?.click();
  flushSync();
};

const byTestId = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.unstubAllGlobals();
});

const chipText = (target: HTMLElement) =>
  target.querySelector('button')?.textContent?.replace(/\s+/g, ' ').trim();

describe('DropdownFilterChip', () => {
  it('shows a STARTS_WITH filter without NOT', () => {
    const target = mountChip(
      createFilter({
        attribute: 'WorkflowId',
        conditional: 'STARTS_WITH',
        value: 'abc',
      }),
    );

    expect(chipText(target)).toBe('WorkflowId starts with "abc"');
  });

  it('prefixes a negated filter with NOT', () => {
    const target = mountChip(
      createFilter({
        attribute: 'WorkflowId',
        conditional: 'STARTS_WITH',
        value: 'abc',
        negated: true,
      }),
    );

    expect(chipText(target)).toBe('NOT WorkflowId starts with "abc"');
  });

  it('shows a NOT IN status filter with its conditional', () => {
    const target = mountChip(
      createFilter({
        attribute: 'ExecutionStatus',
        conditional: 'NOT IN',
        value: '("Terminated", "Canceled")',
      }),
    );

    expect(chipText(target)).toBe(
      'ExecutionStatus NOT IN ("Terminated", "Canceled")',
    );
  });

  it('prefixes a negated status filter with NOT', () => {
    const target = mountChip(
      createFilter({
        attribute: 'ExecutionStatus',
        conditional: 'IN',
        value: '("Terminated", "Canceled")',
        negated: true,
      }),
    );

    expect(chipText(target)).toBe(
      'NOT ExecutionStatus IN ("Terminated", "Canceled")',
    );
  });

  it('opens the editor for a filter it can edit', () => {
    const target = mountChip(
      createFilter({
        attribute: 'WorkflowId',
        conditional: 'STARTS_WITH',
        value: 'abc',
      }),
    );

    openChip(target);

    expect(byTestId('apply-filter-button')).not.toBeNull();
    expect(byTestId('read-only-filter')).toBeNull();
  });

  it('offers Equal to and Not equal to as toggle buttons for a status filter', () => {
    const onUpdate = vi.fn();
    const target = mountChip(
      createFilter({
        attribute: 'ExecutionStatus',
        conditional: '!=',
        value: 'Running',
      }),
      { onUpdate },
    );

    openChip(target);

    const toggle = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent?.trim() === label,
      );

    expect(document.querySelector('[id$="-cond"]')).toBeNull();
    expect(toggle('Not equal to')?.getAttribute('aria-pressed')).toBe('true');
    expect(toggle('Equal to')?.getAttribute('aria-pressed')).toBe('false');

    toggle('Equal to')?.click();
    flushSync();
    byTestId('apply-filter-button')?.click();
    flushSync();

    expect(onUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ conditional: '=', value: 'Running' }),
    );
  });

  it('keeps != on a boolean filter until True or False is picked', () => {
    const onUpdate = vi.fn();
    const target = mountChip(
      createFilter({
        attribute: 'CustomBoolField',
        type: 'Bool',
        conditional: '!=',
        value: 'true',
      }),
      { onUpdate },
    );
    const toggle = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent?.trim() === label,
      );

    expect(chipText(target)).toBe('CustomBoolField != true');

    openChip(target);
    expect(toggle('True')?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle('False')?.getAttribute('aria-pressed')).toBe('false');

    byTestId('apply-filter-button')?.click();
    flushSync();
    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ conditional: '!=', value: 'true' }),
    );

    openChip(target);
    toggle('False')?.click();
    flushSync();
    expect(toggle('False')?.getAttribute('aria-pressed')).toBe('true');

    byTestId('apply-filter-button')?.click();
    flushSync();
    expect(onUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ conditional: '=', value: 'false' }),
    );
  });

  it('marks the value of a boolean filter with = as picked', () => {
    const target = mountChip(
      createFilter({
        attribute: 'CustomBoolField',
        type: 'Bool',
        conditional: '=',
        value: 'true',
      }),
    );
    const toggle = (label: string) =>
      [...document.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent?.trim() === label,
      );

    openChip(target);
    expect(toggle('True')?.getAttribute('aria-pressed')).toBe('true');
    expect(toggle('False')?.getAttribute('aria-pressed')).toBe('false');
  });

  it('only offers Remove for a read-only filter', () => {
    const onRemove = vi.fn();
    const target = mountChip(
      createFilter({
        attribute: 'ExecutionStatus',
        conditional: 'NOT IN',
        value: '("Terminated", "Canceled")',
      }),
      { onRemove, readOnly: true },
    );

    openChip(target);

    expect(byTestId('apply-filter-button')).toBeNull();
    expect(byTestId('read-only-filter')?.textContent).toContain(
      'Filter by ExecutionStatus',
    );
    expect(byTestId('read-only-filter')?.textContent).toContain(
      'Edit the query to change this filter.',
    );

    byTestId('remove-filter-button')?.click();
    flushSync();

    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('offers no Remove for a filter from a query it cannot show', () => {
    const target = mountChip(
      createFilter({
        attribute: 'WorkflowType',
        conditional: '=',
        value: 'a',
        unsupportedQuery: true,
      }),
      { readOnly: true },
    );

    openChip(target);

    expect(byTestId('apply-filter-button')).toBeNull();
    expect(byTestId('remove-filter-button')).toBeNull();
    expect(byTestId('read-only-filter')?.textContent).toContain(
      "The filters can't show this query. Edit the query to change it.",
    );
  });
});
