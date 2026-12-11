declare module 'ketcher-macromolecules' {
  import type * as React from 'react';
  import type {
    CoreEditor,
    EditorType,
    IRnaPreset,
    RnaPresetCreationWizardRequest,
    RnaPresetRecognition,
    RnaPresetWizardSource,
  } from 'ketcher-core';
  interface MacromoleculesEditorProps {
    ketcherId: string;
    togglerComponent?: JSX.Element;
  }
  const MacromoleculesEditor: React.ComponentType<MacromoleculesEditorProps>;
  export default MacromoleculesEditor;

  export function getRnaPresetRecognition(
    editor: CoreEditor,
    editorType?: EditorType,
  ):
    | (RnaPresetRecognition & {
        sourcePreset: RnaPresetWizardSource | undefined;
      })
    | undefined;

  export function getRnaPresetCreationWizardRequest(
    editor: CoreEditor,
    editorType: EditorType,
    mode: 'create' | 'instance' | 'all',
    opened: RnaPresetRecognition & {
      sourcePreset: RnaPresetWizardSource | undefined;
    },
  ): RnaPresetCreationWizardRequest | undefined;

  export function getLibraryRnaPresetCreationWizardRequest(
    editor: CoreEditor,
    editorType: EditorType,
    mode: 'library' | 'duplicate',
    preset: IRnaPreset,
  ): RnaPresetCreationWizardRequest | undefined;
}
