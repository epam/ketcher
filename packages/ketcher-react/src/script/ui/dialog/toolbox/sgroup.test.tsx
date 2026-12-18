import {
  screen,
  fireEvent,
  within,
  render as rtlRender,
} from '@testing-library/react';
import { combineReducers, createStore } from 'redux';
import { Provider } from 'react-redux';
import { type ReactElement } from 'react';
import modalReducer from '../../state/modal';
import SGroup from './sgroup';

describe('Multiple repeating S-groups limitations should be in [1, 200]', () => {
  const setup = () => {
    const props = { type: 'MUL' };
    const utils = renderWithMockStore(<SGroup {...props} />);
    const input = screen.getByLabelText('Repeat count');
    return {
      input,
      ...utils,
    };
  };
  it('should trigger error when Repeat count > 200', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: '201' } });
    fireEvent.mouseEnter(input);
    expect(
      screen.getByText('must be less than or equal to 200'),
    ).toBeInTheDocument();
  });

  it('should trigger error when Repeat count < 1', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.mouseEnter(input);
    expect(
      screen.getByText('must be greater than or equal to 1'),
    ).toBeInTheDocument();
  });

  it('should not trigger error when Repeat count = 1', () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.mouseEnter(input);
    expect(
      screen.queryByText('must be greater than or equal to 1'),
    ).not.toBeInTheDocument();
  });

  it('should keep Repeat count empty and disable Apply when input is cleared', () => {
    const { input, store } = setup();

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.change(input, { target: { value: '' } });

    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.getByTestId('OK')).toBeDisabled();
    const modalState = store?.getState?.().modal;
    expect(modalState).not.toBeNull();
    if (!modalState) {
      throw new Error('Modal state is null');
    }
    const formState = modalState.form;
    expect(formState).not.toBeNull();
    if (!formState) {
      throw new Error('Modal form state is null');
    }
    expect(formState.errors?.mul).toBeUndefined();
  });
});

describe('Copolymer S-Group type availability', () => {
  const renderAndOpenTypeSelect = (selectedSruCount: number) => {
    renderWithMockStore(
      <SGroup type="MUL" selectedSruCount={selectedSruCount} />,
    );
    const typeSelect = screen.getByRole('combobox');
    fireEvent.mouseDown(typeSelect);
  };

  it('should show Copolymer option when fewer than two SRUs are selected', () => {
    renderAndOpenTypeSelect(1);
    expect(screen.getByTestId('Copolymer (co)-option')).toBeInTheDocument();
  });

  it('should show Copolymer option when at least two SRUs are selected', () => {
    renderAndOpenTypeSelect(2);
    expect(screen.getByTestId('Copolymer (co)-option')).toBeInTheDocument();
  });

  it('should show Copolymer option when selected SRU count is not provided', () => {
    renderWithMockStore(<SGroup type="MUL" />);
    const typeSelect = screen.getByRole('combobox');
    fireEvent.mouseDown(typeSelect);
    expect(screen.getByTestId('Copolymer (co)-option')).toBeInTheDocument();
  });

  it('should show Copolymer option when editing existing Copolymer S-Group', () => {
    renderWithMockStore(<SGroup type="COP" selectedSruCount={2} />, {
      modal: {
        name: '',
        prop: null,
        parentModal: null,
        form: {
          errors: {},
          result: {
            type: 'COP',
          },
        },
      },
    });
    const typeSelect = screen.getAllByRole('combobox')[0];
    fireEvent.mouseDown(typeSelect);
    expect(screen.getByTestId('Copolymer (co)-option')).toBeInTheDocument();
  });
});

describe('Copolymer S-Group Subtype dropdown', () => {
  const openSubtypeSelect = () => {
    const { store } = renderWithMockStore(
      <SGroup type="COP" selectedSruCount={2} />,
      {
        modal: {
          name: 'SGroup',
          form: {
            errors: {},
            result: {
              type: 'COP',
              subtype: 'ran',
            },
          },
          prop: null,
          parentModal: null,
        },
      },
    );
    const subtypeSelect = within(
      screen.getByTestId('subtype-input-span'),
    ).getByRole('combobox');
    fireEvent.mouseDown(subtypeSelect);
    return { store };
  };

  it('should include a blank option alongside Random, Block and Alternating', () => {
    openSubtypeSelect();
    expect(screen.getByTestId('<Blank>-option')).toBeInTheDocument();
    expect(screen.getByTestId('Random (ran)-option')).toBeInTheDocument();
    expect(screen.getByTestId('Block (blk)-option')).toBeInTheDocument();
    expect(screen.getByTestId('Alternating (alt)-option')).toBeInTheDocument();
  });

  it('should clear a previously selected subtype when the blank option is chosen', () => {
    const { store } = openSubtypeSelect();
    fireEvent.click(screen.getByTestId('<Blank>-option'));
    expect(store.getState().modal?.form?.result?.subtype).toBeNull();
  });
});

describe('S-Group DAT type rendering', () => {
  it('should render SDataFieldset when type is DAT', () => {
    renderWithMockStore(<SGroup type="DAT" />, {
      modal: {
        name: '',
        prop: null,
        parentModal: null,
        form: {
          errors: {},
          result: {
            type: 'DAT',
            context: 'Fragment',
            fieldName: 'Field name',
            fieldValue: 'Field value',
          },
        },
      },
    });
    expect(screen.getByText('S-Group Properties')).toBeInTheDocument();
  });
});

describe('SRU S-Group defaults', () => {
  it('should prefill the Polymer label field with n when SRU is selected', () => {
    renderWithMockStore(<SGroup type="MUL" />);

    const typeSelect = screen.getByRole('combobox');
    fireEvent.mouseDown(typeSelect);
    fireEvent.click(screen.getByRole('option', { name: 'SRU polymer (n)' }));

    expect(screen.getByLabelText('Polymer label')).toHaveValue('n');
  });
});

describe('Component S-Group type', () => {
  const selectType = (name: string) => {
    fireEvent.mouseDown(screen.getAllByRole('combobox')[0]);
    fireEvent.click(screen.getByRole('option', { name }));
  };

  const selectComponent = (nextComponentOrder?: number | null) => {
    const utils = renderWithMockStore(
      <SGroup type="MUL" nextComponentOrder={nextComponentOrder} />,
    );
    selectType('Component');
    const input = screen.getByLabelText('Component order') as HTMLInputElement;
    return { ...utils, input };
  };

  const resultOf = (store: ReturnType<typeof selectComponent>['store']) =>
    store.getState().modal?.form?.result;

  it('should list Component after Superatom', () => {
    renderWithMockStore(<SGroup type="MUL" />);
    fireEvent.mouseDown(screen.getByRole('combobox'));

    const options = screen
      .getAllByRole('option')
      .map((option) => option.textContent);

    expect(options).toEqual([
      'Data',
      'Multiple group (#)',
      'SRU polymer (n)',
      'Copolymer (co)',
      'Superatom',
      'Component',
      'Query component',
      'Nucleotide Component',
    ]);
  });

  it('should allow Apply with an empty Component order', () => {
    const { store, input } = selectComponent();

    expect(input.value).toBe('');
    expect(resultOf(store)).toMatchObject({ type: 'COM' });
    expect(resultOf(store)?.componentOrder).toBeUndefined();
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it('should store the entered order as a number', () => {
    const { store, input } = selectComponent();

    fireEvent.change(input, { target: { value: '2' } });

    expect(resultOf(store)).toMatchObject({ type: 'COM', componentOrder: 2 });
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it.each(['0', '-1', '1.5', 'abc', '1000'])(
    'should refuse the order %s',
    (value) => {
      const { input } = selectComponent();

      fireEvent.change(input, { target: { value } });

      expect(screen.getByTestId('OK')).toBeDisabled();
    },
  );

  it('should allow Apply again after an invalid order is cleared', () => {
    const { store, input } = selectComponent();

    fireEvent.change(input, { target: { value: '0' } });
    fireEvent.change(input, { target: { value: '' } });

    expect(resultOf(store)?.componentOrder).toBeUndefined();
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it('should suggest the next order when one is given', () => {
    const { store, input } = selectComponent(4);

    expect(input.value).toBe('4');
    expect(resultOf(store)).toMatchObject({ type: 'COM', componentOrder: 4 });
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it('should leave the order empty when there is nothing to suggest', () => {
    const { input } = selectComponent(null);

    expect(input.value).toBe('');
  });

  it('should let the user clear the suggested order', () => {
    const { store, input } = selectComponent(4);

    fireEvent.change(input, { target: { value: '' } });

    expect(input.value).toBe('');
    expect(resultOf(store)?.componentOrder).toBeUndefined();
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it('should suggest the order again after switching to another type and back', () => {
    const { store } = selectComponent(4);

    selectType('Superatom');
    expect(resultOf(store)).not.toHaveProperty('componentOrder');

    selectType('Component');
    expect(resultOf(store)).toMatchObject({ type: 'COM', componentOrder: 4 });
  });

  it('should show the order of an existing component', () => {
    renderWithMockStore(<SGroup type="COM" componentOrder={2} />, {
      modal: {
        name: '',
        prop: null,
        parentModal: null,
        form: { errors: {}, result: { type: 'COM', componentOrder: 2 } },
      },
    });

    expect(screen.getByLabelText('Component order')).toHaveValue('2');
    expect(screen.getByTestId('OK')).toBeEnabled();
  });

  it('should keep an existing component without an order empty', () => {
    const { store } = renderWithMockStore(<SGroup type="COM" />, {
      modal: {
        name: '',
        prop: null,
        parentModal: null,
        form: { errors: {}, result: { type: 'COM' } },
      },
    });

    expect(screen.getByLabelText('Component order')).toHaveValue('');
    expect(
      store.getState().modal?.form?.result?.componentOrder,
    ).toBeUndefined();
    expect(screen.getByTestId('OK')).toBeEnabled();
  });
});

const reducer = combineReducers({
  modal: modalReducer,
});

function renderWithMockStore(
  component: ReactElement,
  initialState?: Partial<ReturnType<typeof reducer>>,
) {
  const store = createStore(
    reducer,
    initialState ?? {
      modal: {
        name: '',
        prop: null,
        parentModal: null,
        form: {
          errors: {},
          result: {
            type: 'MUL',
          },
        },
      },
    },
  );
  return {
    ...rtlRender(<Provider store={store}>{component}</Provider>),
    store,
  };
}
