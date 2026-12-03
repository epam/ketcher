/// <reference path="./typings.d.ts" />

import '@testing-library/jest-dom/vitest';
import type { ComponentProps } from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { Subscription } from 'subscription';
import type { MonomerCreationWizardRequest } from 'ketcher-core';
import { describe, expect, it, vi } from 'vitest';
import { Editor } from './Editor';

const mockMicroEditor = {
  event: { monomerWizardStateChange: new Subscription<boolean>() },
  closeMonomerCreationWizard: vi.fn(),
  openMonomerCreationWizardFromMacro: vi.fn(),
  focusCliparea: vi.fn(),
  errorHandler: vi.fn(),
};
const mockMacroEditor = {
  isLongSequence: false,
  events: {
    openMonomerCreationWizard: new Subscription<MonomerCreationWizardRequest>(),
    modelChange: new Subscription(),
    layoutModeChange: new Subscription(),
  },
  modeEvents: {
    switchToMacromoleculesMode: new Subscription(),
    macromoleculesModeActivated: new Subscription(),
    switchToMoleculesMode: new Subscription(),
  },
  switchToMacromolecules: vi.fn(),
  switchToMicromolecules: vi.fn(),
  finishMonomerWizardSession: vi.fn(),
  ensureDefaultMonomersLibraryLoaded: vi.fn().mockResolvedValue(undefined),
};

vi.mock('ketcher-core', () => ({
  ketcherProvider: { getIndexById: () => 0 },
}));
vi.mock('./MicromoleculesEditor', () => ({
  MicromoleculesEditor: ({
    onInit,
    onSetKetcherId,
    togglerComponent,
  }: {
    onInit: (ketcher: unknown) => void;
    onSetKetcherId: (id: string) => void;
    togglerComponent: React.ReactNode;
  }) => (
    <>
      <button
        onClick={() => {
          onSetKetcherId('wizard-test');
          onInit({ id: 'wizard-test', editor: mockMicroEditor });
        }}
      >
        Init micro
      </button>
      {togglerComponent}
    </>
  ),
}));
vi.mock('ketcher-macromolecules', () => ({
  __esModule: true,
  default: ({
    onInit,
    togglerComponent,
  }: {
    onInit: (editor: unknown) => void;
    togglerComponent: React.ReactNode;
  }) => (
    <>
      <button data-testid="init-macro" onClick={() => onInit(mockMacroEditor)}>
        Init macro
      </button>
      {togglerComponent}
    </>
  ),
}));
vi.mock('./script/ui/views/toolbars/ModeControl', () => ({
  ModeControl: ({
    disabled,
    isPolymerEditor,
    toggle,
  }: {
    disabled: boolean;
    isPolymerEditor: boolean;
    toggle: (macro: boolean) => void;
  }) => (
    <button
      data-testid="mode-switch"
      disabled={disabled}
      onClick={() => toggle(!isPolymerEditor)}
    >
      {isPolymerEditor ? 'Macromolecules' : 'Molecules'}
    </button>
  ),
}));
vi.mock('./script/ui/views/components', () => ({
  LoadingCircles: () => null,
}));

const initialize = async () => {
  render(<Editor {...({} as ComponentProps<typeof Editor>)} />);
  fireEvent.click(screen.getByText('Init micro'));
  fireEvent.click(await screen.findByTestId('init-macro'));
  await act(async () =>
    mockMacroEditor.modeEvents.switchToMacromoleculesMode.dispatch(),
  );
  vi.clearAllMocks();
};

describe('Editor monomer wizard mode bridge', () => {
  it('announces canvas mode switches after the editor transition completes', async () => {
    await initialize();
    const transitions: string[] = [];
    const details: Array<{ ketcherId: string; mode: string }> = [];
    const macroWrapper = screen
      .getByTestId('init-macro')
      .closest('[data-ketcher-editor]') as HTMLElement;

    mockMacroEditor.switchToMicromolecules.mockImplementation(() => {
      transitions.push('switch:molecules');
    });
    mockMacroEditor.switchToMacromolecules.mockImplementation(() => {
      transitions.push('switch:macromolecules');
    });
    const onCanvasModeSwitchComplete = (event: Event) => {
      const { detail } = event as CustomEvent<{
        ketcherId: string;
        mode: string;
      }>;
      details.push(detail);
      transitions.push(`complete:${detail.mode}:${macroWrapper.style.display}`);
    };
    globalThis.addEventListener(
      'canvasModeSwitchComplete',
      onCanvasModeSwitchComplete,
    );

    try {
      fireEvent.click(screen.getAllByTestId('mode-switch')[0]);
      await waitFor(() =>
        expect(transitions).toContain('complete:molecules:none'),
      );

      fireEvent.click(screen.getAllByTestId('mode-switch')[0]);
      await waitFor(() =>
        expect(transitions).toContain('complete:macromolecules:'),
      );
    } finally {
      globalThis.removeEventListener(
        'canvasModeSwitchComplete',
        onCanvasModeSwitchComplete,
      );
    }

    expect(transitions).toEqual([
      'switch:molecules',
      'complete:molecules:none',
      'switch:macromolecules',
      'complete:macromolecules:',
    ]);
    expect(details).toEqual([
      { ketcherId: 'wizard-test', mode: 'molecules' },
      { ketcherId: 'wizard-test', mode: 'macromolecules' },
    ]);
    expect(macroWrapper).toHaveAttribute('data-ketcher-id', 'wizard-test');
  });

  it('converts when macro mode is requested before the macro editor is ready', async () => {
    vi.clearAllMocks();
    render(<Editor {...({} as ComponentProps<typeof Editor>)} />);
    fireEvent.click(screen.getByText('Init micro'));
    const initializeMacro = await screen.findByTestId('init-macro');

    fireEvent.click(screen.getAllByTestId('mode-switch')[0]);
    expect(mockMacroEditor.switchToMacromolecules).not.toHaveBeenCalled();
    fireEvent.click(initializeMacro);

    await waitFor(() => {
      expect(mockMacroEditor.switchToMacromolecules).toHaveBeenCalledTimes(1);
    });
  });

  it('switches temporarily and restores only after the completion callback', async () => {
    await initialize();
    const request: MonomerCreationWizardRequest = { mode: 'create' };
    act(() =>
      mockMacroEditor.events.openMonomerCreationWizard.dispatch(request),
    );

    expect(
      mockMicroEditor.openMonomerCreationWizardFromMacro,
    ).toHaveBeenCalledWith(request, expect.any(Function));
    expect(screen.getAllByTestId('mode-switch')[0]).toBeDisabled();
    expect(screen.getAllByTestId('mode-switch')[0]).toHaveTextContent(
      'Molecules',
    );
    expect(mockMacroEditor.switchToMicromolecules).not.toHaveBeenCalled();

    act(() => mockMicroEditor.event.monomerWizardStateChange.dispatch(false));
    expect(screen.getAllByTestId('mode-switch')[0]).toBeDisabled();
    act(() => mockMacroEditor.modeEvents.switchToMacromoleculesMode.dispatch());
    expect(mockMacroEditor.switchToMacromolecules).not.toHaveBeenCalled();

    const finish =
      mockMicroEditor.openMonomerCreationWizardFromMacro.mock.calls[0][1];
    act(() => finish(true));
    expect(mockMacroEditor.finishMonomerWizardSession).toHaveBeenCalledWith(
      true,
    );
    expect(screen.getAllByTestId('mode-switch')[0]).not.toBeDisabled();
    expect(screen.getAllByTestId('mode-switch')[0]).toHaveTextContent(
      'Macromolecules',
    );
    expect(mockMacroEditor.switchToMacromolecules).not.toHaveBeenCalled();
  });

  /*
   * Rebuilding the canvas measures the DOM (monomer labels are positioned from
   * getBBox), which silently returns zeros inside a display:none subtree.
   */
  it('rebuilds the canvas only once the macromolecules editor is visible', async () => {
    await initialize();
    const macroWrapperDisplay = () =>
      (
        screen
          .getByTestId('init-macro')
          .closest('[data-ketcher-editor]') as HTMLElement
      ).style.display;
    const displayWhenRestored: string[] = [];
    mockMacroEditor.finishMonomerWizardSession.mockImplementationOnce(() => {
      displayWhenRestored.push(macroWrapperDisplay());
    });

    act(() =>
      mockMacroEditor.events.openMonomerCreationWizard.dispatch({
        mode: 'create',
      }),
    );
    expect(macroWrapperDisplay()).toBe('none');

    const finish =
      mockMicroEditor.openMonomerCreationWizardFromMacro.mock.calls[0][1];
    act(() => finish(true));

    expect(displayWhenRestored).toEqual(['']);
    expect(macroWrapperDisplay()).toBe('');
  });

  it('restores macro mode after an opening error without converting the original canvas', async () => {
    await initialize();
    mockMicroEditor.openMonomerCreationWizardFromMacro.mockImplementationOnce(
      () => {
        throw new Error('Invalid selection');
      },
    );
    act(() =>
      mockMacroEditor.events.openMonomerCreationWizard.dispatch({
        mode: 'create',
      }),
    );
    expect(mockMacroEditor.finishMonomerWizardSession).toHaveBeenCalledWith(
      false,
    );
    expect(mockMicroEditor.errorHandler).toHaveBeenCalledWith(
      'Invalid selection',
    );
    expect(screen.getAllByTestId('mode-switch')[0]).not.toBeDisabled();
    expect(mockMacroEditor.switchToMicromolecules).not.toHaveBeenCalled();
  });

  it('disables the mode switch for an ordinary molecules wizard too', async () => {
    await initialize();
    act(() => mockMicroEditor.event.monomerWizardStateChange.dispatch(true));
    expect(screen.getAllByTestId('mode-switch')[0]).toBeDisabled();
    act(() => mockMicroEditor.event.monomerWizardStateChange.dispatch(false));
    expect(screen.getAllByTestId('mode-switch')[0]).not.toBeDisabled();
  });

  it('updates the mode switch when a long sequence is loaded', async () => {
    await initialize();
    const modeSwitch = screen.getAllByTestId('mode-switch')[0];

    expect(modeSwitch).not.toBeDisabled();

    mockMacroEditor.isLongSequence = true;
    act(() => mockMacroEditor.events.modelChange.dispatch());

    expect(modeSwitch).toBeDisabled();

    mockMacroEditor.isLongSequence = false;
    act(() => mockMacroEditor.events.modelChange.dispatch());

    expect(modeSwitch).not.toBeDisabled();
  });

  it('updates the mode switch when macromolecules mode is activated', async () => {
    await initialize();
    const modeSwitch = screen.getAllByTestId('mode-switch')[0];

    expect(modeSwitch).not.toBeDisabled();

    mockMacroEditor.isLongSequence = true;
    act(() =>
      mockMacroEditor.modeEvents.macromoleculesModeActivated.dispatch(),
    );

    expect(modeSwitch).toBeDisabled();

    mockMacroEditor.isLongSequence = false;
    act(() =>
      mockMacroEditor.modeEvents.macromoleculesModeActivated.dispatch(),
    );

    expect(modeSwitch).not.toBeDisabled();
  });
});
