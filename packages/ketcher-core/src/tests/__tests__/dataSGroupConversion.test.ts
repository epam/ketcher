import { vi } from 'vitest';
import { Atom, Bond, SGroup, Struct, Vec2 } from 'domain/entities';
import { CoreEditor } from 'application/editor';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { notifyRenderComplete } from 'application/render/notifyRenderComplete';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../__tests__/helpers/dom';

function createStructWithSGroup(type = SGroup.TYPES.MUL) {
  const struct = new Struct();
  const firstAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(0, 0) }),
  );
  const secondAtomId = struct.atoms.add(
    new Atom({ label: 'C', pp: new Vec2(1, 0) }),
  );
  struct.bonds.add(
    new Bond({
      begin: firstAtomId,
      end: secondAtomId,
      type: Bond.PATTERN.TYPE.SINGLE,
    }),
  );
  const sgroup = new SGroup(type);
  sgroup.data.fieldName = 'FieldName';
  sgroup.data.fieldValue = 'Value';
  const sgroupId = struct.sgroups.add(sgroup);
  struct.atomAddToSGroup(sgroupId, firstAtomId);
  struct.atomAddToSGroup(sgroupId, secondAtomId);
  struct.markFragments();

  return { struct, sgroup };
}

describe('macro data S-group conversion', () => {
  let editor: CoreEditor;
  let canvas: SVGSVGElement;
  const originalGetBBox = Object.getOwnPropertyDescriptor(
    SVGElement.prototype,
    'getBBox',
  );

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    Object.defineProperty(SVGElement.prototype, 'getBBox', {
      configurable: true,
      value: vi.fn(() => ({ x: 0, y: 0, width: 10, height: 10 })),
    });
  });

  afterEach(() => {
    editor.destroy();
    canvas.remove();
    notifyRenderComplete.cancel();
    vi.restoreAllMocks();
    if (originalGetBBox) {
      Object.defineProperty(SVGElement.prototype, 'getBBox', originalGetBBox);
    } else {
      Reflect.deleteProperty(SVGElement.prototype, 'getBBox');
    }
  });

  it.each([true, false])(
    'converts detached data S-groups into selectable rendered values (absolute=%s)',
    (absolute) => {
      editor = new CoreEditor({
        canvas,
        theme: {},
        renderersContainer: createRenderersManager(),
      });
      const { struct, sgroup } = createStructWithSGroup(SGroup.TYPES.DAT);
      sgroup.data.absolute = absolute;
      sgroup.pp = new Vec2(2, 2);
      const { modelChanges } =
        MacromoleculesConverter.convertStructToDrawingEntities(
          struct,
          editor.drawingEntitiesManager,
        );

      editor.renderersContainer.update(modelChanges);

      const valueElement = canvas.querySelector('[data-label-text="Value"]');
      expect(valueElement).toBeTruthy();
      expect(
        [...editor.renderersContainer.sgroups.values()][0].labelTooltipText,
      ).toBe('FieldName=Value');

      const sgroupDrawingEntity = [
        ...editor.drawingEntitiesManager.sgroups.values(),
      ][0];
      expect(sgroupDrawingEntity.isSelectableDataSGroup).toBe(true);
      expect(editor.drawingEntitiesManager.allEntitiesArray).toContain(
        sgroupDrawingEntity,
      );
      expect(sgroup.pp).toEqual(new Vec2(2, 2));
    },
  );

  it('should keep attached macro data S-group field values non-selectable', () => {
    editor = new CoreEditor({
      canvas,
      theme: {},
      renderersContainer: createRenderersManager(),
    });
    const { struct, sgroup } = createStructWithSGroup(SGroup.TYPES.DAT);
    sgroup.data.attached = true;
    const { modelChanges } =
      MacromoleculesConverter.convertStructToDrawingEntities(
        struct,
        editor.drawingEntitiesManager,
      );

    editor.renderersContainer.update(modelChanges);

    const sgroupDrawingEntity = [
      ...editor.drawingEntitiesManager.sgroups.values(),
    ][0];
    expect(sgroupDrawingEntity.isSelectableDataSGroup).toBe(false);
    const attachedValueElements = Array.from(
      canvas.querySelectorAll<SVGElement & { __data__?: unknown }>(
        '[data-label-text="Value"]',
      ),
    );
    expect(attachedValueElements).toHaveLength(2);
    expect(
      attachedValueElements.every((element) => element.__data__ === undefined),
    ).toBe(true);
    expect(editor.drawingEntitiesManager.allEntitiesArray).not.toContain(
      sgroupDrawingEntity,
    );
  });
});
