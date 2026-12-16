import type {
  AtomLabel,
  AttachmentPointName,
  RnaPresetComponentKey,
} from 'ketcher-core';
import styles from './AttachmentPoint.module.less';

import { useAttachmentPointSelectsData } from '../../hooks/useAttachmentPointSelectsData';
import AttachmentPointControls from '../AttachmentPointControls/AttachmentPointControls';
import type Editor from '../../../../../../editor';
import { Icon } from '../../../../../../../components';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

type Props = {
  name: AttachmentPointName;
  editor: Editor;
  componentKey?: RnaPresetComponentKey;
  onNameChange: (
    currentName: AttachmentPointName,
    newName: AttachmentPointName,
  ) => void;
  onLeavingAtomChange: (
    apName: AttachmentPointName,
    newLeavingAtomLabel: AtomLabel,
  ) => void;
  onRemove: (name: AttachmentPointName) => void;
};

const AttachmentPoint = ({
  name,
  editor,
  componentKey,
  onNameChange,
  onLeavingAtomChange,
  onRemove,
}: Props) => {
  const { t } = useTranslation('components');
  const attachmentPointsContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = attachmentPointsContainerRef.current;
    if (!element) {
      return;
    }

    const mouseOverHandler = () => {
      if (componentKey) editor.setRnaComponentAttachmentPoints(componentKey);
      editor.highlightAttachmentPoint(name);
    };

    const mouseLeaveHandler = () => {
      editor.highlightAttachmentPoint(null);
    };

    element.addEventListener('mouseover', mouseOverHandler);
    element.addEventListener('mouseleave', mouseLeaveHandler);

    return () => {
      element.removeEventListener('mouseover', mouseOverHandler);
      element.removeEventListener('mouseleave', mouseLeaveHandler);
    };
  }, [editor, name, componentKey]);

  const [highlight, setHighlight] = useState(false);

  useEffect(() => {
    const handleAttachmentPointHighlight = (event: Event) => {
      const attachmentPointName = (event as CustomEvent<AttachmentPointName>)
        .detail;
      setHighlight(attachmentPointName === name);
    };
    const handleResetAttachmentPointHighlight = (event: Event) => {
      const attachmentPointName = (event as CustomEvent<AttachmentPointName>)
        .detail;
      if (attachmentPointName === name) {
        setHighlight(false);
      }
    };

    globalThis.addEventListener(
      'highlightAttachmentPointControls',
      handleAttachmentPointHighlight,
    );
    globalThis.addEventListener(
      'resetHighlightAttachmentPointControls',
      handleResetAttachmentPointHighlight,
    );

    return () => {
      globalThis.removeEventListener(
        'highlightAttachmentPointControls',
        handleAttachmentPointHighlight,
      );
      globalThis.removeEventListener(
        'resetHighlightAttachmentPointControls',
        handleResetAttachmentPointHighlight,
      );
    };
  }, [name]);

  const selectsData = useAttachmentPointSelectsData(editor, name, componentKey);

  if (!selectsData) {
    return null;
  }

  const handleNameChange = (newName: AttachmentPointName) => {
    if (newName !== name) {
      if (componentKey) editor.setRnaComponentAttachmentPoints(componentKey);
      onNameChange(name, newName);
    }
  };

  const handleLeavingAtomChange = (newLeavingAtomLabel: AtomLabel) => {
    if (componentKey) editor.setRnaComponentAttachmentPoints(componentKey);
    onLeavingAtomChange(name, newLeavingAtomLabel);
  };

  const handleRemove = () => {
    if (componentKey) editor.setRnaComponentAttachmentPoints(componentKey);
    onRemove(name);
  };

  return (
    <AttachmentPointControls
      data={selectsData}
      onNameChange={handleNameChange}
      onLeavingAtomChange={handleLeavingAtomChange}
      className={styles.selects}
      highlight={highlight}
      additionalControls={
        <button
          className={styles.removeButton}
          onClick={handleRemove}
          aria-label={t('monomerCreationWizard.removeAttachmentPoint')}
          data-testid={`attachment-point-delete-button-${name}`}
        >
          <Icon name="deleteMenu" />
        </button>
      }
      ref={attachmentPointsContainerRef}
    />
  );
};

export default AttachmentPoint;
