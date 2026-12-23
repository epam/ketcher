import { KetcherLogger } from 'utilities';

export interface SerializedTextNode {
  detail?: number;
  format: number;
  mode?: string;
  style: string;
  text: string;
  type: string;
  version?: number;
  font?: string;
}

export interface SerializedParagraphNode {
  children: Array<SerializedTextNode | { type: string }>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
  textFormat?: number;
  textStyle?: string;
}

export interface SerializedRootNode {
  children: Array<SerializedParagraphNode>;
  direction?: string;
  format?: string | number;
  indent?: number;
  type: string;
  version?: number;
}

export interface SerializedEditorState {
  root: SerializedRootNode;
}

export interface TextNodeStyles {
  'font-size'?: string;
  'font-weight'?: string;
  'font-style'?: string;
  shiftY?: number;
}

const BOLD_FLAG = 1;
const ITALIC_FLAG = 2;
const SUBSCRIPT_FLAG = 32;
const SUPERSCRIPT_FLAG = 64;

export function normalizeTextWhitespace(text: string): string {
  return text
    .split(/([^\S\r\n]+)/)
    .map((part, index) =>
      index % 2 === 1 ? '\u00a0'.repeat(part.length) : part,
    )
    .join('');
}

export function getTextContentRows(
  content: string,
): SerializedTextNode[][] | null {
  let editorState: SerializedEditorState | undefined;

  try {
    if (content) {
      const parsed = JSON.parse(content);

      if (parsed?.root) {
        editorState = parsed as SerializedEditorState;
      } else {
        KetcherLogger.warn(
          'Unsupported editor state format in text content; expected Lexical JSON.',
        );
      }
    }
  } catch (error) {
    KetcherLogger.error('textContent.ts::getTextContentRows', error);
  }

  if (!editorState?.root) {
    return null;
  }

  return editorState.root.children
    .filter((child) => child.type === 'paragraph')
    .map((paragraph) =>
      paragraph.children.filter(
        (child): child is SerializedTextNode => child.type === 'text',
      ),
    );
}

export function getTextNodeStyles(
  textNode: SerializedTextNode,
  fontSizeInPx: number,
  subFontSizeInPx: number,
): TextNodeStyles {
  const styles: TextNodeStyles = {};
  const format = textNode.format || 0;

  let customFontSize: number | undefined;
  if (textNode.style) {
    const fontSizeMatch = /font-size:\s*(\d+(?:\.\d+)?)px/.exec(textNode.style);
    if (fontSizeMatch) {
      customFontSize = Number.parseFloat(fontSizeMatch[1]);
      styles['font-size'] = customFontSize + 'px';
    }
  }

  if (format & BOLD_FLAG) {
    styles['font-weight'] = 'bold';
  }

  if (format & ITALIC_FLAG) {
    styles['font-style'] = 'italic';
  }

  const fontsz = customFontSize ?? fontSizeInPx;
  const fontszsub = (customFontSize ?? subFontSizeInPx) * 0.5;

  if (format & SUBSCRIPT_FLAG) {
    styles['font-size'] = fontszsub + 'px';
    styles.shiftY = fontsz / 4;
  }

  if (format & SUPERSCRIPT_FLAG) {
    styles['font-size'] = fontszsub + 'px';
    styles.shiftY = -fontsz / 3;
  }

  return styles;
}
