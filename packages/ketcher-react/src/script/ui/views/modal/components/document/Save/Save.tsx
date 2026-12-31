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

import * as structFormat from '../../../../../data/convert/structConverter';

import { type ContextType, type RefObject, Component, createRef } from 'react';
import { createSelector } from 'reselect';
import Form, { Field } from '../../../../../component/form/form/form';
import {
  type Struct,
  type StructService,
  type OutputFormatType,
  type StructServiceOptions,
  type GenerateImageOptions,
  type SupportedFormatProperties,
  FormatterFactory,
  KetSerializer,
  formatProperties,
  getPropertiesByFormat,
  getPropertiesByImgFormat,
  b64toBlob,
  KetcherLogger,
  Atom,
  isClipboardAPIAvailable,
  SupportedFormat,
} from 'ketcher-core';

import { Dialog } from '../../../../components';
import Tabs from 'src/script/ui/component/view/Tabs';
import { ErrorsContext } from '../../../../../../../contexts';
import { SaveButton } from '../../../../../component/view/savebutton';
import { check } from '../../../../../state/server';
import classes from './Save.module.less';
import { connect } from 'react-redux';
import { saveUserTmpl } from '../../../../../state/templates';
import { updateFormState } from '../../../../../state/modal/form';
import Select from '../../../../../component/form/Select';
import { getSelectOptionsFromSchema } from '../../../../../utils';
import { LoadingCircles } from 'src/script/ui/views/components/Spinner';
import { IconButton } from 'components';
import type { ThunkDispatch } from 'redux-thunk';
import type { AnyAction } from 'redux';
import type { StoreState } from 'src/script/ui/state/store.types';
import type { CheckOption } from 'src/script/ui/state/options/types';
import i18n from 'src/i18n/i18n';

const saveSchema = {
  title: i18n.t('dialogs:document.save.schemaTitle'),
  type: 'object',
  properties: {
    filename: {
      title: i18n.t('dialogs:document.save.filenameLabel'),
      type: 'string',
      maxLength: 128,
      pattern: '^[^.<>:?"*\\\\|\\/][^<>:?"*\\\\|\\/]*$',
      invalidMessage: (res) => {
        if (!res) return i18n.t('dialogs:document.save.filenameEmptyError');
        if (res.length > 128)
          return i18n.t('dialogs:document.save.filenameTooLongError');
        return i18n.t('dialogs:document.save.filenameInvalidCharsError');
      },
    },
    format: {
      title: i18n.t('dialogs:document.save.formatLabel'),
      enum: Object.keys(formatProperties),
      enumNames: Object.keys(formatProperties).map(
        (format) => formatProperties[format].name,
      ),
    },
  },
};

// Type definitions for component props
interface LoadingStateProps {
  classes: typeof classes;
}

interface ImageContentProps {
  classes: typeof classes;
  format: string;
  imageSrc: string;
  isCleanStruct: boolean;
}

interface BinaryContentProps {
  classes: typeof classes;
  textAreaRef: RefObject<HTMLTextAreaElement | null>;
}

interface PreviewContentProps {
  classes: typeof classes;
  structStr: string;
  textAreaRef: RefObject<HTMLTextAreaElement | null>;
  handleCopy: () => void;
}

interface FormState {
  result: {
    filename: string;
    format: SupportedFormat | OutputFormatType | SupportedFormatProperties;
  };
  valid: boolean;
  errors: Record<string, string>;
  moleculeErrors?: Record<string, string>;
}

interface CheckState {
  checkOptions: CheckOption[];
}

interface Editor {
  selection: () => { atoms?: number[] } | null;
  errorHandler: (message: string) => void;
  struct: () => Struct;
  render: {
    options: {
      ignoreChiralFlag: boolean;
    };
  };
}
interface SaveDialogProps {
  server: StructService | null;
  struct: Struct;
  options: StructServiceOptions;
  formState: FormState;
  moleculeErrors?: Record<string, string>;
  checkState: CheckState;
  ignoreChiralFlag: boolean;
  editor: Editor;
  onCheck: (checkOptions: CheckOption[]) => void;
  onTmplSave: (struct: Struct) => void;
  onResetForm: (prevState: FormState) => void;
  onOk: (result?: unknown) => void;
  onCancel: () => void;
}

interface SaveDialogState {
  disableControls: boolean;
  imageFormat: string;
  tabIndex: number;
  isLoading: boolean;
  structStr?: string;
  imageSrc?: string;
}

interface AppState {
  options: {
    app: {
      server?: boolean;
    };
    getServerSettings: () => StructServiceOptions;
    check: CheckState;
  };
  server: StructService;
  editor: Editor;
  modal: {
    form: FormState;
  };
}

// An image element cannot show a PDF, whose drawing is the same as the SVG.
const getPreviewFormat = (format: OutputFormatType): OutputFormatType =>
  format === 'pdf' ? 'svg' : format;

// Extracted components for better performance and React best practices
const LoadingState = ({ classes }: LoadingStateProps) => (
  <div className={classes.loadingCirclesContainer}>
    <LoadingCircles />
  </div>
);

const ImageContent = ({
  classes,
  format,
  imageSrc,
  isCleanStruct,
}: ImageContentProps) => (
  <div className={classes.imageContainer}>
    {!isCleanStruct && (
      <img
        src={`data:image/${format}+xml;base64,${imageSrc}`}
        alt={`${format} preview`}
        data-testid="preview-area"
      />
    )}
  </div>
);

const BinaryContent = ({ classes, textAreaRef }: BinaryContentProps) => (
  <div className={classes.previewBackground}>
    <textarea
      value="Can not display binary content"
      className={classes.previewArea}
      readOnly
      ref={textAreaRef}
      data-testid="preview-area"
    />
  </div>
);

const PreviewContent = ({
  classes,
  structStr,
  textAreaRef,
  handleCopy,
}: PreviewContentProps) => (
  <div className={classes.previewBackground}>
    <textarea
      value={structStr}
      className={classes.previewArea}
      readOnly
      ref={textAreaRef}
      data-testid="preview-area"
    />
    <IconButton
      onClick={handleCopy}
      iconName="copy"
      title={i18n.t('dialogs:document.save.copyToClipboard')}
      testId="copy-to-clipboard"
    />
  </div>
);

class SaveDialog extends Component<SaveDialogProps, SaveDialogState> {
  static readonly contextType = ErrorsContext;
  private readonly isRxn: boolean;
  private readonly textAreaRef: RefObject<HTMLTextAreaElement | null>;
  private readonly saveSchema: typeof saveSchema;
  declare context: ContextType<typeof ErrorsContext>;

  constructor(props: SaveDialogProps) {
    super(props);
    this.state = {
      disableControls: true,
      imageFormat: 'svg',
      tabIndex: 0,
      isLoading: true,
    };
    this.isRxn =
      this.props.struct.hasRxnArrow() || this.props.struct.hasMultitailArrow();
    this.textAreaRef = createRef();

    const formats = this.props.server
      ? [
          SupportedFormat.ket,
          this.isRxn ? SupportedFormat.rxn : SupportedFormat.mol,
          this.isRxn ? SupportedFormat.rxnV3000 : SupportedFormat.molV3000,
          SupportedFormat.sdf,
          SupportedFormat.sdfV3000,
          SupportedFormat.rdf,
          SupportedFormat.rdfV3000,
          SupportedFormat.smarts,
          SupportedFormat.smiles,
          SupportedFormat.smilesExt,
          SupportedFormat.cml,
          '<----firstDivider--->', // for dividers in select list
          SupportedFormat.inChI,
          SupportedFormat.inChIAuxInfo,
          SupportedFormat.inChIKey,
          '<----secondDivider--->', // for dividers in select list
          'svg',
          'png',
          'pdf',
          SupportedFormat.cdxml,
          SupportedFormat.cdx,
          SupportedFormat.binaryCdx,
        ]
      : [
          SupportedFormat.ket,
          this.isRxn ? SupportedFormat.rxn : SupportedFormat.mol,
          SupportedFormat.smiles,
        ];

    this.saveSchema = saveSchema;
    this.saveSchema.properties.format = Object.assign(
      this.saveSchema.properties.format,
      {
        enum: formats,
        enumNames: formats.map((format) => {
          const formatProps = this.isImageFormat(format)
            ? getPropertiesByImgFormat(format)
            : getPropertiesByFormat(format as SupportedFormat);
          return formatProps?.name;
        }),
      },
    );
  }

  componentDidMount() {
    const { checkOptions } = this.props.checkState;
    this.props.onCheck(checkOptions);
    void (async () => {
      const res = await this.changeType(
        this.isRxn ? SupportedFormat.rxn : SupportedFormat.mol,
        { silent: true },
      );
      if (!(res instanceof Error)) return;
      // The default format cannot hold this structure (for example an
      // unresolved or ambiguous monomer). Open on KET, so that the error does
      // not stand between the user and the other formats.
      const { formState } = this.props;
      this.props.onResetForm({
        ...formState,
        result: { ...formState.result, format: SupportedFormat.ket },
      });
      const ketRes = await this.changeType(SupportedFormat.ket);
      if (ketRes instanceof Error) this.setState({ disableControls: true });
    })();
  }

  isImageFormat = (format: string): format is OutputFormatType => {
    return !!getPropertiesByImgFormat(format);
  };

  isBinaryCdxFormat = (format: string): format is SupportedFormat.binaryCdx => {
    return format === SupportedFormat.binaryCdx;
  };

  showStructWarningMessage = (format: string): boolean => {
    const { errors } = this.props.formState;
    return format !== SupportedFormat.mol && Object.keys(errors).length > 0;
  };

  changeType = async (
    type: SupportedFormat | OutputFormatType,
    { silent = false }: { silent?: boolean } = {},
  ): Promise<Error | void> => {
    const { struct, server, options, formState, ignoreChiralFlag } = this.props;

    if (!server) {
      this.setState({
        disableControls: false,
        tabIndex: 0,
        isLoading: false,
      });
      return;
    }

    const errorHandler = this.context.errorHandler;
    if (this.isImageFormat(type)) {
      const ketSerialize = new KetSerializer();
      const structStr = ketSerialize.serialize(struct);
      this.setState({
        disableControls: true,
        tabIndex: 0,
        imageFormat: type,
        structStr,
        isLoading: true,
      });
      const serverOptions = { ...options };

      serverOptions.outputFormat = getPreviewFormat(type);

      try {
        const base64 = await server.generateImageAsBase64(
          structStr,
          serverOptions as GenerateImageOptions,
        );
        this.setState({
          disableControls: false,
          tabIndex: 0,
          imageSrc: base64,
          isLoading: false,
        });
      } catch (e) {
        KetcherLogger.error('Save.jsx::SaveDialog::changeType', e);
        errorHandler(e as string);
        this.props.onResetForm(formState);
        return e as Error;
      }
    } else {
      this.setState({ disableControls: true, isLoading: true });
      const factory = new FormatterFactory(server);
      const service = factory.create(
        type,
        { ...options, ignoreChiralFlag },
        struct,
      );
      const getStructFromStringByType = () => {
        if (type === SupportedFormat.ket) {
          const selection = this.props.editor.selection();
          if (selection?.atoms?.length && selection.atoms.length > 0) {
            selection.atoms = selection.atoms.filter((selectedAtomId) => {
              return !Atom.isSuperatomLeavingGroupAtom(struct, selectedAtomId);
            });
          }
          return service.getStringFromStructureAsync(
            struct,
            undefined,
            selection || undefined,
          );
        }
        return service.getStringFromStructureAsync(struct);
      };
      let result: Error | void = undefined;
      try {
        const structStr = await getStructFromStringByType();
        this.setState({
          tabIndex: 0,
          structStr,
        });
      } catch (e) {
        if (!silent) {
          errorHandler((e as Error).message);
          this.props.onResetForm(formState);
        }
        result = e as Error;
      } finally {
        this.setState({
          disableControls: false,
          tabIndex: 0,
          isLoading: false,
        });
      }
      return result;
    }
  };

  changeTab = (index: number): void => {
    this.setState({ tabIndex: index });
  };

  getWarnings = (format: SupportedFormat | OutputFormatType): string[] => {
    const { struct, moleculeErrors } = this.props;
    const warnings: string[] = [];
    const structWarning = i18n.t(
      'dialogs:document.save.structureContainsErrorsWarning',
    );
    if (!this.isImageFormat(format)) {
      const saveWarning = structFormat.couldBeSaved(struct, format);
      const isStructInvalid = this.showStructWarningMessage(format);
      if (isStructInvalid) {
        warnings.push(structWarning);
      }
      if (saveWarning) {
        warnings.push(saveWarning);
      }
    }

    if (moleculeErrors) {
      const filteredMoleculeErrors = Object.values(moleculeErrors).filter(
        (error) => {
          return format === SupportedFormat.smarts ||
            format === SupportedFormat.ket
            ? !error.includes('Structure contains query features')
            : true;
        },
      );
      warnings.push(...filteredMoleculeErrors);
    }
    return warnings;
  };

  isValidStringFormat = (
    format: SupportedFormat | OutputFormatType | SupportedFormatProperties,
  ): format is SupportedFormat | OutputFormatType => {
    return (
      typeof format === 'string' &&
      !format.startsWith('<----') &&
      !!(
        getPropertiesByFormat(format as SupportedFormat) ||
        getPropertiesByImgFormat(format as OutputFormatType)
      )
    );
  };

  renderForm = (): JSX.Element => {
    const formState = { ...this.props.formState };
    const { filename, format } = formState.result;
    const warnings = this.isValidStringFormat(format)
      ? this.getWarnings(format)
      : [];
    const tabs =
      warnings.length === 0
        ? [
            {
              caption: i18n.t('dialogs:document.save.previewTab'),
              component: this.renderSaveFile,
              tabIndex: 0,
            },
          ]
        : [
            {
              caption: i18n.t('dialogs:document.save.previewTab'),
              component: this.renderSaveFile,
              tabIndex: 0,
            },
            {
              caption: i18n.t('dialogs:document.save.warningsTab'),
              component: this.renderWarnings,
              tabIndex: 1,
            },
          ];

    return (
      <div className={classes.formContainer}>
        <Form
          schema={this.saveSchema}
          init={{
            filename,
            format: this.isRxn ? 'rxn' : 'mol',
          }}
          {...formState}
        >
          <Field name="filename" />
          <Field
            name="format"
            onChange={(type) => {
              this.changeType(type as SupportedFormat | OutputFormatType);
            }}
            options={getSelectOptionsFromSchema(
              this.saveSchema.properties.format,
              i18n.t,
            )}
            component={Select}
            className="file-format-list"
            data-testid="file-format-list"
          />
        </Form>
        <Tabs
          className={classes.tabs}
          tabIndex={this.state.tabIndex}
          changeTab={this.changeTab}
          tabs={tabs}
        />
      </div>
    );
  };

  handleCopy = (): void => {
    const { structStr } = this.state;

    if (!isClipboardAPIAvailable()) {
      this.props.editor.errorHandler(
        i18n.t('common:errors.featureNotAvailableInBrowser'),
      );
      return;
    }

    void navigator.clipboard.writeText(structStr || '').catch((error) => {
      KetcherLogger.error('copyAs.js::copyAs', error);
      this.props.editor.errorHandler(
        i18n.t('common:errors.featureNotAvailableInBrowser'),
      );
    });
  };

  renderSaveFile = (): JSX.Element | null => {
    const formState = { ...this.props.formState };
    delete formState.moleculeErrors;
    const { format } = formState.result;
    const { structStr, imageSrc, isLoading } = this.state;
    const isCleanStruct = this.props.struct.isBlank();

    if (isLoading) return <LoadingState classes={classes} />;

    if (this.isValidStringFormat(format) && this.isImageFormat(format)) {
      return (
        <ImageContent
          classes={classes}
          format={getPreviewFormat(format)}
          imageSrc={imageSrc || ''}
          isCleanStruct={isCleanStruct}
        />
      );
    }
    if (this.isValidStringFormat(format) && this.isBinaryCdxFormat(format)) {
      return <BinaryContent classes={classes} textAreaRef={this.textAreaRef} />;
    }
    return (
      <PreviewContent
        classes={classes}
        structStr={structStr || ''}
        textAreaRef={this.textAreaRef}
        handleCopy={this.handleCopy}
      />
    );
  };

  renderWarnings = (): JSX.Element | null => {
    const formState = { ...this.props.formState };
    const { format } = formState.result;

    if (!this.isValidStringFormat(format)) return null;

    const warnings = this.getWarnings(format);

    return warnings.length > 0 ? (
      <div className={classes.warnings}>
        {warnings.map((warning) => (
          <div className={classes.warningsContainer} key={warning}>
            <span className={classes.warningsArr} data-testid="WarningTextArea">
              {warning}
            </span>
          </div>
        ))}
      </div>
    ) : null;
  };

  getButtons = (): JSX.Element[] => {
    const { disableControls, imageFormat, isLoading, structStr } = this.state;
    const { options, formState } = this.props;
    const { filename, format } = formState.result;
    const isCleanStruct = this.props.struct.isBlank();

    options.outputFormat = imageFormat;

    const savingStruct =
      !isLoading &&
      this.isValidStringFormat(format) &&
      this.isBinaryCdxFormat(format)
        ? b64toBlob(structStr || '')
        : structStr;

    const isMoleculeContain =
      this.props.struct.atoms.size > 0 && this.props.struct.bonds.size > 0;
    const buttons = [
      <button
        key="save-tmpl"
        className={classes.saveTmpl}
        disabled={disableControls || isCleanStruct || !isMoleculeContain}
        onClick={() => this.props.onTmplSave(this.props.struct)}
        data-testid="save-to-templates-button"
      >
        {i18n.t('dialogs:document.save.saveToTemplates')}
      </button>,
    ];

    buttons.push(
      <button
        key="cancel"
        className={classes.cancel}
        onClick={() => this.props.onOk({})}
        type="button"
        data-testid="cancel-button"
      >
        {i18n.t('common:button.cancel')}
      </button>,
    );

    if (this.isValidStringFormat(format) && this.isImageFormat(format)) {
      buttons.push(
        <SaveButton
          mode="saveImage"
          options={options as GenerateImageOptions}
          data={structStr || ''}
          filename={filename}
          key="save-image-button"
          type={`image/${format}+xml`}
          onSave={this.props.onOk}
          testId="save-button"
          disabled={
            disableControls ||
            !formState.valid ||
            isCleanStruct ||
            !this.props.server
          }
          className={classes.ok}
        >
          {i18n.t('common:button.save')}
        </SaveButton>,
      );
    } else {
      buttons.push(
        <SaveButton
          mode="saveFile"
          data={savingStruct || ''}
          testId="save-button"
          filename={
            filename +
            (this.isValidStringFormat(format)
              ? getPropertiesByFormat(format)?.extensions[0] || ''
              : format.name)
          }
          key="save-file-button"
          type={this.isValidStringFormat(format) ? undefined : format.mime}
          server={this.props.server}
          onSave={this.props.onOk}
          disabled={disableControls || !formState.valid || isCleanStruct}
          className={classes.ok}
        >
          {i18n.t('common:button.save')}
        </SaveButton>,
      );
    }
    return buttons;
  };

  render(): JSX.Element {
    const DialogComponent = Dialog;
    return (
      <DialogComponent
        className={classes.dialog}
        title={i18n.t('dialogs:document.save.dialogTitle')}
        params={this.props}
        buttons={this.getButtons()}
        needMargin={false}
        withDivider={true}
      >
        {this.renderForm()}
      </DialogComponent>
    );
  }
}

const SaveDialogConnectWrapper = (props: SaveDialogProps) => (
  <SaveDialog {...props} />
);

const getOptions = (state: AppState) => state.options;
const serverSettingsSelector = createSelector([getOptions], (options) =>
  options.getServerSettings(),
);

const mapStateToProps = (state: AppState) => ({
  server: state.options.app.server ? state.server : null,
  struct: state.editor.struct(),
  options: serverSettingsSelector(state),
  formState: state.modal.form,
  moleculeErrors: state.modal.form.moleculeErrors,
  checkState: state.options.check,
  ignoreChiralFlag: state.editor.render.options.ignoreChiralFlag,
  editor: state.editor,
});

type SaveDialogDispatchProps = {
  onCheck: (checkOptions: CheckOption[]) => void;
  onTmplSave: (struct: Struct) => void;
  onResetForm: (prevState: FormState) => void;
};

const mapDispatchToProps = (
  dispatch: ThunkDispatch<StoreState, undefined, AnyAction>,
): SaveDialogDispatchProps => ({
  onCheck: (checkOptions: CheckOption[]) => {
    dispatch(check(checkOptions));
  },

  onTmplSave: (struct: Struct) => {
    dispatch(saveUserTmpl(struct));
  },

  onResetForm: (prevState: FormState) => {
    dispatch(updateFormState(prevState));
  },
});

export default connect(
  mapStateToProps,
  mapDispatchToProps,
)(SaveDialogConnectWrapper);
