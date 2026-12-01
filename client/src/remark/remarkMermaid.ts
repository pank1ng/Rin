import type { Plugin } from 'unified';
import type { Content, Root } from 'mdast';

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function processNode(child: Content, index: number, siblings: Content[]) {
  if (child.type !== 'code') {
    if ('children' in child) {
      child.children.map(processNode);
    }
    return;
  }
  const { lang, value } = child;
  if (lang !== 'mermaid') return;
  const escapedValue = escapeHtml(value);
  siblings[index] = {
    type: 'html',
    value: `
    <pre class="mermaid_default dark:hidden">${escapedValue}</pre>
    <pre class="mermaid_dark dark:block hidden">${escapedValue}</pre>
    `
  }
}

const remarkMermaid: Plugin<[], Root> = () => (root: Root) => {
  root.children.map(processNode)
};

export default remarkMermaid;
