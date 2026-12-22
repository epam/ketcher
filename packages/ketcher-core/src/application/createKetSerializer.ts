import { KetSerializer } from 'domain/serializers';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// For callers that read KET with no editor in hand. The current editor is
// looked up on every call, so a serializer created before any editor exists
// uses the editor created later.
export function createKetSerializer(): KetSerializer {
  return new KetSerializer({
    reportError: (message) => {
      const editor = provideEditorInstance()?.ketSerializerEditor;
      if (!editor) {
        throw new Error(
          `KetSerializer: no editor to report "${message}" to. Create an editor before reading KET, or pass a KetSerializerEditor to the KetSerializer constructor.`,
        );
      }
      editor.reportError(message);
    },
    getMonomersLibraryJson: () =>
      provideEditorInstance()?.ketSerializerEditor.getMonomersLibraryJson(),
  });
}
