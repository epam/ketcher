import { fireEvent, render, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import { configureAppStore } from 'state';
import { withThemeAndStoreProvider } from 'src/testUtils/storeProviders';
import { type ButtonsConfig, LeftMenuComponent } from './LeftMenuComponent';

const SHAPES_DROPDOWN = 'shapes-drop-down-button';

const hide = (...names: string[]): ButtonsConfig =>
  Object.fromEntries(names.map((name) => [name, { hidden: true }]));

const renderMenu = (buttons?: ButtonsConfig) =>
  render(withThemeAndStoreProvider(<LeftMenuComponent buttons={buttons} />));

const renderSequenceMenu = (isSequenceEditInRNABuilderMode: boolean) => {
  const { editor } = configureAppStore().getState();
  const subscription = { add: vi.fn(), remove: vi.fn() };

  render(
    withThemeAndStoreProvider(<LeftMenuComponent />, {
      editor: {
        ...editor,
        editorLayoutMode: 'sequence-layout-mode',
        editor: {
          isSequenceEditInRNABuilderMode,
          events: {
            layoutModeChange: subscription,
            toggleSequenceEditInRNABuilderMode: subscription,
          },
        },
      },
    }),
  );
};

describe('LeftMenuComponent in sequence mode', () => {
  it('enables static object buttons and disables erase and bonds', () => {
    renderSequenceMenu(false);

    expect(screen.getByTestId('shape-ellipse')).toBeEnabled();
    expect(screen.getByTestId('text')).toBeEnabled();
    expect(screen.getByTestId('images')).toBeEnabled();
    expect(screen.getByTestId('erase')).toBeDisabled();
    expect(screen.getByTestId('single-bond')).toBeDisabled();
  });

  it('disables static object buttons during RNA builder editing', () => {
    renderSequenceMenu(true);

    expect(screen.getByTestId('shape-ellipse')).toBeDisabled();
    expect(screen.getByTestId('text')).toBeDisabled();
    expect(screen.getByTestId('images')).toBeDisabled();
  });
});

describe('LeftMenuComponent buttons config', () => {
  it.each([undefined, {}, { text: { hidden: false } }])(
    'shows all static object buttons for config %j',
    (buttons) => {
      renderMenu(buttons);

      expect(screen.getByTestId(SHAPES_DROPDOWN)).toBeInTheDocument();
      expect(screen.getByTestId('shape-ellipse')).toBeInTheDocument();
      expect(screen.getByTestId('text')).toBeInTheDocument();
      expect(screen.getByTestId('images')).toBeInTheDocument();
    },
  );

  it.each([
    ['text', 'images'],
    ['images', 'text'],
  ])('hides only %s', (hidden, visible) => {
    renderMenu(hide(hidden));

    expect(screen.queryByTestId(hidden)).not.toBeInTheDocument();
    expect(screen.getByTestId(visible)).toBeInTheDocument();
    expect(screen.getByTestId(SHAPES_DROPDOWN)).toBeInTheDocument();
  });

  it('shows the next shape when the first one is hidden', () => {
    renderMenu(hide('shape-ellipse'));

    expect(screen.queryByTestId('shape-ellipse')).not.toBeInTheDocument();
    expect(screen.getByTestId('shape-rectangle')).toBeInTheDocument();
  });

  it('lists only the visible shapes in the open dropdown', () => {
    const root = document.createElement('div');
    root.className = 'Ketcher-polymer-editor-root';
    document.body.appendChild(root);

    try {
      renderMenu(hide('shape-ellipse'));
      fireEvent.click(
        within(screen.getByTestId(SHAPES_DROPDOWN)).getByTestId(
          'dropdown-expand',
        ),
      );

      const dropdown = within(screen.getByTestId('multi-tool-dropdown'));
      expect(dropdown.queryByTestId('shape-ellipse')).not.toBeInTheDocument();
      expect(dropdown.getByTestId('shape-rectangle')).toBeInTheDocument();
      expect(dropdown.getByTestId('shape-line')).toBeInTheDocument();
    } finally {
      root.remove();
    }
  });

  it.each([[['shapes']], [['shape-ellipse', 'shape-rectangle', 'shape-line']]])(
    'hides the shapes dropdown for %j',
    (names) => {
      renderMenu(hide(...names));

      expect(screen.queryByTestId(SHAPES_DROPDOWN)).not.toBeInTheDocument();
      expect(screen.getByTestId('text')).toBeInTheDocument();
    },
  );

  it('removes the static object menu when all its buttons are hidden', () => {
    renderMenu(hide('shapes', 'text', 'images'));

    expect(screen.getByTestId('left-toolbar').children).toHaveLength(1);
  });

  it('keeps the other toolbar buttons regardless of the config', () => {
    renderMenu(hide('hand', 'erase'));

    expect(screen.getByTestId('hand')).toBeInTheDocument();
    expect(screen.getByTestId('erase')).toBeInTheDocument();
  });
});
