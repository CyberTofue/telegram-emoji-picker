import { memo } from 'react';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfm } from 'micromark-extension-gfm';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import ASTRenderer from './ast-renderer';
import type { MarkdownProps } from './types';
import { getKeyFromMarkdown, resolveReference } from './utils';

const Markdown = memo(
  ({
    markdown,
    debug,
    renderRules,
    listBulletStyle,
    styles,
    mergeStyle,
    customBulletElement,
    onLinkPress,
    extensions = [],
  }: MarkdownProps) => {
    const tree = fromMarkdown(markdown, {
      extensions: [gfm()],
      mdastExtensions: [
        gfmFromMarkdown(),
        resolveReference(),
        getKeyFromMarkdown(),
        ...extensions,
      ],
    });

    const renderer = new ASTRenderer({
      renderRules,
      debug,
      styles,
      mergeStyle,
      listBulletStyle,
      customBulletElement,
      onLinkPress,
    });

    return renderer.render(tree);
  }
);

Markdown.displayName = 'Markdown';
export default Markdown;
