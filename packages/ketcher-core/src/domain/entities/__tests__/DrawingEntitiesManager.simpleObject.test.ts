import { type Mock } from 'vitest';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { SimpleObject, SimpleObjectMode } from '../simpleObject';
import { SimpleObject as CoreSimpleObject } from '../CoreSimpleObject';
import { Struct } from '../struct';
import { Vec2 } from '../vec2';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

const structWithShapes = () => {
  const struct = new Struct();
  struct.simpleObjects.add(
    new SimpleObject({
      mode: SimpleObjectMode.rectangle,
      pos: [new Vec2(1, 2), new Vec2(3, 5)],
    }),
  );
  struct.simpleObjects.add(
    new SimpleObject({
      mode: SimpleObjectMode.line,
      pos: [new Vec2(-1, 0), new Vec2(4, 4)],
    }),
  );

  return struct;
};

const shapeGeometry = (shapes: Iterable<{ mode: string; pos: Vec2[] }>) =>
  [...shapes].map(({ mode, pos }) => ({
    mode,
    pos: pos.map(({ x, y }) => ({ x, y })),
  }));

const renderersManager = {
  addSimpleObject: vi.fn(),
  deleteSimpleObject: vi.fn(),
  redrawDrawingEntity: vi.fn(),
  reinitializeViewModel: vi.fn(),
  runPostRenderMethods: vi.fn(),
};

describe('DrawingEntitiesManager simple objects', () => {
  beforeEach(() => {
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { initialize: () => {} },
    });
  });

  it('converts struct shapes to drawing entities and keeps them out of the hidden entities', () => {
    const manager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithShapes(),
      manager,
    );

    expect(shapeGeometry(manager.simpleObjects.values())).toEqual([
      {
        mode: SimpleObjectMode.rectangle,
        pos: [
          { x: 1, y: 2 },
          { x: 3, y: 5 },
        ],
      },
      {
        mode: SimpleObjectMode.line,
        pos: [
          { x: -1, y: 0 },
          { x: 4, y: 4 },
        ],
      },
    ]);
    expect(manager.micromoleculesHiddenEntities.simpleObjects.size).toBe(0);
  });

  it('converts drawing entities back to struct shapes without duplicates', () => {
    const manager = new DrawingEntitiesManager();
    const source = structWithShapes();
    MacromoleculesConverter.convertStructToDrawingEntities(source, manager);

    const struct = new Struct();
    MacromoleculesConverter.convertDrawingEntitiesToStruct(manager, struct);

    expect(shapeGeometry(struct.simpleObjects.values())).toEqual(
      shapeGeometry(source.simpleObjects.values()),
    );
  });

  it('keeps shapes in KET serialized from the molecules struct', () => {
    const ket = JSON.parse(new KetSerializer().serialize(structWithShapes()));
    const shapeNodes = ket.root.nodes.filter(
      (node: { type: string }) => node.type === 'simpleObject',
    );

    expect(shapeNodes).toHaveLength(2);

    const restored = new KetSerializer().deserialize(JSON.stringify(ket));
    expect(shapeGeometry(restored.simpleObjects.values())).toEqual(
      shapeGeometry(structWithShapes().simpleObjects.values()),
    );
  });

  it('merges shapes into another manager', () => {
    const source = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithShapes(),
      source,
    );
    const target = new DrawingEntitiesManager();

    const { mergedDrawingEntities } = source.mergeInto(target);

    expect(target.simpleObjects.size).toBe(2);
    expect(mergedDrawingEntities.simpleObjects.size).toBe(2);
    expect([...target.simpleObjects.values()]).not.toContain(
      [...source.simpleObjects.values()][0],
    );
  });

  it('copies only selected shapes', () => {
    const manager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithShapes(),
      manager,
    );
    const [rectangle] = manager.simpleObjects.values();
    rectangle.turnOnSelection();

    const filtered = manager.filterSelection();

    expect([...filtered.simpleObjects.values()]).toEqual([rectangle]);
  });

  it('deletes a shape and restores it on undo', () => {
    const manager = new DrawingEntitiesManager();
    const addCommand = manager.addSimpleObject(SimpleObjectMode.ellipse, [
      new Vec2(0, 0),
      new Vec2(2, 2),
    ]);
    const shape = addCommand.operations[0].simpleObject as CoreSimpleObject;

    const deleteCommand = manager.deleteDrawingEntity(shape);
    deleteCommand.execute(renderersManager as never);
    expect(manager.simpleObjects.has(shape.id)).toBe(false);

    deleteCommand.invert(renderersManager as never);
    expect(manager.simpleObjects.get(shape.id)).toBe(shape);
  });

  it('moves a selected shape by the given offset', () => {
    const manager = new DrawingEntitiesManager();
    const shape = manager.addSimpleObject(SimpleObjectMode.rectangle, [
      new Vec2(0, 0),
      new Vec2(2, 1),
    ]).operations[0].simpleObject as CoreSimpleObject;
    shape.turnOnSelection();

    manager
      .moveSelectedDrawingEntities(new Vec2(1, 1))
      .execute(renderersManager as never);

    expect(shape.pos).toEqual([new Vec2(1, 1), new Vec2(3, 2)]);
    expect(shape.center).toEqual(new Vec2(2, 1.5));
  });

  it('resizes a shape and restores the previous size on undo', () => {
    const manager = new DrawingEntitiesManager();
    const shape = manager.addSimpleObject(SimpleObjectMode.rectangle, [
      new Vec2(0, 0),
      new Vec2(2, 1),
    ]).operations[0].simpleObject as CoreSimpleObject;

    const command = manager.resizeSimpleObject(
      shape,
      shape.getResizedPositions('bottomRight', new Vec2(4, 3)),
    );
    command.execute(renderersManager as never);
    expect(shape.pos).toEqual([new Vec2(0, 0), new Vec2(4, 3)]);

    command.invert(renderersManager as never);
    expect(shape.pos).toEqual([new Vec2(0, 0), new Vec2(2, 1)]);
  });
});

describe('CoreSimpleObject handles', () => {
  const rectangle = () =>
    new CoreSimpleObject(SimpleObjectMode.rectangle, [
      new Vec2(4, 3),
      new Vec2(0, 0),
    ]);

  it('lists eight box handles for a rectangle in any point order', () => {
    expect(rectangle().handles).toEqual({
      topLeft: new Vec2(0, 0),
      top: new Vec2(2, 0),
      topRight: new Vec2(4, 0),
      right: new Vec2(4, 1.5),
      bottomRight: new Vec2(4, 3),
      bottom: new Vec2(2, 3),
      bottomLeft: new Vec2(0, 3),
      left: new Vec2(0, 1.5),
    });
  });

  it('lists the two ends of a line', () => {
    const line = new CoreSimpleObject(SimpleObjectMode.line, [
      new Vec2(1, 1),
      new Vec2(5, 2),
    ]);

    expect(line.handles).toEqual({
      start: new Vec2(1, 1),
      end: new Vec2(5, 2),
    });
  });

  it.each([
    ['left', new Vec2(-1, 9), [new Vec2(-1, 0), new Vec2(4, 3)]],
    ['top', new Vec2(9, -2), [new Vec2(0, -2), new Vec2(4, 3)]],
    ['topRight', new Vec2(6, 1), [new Vec2(0, 1), new Vec2(6, 3)]],
    ['bottom', new Vec2(9, 5), [new Vec2(0, 0), new Vec2(4, 5)]],
  ] as const)(
    'moves only the %s side of the box',
    (handle, point, expected) => {
      expect(rectangle().getResizedPositions(handle, point)).toEqual(expected);
    },
  );

  it('moves only the dragged end of a line', () => {
    const line = new CoreSimpleObject(SimpleObjectMode.line, [
      new Vec2(1, 1),
      new Vec2(5, 2),
    ]);

    expect(line.getResizedPositions('start', new Vec2(0, 0))).toEqual([
      new Vec2(0, 0),
      new Vec2(5, 2),
    ]);
  });
});
