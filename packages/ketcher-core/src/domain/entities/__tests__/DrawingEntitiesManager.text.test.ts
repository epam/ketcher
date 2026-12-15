import { type Mock } from 'vitest';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { provideEditorInstance } from 'application/editor/editorSingleton';
import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { Text } from '../text';
import { Text as CoreText } from '../CoreText';
import { Struct } from '../struct';
import { Vec2 } from '../vec2';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

const contentOf = (value: string) =>
  JSON.stringify({
    root: {
      type: 'root',
      children: [
        {
          type: 'paragraph',
          children: [{ type: 'text', text: value, format: 0 }],
        },
      ],
    },
  });

const CONTENT = contentOf('Hello');

const structWithText = () => {
  const struct = new Struct();
  struct.texts.add(
    new Text({
      content: CONTENT,
      position: new Vec2(3, 2),
      pos: [new Vec2(3, 2), new Vec2(3, 3), new Vec2(5, 3), new Vec2(5, 2)],
    }),
  );

  return struct;
};

const renderersManager = {
  addText: vi.fn(),
  deleteText: vi.fn(),
  redrawDrawingEntity: vi.fn(),
  reinitializeViewModel: vi.fn(),
  runPostRenderMethods: vi.fn(),
};

const addText = (manager: DrawingEntitiesManager) =>
  manager.addText(CONTENT, new Vec2(1, 1)).operations[0].text as CoreText;

describe('DrawingEntitiesManager texts', () => {
  beforeEach(() => {
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { initialize: () => {} },
    });
  });

  it('converts struct texts to drawing entities and keeps them out of the hidden entities', () => {
    const manager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithText(),
      manager,
    );

    const [text] = manager.texts.values();
    expect(manager.texts.size).toBe(1);
    expect(text.content).toBe(CONTENT);
    expect(text.position).toEqual(new Vec2(3, 2));
    expect(text.center).toEqual(new Vec2(4, 2.5));
    expect(manager.micromoleculesHiddenEntities.texts.size).toBe(0);
  });

  it('converts drawing entities back to struct texts without duplicates', () => {
    const manager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithText(),
      manager,
    );

    const struct = new Struct();
    MacromoleculesConverter.convertDrawingEntitiesToStruct(manager, struct);

    const texts = [...struct.texts.values()];
    expect(texts).toHaveLength(1);
    expect(texts[0].content).toBe(CONTENT);
    expect(texts[0].position).toEqual(new Vec2(3, 2));
  });

  it('keeps texts in KET serialized from the molecules struct', () => {
    const ket = JSON.parse(new KetSerializer().serialize(structWithText()));
    const textNodes = ket.root.nodes.filter(
      (node: { type: string }) => node.type === 'text',
    );

    expect(textNodes).toHaveLength(1);
  });

  it('merges texts into another manager', () => {
    const source = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      structWithText(),
      source,
    );
    const target = new DrawingEntitiesManager();

    const { mergedDrawingEntities } = source.mergeInto(target);

    expect(target.texts.size).toBe(1);
    expect(mergedDrawingEntities.texts.size).toBe(1);
    expect([...target.texts.values()][0].content).toBe(CONTENT);
  });

  it('copies only selected texts', () => {
    const manager = new DrawingEntitiesManager();
    const selected = addText(manager);
    addText(manager);
    selected.turnOnSelection();

    expect([...manager.filterSelection().texts.values()]).toEqual([selected]);
  });

  it('deletes a text and restores it on undo', () => {
    const manager = new DrawingEntitiesManager();
    const text = addText(manager);

    const deleteCommand = manager.deleteDrawingEntity(text);
    deleteCommand.execute(renderersManager as never);
    expect(manager.texts.has(text.id)).toBe(false);

    deleteCommand.invert(renderersManager as never);
    expect(manager.texts.get(text.id)).toBe(text);
  });

  it('updates text content and restores it on undo', () => {
    const manager = new DrawingEntitiesManager();
    const text = addText(manager);
    const nextContent = contentOf('World');

    const command = manager.updateText(text, nextContent);
    command.execute(renderersManager as never);
    expect(text.content).toBe(nextContent);

    command.invert(renderersManager as never);
    expect(text.content).toBe(CONTENT);
  });

  it('moves a selected text by the given offset', () => {
    const manager = new DrawingEntitiesManager();
    const text = addText(manager);
    text.setPos([new Vec2(1, 1), new Vec2(1, 2), new Vec2(3, 2)]);
    text.turnOnSelection();

    manager
      .moveSelectedDrawingEntities(new Vec2(1, 1))
      .execute(renderersManager as never);

    expect(text.position).toEqual(new Vec2(2, 2));
    expect(text.pos).toEqual([new Vec2(2, 2), new Vec2(2, 3), new Vec2(4, 3)]);
  });
});
