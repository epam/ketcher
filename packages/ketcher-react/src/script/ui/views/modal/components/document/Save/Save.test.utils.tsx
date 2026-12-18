import { vi, type Mock } from 'vitest';

import {
  applyMiddleware,
  legacy_createStore as createStore,
  type UnknownAction,
  type Middleware,
  type Store,
} from 'redux';
import { Provider } from 'react-redux';
import { render, type RenderResult } from '@testing-library/react';
import { Atom, Struct } from 'ketcher-core';
import { ErrorsContext } from 'src/contexts';
import {
  formReducer,
  type ModalFormState,
} from 'src/script/ui/state/modal/form';

const initialState = {
  server: true,
  options: {
    app: {
      server: true,
    },
    check: { checkOptions: '' },
    getServerSettings: () => ({}),
  },
  editor: {
    struct: () => ({
      hasRxnArrow: () => false,
      hasMultitailArrow: () => false,
      isBlank: () => true,
      atoms: new Map(),
      bonds: { size: 0 },
      rxnArrows: { size: 0 },
      frags: { values: () => [] },
    }),
    render: { options: { ignoreChiralFlag: true } },
  },
  modal: {
    form: { result: { filename: '', format: 'mol' } },
  },
};

export function renderWithMockContext(
  component: React.ReactNode,
): RenderResult {
  const store = {
    ...createStore((state = initialState) => state),
    dispatch: vi.fn(),
  };
  return render(
    <Provider store={store}>
      <ErrorsContext.Provider value={{ errorHandler: vi.fn() }}>
        {component}
      </ErrorsContext.Provider>
    </Provider>,
  );
}

type SaveDialogTestOptions = {
  // what Indigo answers; the dialog calls it for every non-KET format
  convert: Mock;
};

type SaveDialogTestResult = {
  view: RenderResult;
  store: Store;
  errorHandler: Mock;
};

// Renders the dialog over a real structure and a store whose form state
// reacts to the dialog's own updates, so the format it ends up on is visible.
export function renderSaveDialog(
  component: React.ReactNode,
  { convert }: SaveDialogTestOptions,
): SaveDialogTestResult {
  // one atom, so that the structure is not blank and Save is enabled
  const struct = new Struct();
  struct.atoms.add(new Atom({ label: 'C' }));
  const server = { convert };
  const form: ModalFormState = {
    errors: {},
    result: { filename: 'ketcher', format: 'mol' },
  };
  const state = {
    ...initialState,
    server,
    editor: {
      ...initialState.editor,
      struct: () => struct,
      selection: () => null,
    },
    modal: { form },
  };
  // the dialog also dispatches the structure check thunk on mount; it is not
  // what these tests look at, so thunks are dropped
  const dropThunks: Middleware = () => (next) => (action) =>
    typeof action === 'function' ? undefined : next(action);
  const store = createStore(
    (current: typeof state = state, action: UnknownAction) =>
      action.type === 'UPDATE_FORM'
        ? {
            ...current,
            modal: { form: formReducer(current.modal.form, action) },
          }
        : current,
    applyMiddleware(dropThunks),
  );
  const errorHandler = vi.fn();
  const view = render(
    <Provider store={store}>
      <ErrorsContext.Provider value={{ errorHandler }}>
        {component}
      </ErrorsContext.Provider>
    </Provider>,
  );
  return { view, store, errorHandler };
}
