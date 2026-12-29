/****************************************************************************
 * Copyright 2026 EPAM Systems
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *    https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 ***************************************************************************/
import { vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Provider as StoreProvider } from 'react-redux';
import * as ketcherCore from 'ketcher-core';
import {
  Command,
  EditorHistory,
  KetSerializer,
  type CoreEditor,
} from 'ketcher-core';
import { configureAppStore } from 'state';
import { withThemeProvider } from 'src/testUtils/themeProvider';
import { Open } from './Open';

// Separate from Open.test.tsx, which stubs out useEffect: here the file
// opener has to be set up for the read phase to run.
let resolveRead: (content: string) => void = () => {};
vi.mock('./fileOpener', () => ({
  fileOpener: vi.fn(async () =>
    vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveRead = resolve;
        }),
    ),
  ),
}));

globalThis.ketcher = { logging: vi.fn() };

const KET_STRUCT = '{"root":{"nodes":[]}}';

// The CoreEditor members Open.tsx uses on these paths, typed from CoreEditor
// itself: a renamed or retyped member fails tsc here.
type OpenEditorFake = {
  drawingEntitiesManager: Pick<
    CoreEditor['drawingEntitiesManager'],
    'hasDrawingEntities' | 'deleteAllEntities'
  >;
  renderersContainer: Pick<CoreEditor['renderersContainer'], 'update'>;
  zoomToStructuresIfNeeded: CoreEditor['zoomToStructuresIfNeeded'];
  mode: Pick<CoreEditor['mode'], 'modeName'>;
};

const deleteAllEntities = vi.fn<
  CoreEditor['drawingEntitiesManager']['deleteAllEntities']
>(() => new Command());

const createEditorFake = (): OpenEditorFake => ({
  drawingEntitiesManager: { hasDrawingEntities: false, deleteAllEntities },
  renderersContainer: { update: vi.fn() },
  zoomToStructuresIfNeeded: vi.fn(),
  mode: { modeName: 'flex-layout-mode' },
});

// provideEditorInstance returns the whole CoreEditor, which needs an SVG
// canvas and can't be built in jsdom, so the fake is cast here. Its members
// are typed from CoreEditor, so renaming or retyping them fails tsc; a member
// that Open.tsx starts reading later is not in the fake and fails at runtime.
const toCoreEditor = (fake: OpenEditorFake): CoreEditor => fake as CoreEditor;

// A real result for an empty structure, taken before the spy replaces the
// method: it has no drawing entities, so Open.tsx stops before merging.
const emptyDeserializedKet = new KetSerializer().deserializeToDrawingEntities(
  KET_STRUCT,
);
const deserializeToDrawingEntities = vi.spyOn(
  KetSerializer.prototype,
  'deserializeToDrawingEntities',
);

const getFileInput = () => {
  const input = screen
    .getByTestId('open-from-file-button')
    .querySelector('input');
  if (!(input instanceof HTMLInputElement)) {
    throw new TypeError('The Open from file card has no file input');
  }
  return input;
};

const renderOpen = () => {
  const store = configureAppStore({});
  render(
    withThemeProvider(
      <StoreProvider store={store}>
        <Open isModalOpen={true} onClose={vi.fn()} />
      </StoreProvider>,
    ),
  );
  return store;
};

const typeKet = () => {
  fireEvent.click(screen.getByText('Paste from clipboard'));
  fireEvent.change(screen.getByRole('textbox'), {
    target: { value: KET_STRUCT },
  });
};

describe('Open dialog loader (macromolecules)', () => {
  beforeEach(() => {
    vi.spyOn(ketcherCore, 'provideEditorInstance').mockReturnValue(
      toCoreEditor(createEditorFake()),
    );
    // getInstance stays real: it builds a history for the fake editor, and
    // only update is stubbed.
    vi.spyOn(EditorHistory.prototype, 'update').mockImplementation(() => {});
    deserializeToDrawingEntities.mockReturnValue(emptyDeserializedKet);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows the loader while the chosen file is read', async () => {
    renderOpen();
    // Let the effect resolve the file opener.
    await act(async () => {});

    const input = getFileInput();
    const file = new File([KET_STRUCT], 'big.ket');
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });

    // The spinner sits below the option cards, as in Molecules, instead of
    // the load overlay that covers the dialog.
    const spinner = screen.getByTestId('loading-spinner');
    expect(screen.getByTestId('open-from-file-button')).toBeVisible();
    expect(screen.getByTestId('paste-from-clipboard-button')).toBeVisible();
    const spinnerBlock = spinner.parentElement;
    if (!spinnerBlock) throw new TypeError('The spinner has no parent block');
    expect(getComputedStyle(spinnerBlock).position).not.toBe('absolute');

    await act(async () => {
      resolveRead(KET_STRUCT);
    });

    expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue(KET_STRUCT);
  });

  it('Add to Canvas: shows the loader and waits for a frame before parsing KET', async () => {
    renderOpen();
    typeKet();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });

    fireEvent.click(screen.getByTestId('add-to-canvas-button'));

    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    expect(screen.getByTestId('add-to-canvas-button')).toBeDisabled();
    expect(screen.getByTestId('open-as-new-button')).toBeDisabled();

    await act(async () => {
      vi.advanceTimersToNextFrame();
    });
    expect(deserializeToDrawingEntities).not.toHaveBeenCalled();

    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(deserializeToDrawingEntities).toHaveBeenCalledWith(KET_STRUCT);
    expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument();
  });

  it('Open as New Project: clears the canvas only after the loader has painted', async () => {
    renderOpen();
    typeKet();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });

    fireEvent.click(screen.getByTestId('open-as-new-button'));

    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    expect(deleteAllEntities).not.toHaveBeenCalled();

    await act(async () => {
      await vi.runAllTimersAsync();
    });
    expect(deleteAllEntities).toHaveBeenCalledTimes(1);
    expect(deleteAllEntities.mock.invocationCallOrder[0]).toBeLessThan(
      deserializeToDrawingEntities.mock.invocationCallOrder[0],
    );
    expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument();
  });

  it('keeps the missing-template message and hides the loader on that error', async () => {
    const message = 'File doesn\'t contain definition for "Foo" monomer';
    deserializeToDrawingEntities.mockImplementation(() => {
      throw new Error(message);
    });
    const store = renderOpen();
    typeKet();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'setTimeout'] });

    fireEvent.click(screen.getByTestId('add-to-canvas-button'));
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(store.getState().modal.errorModalText).toContain(message);
    expect(screen.queryByTestId('loading-spinner')).not.toBeInTheDocument();
    expect(screen.getByTestId('add-to-canvas-button')).not.toBeDisabled();
  });
});
