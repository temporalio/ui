export const truncateRenderedText = (
  root: HTMLElement,
  maxLength: number,
): void => {
  if ((root.textContent ?? '').length <= maxLength) {
    return;
  }

  const walker = root.ownerDocument.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT,
  );
  let visibleLength = 0;

  while (walker.nextNode()) {
    const textNode = walker.currentNode as Text;
    if (visibleLength + textNode.length < maxLength) {
      visibleLength += textNode.length;
      continue;
    }

    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.setStart(textNode, maxLength - visibleLength);
    range.deleteContents();
    textNode.appendData('…');
    return;
  }
};
