import { get } from 'svelte/store';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { copyToClipboard } from './copy-to-clipboard';

describe('copyToClipboard', () => {
  const writeText = vi.fn<Clipboard['writeText']>();
  const execCommand = vi.fn<Document['execCommand']>();
  const originalCommand = Object.getOwnPropertyDescriptor(
    document,
    'execCommand',
  );

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    document.execCommand = execCommand;
    execCommand.mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetAllMocks();
    if (originalCommand) {
      Object.defineProperty(document, 'execCommand', originalCommand);
    } else {
      Reflect.deleteProperty(document, 'execCommand');
    }
  });

  it('uses the Clipboard API in a secure context and resets copied', async () => {
    const { copy, copied } = copyToClipboard(100);
    await copy(new Event('click'), 'hello');

    expect(writeText).toHaveBeenCalledWith('hello');
    expect(execCommand).not.toHaveBeenCalled();
    expect(get(copied)).toBe(true);
    vi.advanceTimersByTime(100);
    expect(get(copied)).toBe(false);
  });

  it('copies selected text without the Clipboard API and restores focus', async () => {
    vi.stubGlobal('isSecureContext', false);
    vi.stubGlobal('navigator', {});
    const button = document.createElement('button');
    document.body.append(button);
    button.focus();
    const { copy, copied } = copyToClipboard();
    execCommand.mockImplementationOnce(() => {
      const field = document.querySelector('textarea');
      expect(document.activeElement).toBe(field);
      return (
        field?.value.substring(field.selectionStart, field.selectionEnd) ===
        'hello'
      );
    });

    try {
      await copy(new Event('click'), 'hello');

      expect(execCommand).toHaveBeenCalledWith('copy');
      expect(get(copied)).toBe(true);
      expect(document.querySelector('textarea')).toBeNull();
      expect(document.activeElement).toBe(button);
    } finally {
      button.remove();
    }
  });

  it('logs an error and leaves copied false when both methods fail', async () => {
    writeText.mockRejectedValueOnce(new Error('Denied'));
    execCommand.mockReturnValueOnce(false);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { copy, copied } = copyToClipboard();
    await copy(new Event('click'), 'hello');

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(error).toHaveBeenCalledOnce();
    expect(get(copied)).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('falls back when writeText rejects', async () => {
    writeText.mockRejectedValueOnce(new Error('Denied'));
    const { copy, copied } = copyToClipboard();
    await copy(new Event('click'), 'hello');

    expect(writeText).toHaveBeenCalledWith('hello');
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(get(copied)).toBe(true);
  });

  it.each(['dialog', 'div'] as const)(
    'attaches the fallback field next to the focused element inside a %s',
    async (tag) => {
      vi.stubGlobal('isSecureContext', false);
      vi.stubGlobal('navigator', {});
      const container = document.createElement(tag);
      const button = document.createElement('button');
      container.append(button);
      document.body.append(container);
      if (tag === 'dialog') container.setAttribute('open', '');
      button.focus();
      let parent: HTMLElement | null | undefined;
      execCommand.mockImplementationOnce(() => {
        parent = document.querySelector('textarea')?.parentElement;
        return true;
      });
      const { copy, copied } = copyToClipboard();

      try {
        await copy(new Event('click'), 'hello');

        expect(execCommand).toHaveBeenCalledWith('copy');
        expect(parent).toBe(container);
        expect(get(copied)).toBe(true);
        expect(document.querySelector('textarea')).toBeNull();
        expect(document.activeElement).toBe(button);
      } finally {
        container.remove();
      }
    },
  );

  it('attaches the fallback field to the body without a focused element', async () => {
    vi.stubGlobal('isSecureContext', false);
    vi.stubGlobal('navigator', {});
    (document.activeElement as HTMLElement | null)?.blur();
    let parent: HTMLElement | null | undefined;
    execCommand.mockImplementationOnce(() => {
      parent = document.querySelector('textarea')?.parentElement;
      return true;
    });
    const { copy } = copyToClipboard();

    await copy(new Event('click'), 'hello');

    expect(parent).toBe(document.body);
  });

  it('logs an error and restores focus when the fallback fails inside a dialog', async () => {
    vi.stubGlobal('isSecureContext', false);
    vi.stubGlobal('navigator', {});
    const dialog = document.createElement('dialog');
    const button = document.createElement('button');
    dialog.append(button);
    document.body.append(dialog);
    dialog.setAttribute('open', '');
    button.focus();
    execCommand.mockReturnValueOnce(false);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { copy, copied } = copyToClipboard();

    try {
      await copy(new Event('click'), 'hello');

      expect(error).toHaveBeenCalledOnce();
      expect(get(copied)).toBe(false);
      expect(document.querySelector('textarea')).toBeNull();
      expect(document.activeElement).toBe(button);
    } finally {
      dialog.remove();
    }
  });
});
