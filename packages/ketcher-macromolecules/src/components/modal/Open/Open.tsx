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
import { Modal } from 'components/shared/modal';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { ViewSwitcher } from './ViewSwitcher';
import { ActionButton } from 'components/shared/actionButton';
import { FileOpener, fileOpener } from './fileOpener';
import {
  type CoreEditor,
  ChemicalMimeType,
  KetSerializer,
  StructService,
  KetcherLogger,
  EditorHistory,
  macromoleculesFilesInputFormats,
  ModeTypes,
  normalizeError,
  provideEditorInstance,
  SequenceRenderer,
  Vec2,
  waitForPaint,
} from 'ketcher-core';
import { IndigoProvider } from 'ketcher-react';
import { RequiredModalProps } from '../modalContainer';
import { OpenFileWrapper, ReadingFileSpinner } from './Open.styles';
import {
  Loader,
  StyledDropdown as SaveDropdown,
  stylesForExpanded,
} from '../save/Save.styles';
import { LoadingCircles } from './AnalyzingFile/LoadingCircles';
import { useAppDispatch } from 'hooks';
import { openErrorModal, openErrorTooltip } from 'state/modal';
import { AnyAction, Dispatch } from 'redux';
import styled from '@emotion/styled';
import { Option } from 'components/shared/dropDown/dropDown';
import { localizeOptions } from 'helpers/localizeOptions';
import { MODAL_STATES, MODAL_STATES_VALUES } from './openModalStates';

export interface Props {
  onClose: () => void;
  isModalOpen: boolean;
}

const OpenModal = styled(Modal)(
  ({ modalWidth }) => `
    .MuiPaper-root {
      width: ${modalWidth};
      max-width: ${modalWidth};
    }`,
);

const OpenFooter = styled.div({
  width: '100%',
  display: 'flex',
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
});

const FooterSelectorContainer = styled.div({
  display: 'flex',
  height: '24px',
  fontSize: '12px',
});

const StyledDropdown = styled(SaveDropdown)({
  padding: 0,
  fontSize: '12px',

  '& .MuiSelect-select': {
    display: 'flex',
    alignItems: 'center',
    paddingBlock: 0,
    paddingInlineStart: '8px',
    paddingInlineEnd: '20px !important', // override MUI styles
    height: '100%',
  },

  '& span': {
    fontSize: '12px',
  },
});

const FooterFormatSelector = styled(StyledDropdown)(() => ({
  width: '140px',
}));

const FooterSequenceSelector = styled(StyledDropdown)({
  width: '76px',
  marginInlineStart: '8px',
});

const FooterPeptideLettersSelector = styled(StyledDropdown)({
  width: '105px',
  marginInlineStart: '8px',
});

const FooterButtonContainer = styled('div')({
  display: 'flex',
  gap: '10px',
});

const FooterButton = styled(ActionButton)({
  width: 'min-content',
});

const KET = 'ket';
const SEQ = 'seq';
const RNA = 'rna';
const PEPTIDE = 'peptide';
const FASTA = 'fasta';
const ONE_LETTER = 'one-letter';
const THREE_LETTER = 'three-letter';

const formatOptionsConfig: Array<Option> = [
  { id: 'ket', label: 'Ket Format' },
  { id: 'mol', label: 'MDL Molfile V3000' },
  { id: 'seq', label: 'Sequence', labelKey: 'open.formats.sequence' },
  { id: 'fasta', label: 'FASTA' },
  { id: 'idt', label: 'IDT' },
  { id: 'axo-labs', label: 'AxoLabs' },
  { id: 'helm', label: 'HELM' },
  { id: 'biln', label: 'BILN' },
];

const additionalOptionsConfig: Array<Option> = [
  { id: RNA, label: 'RNA' },
  { id: 'dna', label: 'DNA' },
  { id: PEPTIDE, label: 'Peptide', labelKey: 'open.formats.peptide' },
];

const peptideLettersFormatOptionsConfig: Array<Option> = [
  {
    id: ONE_LETTER,
    label: '1-letter code',
    labelKey: 'open.formats.oneLetterCode',
  },
  {
    id: THREE_LETTER,
    label: '3-letter code',
    labelKey: 'open.formats.threeLetterCode',
  },
];

const inputFormats = macromoleculesFilesInputFormats;

const positionStructureOnNextSequenceLine = (
  drawingEntitiesManager: NonNullable<
    ReturnType<KetSerializer['deserializeToDrawingEntities']>
  >['drawingEntitiesManager'],
) => {
  // Always place the imported structure at the next chain/line position,
  // independent of sequence edit mode (where getNewNodePosition() would
  // return an insertion point inside the current chain instead).
  const nextChainPosition = SequenceRenderer.getNextChainPosition();
  const firstEntityPosition =
    drawingEntitiesManager.allEntities[0]?.[1].position;

  if (!firstEntityPosition) {
    return;
  }

  const offset = Vec2.diff(nextChainPosition, new Vec2(firstEntityPosition));

  drawingEntitiesManager.allEntities.forEach(([, drawingEntity]) => {
    drawingEntitiesManager.moveDrawingEntityModelChange(drawingEntity, offset);
  });
};

const hasAddedStructureToCanvas = ({
  ketSerializer,
  editor,
  struct,
}: {
  ketSerializer: KetSerializer;
  editor: CoreEditor;
  struct: string;
}): boolean => {
  const isCanvasEmptyBeforeOpenStructure =
    !editor.drawingEntitiesManager.hasDrawingEntities;
  const deserialisedKet = ketSerializer.deserializeToDrawingEntities(struct);

  if (!deserialisedKet) {
    throw new Error('Error during parsing file');
  }

  if (!deserialisedKet.drawingEntitiesManager.hasDrawingEntities) {
    return false;
  }

  const isSequenceMode = editor.mode.modeName === 'sequence-layout-mode';
  const isSnakeMode = editor.mode.modeName === 'snake-layout-mode';
  const isFlexMode = editor.mode.modeName === 'flex-layout-mode';

  if (isSequenceMode && !isCanvasEmptyBeforeOpenStructure) {
    positionStructureOnNextSequenceLine(deserialisedKet.drawingEntitiesManager);
  } else {
    deserialisedKet.drawingEntitiesManager.centerMacroStructure();
  }

  const { command: modelChanges } =
    deserialisedKet.drawingEntitiesManager.mergeInto(
      editor.drawingEntitiesManager,
    );
  const editorHistory = EditorHistory.getInstance(editor);

  if (isFlexMode) {
    modelChanges.merge(
      editor.drawingEntitiesManager.recalculateAntisenseChains(),
    );
  }

  editor.drawingEntitiesManager.detectBondsOverlappedByMonomers();

  editor.renderersContainer.update(modelChanges);
  editorHistory.update(modelChanges);

  if (isSequenceMode) {
    modelChanges.setUndoOperationReverse();
    editor.events.selectMode.dispatch({
      mode: ModeTypes.sequence,
      mergeWithLatestHistoryCommand: true,
    });
  }

  if (isSnakeMode) {
    modelChanges.setUndoOperationReverse();
    editor.events.selectMode.dispatch({
      mode: ModeTypes.snake,
      mergeWithLatestHistoryCommand: true,
    });
  }

  if (isCanvasEmptyBeforeOpenStructure) {
    editor.zoomToStructuresIfNeeded();
  }

  editor.calculateAndStoreNextAutochainPosition(
    deserialisedKet.drawingEntitiesManager,
  );

  return true;
};

type LoadStructureParams = {
  struct: string;
  formatSelection: string;
  additionalSelection: string;
  peptideLettersFormatSelection: string;
  onCloseCallback: () => void;
  dispatch: Dispatch<AnyAction>;
  t: TFunction;
};

// #3761: a KET file that refers to a monomer template it doesn't define shows
// that error's own message; any other parse error shows the generic one.
const getKetParsingErrorMessage = (error: unknown, t: TFunction) => {
  const missingTemplateError =
    error instanceof Error &&
    error.message.startsWith('File doesn\'t contain definition for "');
  return missingTemplateError ? error.message : t('open.fileParsingError');
};

const loadStructure = async ({
  struct,
  formatSelection,
  additionalSelection,
  peptideLettersFormatSelection,
  onCloseCallback,
  dispatch,
  t,
}: LoadStructureParams) => {
  const isKet = formatSelection === KET;
  const isSeq = formatSelection === SEQ;
  const isFasta = formatSelection === FASTA;
  const ketSerializer = new KetSerializer();
  const editor = provideEditorInstance();
  let inputFormat;
  let fileData = struct;

  const showParsingError = (stringError: string) => {
    const errorMessage = t('open.convertError', { error: stringError });
    dispatch(
      openErrorModal({
        errorMessage,
        errorTitle: isSeq || isFasta ? t('open.unsupportedSymbols') : '',
      }),
    );
  };

  if (isKet) {
    try {
      const hasStructure = hasAddedStructureToCanvas({
        struct,
        ketSerializer,
        editor,
      });
      if (!hasStructure) {
        dispatch(openErrorTooltip('No structure'));
      }
      onCloseCallback();
    } catch (error) {
      showParsingError(getKetParsingErrorMessage(error, t));
    }
    return;
  } else if (
    isFasta ||
    (isSeq && peptideLettersFormatSelection !== THREE_LETTER)
  ) {
    inputFormat = inputFormats[formatSelection][additionalSelection];
    fileData = fileData.toUpperCase();
  } else if (isSeq && peptideLettersFormatSelection === THREE_LETTER) {
    inputFormat = inputFormats.seq.peptide3Letter;
  } else {
    inputFormat = inputFormats[formatSelection];
  }
  const indigo = IndigoProvider.getIndigo() as StructService;

  try {
    const ketStruct = await indigo.convert({
      struct: fileData,
      output_format: ChemicalMimeType.KET,
      input_format: inputFormat,
    });
    const hasStructure = hasAddedStructureToCanvas({
      struct: ketStruct.struct,
      ketSerializer,
      editor,
    });
    if (!hasStructure) {
      dispatch(openErrorTooltip('No structure'));
    }
    onCloseCallback();
  } catch (error) {
    const stringError = normalizeError(error).message;
    showParsingError(stringError);
    KetcherLogger.error(error);
  }
};

const onOk = async ({
  setIsLoading,
  clearCanvas = false,
  ...params
}: LoadStructureParams & {
  setIsLoading: (isLoading: boolean) => void;
  clearCanvas?: boolean;
}) => {
  setIsLoading(true);
  try {
    // Let the loader paint before the main thread is blocked: KET is parsed,
    // merged and rendered synchronously, and so is clearing a large canvas.
    await waitForPaint();
    if (clearCanvas) {
      const editor = provideEditorInstance();
      const history = EditorHistory.getInstance(editor);
      const modelChanges = editor.drawingEntitiesManager.deleteAllEntities();

      history.update(modelChanges);
      editor.renderersContainer.update(modelChanges);
      editor.zoomToStructuresIfNeeded();
    }
    await loadStructure(params);
  } finally {
    setIsLoading(false);
  }
};
const isAnalyzingFile = false;
const errorHandler = (error: string) => console.log(error);

const Open = ({ isModalOpen, onClose }: RequiredModalProps) => {
  const { t } = useTranslation('macromoleculesDialogs');
  const options = useMemo(() => localizeOptions(formatOptionsConfig, t), [t]);
  const additionalOptions = useMemo(
    () => localizeOptions(additionalOptionsConfig, t),
    [t],
  );
  const peptideLettersFormatOptions = useMemo(
    () => localizeOptions(peptideLettersFormatOptionsConfig, t),
    [t],
  );
  const dispatch = useAppDispatch();
  const [structStr, setStructStr] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [opener, setOpener] = useState<
    { chosenOpener: FileOpener } | undefined
  >();
  const [currentState, setCurrentState] = useState<MODAL_STATES_VALUES>(
    MODAL_STATES.openOptions,
  );
  const [formatSelection, setFormatSelection] = useState(KET);
  const [additionalSelection, setAdditionalSelection] = useState(RNA);
  const [peptideLettersFormatSelection, setPeptideLettersFormatSelection] =
    useState(ONE_LETTER);

  useEffect(() => {
    void (async () => {
      const chosenOpener = await fileOpener();
      setOpener({ chosenOpener });
    })();
  }, []);

  const onCloseCallback = useCallback(() => {
    setCurrentState(MODAL_STATES.openOptions);
    setStructStr('');
    setFormatSelection(KET);
    setAdditionalSelection(RNA);
    onClose();
  }, [onClose]);

  const onFileLoad = (files: File[]) => {
    const windowContext = globalThis as unknown as Record<string, unknown>;

    if (windowContext.isKetcherFullscreenBeforeFilePicker) {
      void document.documentElement.requestFullscreen?.().catch(() => {
        /* Fullscreen restoration failed or was denied by the browser */
      });
      windowContext.isKetcherFullscreenBeforeFilePicker = false;
    }

    const onLoad = (fileContent: string) => {
      setStructStr(fileContent);
      setCurrentState(MODAL_STATES.textEditor);
    };
    const onError = () => errorHandler('Error processing file');

    const fileName = files[0].name;
    const splittedFilenameByDot = fileName?.split('.');
    const fileExtension = splittedFilenameByDot.at(-1);

    setFileName(fileName);
    if (fileExtension) {
      const option = formatOptionsConfig.find((el) => el.id === fileExtension);
      const id = option?.id ? option.id : SEQ;
      setFormatSelection(id);
    }

    if (opener) {
      setIsReadingFile(true);
      void (async () => {
        try {
          onLoad(await opener.chosenOpener(files[0]));
        } catch {
          onError();
        } finally {
          setIsReadingFile(false);
        }
      })();
    }
  };

  const addToCanvasHandler = () => {
    onOk({
      struct: structStr,
      formatSelection,
      additionalSelection,
      peptideLettersFormatSelection,
      onCloseCallback,
      setIsLoading,
      dispatch,
      t,
    });
  };

  const openHandler = () => {
    onOk({
      clearCanvas: true,
      struct: structStr,
      formatSelection,
      additionalSelection,
      peptideLettersFormatSelection,
      onCloseCallback,
      setIsLoading,
      dispatch,
      t,
    });
  };

  const renderFooter = () => (
    <OpenFooter>
      <FooterSelectorContainer>
        <FooterFormatSelector
          options={options}
          currentSelection={formatSelection}
          selectionHandler={setFormatSelection}
          customStylesForExpanded={stylesForExpanded}
          key={formatSelection}
        />
        {formatSelection === SEQ || formatSelection === FASTA ? (
          <FooterSequenceSelector
            options={additionalOptions}
            currentSelection={additionalSelection}
            selectionHandler={setAdditionalSelection}
            customStylesForExpanded={stylesForExpanded}
            key={additionalSelection}
            testId="dropdown-select-type"
          />
        ) : undefined}
        {formatSelection === SEQ && additionalSelection === PEPTIDE ? (
          <FooterPeptideLettersSelector
            options={peptideLettersFormatOptions}
            currentSelection={peptideLettersFormatSelection}
            selectionHandler={setPeptideLettersFormatSelection}
            testId="dropdown-select-peptide-letters-format"
          />
        ) : undefined}
      </FooterSelectorContainer>
      <FooterButtonContainer>
        <FooterButton
          key="openButton"
          disabled={!structStr.trim() || isLoading}
          clickHandler={openHandler}
          label={t('open.openAsNew')}
          styleType="secondary"
          data-testid="open-as-new-button"
        />
        <FooterButton
          key="copyButton"
          disabled={!structStr.trim() || isLoading}
          clickHandler={addToCanvasHandler}
          label={t('open.addToCanvas')}
          title={t('open.addToCanvasTooltip')}
          data-testid="add-to-canvas-button"
        />
      </FooterButtonContainer>
    </OpenFooter>
  );

  return (
    <OpenModal
      isOpen={isModalOpen}
      title={t('open.title')}
      onClose={onCloseCallback}
      modalWidth={currentState === MODAL_STATES.textEditor ? '620px' : ''}
      testId="openStructureModal"
      isDraggable
      isResizable={false}
    >
      <Modal.Content>
        <OpenFileWrapper currentState={currentState}>
          <ViewSwitcher
            isAnalyzingFile={isAnalyzingFile}
            fileName={fileName}
            currentState={currentState}
            states={MODAL_STATES}
            selectClipboard={() => setCurrentState(MODAL_STATES.textEditor)}
            fileLoadHandler={onFileLoad}
            errorHandler={errorHandler}
            value={structStr}
            inputHandler={setStructStr}
          />
          {isReadingFile && (
            <ReadingFileSpinner>
              <LoadingCircles />
            </ReadingFileSpinner>
          )}
          {isLoading && (
            <Loader>
              <LoadingCircles />
            </Loader>
          )}
        </OpenFileWrapper>
      </Modal.Content>
      {!isAnalyzingFile && currentState === MODAL_STATES.textEditor ? (
        <Modal.Footer withborder="true">{renderFooter()}</Modal.Footer>
      ) : (
        <></>
      )}
    </OpenModal>
  );
};
export { Open };
