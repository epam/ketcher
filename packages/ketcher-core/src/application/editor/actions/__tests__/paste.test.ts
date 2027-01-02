import { getStructCenter } from '../paste';
import { Struct } from 'domain/entities/struct';
import { Atom } from 'domain/entities/atom';
import { SimpleObject, SimpleObjectMode } from 'domain/entities/simpleObject';
import { Text } from 'domain/entities/text';
import { Vec2 } from 'domain/entities/vec2';

describe('getStructCenter', () => {
  const addAtoms = (struct: Struct, points: Array<[number, number]>) =>
    points.forEach(([x, y]) =>
      struct.atoms.add(new Atom({ label: 'C', pp: new Vec2(x, y) })),
    );

  it('returns the atoms bounding box center for a molecule only', () => {
    const struct = new Struct();
    addAtoms(struct, [
      [0, 0],
      [2, 4],
    ]);

    expect(getStructCenter(struct)).toEqual(new Vec2(1, 2));
  });

  it('includes a rectangle and a text in the center of a molecule + rectangle + text', () => {
    const struct = new Struct();
    addAtoms(struct, [
      [0, 0],
      [2, 2],
    ]);
    struct.simpleObjects.add(
      new SimpleObject({
        mode: SimpleObjectMode.rectangle,
        pos: [new Vec2(4, 0), new Vec2(8, 2)],
      }),
    );
    struct.texts.add(
      new Text({
        content: '',
        position: new Vec2(0, 6),
        pos: [new Vec2(0, 6), new Vec2(2, 6), new Vec2(2, 8), new Vec2(0, 8)],
      }),
    );

    // content spans x: 0..8, y: 0..8; atoms alone would give (1, 1)
    expect(getStructCenter(struct)).toEqual(new Vec2(4, 4));
  });

  it('falls back to the text position when the text box is not set', () => {
    const struct = new Struct();
    addAtoms(struct, [[0, 0]]);
    struct.texts.add(
      new Text({ content: '', position: new Vec2(4, 2), pos: [] }),
    );

    expect(getStructCenter(struct)).toEqual(new Vec2(2, 1));
  });

  it('keeps the single-object center for a lone line object', () => {
    const struct = new Struct();
    struct.simpleObjects.add(
      new SimpleObject({
        mode: SimpleObjectMode.line,
        pos: [new Vec2(1, 1), new Vec2(5, 5)],
      }),
    );

    expect(getStructCenter(struct)).toEqual(new Vec2(1, 1));
  });
});
