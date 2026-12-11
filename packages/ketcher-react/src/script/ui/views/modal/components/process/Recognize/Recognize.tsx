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

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { changeImage, changeVersion } from '../../../../../state/options';
import type { RecognizeImageFile } from '../../../../../state/options/types';

import { Dialog } from '../../../../components';
import Input from '../../../../../component/form/Input/Input';
import OpenButton from '../../../../../component/view/openbutton';
import { LoadingCircles } from 'src/script/ui/views/components/Spinner';
import classes from './Recognize.module.less';
import { connect } from 'react-redux';
import { load } from '../../../../../state';
import { parseStruct } from '../../../../../state/shared';
import { range } from 'lodash/fp';
import { recognize } from '../../../../../state/server';
import { DialogActionButton } from 'src/script/ui/views/modal/components/document/Open/components/DialogActionButton';
import { Icon, StructRender } from 'components';
import { type Struct, KetcherLogger, ketcherProvider } from 'ketcher-core';
import { useAppContext } from 'src/hooks';
import type { AppDispatch } from 'src/script/ui/state/hooks';
import type { StoreState } from 'src/script/ui/state/store.types';

type StructStringOrPromise = string | Promise<unknown> | null;

// struct is null when the conversion failed
interface PreviewResult {
  source: string;
  struct: Struct | null;
}

function isImage(file: File | null): boolean {
  return file?.type?.includes('image') ?? false;
}

interface FooterContentProps {
  onImage: (file: RecognizeImageFile) => void;
  structStr: StructStringOrPromise;
  openHandler: () => void;
  copyHandler: () => void;
  isAddToCanvasDisabled: boolean;
}

function FooterContent({
  onImage,
  structStr,
  openHandler,
  copyHandler,
  isAddToCanvasDisabled,
}: Readonly<FooterContentProps>) {
  const { t } = useTranslation('dialogs');
  return (
    <div className={classes.footerContent}>
      <OpenButton
        key="choose"
        onLoad={onImage}
        type="image/*"
        className={classes.openButton}
      >
        <Icon name="open" />
        <span>{t('process.recognize.changeImage')}</span>
      </OpenButton>
      <div>
        <DialogActionButton
          key="openButton"
          disabled={!structStr}
          clickHandler={openHandler}
          styles={classes.secondaryButton}
          label={t('process.recognize.openAsNewProject')}
        />
        <DialogActionButton
          key="copyButton"
          disabled={!structStr || isAddToCanvasDisabled}
          clickHandler={copyHandler}
          styles={classes.primaryButton}
          label={t('shared.addToCanvas')}
          title={t('shared.addToCanvasTooltip')}
        />
      </div>
    </div>
  );
}

interface RecognizeDialogProps {
  file: File | null;
  structStr: StructStringOrPromise;
  fragment: boolean;
  version: string;
  imagoVersions: string[];
  server: StoreState['server'];
  onOk: (result: unknown) => void;
  onCancel: () => void;
  onRecognize: (file: File | null, version: string) => void;
  onImage: (file: RecognizeImageFile) => void;
  onChangeImago: (version: string) => void;
}

function RecognizeDialog(prop: Readonly<RecognizeDialogProps>) {
  const {
    file,
    structStr,
    fragment,
    version,
    imagoVersions,
    server,
    onOk,
    ...partProps
  } = prop;
  const { onRecognize, onImage, onChangeImago, ...props } = partProps;
  const { t } = useTranslation('dialogs');
  const [canPreviewImage, setCanPreviewImage] = useState(true);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const result = () =>
    structStr && !(structStr instanceof Promise)
      ? { structStr, fragment }
      : null;
  const { ketcherId } = useAppContext();
  const ketcher = useMemo(
    () => ketcherProvider.getKetcher(ketcherId),
    [ketcherId],
  );

  useEffect(() => {
    onRecognize(file, version);
  }, [file, version, onRecognize]);

  useEffect(() => {
    if (typeof structStr !== 'string' || !structStr) {
      return undefined;
    }

    let isStale = false;

    const convert = async () => {
      try {
        const struct = await parseStruct(structStr, server);
        if (!isStale) {
          setPreview({ source: structStr, struct });
        }
      } catch (e) {
        if (isStale) {
          return;
        }
        KetcherLogger.error('Recognize.tsx::RecognizeDialog::convert', e);
        setPreview({ source: structStr, struct: null });
        ketcher.editor.errorHandler?.(String(e));
      }
    };

    convert();

    return () => {
      isStale = true;
    };
  }, [structStr, server, ketcher]);

  const currentPreview =
    typeof structStr === 'string' && preview?.source === structStr
      ? preview
      : null;

  const clearFile = useCallback(() => {
    onImage(null);
    return true;
  }, [onImage]);

  const copyHandler = () => {
    onOk({ structStr: structStr as string, fragment: true });
  };

  const openHandler = () => {
    onOk({ structStr: structStr as string, fragment: false });
  };

  return (
    <Dialog
      title={t('process.recognize.dialogTitle')}
      className={classes.recognize}
      params={{ ...props, onOk }}
      result={result}
      withDivider={true}
      needMargin={false}
      footerContent={
        <FooterContent
          onImage={onImage}
          openHandler={openHandler}
          structStr={structStr}
          copyHandler={copyHandler}
          isAddToCanvasDisabled={
            ketcher.editor.render.options.viewOnlyMode ?? false
          }
        />
      }
      buttons={[]}
    >
      <div className={classes.topBody}>
        <label className={classes.imagoVersion}>
          {t('process.recognize.imagoVersionLabel')}
          <Input
            type="text"
            schema={{
              enum: imagoVersions,
              enumNames: range(1, imagoVersions.length + 1).map((i) =>
                t('process.recognize.imagoVersionOption', { number: i }),
              ),
            }}
            value={version}
            onChange={(val) => onChangeImago(val as string)}
          />
        </label>
        <span>{t('process.recognize.originalImage')}</span>
        <span>{t('process.recognize.recognizedStructurePreview')}</span>
      </div>

      <div className={classes.imagesContainer}>
        <div className={classes.picture}>
          {file && isImage(file) && canPreviewImage && (
            <img
              alt=""
              id="pic"
              src={url(file) ?? ''}
              onError={() => {
                setCanPreviewImage(false);
              }}
            />
          )}
          <span className={classes.filename}> {file ? file.name : null} </span>
          {file && isImage(file) && !canPreviewImage && (
            <div className={classes.messageContainer}>
              <p>
                {t('process.recognize.previewNotSupported', {
                  type: file.type,
                })}
              </p>
            </div>
          )}
          {(!file || (!isImage(file) && clearFile())) && (
            <div className={classes.messageContainer}>
              <p>{t('process.recognize.pleaseChooseImage')}</p>
            </div>
          )}
        </div>
        <div className={classes.output}>
          {structStr && !currentPreview && (
            <div className={classes.messageContainer}>
              <LoadingCircles />
            </div>
          )}
          {structStr && currentPreview?.struct && (
            <StructRender
              className={classes.struct}
              struct={currentPreview.struct}
            />
          )}
        </div>
      </div>
    </Dialog>
  );
}

type WindowWithWebkitURL = Window & { webkitURL?: typeof globalThis.URL };

function url(file: File | null): string | null {
  if (!file) return null;
  const URL =
    globalThis.URL || (globalThis.window as WindowWithWebkitURL).webkitURL;
  return URL ? URL.createObjectURL(file) : 'No preview';
}

interface RecognizeState {
  server: StoreState['server'];
  options: {
    app: {
      imagoVersions: string[];
    };
    recognize: {
      file: File | null;
      structStr: StructStringOrPromise;
      fragment: boolean;
      version: string | null;
    };
  };
}

const mapStateToProps = (state: RecognizeState) => ({
  server: state.server,
  imagoVersions: state.options.app.imagoVersions,
  file: state.options.recognize.file,
  structStr: state.options.recognize.structStr,
  fragment: state.options.recognize.fragment,
  version:
    state.options.recognize.version ?? state.options.app.imagoVersions[1],
});

const mapDispatchToProps = (dispatch: AppDispatch) => ({
  onImage: (file: RecognizeImageFile) => dispatch(changeImage(file)),
  onRecognize: (file: File | null, ver: string) =>
    dispatch(recognize(file, ver)),
  onChangeImago: (ver: string) => dispatch(changeVersion(ver)),
  onOk: (result: unknown) => {
    const res = result as { structStr: string; fragment: boolean };
    dispatch(
      load(res.structStr as unknown as Struct, {
        fragment: res.fragment,
      }),
      // TODO: Removed ownProps.onOk call. consider refactoring of load function in release 2.4
      // See PR #731 (https://github.com/epam/ketcher/pull/731)
    );
  },
});

const Recognize = connect(mapStateToProps, mapDispatchToProps)(RecognizeDialog);

export default Recognize;
