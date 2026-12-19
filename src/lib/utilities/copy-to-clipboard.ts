import { type Writable, writable } from 'svelte/store';

const copyWithTextArea = (content: string): void => {
  const previous = document.activeElement;
  const textarea = document.createElement('textarea');
  textarea.value = content;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  // Attach next to the focused element: anything outside an open modal dialog is
  // inert, and moving focus out of a maximized block would collapse it.
  const host =
    previous instanceof Element && previous !== document.body
      ? previous.parentElement
      : null;
  (host ?? document.body).append(textarea);

  try {
    textarea.focus();
    textarea.select();
    if (!document.execCommand('copy')) {
      throw new Error('Failed to copy text to clipboard');
    }
  } finally {
    textarea.remove();
    if (previous instanceof HTMLElement) previous.focus();
  }
};

export const copyTextToClipboard = async (content: string): Promise<void> => {
  if (window.isSecureContext && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(content);
      return;
    } catch {
      return copyWithTextArea(content);
    }
  }

  copyWithTextArea(content);
};

type CopiedToClipboardReturnValue = {
  copy: (event: Event, content: string) => Promise<void>;
  copied: Writable<boolean>;
};

export const copyToClipboard = (
  timeout = 2000,
): CopiedToClipboardReturnValue => {
  const copied = writable(false);

  const copy = async (event: Event, content: string) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await copyTextToClipboard(content);
      copied.set(true);
      setTimeout(() => {
        copied.set(false);
      }, timeout);
    } catch (error) {
      console.error(error);
    }
  };

  return { copy, copied };
};
