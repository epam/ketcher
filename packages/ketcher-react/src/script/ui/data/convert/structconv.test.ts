import {
  fromSgroup,
  fromStereoLabel,
  toSgroup,
  type SGroupInput,
} from './structconv';

describe('fromStereoLabel', () => {
  it('returns no type for a null label', () => {
    expect(fromStereoLabel(null)).toEqual({ type: null });
  });

  it.each(['', '123'])(
    'preserves label "%s" when there is no non-digit match',
    (label) => {
      expect(fromStereoLabel(label)).toEqual({
        type: label,
        orNumber: 0,
        andNumber: 0,
      });
    },
  );

  it.each([
    ['abs', { type: 'abs', orNumber: 1, andNumber: 1 }],
    ['&2', { type: '&', orNumber: 1, andNumber: 2 }],
    ['or3', { type: 'or', orNumber: 3, andNumber: 1 }],
    ['invalid', { type: null }],
  ])('converts stereo label "%s"', (label, expected) => {
    expect(fromStereoLabel(label)).toEqual(expected);
  });
});

describe('component S-groups in the S-group dialog', () => {
  const attrs = (
    extra: Partial<SGroupInput['attrs']> = {},
  ): SGroupInput['attrs'] => ({
    context: 'Fragment',
    fieldName: '',
    fieldValue: '',
    ...extra,
  });

  it('opens a component with its order', () => {
    expect(
      fromSgroup({ type: 'COM', attrs: attrs({ componentOrder: 2 }) }),
    ).toMatchObject({ type: 'COM', componentOrder: 2 });
  });

  it('opens a component without an order with no order', () => {
    expect(fromSgroup({ type: 'COM', attrs: attrs() })).not.toHaveProperty(
      'componentOrder',
    );
  });

  it('creates a component with the entered order', () => {
    expect(toSgroup({ type: 'COM', componentOrder: 3 })).toEqual({
      type: 'COM',
      attrs: { componentOrder: 3 },
    });
  });

  it.each([undefined, null])(
    'creates a component without an order when the field is %p',
    (componentOrder) => {
      expect(toSgroup({ type: 'COM', componentOrder })).toEqual({
        type: 'COM',
        attrs: {},
      });
    },
  );

  it('sends only the order of an unchanged component, without a context', () => {
    expect(
      toSgroup({
        type: 'COM',
        componentOrder: 2,
        context: 'Group',
        mul: 1,
        nextComponentOrder: null,
      }),
    ).toEqual({ type: 'COM', attrs: { componentOrder: 2 } });
  });

  it('does not store the suggested order on another S-group type', () => {
    expect(
      toSgroup({ type: 'MUL', mul: 2, nextComponentOrder: 4 }).attrs,
    ).not.toHaveProperty('nextComponentOrder');
  });

  it('drops the order when a component is changed to another type', () => {
    expect(
      toSgroup({ type: 'MUL', mul: 2, componentOrder: 3 }).attrs,
    ).not.toHaveProperty('componentOrder');
  });
});
