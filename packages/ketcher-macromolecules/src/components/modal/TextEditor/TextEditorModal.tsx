import { TextEditorDialog } from 'ketcher-react';
import { TextEditorProps } from 'components/modal/modalContainer';
import { TextEditorOverlay } from './TextEditorModal.styles';

export const TextEditorModal = ({
  content = '',
  onSubmit,
  onCancel,
  onClose,
}: Readonly<TextEditorProps>) => {
  const handleOk = (result: unknown) => {
    const { content: nextContent = '' } = (result ?? {}) as {
      content?: string;
    };

    onClose();
    onSubmit?.(nextContent);
  };

  const handleCancel = () => {
    onClose();
    onCancel?.();
  };

  return (
    <TextEditorOverlay data-testid="text-editor-modal">
      <TextEditorDialog
        content={content}
        onOk={handleOk}
        onCancel={handleCancel}
      />
    </TextEditorOverlay>
  );
};
