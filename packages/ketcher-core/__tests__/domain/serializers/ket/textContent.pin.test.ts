import { KetSerializer } from 'domain/serializers';
import { convertDraftToLexical } from 'domain/serializers/ket/fromKet/draftToLexical';
import { CoreEditor } from 'application/editor';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';

// Pins the text-content format (Lexical JSON in Text.content) as the KET
// reader builds it and the KET writer reads it back.

const POS = [
  { x: 1, y: -2, z: 0 },
  { x: 1, y: -3, z: 0 },
  { x: 4, y: -3, z: 0 },
  { x: 4, y: -2, z: 0 },
];

const lexicalText = (
  text: string,
  format: number,
  style: string,
  extra: Record<string, unknown> = {},
) => ({
  detail: 0,
  format,
  mode: 'normal',
  style,
  text,
  type: 'text',
  version: 1,
  ...extra,
});

const lexicalState = (children: unknown[], paragraphFormat = '') => ({
  root: {
    children: [
      {
        children,
        direction: 'ltr',
        format: paragraphFormat,
        indent: 0,
        type: 'paragraph',
        version: 1,
        textFormat: 0,
        textStyle: '',
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    type: 'root',
    version: 1,
  },
});

describe('text content conversion in KET read and write', () => {
  const canvas = createPolymerEditorCanvas();
  // @ts-expect-error TS6133: Instantiated for side effects (singleton registration)
  const _editor = new CoreEditor({
    canvas,
    theme: {},
    renderersContainer: createRenderersManager(),
  });
  const serializer = new KetSerializer();

  function roundTrip(textNode: unknown) {
    const ket = JSON.stringify({
      root: { nodes: [{ $ref: 'mol0' }, textNode] },
      mol0: { type: 'molecule', atoms: [], bonds: [] },
    });
    const struct = serializer.deserialize(ket);
    const texts = Array.from(struct.texts.values());
    expect(texts).toHaveLength(1);
    const written = JSON.parse(serializer.serialize(struct));
    return {
      content: JSON.parse(texts[0].content),
      writtenNode: written.root.nodes.find(
        (node: { type?: string }) => node.type === 'text',
      ),
    };
  }

  it('reads legacy Draft.js styles into Lexical format bits and font-size style, and writes them as KET v2 parts', () => {
    const draftContent = {
      blocks: [
        {
          key: 'a',
          text: 'Bold Ital SubSup big',
          type: 'unstyled',
          depth: 0,
          inlineStyleRanges: [
            { offset: 0, length: 4, style: 'BOLD' },
            { offset: 5, length: 4, style: 'ITALIC' },
            { offset: 10, length: 3, style: 'SUBSCRIPT' },
            { offset: 13, length: 3, style: 'SUPERSCRIPT' },
            { offset: 17, length: 3, style: 'CUSTOM_FONT_SIZE_20px' },
          ],
          entityRanges: [],
          data: {},
        },
      ],
      entityMap: {},
    };

    const { content, writtenNode } = roundTrip({
      type: 'text',
      data: {
        content: JSON.stringify(draftContent),
        position: { x: 1, y: -2, z: 0 },
        pos: POS,
      },
    });

    const legacyText = (text: string, format: number, style = '') => ({
      type: 'text',
      text,
      format,
      style,
      version: 1,
    });
    expect(content).toEqual({
      root: {
        type: 'root',
        version: 1,
        children: [
          {
            type: 'paragraph',
            version: 1,
            children: [
              legacyText('Bold', 1),
              legacyText(' ', 0),
              legacyText('Ital', 2),
              legacyText(' ', 0),
              legacyText('Sub', 32),
              legacyText('Sup', 64),
              legacyText(' ', 0),
              legacyText('big', 0, 'font-size:20px;'),
            ],
          },
        ],
      },
    });
    expect(writtenNode).toEqual({
      type: 'text',
      boundingBox: { x: 1, y: -2, width: 3, height: 1 },
      paragraphs: [
        {
          parts: [
            { text: 'Bold', bold: true },
            { text: ' ' },
            { text: 'Ital', italic: true },
            { text: ' ' },
            { text: 'Sub', subscript: true },
            { text: 'Sup', superscript: true },
            { text: ' ' },
            { text: 'big', font: { size: 20 } },
          ],
        },
      ],
    });
  });

  it('reads KET v2 parts into Lexical content and writes the same parts back', () => {
    const { content, writtenNode } = roundTrip({
      type: 'text',
      boundingBox: { x: 1, y: -2, z: 0, width: 3, height: 1 },
      paragraphs: [
        {
          alignment: 'center',
          parts: [
            { text: 'B', bold: true },
            { text: 'I', italic: true },
            { text: 'S', subscript: true },
            { text: 'P', superscript: true },
            {
              text: 'F',
              font: { size: 14, family: 'Arial' },
              color: '#ff0000',
            },
          ],
        },
      ],
    });

    expect(content).toEqual(
      lexicalState(
        [
          lexicalText('B', 1, ''),
          lexicalText('I', 2, ''),
          lexicalText('S', 32, ''),
          lexicalText('P', 64, ''),
          lexicalText('F', 0, 'font-size: 14px; color: #ff0000', {
            font: 'Arial',
          }),
        ],
        'center',
      ),
    );
    // Paragraph alignment is stored in Lexical's paragraph format but the
    // writer does not read it back today.
    expect(writtenNode).toEqual({
      type: 'text',
      boundingBox: { x: 1, y: -2, width: 3, height: 1 },
      paragraphs: [
        {
          parts: [
            { text: 'B', bold: true },
            { text: 'I', italic: true },
            { text: 'S', subscript: true },
            { text: 'P', superscript: true },
            {
              text: 'F',
              font: { family: 'Arial', size: 14 },
              color: '#ff0000',
            },
          ],
          indent: 0,
        },
      ],
      indent: 0,
    });
  });

  it('keeps old-wrapper text content that is already Lexical unchanged and writes it as KET v2', () => {
    const lexical = lexicalState([
      lexicalText('Bi', 3, ''),
      lexicalText('x', 32, 'font-size: 12px'),
    ]);

    const { content, writtenNode } = roundTrip({
      type: 'text',
      data: {
        content: JSON.stringify(lexical),
        position: { x: 1, y: -2, z: 0 },
        pos: POS,
      },
    });

    expect(content).toEqual(lexical);
    expect(writtenNode).toEqual({
      type: 'text',
      boundingBox: { x: 1, y: -2, width: 3, height: 1 },
      paragraphs: [
        {
          parts: [
            { text: 'Bi', bold: true, italic: true },
            { text: 'x', subscript: true, font: { size: 12 } },
          ],
          indent: 0,
        },
      ],
      indent: 0,
    });
  });
});

describe('convertDraftToLexical', () => {
  it('converts one block with overlapping styles into Lexical text nodes with format bits and font-size style', () => {
    const lexical = convertDraftToLexical({
      blocks: [
        {
          text: 'abcdef',
          type: 'unstyled',
          inlineStyleRanges: [
            { offset: 0, length: 3, style: 'BOLD' },
            { offset: 2, length: 2, style: 'ITALIC' },
            { offset: 4, length: 1, style: 'SUPERSCRIPT' },
            { offset: 5, length: 1, style: 'SUBSCRIPT' },
            { offset: 5, length: 1, style: 'CUSTOM_FONT_SIZE_9px' },
          ],
        },
      ],
    });

    const node = (text: string, format: number, style = '') => ({
      type: 'text',
      text,
      format,
      style,
      version: 1,
    });
    expect(lexical).toEqual({
      root: {
        type: 'root',
        version: 1,
        children: [
          {
            type: 'paragraph',
            version: 1,
            children: [
              node('ab', 1),
              node('c', 3),
              node('d', 2),
              node('e', 64),
              node('f', 32, 'font-size:9px;'),
            ],
          },
        ],
      },
    });
  });
});
