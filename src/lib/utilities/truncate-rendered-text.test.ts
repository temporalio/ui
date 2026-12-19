import { describe, expect, it } from 'vitest';

import { truncateRenderedText } from './truncate-rendered-text';

const render = (html: string) => {
  const root = document.createElement('main');
  root.innerHTML = html;
  return root;
};

describe('truncateRenderedText', () => {
  it('leaves text that fits unchanged', () => {
    const html = '<p>FetchReport • <strong>done</strong></p>';
    const root = render(html);

    truncateRenderedText(root, 120);

    expect(root.innerHTML).toBe(html);
  });

  it('leaves a short label with a very long URL unchanged', () => {
    const url = `https://example.test/reports/${'segment/'.repeat(16)}`;
    const html = `<p>FetchReport • <a href="${url}">Activity logs</a></p>`;
    const root = render(html);

    truncateRenderedText(root, 120);

    expect(root.innerHTML).toBe(html);
    expect(root.querySelector('a')?.getAttribute('href')).toBe(url);
  });

  it('cuts a long label inside a link and keeps the link', () => {
    const url = 'https://example.test/logs';
    const root = render(
      `<p>FetchReport • <a href="${url}">${'Activity logs '.repeat(20)}</a></p>`,
    );

    truncateRenderedText(root, 120);

    const link = root.querySelector('a');
    expect(link?.getAttribute('href')).toBe(url);
    expect(link?.textContent?.endsWith('…')).toBe(true);
    expect(root.textContent).toHaveLength(121);
  });

  it('leaves no empty link when the cut falls at the start of a link', () => {
    const root = render(
      '<p>FetchReport • <a href="https://example.test">logs</a></p>',
    );

    truncateRenderedText(root, 'FetchReport • '.length);

    expect(root.querySelector('a')).toBeNull();
    expect(root.textContent).toBe('FetchReport • …');
  });

  it('keeps bold formatting and the link when cutting inside them', () => {
    const url = 'https://example.test/logs';
    const root = render(
      `<p>FetchReport • <strong>bold <a href="${url}">link text</a></strong> after</p>`,
    );

    truncateRenderedText(root, 'FetchReport • bold link'.length);

    const link = root.querySelector('strong > a');
    expect(link?.getAttribute('href')).toBe(url);
    expect(link?.textContent).toBe('link…');
    expect(root.textContent).toBe('FetchReport • bold link…');
  });

  it('keeps the full href of a URL containing parentheses', () => {
    const url = 'https://example.test/wiki/Report_(2024)';
    const root = render(
      `<p>FetchReport • <a href="${url}">${'x'.repeat(200)}</a></p>`,
    );

    truncateRenderedText(root, 120);

    expect(root.querySelector('a')?.getAttribute('href')).toBe(url);
  });
});
