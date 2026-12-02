import {
  Atom,
  Bond,
  Fragment,
  Render,
  ReStruct,
  Struct,
  Vec2,
} from 'ketcher-core';
import type { RenderOptions } from 'ketcher-core';
import type Editor from '../Editor';
import TemplateTool from './template';

const SCALE = 40;

function createTemplate(): Struct {
  const struct = new Struct();
  const frid = struct.frags.add(new Fragment());
  const begin = struct.atoms.add(
    new Atom({ label: 'N', pp: new Vec2(0, 0), fragment: frid }),
  );
  const end = struct.atoms.add(
    new Atom({ label: 'O', pp: new Vec2(1, 0), fragment: frid }),
  );
  struct.bonds.add(new Bond({ begin, end, type: 1 }));
  return struct;
}

function createEditor() {
  const render = new Render(document.createElement('div'), {
    microModeScale: SCALE,
    zoom: 1,
    width: 100,
    height: 100,
  } as RenderOptions);
  const restruct = new ReStruct(new Struct(), render);
  render.ctab = restruct;

  const editor = {
    render,
    selection: vi.fn(),
    update: vi.fn((action) => action),
    hover: vi.fn(),
    struct: () => restruct.molecule,
    findItem: vi.fn(),
    options: () => ({}),
    event: { message: { dispatch: vi.fn() } },
  } as unknown as Editor;

  return { editor, molecule: restruct.molecule };
}

function pointerAt(model: Vec2) {
  return {
    clientX: model.x * SCALE,
    clientY: model.y * SCALE,
    ctrlKey: false,
  } as MouseEvent;
}

describe('TemplateTool click on an empty canvas', () => {
  it('places the template when the item under the cursor was a preview atom removed on mousedown', async () => {
    const { editor, molecule } = createEditor();
    const tool = new TemplateTool(editor, { struct: createTemplate() });
    const preview = tool.templatePreview;
    if (!preview) throw new Error('TemplateTool has no preview');

    let previewShown = true;
    vi.spyOn(preview, 'hidePreview').mockImplementation(() => {
      previewShown = false;
    });
    vi.mocked(editor.findItem).mockImplementation(() =>
      previewShown ? { map: 'atoms', id: 99, dist: 0 } : null,
    );

    const event = pointerAt(new Vec2(5, 5));
    await tool.mousedown(event);
    tool.mouseup(event);

    const labels = [...molecule.atoms.values()].map((atom) => atom.label);
    expect(labels.sort()).toEqual(['N', 'O']);
  });
});
