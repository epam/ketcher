import { type Mock } from 'vitest';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { Image } from '../image';
import { Image as CoreImage } from '../CoreImage';
import { Struct } from '../struct';
import { Vec2 } from '../vec2';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

const BITMAP = 'data:image/png;base64,AAAA';

const structWithImage = () => {
  const struct = new Struct();
  struct.images.add(new Image(BITMAP, new Vec2(3, 2), new Vec2(2, 1)));

  return struct;
};

const imageGeometry = (images: Iterable<Image>) =>
  [...images].map((image) => ({
    bitmap: image.bitmap,
    topLeft: image.getTopLeftPosition(),
    bottomRight: image.getBottomRightPosition(),
  }));

const renderersManager = {
  addImage: vi.fn(),
  deleteImage: vi.fn(),
  redrawDrawingEntity: vi.fn(),
  reinitializeViewModel: vi.fn(),
  runPostRenderMethods: vi.fn(),
};

const addImage = (manager: DrawingEntitiesManager) =>
  manager.addImage(BITMAP, [new Vec2(0, 0), new Vec2(2, 1)]).operations[0]
    .image as CoreImage;

describe('DrawingEntitiesManager images', () => {
  beforeEach(() => {
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { initialize: () => {} },
    });
  });

  it('converts struct images to drawing entities and keeps them out of the hidden entities', () => {
    const manager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithImage(),
      manager,
    );

    const [image] = manager.images.values();
    expect(manager.images.size).toBe(1);
    expect(image.bitmap).toBe(BITMAP);
    expect(image.pos).toEqual([new Vec2(1, 1), new Vec2(5, 3)]);
    expect(manager.micromoleculesHiddenEntities.images.size).toBe(0);
  });

  it('converts drawing entities back to struct images without duplicates', () => {
    const manager = new DrawingEntitiesManager();
    const source = structWithImage();
    MacromoleculesConverter.convertStructToDrawingEntities(source, manager);

    const struct = new Struct();
    MacromoleculesConverter.convertDrawingEntitiesToStruct(manager, struct);

    expect(imageGeometry(struct.images.values())).toEqual(
      imageGeometry(source.images.values()),
    );
  });

  it('keeps images in KET serialized from the molecules struct', () => {
    const ket = JSON.parse(new KetSerializer().serialize(structWithImage()));
    const imageNodes = ket.root.nodes.filter(
      (node: { type: string }) => node.type === 'image',
    );

    expect(imageNodes).toHaveLength(1);
    expect(imageNodes[0].boundingBox).toEqual(
      expect.objectContaining({ width: 4, height: 2 }),
    );
  });

  it('merges images into another manager', () => {
    const source = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithImage(),
      source,
    );
    const target = new DrawingEntitiesManager();

    const { mergedDrawingEntities } = source.mergeInto(target);

    expect(target.images.size).toBe(1);
    expect(mergedDrawingEntities.images.size).toBe(1);
    expect([...target.images.values()]).not.toContain(
      [...source.images.values()][0],
    );
  });

  it('copies only selected images', () => {
    const manager = new DrawingEntitiesManager();
    const selected = addImage(manager);
    addImage(manager);
    selected.turnOnSelection();

    expect([...manager.filterSelection().images.values()]).toEqual([selected]);
  });

  it('deletes an image and restores it on undo', () => {
    const manager = new DrawingEntitiesManager();
    const image = addImage(manager);

    const deleteCommand = manager.deleteDrawingEntity(image);
    deleteCommand.execute(renderersManager as never);
    expect(manager.images.has(image.id)).toBe(false);

    deleteCommand.invert(renderersManager as never);
    expect(manager.images.get(image.id)).toBe(image);
  });

  it('moves a selected image by the given offset', () => {
    const manager = new DrawingEntitiesManager();
    const image = addImage(manager);
    image.turnOnSelection();

    manager
      .moveSelectedDrawingEntities(new Vec2(1, 1))
      .execute(renderersManager as never);

    expect(image.pos).toEqual([new Vec2(1, 1), new Vec2(3, 2)]);
  });

  it('resizes an image by a handle and restores the size on undo', () => {
    const manager = new DrawingEntitiesManager();
    const image = addImage(manager);

    const command = manager.resizeEntity(
      image,
      image.getResizedPositions('left', new Vec2(-2, 7)),
    );
    command.execute(renderersManager as never);
    expect(image.pos).toEqual([new Vec2(-2, 0), new Vec2(2, 1)]);
    expect(image.halfSize).toEqual(new Vec2(2, 0.5));

    command.invert(renderersManager as never);
    expect(image.pos).toEqual([new Vec2(0, 0), new Vec2(2, 1)]);
  });
});
