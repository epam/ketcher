import { vi } from 'vitest';
import type { StructServiceProvider } from 'ketcher-core';

// Shared by the Editor tests that mock both editors.

interface FakeKetcher {
  id: string;
  editor: {
    event: {
      monomerWizardStateChange: { add: () => void; remove: () => void };
    };
    focusCliparea: () => void;
    closeMonomerCreationWizard: () => void;
  };
}

export const fakeKetcher: FakeKetcher = {
  id: 'editor-test',
  editor: {
    event: { monomerWizardStateChange: { add: vi.fn(), remove: vi.fn() } },
    focusCliparea: vi.fn(),
    closeMonomerCreationWizard: vi.fn(),
  },
};

// Stands for the molecules editor: a click makes it report that it started.
export const MicromoleculesEditorMock = ({
  onSetKetcherId,
  onInit,
}: {
  onSetKetcherId: (id: string) => void;
  onInit: (ketcher: FakeKetcher) => void;
}) => (
  <button
    data-testid="micro-editor"
    onClick={() => {
      onSetKetcherId(fakeKetcher.id);
      onInit(fakeKetcher);
    }}
  >
    Micro editor
  </button>
);

export const ModeControlMock = ({
  toggle,
  isPolymerEditor,
}: {
  toggle: (value: boolean) => void;
  isPolymerEditor: boolean;
}) => (
  <button data-testid="mode-toggle" onClick={() => toggle(!isPolymerEditor)}>
    {isPolymerEditor ? 'to molecules' : 'to macromolecules'}
  </button>
);

export const structServiceProvider: StructServiceProvider = {
  mode: 'standalone',
  createStructService: () => {
    throw new Error('not used by these tests');
  },
};

// The two editor areas are the wrappers with data-ketcher-editor, macro first.
export const editorAreas = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-ketcher-editor]'));
