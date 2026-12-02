import { vi } from 'vitest';
import { CoreEditor, FlexMode } from 'application/editor';
import { ClearTool } from 'application/editor/tools/Clear';
import {
  coreEditorTheme,
  polymerEditorTheme,
  peptideMonomerItem,
} from '../../../mock-data';
import {
  createPolymerEditorCanvas,
  createRenderersManager,
} from '../../../helpers/dom';
import { Vec2 } from 'domain/entities';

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

describe('Clear Tool', () => {
  let canvas: SVGSVGElement;
  let editor: CoreEditor;

  beforeEach(() => {
    canvas = createPolymerEditorCanvas();
    editor = new CoreEditor({
      theme: coreEditorTheme,
      canvas,
      renderersContainer: createRenderersManager(polymerEditorTheme),
      mode: new FlexMode(),
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should not call clear on transientDrawingView when canvas is already empty', () => {
    const clearSpy = vi.spyOn(editor.transientDrawingView, 'clear');

    // Try to clear empty canvas - verify hasDrawingEntities is false
    expect(editor.drawingEntitiesManager.hasDrawingEntities).toBe(false);

    const clearTool = new ClearTool(editor);

    expect(clearTool).toBeInstanceOf(ClearTool);

    // transientDrawingView.clear should not be called because we return early
    expect(clearSpy).not.toHaveBeenCalled();
  });

  it('should verify hasDrawingEntities is true when entities exist', () => {
    // Add a monomer to the canvas
    const modelChanges = editor.drawingEntitiesManager.addMonomer(
      peptideMonomerItem,
      new Vec2(100, 100),
    );
    editor.renderersContainer.update(modelChanges);

    // Verify entities exist
    expect(editor.drawingEntitiesManager.hasDrawingEntities).toBe(true);
  });
});
