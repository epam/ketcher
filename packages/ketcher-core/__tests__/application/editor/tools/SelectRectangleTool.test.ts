import { vi } from 'vitest';
import { CoreEditor, FlexMode } from 'application/editor';
import { PeptideRenderer } from 'application/render/renderers/PeptideRenderer';
import {
  coreEditorTheme,
  getFinishedPolymerBond,
  peptideMonomerItem,
  polymerEditorTheme,
} from '../../../mock-data';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { SelectRectangle } from 'application/editor/tools/select/SelectRectangle';
import { Vec2 } from 'domain/entities/vec2';
import { BaseMonomerRenderer } from 'application/render/renderers';

vi.mock('d3', () => {
  return {
    brush() {
      return {
        on() {},
      };
    },
    select() {
      return {
        call() {
          return this;
        },
        insert() {
          return this;
        },
        select() {
          return this;
        },
        selectAll() {
          return this;
        },
        selectChildren() {
          return this;
        },
        remove() {
          return this;
        },
        attr() {
          return this;
        },
        style() {
          return this;
        },
        on() {
          return this;
        },
        append() {
          return this;
        },
        raise() {
          return this;
        },
        data() {
          return this;
        },
        text() {
          return this;
        },
        node() {
          return {
            getBBox() {
              return {};
            },
            getBoundingClientRect() {
              return {};
            },
          };
        },
      };
    },
    ZoomTransform: vi.fn().mockImplementation(function () {
      return { invertX() {}, invertY() {} };
    }),
    zoom() {
      return {
        extent() {
          return this;
        },
        scaleExtent() {
          return this;
        },
        wheelDelta() {
          return this;
        },
        filter() {
          return this;
        },
        on() {
          return this;
        },
      };
    },
  };
});

globalThis.ResizeObserver = vi.fn().mockImplementation(() => ({
  observe: vi.fn(),
  unobserve: vi.fn(),
  disconnect: vi.fn(),
}));

describe('Select Rectangle Tool', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should select drawing entity on mousedown', () => {
    createPolymerEditorCanvas();

    const polymerBond = getFinishedPolymerBond(0, 0, 10, 10);
    const event = {
      target: {
        __data__: polymerBond.renderer,
      },
    } as MouseEvent;
    const selectRectangleTool = new SelectRectangle(
      new CoreEditor({
        theme: coreEditorTheme,
        canvas: createPolymerEditorCanvas(),
        renderersContainer: createRenderersManager(polymerEditorTheme),
        mode: new FlexMode(),
      }),
    );

    expect(polymerBond.selected).toBeFalsy();
    selectRectangleTool.mousedown(event);
    expect(polymerBond.selected).toBeTruthy();
  });

  it('should move selected entity', () => {
    const canvas: SVGSVGElement = createPolymerEditorCanvas();
    const mode = new FlexMode();
    const editor = new CoreEditor({
      theme: coreEditorTheme,
      canvas,
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode,
    });
    const onMove = vi.fn();

    vi.spyOn(BaseMonomerRenderer.prototype, 'moveSelection').mockImplementation(
      onMove,
    );
    vi.spyOn(PeptideRenderer.prototype, 'drawSelection').mockImplementation(
      () => {},
    );
    vi.spyOn(
      BaseMonomerRenderer.prototype,
      'redrawEnumeration',
    ).mockImplementation(() => {});
    const fn = vi
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((func) => {
        func(0);
        return 0;
      });
    // TODO: Probably mock Editor/TransientDrawingView better
    editor.transientDrawingView.update = vi.fn();

    const modelChanges = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(0, 0),
    );

    editor.renderersContainer.update(modelChanges);

    const peptide = Array.from(editor.drawingEntitiesManager.monomers)[0][1];
    const selectRectangleTool = new SelectRectangle(editor);

    const initialPosition = peptide.position;
    const event = {
      target: {
        __data__: peptide.renderer,
      },
      pageX: initialPosition.x,
      pageY: initialPosition.y,
    } as MouseEvent;

    editor.drawingEntitiesManager.selectDrawingEntity(peptide);
    selectRectangleTool.mousedown(event);
    editor.lastCursorPositionOfCanvas.x = initialPosition.x + 100;
    editor.lastCursorPositionOfCanvas.y = initialPosition.y + 100;

    const moveEvent = new MouseEvent('mousemove');

    selectRectangleTool.mousemove(moveEvent);
    selectRectangleTool.mouseup(event);

    expect(onMove).toHaveBeenCalled();
    fn.mockRestore();
  });

  it('should select monomer and start moving when Ctrl is held before mousedown in flex mode', () => {
    const editor = new CoreEditor({
      theme: coreEditorTheme,
      canvas: createPolymerEditorCanvas(),
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode: new FlexMode(),
    });
    const modelChanges = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(0, 0),
    );
    editor.renderersContainer.update(modelChanges);
    const peptide = Array.from(editor.drawingEntitiesManager.monomers)[0][1];
    const selectRectangleTool = new SelectRectangle(editor);
    const event = {
      target: {
        __data__: peptide.renderer,
      },
      ctrlKey: true,
    } as MouseEvent;

    selectRectangleTool.mousedown(event);

    expect(peptide.selected).toBeTruthy();
    expect(selectRectangleTool.mode).toBe('moving');
  });
});
