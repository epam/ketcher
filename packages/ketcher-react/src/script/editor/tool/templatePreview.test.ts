import { Atom, Bond, Render, Struct, Vec2 } from 'ketcher-core';
import Editor from '../Editor';
import locate from './helper/locate';
import TemplatePreview from './templatePreview';

const createChain = () => {
  const struct = new Struct();
  const begin = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(0, 0) }));
  const end = struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(1, 0) }));
  struct.bonds.add(new Bond({ begin, end, type: Bond.PATTERN.TYPE.SINGLE }));
  struct.initHalfBonds();
  struct.initNeighbors();
  struct.markFragments();

  return struct;
};

const createEditor = (struct: Struct) => {
  const render = new Render(document.createElement('div'), {
    width: 500,
    height: 500,
  });
  render.setMolecule(struct);
  render.update(true);

  const editor: Editor = Object.create(Editor.prototype);

  return Object.assign(editor, {
    render,
    event: { showInfo: { dispatch: vi.fn() } },
  });
};

const selectEverything = ({ render }: Editor) =>
  locate.inRectangle(render.ctab, new Vec2(-100, -100), new Vec2(100, 100));

describe('TemplatePreview', () => {
  it('leaves no preview atoms to select after the preview is hidden (#7686)', () => {
    const struct = createChain();
    const editor = createEditor(struct);
    const atomIds = [...struct.atoms.keys()];
    const bondIds = [...struct.bonds.keys()];
    const preview = new TemplatePreview(
      editor,
      { molecule: createChain() },
      null,
    );

    preview.movePreview(
      new PointerEvent('pointermove', { clientX: 300, clientY: 300 }),
    );
    expect(struct.atoms.size).toBe(atomIds.length + 2);

    preview.hidePreview();

    expect([...struct.atoms.keys()]).toEqual(atomIds);
    expect(selectEverything(editor)).toMatchObject({
      atoms: atomIds,
      bonds: bondIds,
    });
  });
});
