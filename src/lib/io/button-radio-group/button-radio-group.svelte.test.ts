import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';

import ButtonRadioGroupHarness from './button-radio-group.harness.test.svelte';

let component: ReturnType<typeof mount> | undefined;

const mountButtonRadioGroup = (props: Record<string, unknown> = {}) => {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const harnessProps = $state({ value: 'list', ...props });
  component = mount(ButtonRadioGroupHarness, {
    target,
    props: harnessProps,
  });
  flushSync();
  const radios = Array.from(
    target.querySelectorAll<HTMLInputElement>('input[type=radio]'),
  );
  return { target, radios, harnessProps };
};

afterEach(() => {
  if (component) {
    unmount(component);
  }
  component = undefined;
  document.body.innerHTML = '';
});

describe('ButtonRadioGroup', () => {
  it('renders a labelled radiogroup fieldset', () => {
    const { target } = mountButtonRadioGroup();
    const group = target.querySelector('[role=radiogroup]');

    expect(group?.tagName).toBe('FIELDSET');
    expect(group?.getAttribute('aria-label')).toBe('View');
  });

  it('checks the radio matching the value', () => {
    const { radios } = mountButtonRadioGroup();

    expect(radios.map((radio) => radio.checked)).toEqual([true, false, false]);
  });

  it('shares one name across its radios', () => {
    const { radios } = mountButtonRadioGroup({ name: 'view' });

    expect(radios.every((radio) => radio.name === 'view')).toBe(true);
  });

  it('generates a shared name when none is given', () => {
    const { radios } = mountButtonRadioGroup();
    const [firstRadio, ...otherRadios] = radios;

    expect(firstRadio.name).not.toBe('');
    expect(otherRadios.every((radio) => radio.name === firstRadio.name)).toBe(
      true,
    );
  });

  it('updates the bound value when an option is clicked', () => {
    const { radios, harnessProps } = mountButtonRadioGroup();

    radios[2].click();
    flushSync();

    expect(harnessProps.value).toBe('calendar');
    expect(radios.map((radio) => radio.checked)).toEqual([false, false, true]);
  });

  it('follows value changes from outside', () => {
    const { radios, harnessProps } = mountButtonRadioGroup();

    harnessProps.value = 'grid';
    flushSync();

    expect(radios.map((radio) => radio.checked)).toEqual([false, true, false]);
  });

  it('disables every option when the group is disabled', () => {
    const { radios } = mountButtonRadioGroup({ disabled: true });

    expect(radios.every((radio) => radio.matches(':disabled'))).toBe(true);
  });

  it('disables a single option', () => {
    const { radios } = mountButtonRadioGroup({ disabledOption: 'grid' });

    expect(radios.map((radio) => radio.matches(':disabled'))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('labels icon-only options through the input', () => {
    const { radios } = mountButtonRadioGroup();

    expect(radios[2].getAttribute('aria-label')).toBe('Calendar');
  });
});
