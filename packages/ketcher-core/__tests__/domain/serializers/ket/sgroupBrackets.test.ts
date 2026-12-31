import { KetSerializer } from 'domain/serializers';
import { getBracketShape } from 'domain/entities/bracketShape';

const createKet = (sgroup: object) =>
  JSON.stringify({
    root: { nodes: [{ $ref: 'mol0' }] },
    mol0: {
      type: 'molecule',
      atoms: [{ label: 'C', location: [0, 0, 0] }],
      sgroups: [{ atoms: [0], ...sgroup }],
    },
  });

const createBrackets = (opening: string, closing = opening) => ({
  brackets: { opening: { type: opening }, closing: { type: closing } },
});

const REPEATING_UNIT = { type: 'SRU', subscript: 'n', connectivity: 'HT' };

function roundTrip(sgroup: object) {
  const serializer = new KetSerializer();
  const struct = serializer.deserialize(createKet(sgroup));
  const group = [...struct.sgroups.values()][0];
  return {
    shape: getBracketShape(group),
    saved: JSON.parse(serializer.serialize(struct)).mol0.sgroups[0],
  };
}

describe('bracket type of S-groups in KET', () => {
  it.each(['parenthetic', 'curly'])('keeps %s brackets', (type) => {
    const { shape, saved } = roundTrip({
      ...REPEATING_UNIT,
      ...createBrackets(type),
    });

    expect(shape).toBe(type);
    expect(saved).toMatchObject(createBrackets(type));
  });

  it.each([
    ['no type', {}],
    ['square ones', createBrackets('square')],
    ['two different ones', createBrackets('curly', 'parenthetic')],
  ])('reads %s as square, and saves no type', (_, brackets) => {
    const { shape, saved } = roundTrip({ ...REPEATING_UNIT, ...brackets });

    expect(shape).toBe('square');
    expect(saved).not.toHaveProperty('brackets');
  });

  it('gives no brackets to a data S-group', () => {
    const { shape, saved } = roundTrip({
      type: 'DAT',
      context: 'Fragment',
      fieldName: 'name',
      fieldData: 'value',
      ...createBrackets('curly'),
    });

    expect(shape).toBe('square');
    expect(saved).not.toHaveProperty('brackets');
  });
});
