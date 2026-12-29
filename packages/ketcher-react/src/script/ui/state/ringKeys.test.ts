import { fireEvent } from '@testing-library/react';
import { Bond, Struct } from 'ketcher-core';
import type { Api } from '../../api';
import templates from '../action/templates';
import createStore from '../state';
import { handleHotkeyOverItem } from './handleHotkeysOverItem';
import { initKeydownListener, removeKeydownListener } from './hotkeys';
import { onAction } from './shared';

vi.mock('./handleHotkeysOverItem', () => ({
  handleHotkeyOverItem: vi.fn(),
  growTwoMethyls: vi.fn(),
}));

const { SINGLE } = Bond.PATTERN.TYPE;

function createHovered(map: 'atoms' | 'bonds') {
  const store = createStore({}, {} as Api, () => null);
  const item = { hover: true, b: { type: SINGLE, stereo: 0 } };
  store.dispatch(initKeydownListener(document));
  store.dispatch({
    type: 'INIT',
    editor: {
      tool: vi.fn().mockReturnValue(true),
      historySize: () => ({ undo: [] }),
      selection: vi.fn(),
      struct: () => new Struct(),
      render: {
        ctab: { [map]: new Map([[0, item]]) },
        options: { viewOnlyMode: false },
      },
      zoom: vi.fn(),
      _tool: { mode: '' },
      rotateController: { isRotating: false },
    },
  });
  return store;
}

const getRings = () =>
  vi.mocked(handleHotkeyOverItem).mock.calls.map(([{ newAction }]) => {
    const { struct } = newAction.opts as { struct: Struct };
    return [newAction.tool, struct.name];
  });

describe.each(['atoms', 'bonds'] as const)('ring keys over %s', (map) => {
  it('give the ring of that size, and for t the one that is chosen', () => {
    vi.mocked(handleHotkeyOverItem).mockClear();
    const store = createHovered(map);
    try {
      fireEvent.keyDown(document, { code: 'Digit6', key: '6' });
      fireEvent.keyDown(document, { code: 'KeyT', key: 't' });
      const chosen = Object.values(templates).find(
        ({ title }) => title === 'Cyclopropane',
      );
      store.dispatch(onAction(chosen?.action));
      fireEvent.keyDown(document, { code: 'KeyT', key: 't' });
      fireEvent.keyDown(document, { code: 'KeyT', key: 't' });
      expect(getRings()).toEqual([
        ['template', 'Cyclohexane'],
        ['template', 'Benzene'],
        ['template', 'Cyclopropane'],
        ['template', 'Cyclopropane'],
      ]);
    } finally {
      store.dispatch(removeKeydownListener(document));
    }
  });
});
