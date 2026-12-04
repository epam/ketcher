import ReText from 'application/render/restruct/retext';
import type ReStruct from 'application/render/restruct/restruct';
import type { RenderOptions } from 'application/render/render.types';
import { Struct } from 'domain/entities';
import { textToStruct } from 'domain/serializers/ket/fromKet/textToStruct';
import type { KetTextV2Node } from 'domain/serializers/ket/types';

function renderParts(
  parts: KetTextV2Node['paragraphs'][number]['parts'],
  followingParagraphs: KetTextV2Node['paragraphs'] = [],
) {
  const molecule = new Struct();
  textToStruct(
    {
      type: 'text',
      boundingBox: { x: 0, y: 0, width: 10, height: 1 },
      paragraphs: [{ parts }, ...followingParagraphs],
    },
    molecule,
  );
  const item = molecule.texts.get(0);
  if (!item) throw new Error('Text was not imported');
  const rendered: Array<{
    text: string;
    x: number;
    y: number;
    fontSize: number;
    node: SVGElement;
  }> = [];
  const text = vi.fn((_x: number, _y: number, value: string) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    const tspan = document.createElementNS(
      'http://www.w3.org/2000/svg',
      'tspan',
    );
    tspan.setAttribute('dy', '5');
    node.appendChild(tspan);
    const fragment = { text: value, x: 0, y: 0, fontSize: 10, node };
    let height = 10;
    rendered.push(fragment);
    return {
      node,
      attr: vi.fn(function (
        this: unknown,
        attributes: { 'font-size': string | number },
      ) {
        height =
          typeof attributes['font-size'] === 'string'
            ? Number.parseFloat(attributes['font-size'])
            : attributes['font-size'];
        fragment.fontSize = height;
        return this;
      }),
      translateAbs: (x: number, y: number) => {
        fragment.x += x;
        fragment.y += y;
      },
      getBBox: () => ({
        x: fragment.x,
        y: fragment.y - height / 2 + Number(tspan.getAttribute('dy') ?? 0),
        width: value.length * 10,
        height,
      }),
    };
  });
  const options = {
    microModeScale: 1,
    font: 'Arial',
    fontszInPx: 15,
    fontszsubInPx: 10,
  } as RenderOptions;
  const restruct = {
    molecule,
    render: { paper: { text }, ctab: { addReObjectPath: vi.fn() } },
  } as unknown as ReStruct;
  const retext = new ReText(item);
  retext.show(restruct, 0, options);
  return { rendered, retext };
}

describe('rendering imported multiline styled text', () => {
  it('continues styled fragments on the correct lines', () => {
    const { rendered, retext } = renderParts([
      { text: 'first\nsecond' },
      { text: 'b', italic: true },
      { text: '\nformula' },
      { text: '2\n', subscript: true },
      { text: 'weight' },
    ]);

    expect(rendered.map(({ text }) => text)).toEqual([
      'first',
      'second',
      'b',
      'formula',
      '2',
      'weight',
    ]);
    expect(rendered.map(({ x }) => x)).toEqual([0, 0, 60, 0, 70, 0]);
    expect(rendered[1].y).toBe(rendered[2].y);
    expect(rendered[3].y).toBeGreaterThan(rendered[2].y);
    expect(rendered[5].y).toBeGreaterThan(rendered[3].y);
    expect(retext.paths.map((row) => row.length)).toEqual([1, 2, 2, 1]);
    expect(retext.getRelBox(retext.paths).p1.x).toBe(80);
  });

  it('preserves empty lines and line breaks across fragment boundaries', () => {
    const { rendered, retext } = renderParts([
      { text: 'first\r\n\n' },
      { text: 'last\r' },
    ]);

    expect(rendered.map(({ text }) => text)).toEqual([
      'first',
      '\u00a0',
      'last',
      '\u00a0',
    ]);
    const firstY = rendered[0].y;
    expect(rendered.map(({ y }) => y - firstY)).toEqual([0, 15, 30, 45]);
    expect(retext.paths).toHaveLength(4);
  });

  it('keeps single-line fragments adjacent and preserves whitespace', () => {
    const { rendered, retext } = renderParts([
      { text: 'one  ' },
      { text: 'two', bold: true },
    ]);

    expect(rendered.map(({ text, x }) => ({ text, x }))).toEqual([
      { text: 'one\u00a0\u00a0', x: 0 },
      { text: 'two', x: 50 },
    ]);
    expect(rendered[0].y).toBe(rendered[1].y);
    expect(retext.paths).toHaveLength(1);
  });

  it.each([15, 32])(
    'keeps single-line text at the original anchor with font size %i',
    (fontSize) => {
      const { rendered } = renderParts([
        { text: 'TEST', font: { size: fontSize } },
      ]);

      expect(rendered[0].y).toBe(0);
    },
  );

  it('keeps the original anchor for text split into paragraphs', () => {
    const { rendered } = renderParts(
      [{ text: 'name', bold: true }],
      [{ parts: [] }, { parts: [{ text: 'conditions', italic: true }] }],
    );

    expect(rendered.map(({ y }) => y)).toEqual([0, 15, 30]);
  });

  it('does not overlap paragraphs when a later paragraph has a larger font', () => {
    const { retext } = renderParts(
      [{ text: 'small', font: { size: 10 } }],
      [
        { parts: [{ text: 'large', font: { size: 32 } }] },
        { parts: [{ text: 'small again', font: { size: 10 } }] },
      ],
    );

    const boxes = retext.paths.map((row) => retext.getRelBox([row]));
    expect(boxes[1].p0.y).toBeGreaterThanOrEqual(boxes[0].p1.y);
    expect(boxes[2].p0.y).toBeGreaterThanOrEqual(boxes[1].p1.y);
  });

  it('preserves an empty paragraph between differently sized text', () => {
    const { retext } = renderParts(
      [{ text: 'first', font: { size: 32 } }],
      [{ parts: [] }, { parts: [{ text: 'last', font: { size: 32 } }] }],
    );

    const boxes = retext.paths.map((row) => retext.getRelBox([row]));
    expect(boxes[1].p0.y).toBeGreaterThanOrEqual(boxes[0].p1.y);
    expect(boxes[2].p0.y).toBeGreaterThanOrEqual(boxes[1].p1.y);
  });

  it('prevents overlap between paragraphs when text contains an embedded line break', () => {
    const { rendered } = renderParts(
      [{ text: 'first\nsecond', font: { size: 10 } }],
      [{ parts: [{ text: 'large', font: { size: 32 } }] }],
    );

    expect(rendered[2].y - 16).toBeGreaterThanOrEqual(rendered[1].y + 5);
  });

  it('does not overlap when the next line has a larger font', () => {
    const { rendered } = renderParts([
      { text: 'small\n', font: { size: 10 } },
      { text: 'large', font: { size: 32 } },
      { text: 'next', italic: true, font: { size: 32 } },
    ]);

    expect(rendered[1].y - 16).toBeGreaterThanOrEqual(rendered[0].y + 5);
    expect(rendered[2].x).toBe(50);
    expect(rendered[2].y).toBe(rendered[1].y);
  });

  it('uses the text font size for empty lines within a formatted fragment', () => {
    const { rendered } = renderParts([
      { text: 'first\n\nlast', font: { size: 32 } },
    ]);

    expect(rendered[1].text).toBe('\u00a0');
    expect(rendered[1].fontSize).toBe(32);
  });

  it('uses the base font size for blank lines inside subscript text', () => {
    const { rendered } = renderParts([
      { text: '\n\n', subscript: true, font: { size: 32 } },
    ]);

    expect(rendered.map(({ fontSize }) => fontSize)).toEqual([32, 32, 32]);
  });

  it.each([
    { parts: [{ text: 'first\nsecond', font: { size: 15 } }] },
    {
      parts: [
        { text: 'small', font: { size: 10 } },
        { text: 'large\nnext', font: { size: 32 } },
      ],
    },
    {
      parts: [
        { text: 'x', superscript: true, font: { size: 15 } },
        { text: 'normal\nnext', font: { size: 15 } },
      ],
    },
  ])('anchors the visible text at its imported top edge', ({ parts }) => {
    const { retext } = renderParts(parts);

    expect(retext.getRelBox(retext.paths).p0.y).toBe(0);
  });
});
