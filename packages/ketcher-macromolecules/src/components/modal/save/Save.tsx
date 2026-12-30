/****************************************************************************
 * Copyright 2021 EPAM Systems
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

import { useMemo, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { Modal } from 'components/shared/modal';
import { Option } from 'components/shared/dropDown/dropDown';
import { localizeOptions } from 'helpers/localizeOptions';
import { TextArea } from 'components/shared/TextArea';
import { TextInputField } from 'components/shared/textInputField';
import { getPropertiesByFormat, SupportedFormats } from 'helpers/formats';
import { ActionButton } from 'components/shared/actionButton';
import { IconButton, IndigoProvider } from 'ketcher-react';
import {
  ChemicalMimeType,
  type CoreEditor,
  KetSerializer,
  StructService,
  KetcherLogger,
  getSvgFromDrawnStructures,
  isClipboardAPIAvailable,
  isHelmCompatible,
  provideEditorInstance,
} from 'ketcher-core';
import { saveAs } from 'file-saver';
import { RequiredModalProps } from '../modalContainer';
import { LoadingCircles } from '../Open/AnalyzingFile/LoadingCircles';
import {
  Form,
  Loader,
  PreviewContainer,
  Row,
  StyledDropdown,
  stylesForExpanded,
  SvgPreview,
} from './Save.styles';
import styled from '@emotion/styled';
import { useAppDispatch } from 'hooks';
import { openErrorModal } from 'state/modal';
const optionsConfig: Array<Option & { id: SupportedFormats }> = [
  { id: 'ket', label: 'Ket Format' },
  { id: 'mol', label: 'MDL Molfile V3000' },
  {
    id: 'sequence',
    label: 'Sequence (1-letter code)',
    labelKey: 'save.formats.sequence1Letter',
  },
  {
    id: 'sequence-3-letter',
    label: 'Sequence (3-letter code)',
    labelKey: 'save.formats.sequence3Letter',
  },
  { id: 'fasta', label: 'FASTA' },
  { id: 'idt', label: 'IDT' },
  { id: 'axo-labs', label: 'AxoLabs' },
  { id: 'svg', label: 'SVG Document', labelKey: 'save.formats.svgDocument' },
  { id: 'helm', label: 'HELM' },
  { id: 'biln', label: 'BILN' },
];

const formatDetector = {
  mol: ChemicalMimeType.Mol,
  fasta: ChemicalMimeType.FASTA,
  sequence: ChemicalMimeType.SEQUENCE,
  'sequence-3-letter': ChemicalMimeType.PeptideSequenceThreeLetter,
  idt: ChemicalMimeType.IDT,
  'axo-labs': ChemicalMimeType.AXOLABS,
  helm: ChemicalMimeType.HELM,
  biln: ChemicalMimeType.BILN,
};

const StyledModal = styled(Modal)({
  '& div.MuiPaper-root': {
    background: 'white',
    minHeight: '400px',
    minWidth: '430px',
  },

  '& .MuiDialogContent-root': {
    overflow: 'hidden',
    height: '100%',
  },
});

const notifySequenceFormatDataLoss = (
  fileFormat: SupportedFormats,
  editor: CoreEditor,
  t: TFunction,
) => {
  if (
    fileFormat !== 'fasta' &&
    fileFormat !== 'sequence' &&
    fileFormat !== 'sequence-3-letter'
  ) {
    return;
  }
  if (editor.drawingEntitiesManager.hasModificationsLostInSequenceFormats()) {
    editor.events.error.dispatch(
      t('save.sequenceModifiedMonomersExportNotice'),
    );
  }
  if (editor.drawingEntitiesManager.hasConnectionsLostInSequenceFormats()) {
    editor.events.error.dispatch(t('save.sequenceSideChainsExportNotice'));
  }
};

const getErrorText = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  return typeof error === 'string' ? error : JSON.stringify(error);
};

export const Save = ({
  onClose,
  isModalOpen,
}: RequiredModalProps): JSX.Element => {
  const { t } = useTranslation('macromoleculesDialogs');
  const options = useMemo(() => localizeOptions(optionsConfig, t), [t]);
  const dispatch = useAppDispatch();
  const indigo = IndigoProvider.getIndigo() as StructService;
  const editor = provideEditorInstance();
  const [currentFileFormat, setCurrentFileFormat] =
    useState<SupportedFormats>('ket');
  const [currentFileName, setCurrentFileName] = useState('ketcher');
  const [struct, setStruct] = useState(() => {
    const ketSerializer = new KetSerializer();
    return ketSerializer.serialize(
      editor.drawingEntitiesManager.micromoleculesHiddenEntities.clone(),
      editor.drawingEntitiesManager,
    );
  });
  const [isLoading, setIsLoading] = useState(false);
  const [svgData, setSvgData] = useState<string | undefined>();

  const handleSelectChange = async (fileFormat: SupportedFormats) => {
    setCurrentFileFormat(fileFormat);
    const ketSerializer = new KetSerializer();
    const serializedKet = ketSerializer.serialize(
      editor.drawingEntitiesManager.micromoleculesHiddenEntities.clone(),
      editor.drawingEntitiesManager,
    );
    setSvgData(undefined);
    if (fileFormat === 'ket') {
      setStruct(serializedKet);
      return;
    }
    if (fileFormat === 'svg') {
      const svgData = getSvgFromDrawnStructures(editor.canvas, 'preview');
      setSvgData(svgData);
      return;
    }
    if (fileFormat === 'helm') {
      if (editor.drawingEntitiesManager.molecules.length > 0) {
        editor.events.error.dispatch(t('save.helmSmilesExportNotice'));
      }
      if (
        !isHelmCompatible(
          [...editor.drawingEntitiesManager.monomers.values()],
          editor.monomersLibrary,
        )
      ) {
        editor.events.error.dispatch(t('save.helmAliasExportNotice'));
      }
    }

    try {
      setIsLoading(true);
      if (
        fileFormat === 'fasta' ||
        fileFormat === 'sequence' ||
        fileFormat === 'idt'
      ) {
        const isValid =
          editor.drawingEntitiesManager.validateIfApplicableForFasta();
        if (!isValid) {
          throw new Error(t('save.sequenceTypeRecognitionError'));
        }
      }
      // FASTA cannot represent a mix of RNA and DNA (both collapse to the same
      // letter codes). IDT can, so this check is intentionally FASTA-only.
      if (
        fileFormat === 'fasta' &&
        editor.drawingEntitiesManager.hasRnaAndDnaMix()
      ) {
        throw new Error(t('save.sequenceTypeRecognitionError'));
      }
      notifySequenceFormatDataLoss(fileFormat, editor, t);
      const formatProperties = getPropertiesByFormat(fileFormat);
      // Pass format-specific options (e.g., 'molfile-saving-mode': '3000' for MOL V3000)
      // to ensure correct format version is used during conversion
      const result = await indigo.convert(
        {
          struct: serializedKet,
          input_format: ChemicalMimeType.KET,
          output_format: formatDetector[fileFormat],
        },
        formatProperties.options,
      );
      setStruct(result.struct);
    } catch (error) {
      const errorMessage = t('save.convertError', {
        error: getErrorText(error),
      });
      dispatch(openErrorModal(errorMessage));
      KetcherLogger.error(errorMessage);
      setCurrentFileFormat('ket');
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (value: string) => {
    setCurrentFileName(value);
  };

  const handleSave = () => {
    let blobPart;
    if (currentFileFormat === 'svg') {
      const svgData = getSvgFromDrawnStructures(editor.canvas, 'file');
      if (!svgData) {
        onClose();
        return;
      }
      blobPart = svgData;
    } else {
      blobPart = struct;
    }
    const blob = new Blob([blobPart], {
      type: getPropertiesByFormat(currentFileFormat).mime,
    });
    const formatProperties = getPropertiesByFormat(currentFileFormat);
    saveAs(blob, `${currentFileName}${formatProperties.extensions[0]}`);
    onClose();
  };

  const handleCopy = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();

    if (!isClipboardAPIAvailable()) {
      dispatch(openErrorModal(t('common:errors.featureNotAvailableInBrowser')));
      return;
    }

    void navigator.clipboard.writeText(struct).catch((error) => {
      KetcherLogger.error('copyAs.js::copyAs', error);
      dispatch(openErrorModal(t('common:errors.featureNotAvailableInBrowser')));
    });
  };

  return (
    <StyledModal
      title={t('save.title')}
      isOpen={isModalOpen}
      onClose={onClose}
      testId="save-structure-dialog"
      isDraggable
      isResizable={false}
    >
      <Modal.Content>
        <Form onSubmit={handleSave} id="save">
          <Row style={{ padding: '12px 12px 10px' }}>
            <div>
              <TextInputField
                value={currentFileName}
                id="filename"
                onChange={handleInputChange}
                label={t('save.fileName')}
                data-testid="filename-input"
              />
            </div>
            <StyledDropdown
              label={t('save.fileFormat')}
              options={options}
              currentSelection={currentFileFormat}
              selectionHandler={(value) =>
                handleSelectChange(value as SupportedFormats)
              }
              customStylesForExpanded={stylesForExpanded}
              testId="file-format-list"
            />
          </Row>
          {svgData ? (
            <SvgPreview
              dangerouslySetInnerHTML={{ __html: svgData }}
              data-testid="preview-area"
            />
          ) : (
            <PreviewContainer>
              <TextArea testId="preview-area" value={struct} readonly />
              <IconButton
                onClick={handleCopy}
                iconName="copy"
                title={t('save.copyToClipboard')}
                testId="copy-to-clipboard"
              />
              {isLoading && (
                <Loader>
                  <LoadingCircles />
                </Loader>
              )}
            </PreviewContainer>
          )}
        </Form>
      </Modal.Content>

      <Modal.Footer>
        <ActionButton
          label={t('common:button.cancel')}
          styleType="secondary"
          clickHandler={onClose}
          data-testid="cancel-button"
        />

        <ActionButton
          label={t('common:button.save')}
          clickHandler={handleSave}
          disabled={!currentFileName}
          data-testid="save-button"
        />
      </Modal.Footer>
    </StyledModal>
  );
};
