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

import { type RefObject, Component, createRef } from 'react';
import clsx from 'clsx';
import classes from './cliparea.module.less';
import {
  KetcherLogger,
  notifyRequestCompleted,
  isControlKey,
  isClipboardAPIAvailable,
  isSelectionOutsideElement,
  notifyCopyCut,
  notifyPasteCompleted,
} from 'ketcher-core';

const ieCb: DataTransfer | undefined = (
  globalThis.window as (Window & { clipboardData?: DataTransfer }) | undefined
)?.clipboardData;

const isSafariBrowser = (): boolean =>
  typeof navigator !== 'undefined' &&
  /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

const isSecureClipboardContext = (): boolean =>
  Boolean(globalThis.window?.isSecureContext);

const isAsyncClipboardWriteAvailable = (): boolean =>
  isSecureClipboardContext() &&
  !isSafariBrowser() &&
  typeof ClipboardItem === 'function' &&
  typeof navigator.clipboard?.write === 'function';

// Safari only lets a page write to the clipboard inside the user action,
// but it accepts a promise as the content, so the text can come later.
const isDeferredClipboardWriteAvailable = (): boolean =>
  isSecureClipboardContext() &&
  typeof ClipboardItem === 'function' &&
  typeof navigator.clipboard?.write === 'function';

const isAsyncClipboardReadAvailable = (): boolean =>
  isClipboardAPIAvailable() &&
  isSecureClipboardContext() &&
  Boolean(navigator.clipboard?.read);

export const CLIP_AREA_BASE_CLASS = 'cliparea';

const isUserEditing = (): boolean => {
  const el = document.activeElement;
  if (!el) {
    return false;
  }

  // If focused on ClipArea's textarea, treat as not editing a user field
  if (el.hasAttribute?.('data-cliparea')) {
    return false;
  }
  // Check for input, textarea, or contenteditable
  return Boolean(
    el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' &&
      (el as HTMLInputElement).type !== 'button' &&
      (el as HTMLInputElement).type !== 'submit' &&
      (el as HTMLInputElement).type !== 'reset') ||
    (el as HTMLElement).contentEditable === 'true',
  );
};

export interface ClipboardData {
  'text/plain': string;
  [key: string]: string;
}

export interface ClipAreaProps {
  formats: string[];
  focused: () => boolean;
  onCopy: () => Promise<ClipboardData | null | undefined>;
  onCut: () => Promise<ClipboardData | null | undefined>;
  onPaste: (
    data: ClipboardItem[] | ClipboardData,
    isSmarts?: boolean,
  ) => Promise<void>;
  onLegacyCopy: () => ClipboardData | null | undefined;
  onLegacyCut: () => ClipboardData | null | undefined;
  onLegacyPaste: (data: ClipboardData, isSmarts?: boolean) => void;
  target?: HTMLElement;
}

type DomEventListener = Parameters<HTMLElement['addEventListener']>[1];

interface ClipAreaListeners {
  mouseup: (event: MouseEvent) => void;
  mousedown: (event: MouseEvent) => void;
  copy: (event: ClipboardEvent) => void;
  cut: (event: ClipboardEvent) => void;
  paste: (event: ClipboardEvent) => void;
  keydown: (event: KeyboardEvent) => void;
}

class ClipArea extends Component<ClipAreaProps> {
  private readonly textAreaRef: RefObject<HTMLTextAreaElement | null>;
  private target: HTMLElement | null = null;
  private listeners: ClipAreaListeners | null = null;

  constructor(props: ClipAreaProps) {
    super(props);
    this.textAreaRef = createRef<HTMLTextAreaElement | null>();
  }

  componentDidMount(): void {
    const el = this.textAreaRef.current;
    if (!el) return;

    this.target =
      this.props.target || (el.parentNode as HTMLElement | null) || null;

    this.listeners = {
      mouseup: (event: MouseEvent) => {
        if (
          el === event.target ||
          (!isActiveElement(event.target as HTMLElement) &&
            this.props.focused())
        ) {
          autoselect(el);
        }
      },
      mousedown: (event: MouseEvent) => {
        if (event.shiftKey && !isActiveElement(event.target as HTMLElement))
          event.preventDefault();
      },
      copy: (event: ClipboardEvent) => {
        if (
          !this.props.focused() ||
          isUserEditing() ||
          isSelectionOutsideElement(el)
        ) {
          return;
        }
        handleCopyEvent(event, this.props.onCopy, this.props.onLegacyCopy);
      },
      cut: (event: ClipboardEvent) => {
        if (
          !this.props.focused() ||
          isUserEditing() ||
          isSelectionOutsideElement(el)
        ) {
          return;
        }
        if (isAsyncClipboardWriteAvailable()) {
          void (async () => {
            const data = await this.props.onCut();
            if (!data) return;
            const copied = await copy(data);
            event.preventDefault();
            if (copied) notifyCopyCut();
          })();
        } else if (isSafariBrowser() && isDeferredClipboardWriteAvailable()) {
          event.preventDefault();
          void copyDeferred(this.props.onCut());
        } else {
          const data = this.props.onLegacyCut();
          if (data && event.clipboardData) {
            legacyCopy(event.clipboardData, data);
          }
          event.preventDefault();
        }
      },
      paste: (event: ClipboardEvent) => {
        if (!this.props.focused() || isUserEditing()) {
          return;
        }
        if (isAsyncClipboardReadAvailable()) {
          void (async () => {
            const data: ClipboardItem[] = await navigator.clipboard.read();
            if (!data) {
              return;
            }
            await this.props.onPaste(data);
            event.preventDefault();
            notifyRequestCompleted();
            notifyPasteCompleted();
          })();
        } else {
          if (event.clipboardData) {
            const data = legacyPaste(event.clipboardData, this.props.formats);
            if (data) {
              this.props.onLegacyPaste(data);
            }
          }
          event.preventDefault();
        }
      },
      keydown: (event: KeyboardEvent) => {
        if (!this.props.focused() || !this.props.onPaste) {
          return;
        }

        if (isControlKey(event) && event.altKey && event.code === 'KeyV') {
          (async () => {
            if (isAsyncClipboardReadAvailable()) {
              const clipboardData = await navigator.clipboard.read();
              const data = await pasteByKeydown(clipboardData);
              if (data) {
                this.props.onPaste(data, true);
              }
            } else {
              globalThis.ketcher?.editor?.errorHandler?.(
                "Your browser doesn't support pasting clipboard content via Ctrl-Alt-V. Please use Google Chrome browser or load SMARTS structure from .smarts file instead.",
              );
            }
          })();
        }
      },
    };

    Object.keys(this.listeners).forEach((en) => {
      const eventName = en as keyof ClipAreaListeners;
      if (this.target && this.listeners) {
        this.target.addEventListener(
          eventName,
          this.listeners[eventName] as DomEventListener,
        );
      }
    });
  }

  shouldComponentUpdate(): boolean {
    return false;
  }

  componentWillUnmount(): void {
    if (!this.listeners || !this.target) return;

    Object.keys(this.listeners).forEach((en) => {
      const eventName = en as keyof ClipAreaListeners;
      if (this.target && this.listeners) {
        this.target.removeEventListener(
          eventName,
          this.listeners[eventName] as DomEventListener,
        );
      }
    });
  }

  render(): JSX.Element {
    return (
      <textarea
        ref={this.textAreaRef}
        className={clsx(CLIP_AREA_BASE_CLASS, classes.cliparea)}
        data-cliparea
        contentEditable
        autoFocus // eslint-disable-line jsx-a11y/no-autofocus
        suppressContentEditableWarning={true}
        readOnly
        inputMode="none"
      />
    );
  }
}

function isActiveElement(el: HTMLElement): boolean {
  return el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'button'
    ? false
    : ['INPUT', 'SELECT', 'TEXTAREA', 'OPTION', 'LABEL'].includes(el.tagName);
}

function autoselect(cliparea: HTMLTextAreaElement): void {
  cliparea.value = ' ';
  cliparea.select();
}

async function copy(data: ClipboardData): Promise<boolean> {
  try {
    const clipboardItemData: Record<string, Promise<Blob>> = {};
    Object.keys(data).forEach((mimeType) => {
      // https://developer.chrome.com/blog/web-custom-formats-for-the-async-clipboard-api/#writing-web-custom-formats-to-the-clipboard
      const mimeTypeToSet =
        mimeType === 'text/plain' ? mimeType : `web ${mimeType}`;
      clipboardItemData[mimeTypeToSet] = Promise.resolve(
        new Blob([data[mimeType]], {
          type: mimeTypeToSet,
        }),
      );
    });

    let clipboardItem: ClipboardItem | undefined;

    try {
      clipboardItem = new ClipboardItem(clipboardItemData);
    } catch (error) {
      KetcherLogger.info(
        'cannot create ClipboardItem, falling back to writeText',
        error,
      );

      // Fallback for browsers that don't support ClipboardItem constructor or
      // custom mime types in ClipboardItem constructor
      if (navigator.clipboard.writeText) {
        // Fallback to simple text copy
        const textData = data['text/plain'] || JSON.stringify(data);

        await navigator.clipboard.writeText(textData);

        return true;
      } else {
        KetcherLogger.error('cliparea.tsx::copy', error);
        return false;
      }
    }

    // Chrome: clipboardItem.presentationStyle is undefined
    // Safari-specific check for presentationStyle property
    if (
      !clipboardItem ||
      (clipboardItem.presentationStyle &&
        clipboardItem.presentationStyle === 'unspecified')
    ) {
      if (navigator.clipboard.writeText) {
        // Fallback to simple text copy
        const textData = data['text/plain'] || JSON.stringify(data);
        await navigator.clipboard.writeText(textData);
      } else {
        return false;
      }
    } else {
      await navigator.clipboard.write([clipboardItem]);
    }
    return true;
  } catch (error) {
    KetcherLogger.error('cliparea.tsx::copy', error);
    console.info(`Could not write exact type ${JSON.stringify(data)}`);
    return false;
  }
}

// Must be called synchronously from the copy/cut event: clipboard.write is
// started at once and the text is filled in when the data is ready.
async function copyDeferred(
  dataPromise: Promise<ClipboardData | null | undefined>,
): Promise<boolean> {
  try {
    const text = dataPromise.then((data) => {
      if (!data) {
        throw new Error('Nothing to copy');
      }
      return new Blob([data['text/plain']], { type: 'text/plain' });
    });
    await navigator.clipboard.write([
      new ClipboardItem({ 'text/plain': text }),
    ]);
    notifyCopyCut();
    return true;
  } catch (error) {
    KetcherLogger.error('cliparea.tsx::copyDeferred', error);
    return false;
  }
}

function legacyCopy(clipboardData: DataTransfer, data: ClipboardData): void {
  if (!clipboardData && ieCb) {
    ieCb.setData('text', data['text/plain']);
  } else {
    let curFmt: string | null = null;
    clipboardData.setData('text/plain', data['text/plain']);
    try {
      Object.keys(data).forEach((fmt) => {
        curFmt = fmt;
        clipboardData.setData(fmt, data[fmt]);
      });
    } catch (error) {
      console.error('cliparea.tsx::legacyCopy', error);
      console.info(`Could not write exact type ${curFmt}`);
    }
  }
}

function legacyPaste(cb: DataTransfer, formats: string[]): ClipboardData {
  let data: ClipboardData = { 'text/plain': '' };
  if (!cb && ieCb) {
    data['text/plain'] = ieCb.getData('text');
  } else {
    data['text/plain'] = cb.getData('text/plain');
    data = formats.reduce((res, fmt) => {
      const d = cb.getData(fmt);
      if (d) res[fmt] = d;
      return res;
    }, data);
  }
  return data;
}

async function pasteByKeydown(
  clipboardData: ClipboardItem[],
): Promise<ClipboardData> {
  const data: ClipboardData = { 'text/plain': '' };
  if (!clipboardData && ieCb) {
    data['text/plain'] = ieCb.getData('text');
  } else {
    for (const item of clipboardData) {
      const textPlain = await item.getType('text/plain');
      data['text/plain'] = await textPlain.text();
    }
  }
  return data;
}

export const actions = ['cut', 'copy', 'paste'];

function handleCopyEvent(
  event: ClipboardEvent,
  onCopy: () => Promise<ClipboardData | null | undefined>,
  onLegacyCopy: () => ClipboardData | null | undefined,
): void {
  if (isAsyncClipboardWriteAvailable()) {
    void (async () => {
      const data = await onCopy();
      if (!data) {
        return;
      }
      const copied = await copy(data);
      event.preventDefault();
      if (copied) notifyCopyCut();
    })();
    return;
  }

  if (isSafariBrowser()) {
    if (isDeferredClipboardWriteAvailable()) {
      event.preventDefault();
      void copyDeferred(onCopy());
      return;
    }

    applyLegacyCopy(event, onLegacyCopy);
    event.preventDefault();
    return;
  }

  if (isSecureClipboardContext() && navigator.clipboard?.writeText) {
    void (async () => {
      const data = await onCopy();
      if (!data) {
        return;
      }

      try {
        await navigator.clipboard.writeText(data['text/plain'] || '');
      } catch (e) {
        KetcherLogger.error('cliparea.tsx::copy', e);
      }
    })();
  } else {
    // Keep a synchronous fallback for insecure/legacy environments
    // where async Clipboard API is unavailable or restricted.
    applyLegacyCopy(event, onLegacyCopy);
  }

  event.preventDefault();
}

function applyLegacyCopy(
  event: ClipboardEvent,
  onLegacyCopy: () => ClipboardData | null | undefined,
): void {
  const data = onLegacyCopy();
  if (data && event.clipboardData) {
    legacyCopy(event.clipboardData, data);
  }
}

export function canExecuteClipboardCommand(action: string): boolean {
  const windowWithClipboardEvent = globalThis.window as Window & {
    ClipboardEvent?: typeof ClipboardEvent;
  };

  // execCommand is deprecated but still needed in two cases:
  // - insecure contexts, to keep copy/cut/paste working in legacy setups;
  // - copy and cut in Safari, also in a secure context. Safari fills the
  //   clipboard from the copy/cut event itself, and only a native event
  //   carries clipboardData: a dispatched ClipboardEvent has none.
  const needsNativeClipboardEvent =
    isSafariBrowser() && (action === 'copy' || action === 'cut');

  if (!isSecureClipboardContext() || needsNativeClipboardEvent) {
    const legacyExecCommand = (
      document as Document & {
        execCommand?: (
          commandId: string,
          showUI?: boolean,
          value?: string,
        ) => boolean;
      }
    ).execCommand;

    if (typeof legacyExecCommand === 'function') {
      try {
        const executed = legacyExecCommand.call(document, action);
        // In Safari the result is not used for copy and cut: it is false for
        // a cut that was fired and handled. So a copy or cut that really
        // failed there is reported as done as well.
        return executed || needsNativeClipboardEvent;
      } catch (e) {
        KetcherLogger.error('cliparea.tsx::exec', e);
      }
    }
  }

  const isSupported =
    Boolean(windowWithClipboardEvent.ClipboardEvent) || Boolean(ieCb);

  if (!isSupported) {
    return false;
  }

  try {
    const target = document.activeElement as HTMLElement | null;
    if (target) {
      target.dispatchEvent(
        new ClipboardEvent(action, { bubbles: true, cancelable: true }),
      );
    }
    return true;
  } catch (e) {
    // FF < 41
    KetcherLogger.error('cliparea.tsx::exec', e);
    return false;
  }
}

export default ClipArea;
