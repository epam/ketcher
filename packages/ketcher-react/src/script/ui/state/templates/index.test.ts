import templatesReducer, { initTmplsState } from './index';

describe('templatesReducer', () => {
  test.each(['TMPL_CHANGE_FILTER', 'SET_ATTACH_POINTS'])(
    'preserves state for %s actions without data',
    (type) => {
      for (const data of [undefined, null, false, 0, '']) {
        expect(templatesReducer(initTmplsState, { type, data })).toEqual(
          initTmplsState,
        );
      }
    },
  );

  test('merges attachment data into the existing attachment state', () => {
    const state = { ...initTmplsState, attach: { atomid: 1, bondid: 2 } };

    expect(
      templatesReducer(state, {
        type: 'SET_ATTACH_POINTS',
        data: { atomid: 3 },
      }).attach,
    ).toEqual({ atomid: 3, bondid: 2 });
  });
});
