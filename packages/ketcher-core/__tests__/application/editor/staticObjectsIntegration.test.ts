import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { StaticObjectResizeGesture } from 'application/editor/tools/select/StaticObjectResizeGesture';
import type { RenderersManager } from 'application/render/renderers/RenderersManager';
import {
  STATIC_OBJECT_HANDLE_ATTRIBUTE,
  StaticObjectRenderer,
} from 'application/render/renderers/StaticObjectRenderer';
import { CoreStaticObject } from 'domain/entities/CoreStaticObject';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Image } from 'domain/entities/image';
import { SimpleObject, SimpleObjectMode } from 'domain/entities/simpleObject';
import { Struct } from 'domain/entities/struct';
import { Text } from 'domain/entities/text';
import { Vec2 } from 'domain/entities/vec2';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const BITMAP = `data:image/png;base64,${'A'.repeat(200)}`;
const TEXT_CONTENT = JSON.stringify({
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [{ type: 'text', text: 'Hi', format: 0 }],
      },
    ],
  },
});

function structWithStaticObjects() {
  const struct = new Struct();
  struct.simpleObjects.add(
    new SimpleObject({
      mode: SimpleObjectMode.rectangle,
      pos: [new Vec2(1, 1), new Vec2(3, 2)],
    }),
  );
  struct.texts.add(
    new Text({
      content: TEXT_CONTENT,
      position: new Vec2(5, 5),
      pos: [new Vec2(5, 5), new Vec2(5, 6), new Vec2(7, 6), new Vec2(7, 5)],
    }),
  );
  struct.images.add(new Image(BITMAP, new Vec2(10, 10), new Vec2(1, 0.5)));
  return struct;
}

function fakeRenderersManager() {
  return {
    addStaticObject: vi.fn(),
    deleteStaticObject: vi.fn(),
    redrawDrawingEntity: vi.fn(),
    reinitializeViewModel: vi.fn(),
    runPostRenderMethods: vi.fn(),
  } as unknown as RenderersManager;
}

describe('static objects in macromolecules mode', () => {
  it('converts struct static objects into drawing entities and back without loss', () => {
    const manager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStaticObjectsToDrawingEntities(
      structWithStaticObjects(),
      manager,
    );
    expect(manager.staticObjects.size).toBe(3);

    const roundTrip = new Struct();
    MacromoleculesConverter.convertStaticObjectsToStruct(manager, roundTrip);

    const rectangle = [...roundTrip.simpleObjects.values()][0];
    const text = [...roundTrip.texts.values()][0];
    const image = [...roundTrip.images.values()][0];
    expect(rectangle.mode).toBe(SimpleObjectMode.rectangle);
    expect(rectangle.pos.map(({ x, y }) => [x, y])).toEqual([
      [1, 1],
      [3, 2],
    ]);
    expect(text.content).toBe(TEXT_CONTENT);
    expect(image.center()).toEqual(new Vec2(10, 10));
    expect(image.getTopLeftPosition()).toEqual(new Vec2(9, 9.5));
  });

  it('keeps static objects through KET serialization, which runs through the macro model', () => {
    const ket = new KetSerializer();
    const serialized = JSON.parse(ket.serialize(structWithStaticObjects()));
    const types = serialized.root.nodes.map(
      (node: { type?: string }) => node.type,
    );

    expect(
      types.filter((type: string) => type === 'simpleObject'),
    ).toHaveLength(1);
    expect(types.filter((type: string) => type === 'text')).toHaveLength(1);
    expect(types.filter((type: string) => type === 'image')).toHaveLength(1);

    const reloaded = ket.deserialize(JSON.stringify(serialized));
    expect(reloaded.simpleObjects.size).toBe(1);
    expect(reloaded.texts.size).toBe(1);
    expect(reloaded.images.size).toBe(1);
  });

  it('keeps image coordinates bit-exact through KET serialization', () => {
    const struct = new Struct();
    const image = new Image(
      BITMAP,
      new Vec2(0.1 + 0.2, -3.906708646423676),
      new Vec2(2.0491915999822217 / 2, 2.0991717666068643 / 2),
    );
    struct.images.add(image);

    const serialized = JSON.parse(new KetSerializer().serialize(struct));
    const imageNode = serialized.root.nodes.find(
      (node: { type?: string }) => node.type === 'image',
    );

    expect(imageNode.boundingBox).toEqual(image.toKetNode().boundingBox);
  });

  it('deletes and restores a static object through its command', () => {
    const manager = new DrawingEntitiesManager();
    const renderers = fakeRenderersManager();
    const addCommand = manager.addStaticObject({
      type: 'shape',
      geometry: {
        kind: SimpleObjectMode.line,
        start: new Vec2(0, 0),
        end: new Vec2(1, 1),
      },
    });
    addCommand.execute(renderers);
    const [staticObject] = manager.staticObjects.values();

    const deleteCommand = manager.deleteDrawingEntity(staticObject);
    deleteCommand.execute(renderers);
    expect(manager.staticObjects.size).toBe(0);

    deleteCommand.invert(renderers);
    expect(manager.staticObjects.get(staticObject.id)).toBe(staticObject);
  });

  it('moves a selected static object with the other selected entities', () => {
    const manager = new DrawingEntitiesManager();
    manager.addStaticObject({
      type: 'image',
      bitmap: BITMAP,
      center: new Vec2(1, 1),
      halfSize: new Vec2(1, 1),
    });
    const [staticObject] = manager.staticObjects.values();
    staticObject.turnOnSelection();

    manager.moveDrawingEntityModelChange(staticObject, new Vec2(1, 3));

    expect(staticObject.box).toEqual({
      min: new Vec2(1, 3),
      max: new Vec2(3, 5),
    });
    expect(staticObject.position).toEqual(new Vec2(2, 4));
  });

  it('copies selected static objects into a filtered manager', () => {
    const manager = new DrawingEntitiesManager();
    manager.addStaticObject({
      type: 'shape',
      geometry: {
        kind: SimpleObjectMode.ellipse,
        start: new Vec2(0, 0),
        end: new Vec2(2, 1),
      },
    });
    const [staticObject] = manager.staticObjects.values();
    staticObject.turnOnSelection();

    expect(manager.filterSelection().staticObjects.size).toBe(1);
  });

  it('records a handle resize as one undoable content change', () => {
    const manager = new DrawingEntitiesManager();
    const renderers = fakeRenderersManager();
    const staticObject = new CoreStaticObject({
      type: 'image',
      bitmap: BITMAP,
      center: new Vec2(1, 1),
      halfSize: new Vec2(1, 1),
    });
    const renderer = Object.create(
      StaticObjectRenderer.prototype,
    ) as StaticObjectRenderer;
    renderer.staticObject = staticObject;
    const target = document.createElement('div');
    target.setAttribute(STATIC_OBJECT_HANDLE_ATTRIBUTE, 'topLeft');
    (target as unknown as { __data__: unknown }).__data__ = renderer;

    const gesture = StaticObjectResizeGesture.fromEvent({
      target,
    } as unknown as MouseEvent);
    expect(gesture).not.toBeNull();

    gesture?.update(new Vec2(3, -1), renderers);
    expect(staticObject.box).toEqual({
      min: new Vec2(2, -1),
      max: new Vec2(3, 2),
    });

    const command = gesture?.finish(manager);
    command?.invert(renderers);
    expect(staticObject.box).toEqual({
      min: new Vec2(0, 0),
      max: new Vec2(2, 2),
    });
  });

  it('ignores pointer targets that are not resize handles', () => {
    const target = document.createElement('div');

    expect(
      StaticObjectResizeGesture.fromEvent({ target } as unknown as MouseEvent),
    ).toBeNull();
  });
});
