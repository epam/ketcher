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

import {
  AromatizeCommandData,
  AutomapCommandData,
  CalculateCipCommandData,
  CalculateCommandData,
  CalculateMacromoleculePropertiesCommandData,
  CalculateProps,
  CheckCommandData,
  CleanCommandData,
  Command,
  CommandOptions,
  ConvertCommandData,
  DearomatizeCommandData,
  ExplicitHydrogensCommandData,
  GenerateImageCommandData,
  GenerateInchIKeyCommandData,
  InputMessage,
  LayoutCommandData,
  OutputMessage,
  OutputMessageWrapper,
  SupportedFormat,
  WorkerEvent,
} from './indigoWorker.types';
import {
  AromatizeData,
  AromatizeResult,
  AutomapData,
  AutomapResult,
  CalculateCipData,
  CalculateCipResult,
  CalculateData,
  CalculateResult,
  CheckData,
  CheckResult,
  ChemicalMimeType,
  CleanData,
  CleanResult,
  ConvertData,
  ConvertResult,
  DearomatizeData,
  DearomatizeResult,
  ExplicitHydrogensData,
  ExplicitHydrogensResult,
  GenerateImageOptions,
  getLabelRenderModeForIndigo,
  InfoResult,
  LayoutData,
  LayoutResult,
  RecognizeResult,
  StructService,
  StructServiceOptions,
  pickStandardServerOptions,
  CalculateMacromoleculePropertiesData,
  CalculateMacromoleculePropertiesResult,
  provideEditorInstance,
  isMonomerLibraryNeeded,
} from 'ketcher-core';

import EventEmitter from 'events';
import {
  STRUCT_SERVICE_INITIALIZED_EVENT,
  STRUCT_SERVICE_NO_RENDER_INITIALIZED_EVENT,
  DEFAULT_WORKER_TIMEOUT,
} from './constants';
import { getIndigoWorker } from '_indigo-worker-import-alias_';

interface KeyValuePair {
  [key: string]: number | string | boolean | object;
}

function convertMimeTypeToOutputFormat(
  mimeType: ChemicalMimeType,
): SupportedFormat {
  let format: SupportedFormat;
  switch (mimeType) {
    case ChemicalMimeType.Mol: {
      format = SupportedFormat.Mol;
      break;
    }
    case ChemicalMimeType.Rxn: {
      format = SupportedFormat.Rxn;
      break;
    }
    case ChemicalMimeType.DaylightSmiles:
    case ChemicalMimeType.ExtendedSmiles: {
      format = SupportedFormat.Smiles;
      break;
    }
    case ChemicalMimeType.DaylightSmarts: {
      format = SupportedFormat.Smarts;
      break;
    }
    case ChemicalMimeType.InChI: {
      format = SupportedFormat.InChI;
      break;
    }
    case ChemicalMimeType.InChIAuxInfo: {
      format = SupportedFormat.InChIAuxInfo;
      break;
    }
    case ChemicalMimeType.InChIKey: {
      format = SupportedFormat.InChIKey;
      break;
    }
    case ChemicalMimeType.CML: {
      format = SupportedFormat.CML;
      break;
    }
    case ChemicalMimeType.KET: {
      format = SupportedFormat.Ket;
      break;
    }
    case ChemicalMimeType.CDXML: {
      format = SupportedFormat.CDXML;
      break;
    }
    case ChemicalMimeType.CDX: {
      format = SupportedFormat.CDX;
      break;
    }
    case ChemicalMimeType.SDF: {
      format = SupportedFormat.SDF;
      break;
    }
    case ChemicalMimeType.FASTA: {
      format = SupportedFormat.FASTA;
      break;
    }
    case ChemicalMimeType.SEQUENCE: {
      format = SupportedFormat.SEQUENCE;
      break;
    }
    case ChemicalMimeType.PeptideSequenceThreeLetter: {
      format = SupportedFormat.SEQUENCE_3_LETTER;
      break;
    }
    case ChemicalMimeType.IDT: {
      format = SupportedFormat.IDT;
      break;
    }
    case ChemicalMimeType.AXOLABS: {
      format = SupportedFormat.AXOLABS;
      break;
    }
    case ChemicalMimeType.HELM: {
      format = SupportedFormat.HELM;
      break;
    }
    case ChemicalMimeType.BILN: {
      format = SupportedFormat.BILN;
      break;
    }
    case ChemicalMimeType.RDF: {
      format = SupportedFormat.RDF;
      break;
    }
    case ChemicalMimeType.MonomerLibrary: {
      format = SupportedFormat.MonomerLibrary;
      break;
    }
    case ChemicalMimeType.UNKNOWN:
    default: {
      throw new Error('Unsupported chemical mime type');
    }
  }

  return format;
}

function mapCalculatedPropertyName(property: CalculateProps) {
  return property === 'gross-formula' ? 'gross' : property;
}

function mapWarningGroup(property: string) {
  return property === 'OVERLAP_BOND'
    ? 'overlapping_bonds'
    : property.toLowerCase();
}

// Timers of the calls of one service that still wait for a worker reply, keyed
// by the service's event emitter. destroy() cancels them: a destroyed service
// never gets a reply, and a timeout that fired afterwards would reject a call
// of an editor that is already gone.
const pendingTimeouts = new WeakMap<
  EventEmitter,
  Set<ReturnType<typeof setTimeout>>
>();

function cancelPendingTimeouts(eventEmitter: EventEmitter) {
  pendingTimeouts.get(eventEmitter)?.forEach(clearTimeout);
  pendingTimeouts.delete(eventEmitter);
}

/**
Creates a wrapper that adds timeout functionality to worker communication
@param eventEmitter - The event emitter instance
@param workerEvent - The worker event type to listen to
@param action - The callback function to execute on success
@param reject - The callback function to execute on timeout
@param timeout - Timeout in milliseconds (0 means no timeout)
@param requestId - Identifier for a concurrent request, when needed
@returns An object with setup method to initialize the timeout wrapper
*/
function createTimeoutWrapper<T>(
  eventEmitter: EventEmitter,
  workerEvent: WorkerEvent,
  action: (data: OutputMessageWrapper<T>) => void,
  reject: (reason: Error) => void,
  timeout: number = DEFAULT_WORKER_TIMEOUT,
  requestId?: number,
  shouldConsume?: (data: OutputMessageWrapper<T>) => boolean,
): {
  setup: () => void;
} {
  const eventName =
    requestId === undefined ? workerEvent : `${workerEvent}:${requestId}`;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timers = pendingTimeouts.get(eventEmitter) ?? new Set();
  pendingTimeouts.set(eventEmitter, timers);

  const wrappedAction = (data: OutputMessageWrapper<T>) => {
    if (shouldConsume && !shouldConsume(data)) {
      return;
    }

    if (timeoutId) {
      clearTimeout(timeoutId);
      timers.delete(timeoutId);
    }
    eventEmitter.off(eventName, wrappedAction);
    action(data);
  };

  const setup = () => {
    if (shouldConsume) {
      eventEmitter.on(eventName, wrappedAction);
    } else {
      eventEmitter.once(eventName, wrappedAction);
    }

    if (timeout !== 0) {
      const id = setTimeout(() => {
        timers.delete(id);
        eventEmitter.off(eventName, wrappedAction);
        reject(
          new Error(`${workerEvent} operation timeout after ${timeout}ms`),
        );
      }, timeout);
      timeoutId = id;
      timers.add(id);
    }
  };

  return { setup };
}

const messageTypeToEventMapping: {
  [key in Command]: WorkerEvent;
} = {
  [Command.Info]: WorkerEvent.Info,
  [Command.Convert]: WorkerEvent.Convert,
  [Command.Layout]: WorkerEvent.Layout,
  [Command.Clean]: WorkerEvent.Clean,
  [Command.Aromatize]: WorkerEvent.Aromatize,
  [Command.Dearomatize]: WorkerEvent.Dearomatize,
  [Command.CalculateCip]: WorkerEvent.CalculateCip,
  [Command.Automap]: WorkerEvent.Automap,
  [Command.Check]: WorkerEvent.Check,
  [Command.Calculate]: WorkerEvent.Calculate,
  [Command.GenerateImageAsBase64]: WorkerEvent.GenerateImageAsBase64,
  [Command.GetInChIKey]: WorkerEvent.GetInChIKey,
  [Command.ExplicitHydrogens]: WorkerEvent.ExplicitHydrogens,
  [Command.CalculateMacromoleculeProperties]:
    WorkerEvent.CalculateMacromoleculeProperties,
};

// Worker action that resolves with a `{ struct, format: Mol }` payload,
// shared by every command whose result type is `WithStruct & WithFormat`
// (Aromatize/Dearomatize/ExplicitHydrogens — all extend the same shape).
function makeMolResultAction(
  resolve: (value: { struct: string; format: ChemicalMimeType.Mol }) => void,
  reject: (reason?: unknown) => void,
) {
  return ({ data }: OutputMessageWrapper) => {
    const msg: OutputMessage<string> = data;
    if (msg.hasError) {
      reject(new Error(msg.error));
    } else {
      resolve({ struct: msg.payload, format: ChemicalMimeType.Mol });
    }
  };
}

class IndigoService implements StructService {
  private readonly defaultOptions: StructServiceOptions;
  private readonly worker: Worker;
  private readonly EE: EventEmitter = new EventEmitter();
  private ketcherId: string | null = null;
  private nextConvertRequestId = 0;

  constructor(defaultOptions: StructServiceOptions) {
    this.defaultOptions = defaultOptions;
    this.worker = getIndigoWorker();
    this.worker.onmessage = (e: MessageEvent<OutputMessage<string>>) => {
      if (e.data.type === Command.Info) {
        const callbackMethod = import.meta.env.SEPARATE_INDIGO_RENDER
          ? this.callIndigoNoRenderLoadedCallback
          : this.callIndigoLoadedCallback;

        callbackMethod();
      }

      const message: OutputMessage<string> = e.data;
      if (message.type !== undefined) {
        const eventType = messageTypeToEventMapping[message.type];
        const event =
          message.type === Command.Convert && message.requestId !== undefined
            ? `${eventType}:${message.requestId}`
            : eventType;
        this.EE.emit(event, { data: message });
      }
    };
  }

  private getStandardServerOptions(options?: StructServiceOptions) {
    if (!options) {
      return this.defaultOptions;
    }
    if (!this.ketcherId) {
      throw new Error('Cannot getting options because there are no ketcherId');
    }

    return pickStandardServerOptions(this.ketcherId, options);
  }

  private callIndigoNoRenderLoadedCallback() {
    globalThis.dispatchEvent(
      new Event(STRUCT_SERVICE_NO_RENDER_INITIALIZED_EVENT),
    );
  }

  private callIndigoLoadedCallback() {
    globalThis.dispatchEvent(new Event(STRUCT_SERVICE_INITIALIZED_EVENT));
  }

  public addKetcherId(ketcherId: string) {
    this.ketcherId = ketcherId;
  }

  async getInChIKey(struct: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          resolve(msg.payload ?? '');
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.GetInChIKey,
        action,
        reject,
      );

      const inputMessage: InputMessage<GenerateInchIKeyCommandData> = {
        type: Command.GetInChIKey,
        data: { struct },
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  info(): Promise<InfoResult> {
    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        console.log('info action', data);
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const result: InfoResult = {
            indigoVersion: msg.payload,
            imagoVersions: [],
            isAvailable: true,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Info,
        action,
        reject,
        DEFAULT_WORKER_TIMEOUT,
      );

      wrapper.setup();

      this.worker.postMessage({ type: Command.Info });
    });
  }

  async convert(
    data: ConvertData,
    options?: StructServiceOptions,
  ): Promise<ConvertResult> {
    const {
      output_format: outputFormat,
      input_format: inputFormat,
      struct,
    } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    const needsMonomerLibrary = isMonomerLibraryNeeded(data);
    if (needsMonomerLibrary) {
      // Without this, the worker gets no monomer library if macromolecules mode was never opened.
      await provideEditorInstance()?.ensureDefaultMonomersLibraryLoaded();
    }

    return new Promise((resolve, reject) => {
      const requestId = this.nextConvertRequestId++;
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const result: ConvertResult = {
            struct: msg.payload,
            format: outputFormat,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Convert,
        action,
        reject,
        timeout,
        requestId,
      );

      const monomerLibrary = needsMonomerLibrary
        ? JSON.stringify(provideEditorInstance()?.monomersLibraryParsedJson)
        : undefined;
      const commandOptions: CommandOptions = {
        ...this.getStandardServerOptions(options),
        'bond-length-unit': options?.['bond-length-unit'],
        'bond-length': options?.['bond-length'],
        'reaction-component-margin-size-unit':
          options?.['reaction-component-margin-size-unit'],
        'reaction-component-margin-size':
          options?.['reaction-component-margin-size'],
        'image-resolution': options?.['image-resolution'],
        // KET is declared by callers only to decide on the monomer library.
        // Indigo detects KET itself, and a declared KET changes how it loads
        // the document for macromolecule output formats.
        'input-format':
          inputFormat === ChemicalMimeType.KET ? undefined : inputFormat,
        'molfile-saving-mode': options?.['molfile-saving-mode'],
        'monomer-library-saving-mode': options?.['monomer-library-saving-mode'],
        'molfile-saving-skip-date': options?.['molfile-saving-skip-date'],
        'sequence-type': options?.['sequence-type'],
        'output-content-type': options?.['output-content-type'],
        monomerLibrary,
      };

      const commandData: ConvertCommandData = {
        struct,
        format,
        options: commandOptions,
      };

      const inputMessage: InputMessage<ConvertCommandData> = {
        type: Command.Convert,
        data: commandData,
        requestId,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  layout(
    data: LayoutData,
    options?: StructServiceOptions,
  ): Promise<LayoutResult> {
    const { struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({
        data,
      }: OutputMessageWrapper<{
        struct: string;
        format: string;
        original_format: ChemicalMimeType;
      }>) => {
        console.log('layout action', data);
        const msg: OutputMessage<{
          struct: string;
          format: string;
          original_format: ChemicalMimeType;
        }> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const { struct } = msg.payload;
          const result: LayoutResult = {
            struct,
            format: ChemicalMimeType.Mol,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Layout,
        action,
        reject,
        timeout,
      );

      const commandOptions: CommandOptions = {
        ...this.getStandardServerOptions(options),
        'output-content-type': 'application/json',

        'render-label-mode': this.ketcherId
          ? getLabelRenderModeForIndigo(this.ketcherId)
          : undefined,
        'render-font-size': options?.['render-font-size'],
        'render-font-size-unit': options?.['render-font-size-unit'],
        'render-font-size-sub': options?.['render-font-size-sub'],
        'render-font-size-sub-unit': options?.['render-font-size-sub-unit'],
        'bond-length-unit': options?.['bond-length-unit'],
        'bond-length': options?.['bond-length'],
        'reaction-component-margin-size-unit':
          options?.['reaction-component-margin-size-unit'],
        'reaction-component-margin-size':
          options?.['reaction-component-margin-size'],
        'image-resolution': options?.['image-resolution'],
      };

      const commandData: LayoutCommandData = {
        struct,
        format,
        options: commandOptions,
      };

      const inputMessage: InputMessage<LayoutCommandData> = {
        type: Command.Layout,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  clean(data: CleanData, options?: StructServiceOptions): Promise<CleanResult> {
    const { struct, selected, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const result: CleanResult = {
            struct: msg.payload,
            format: ChemicalMimeType.Mol,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Clean,
        action,
        reject,
        timeout,
      );

      const commandData: CleanCommandData = {
        struct,
        format,
        options: this.getStandardServerOptions(options),
        selectedAtoms: selected ?? [],
      };

      const inputMessage: InputMessage<CleanCommandData> = {
        type: Command.Clean,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  aromatize(
    data: AromatizeData,
    options?: StructServiceOptions,
  ): Promise<AromatizeResult> {
    const { struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise<AromatizeResult>((resolve, reject) => {
      const action = makeMolResultAction(resolve, reject);

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Aromatize,
        action,
        reject,
        timeout,
      );

      const commandData: AromatizeCommandData = {
        struct,
        format,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<AromatizeCommandData> = {
        type: Command.Aromatize,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  dearomatize(
    data: DearomatizeData,
    options?: StructServiceOptions,
  ): Promise<DearomatizeResult> {
    const { struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise<DearomatizeResult>((resolve, reject) => {
      const action = makeMolResultAction(resolve, reject);

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Dearomatize,
        action,
        reject,
        timeout,
      );

      const commandData: DearomatizeCommandData = {
        struct,
        format,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<DearomatizeCommandData> = {
        type: Command.Dearomatize,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  calculateCip(
    data: CalculateCipData,
    options?: StructServiceOptions,
  ): Promise<CalculateCipResult> {
    const { struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const result: CalculateCipResult = {
            struct: msg.payload,
            format: ChemicalMimeType.Mol,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.CalculateCip,
        action,
        reject,
        timeout,
      );

      const commandData: CalculateCipCommandData = {
        struct,
        format,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<CalculateCipCommandData> = {
        type: Command.CalculateCip,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  automap(
    data: AutomapData,
    options?: StructServiceOptions,
  ): Promise<AutomapResult> {
    const { mode, struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const result: AutomapResult = {
            struct: msg.payload,
            format: ChemicalMimeType.Mol,
          };
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Automap,
        action,
        reject,
        timeout,
      );

      const commandData: AutomapCommandData = {
        struct,
        format,
        mode,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<CalculateCipCommandData> = {
        type: Command.Automap,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  check(data: CheckData, options?: StructServiceOptions): Promise<CheckResult> {
    const { types, struct } = data;
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const warnings = JSON.parse(msg.payload) as KeyValuePair;

          const result: CheckResult = Object.entries(warnings).reduce(
            (acc, curr) => {
              const [key, value] = curr;
              const mappedPropertyName = mapWarningGroup(key);
              acc[mappedPropertyName] = value as string;

              return acc;
            },
            {} as CheckResult,
          );
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Check,
        action,
        reject,
        timeout,
      );

      const commandData: CheckCommandData = {
        struct,
        types,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<CheckCommandData> = {
        type: Command.Check,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  calculate(
    data: CalculateData,
    options?: StructServiceOptions,
  ): Promise<CalculateResult> {
    const { properties, struct, selected } = data;
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          const calculatedProperties: CalculateResult = JSON.parse(msg.payload);
          const result: CalculateResult = Object.entries(
            calculatedProperties,
          ).reduce((acc, curr) => {
            const [key, value] = curr;
            const mappedPropertyName = mapCalculatedPropertyName(
              key as CalculateProps,
            );
            if (properties.includes(mappedPropertyName)) {
              acc[mappedPropertyName] = value;
            }

            return acc;
          }, {} as CalculateResult);
          resolve(result);
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.Calculate,
        action,
        reject,
        timeout,
      );

      const commandData: CalculateCommandData = {
        struct,
        properties,
        options: this.getStandardServerOptions(options),
        selectedAtoms: selected ?? [],
      };

      const inputMessage: InputMessage<CalculateCommandData> = {
        type: Command.Calculate,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  recognize(_blob: Blob, _version: string): Promise<RecognizeResult> {
    return Promise.reject(new Error('Not supported in standalone mode'));
  }

  generateImageAsBase64(
    inputData: string,
    options?: GenerateImageOptions,
  ): Promise<string> {
    const {
      outputFormat = 'png',
      backgroundColor,
      ...restOptions
    } = (options ?? {}) as Partial<GenerateImageOptions>;
    const timeout = restOptions['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;
        if (msg.inputData === inputData) {
          if (msg.hasError) {
            reject(new Error(msg.error));
          } else {
            resolve(msg.payload);
          }
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.GenerateImageAsBase64,
        action,
        reject,
        timeout,
        undefined,
        ({ data }) => data.inputData === inputData,
      );

      const commandOptions: CommandOptions = {
        ...this.getStandardServerOptions(restOptions),
        'render-label-mode': this.ketcherId
          ? getLabelRenderModeForIndigo(this.ketcherId)
          : undefined,
        'render-coloring': restOptions['render-coloring'],
        'render-font-size': restOptions['render-font-size'],
        'render-font-size-unit': restOptions['render-font-size-unit'],
        'render-font-size-sub': restOptions['render-font-size-sub'],
        'render-font-size-sub-unit': restOptions['render-font-size-sub-unit'],
        'image-resolution': restOptions['image-resolution'],
        'bond-length-unit': restOptions['bond-length-unit'],
        'bond-length': restOptions['bond-length'],
        'render-bond-thickness': restOptions['render-bond-thickness'],
        'render-bond-thickness-unit': restOptions['render-bond-thickness-unit'],
        'render-bond-spacing': restOptions['render-bond-spacing'],
        'render-stereo-bond-width': restOptions['render-stereo-bond-width'],
        'render-stereo-bond-width-unit':
          restOptions['render-stereo-bond-width-unit'],
        'render-stereo-style': restOptions['render-stereo-style'],
        'render-hash-spacing': restOptions['render-hash-spacing'],
        'render-hash-spacing-unit': restOptions['render-hash-spacing-unit'],
        'render-output-sheet-width': restOptions['render-output-sheet-width'],
        'render-output-sheet-height': restOptions['render-output-sheet-height'],
      };

      const commandData: GenerateImageCommandData = {
        struct: inputData,
        outputFormat,
        backgroundColor,
        options: commandOptions,
      };

      const inputMessage: InputMessage<GenerateImageCommandData> = {
        type: Command.GenerateImageAsBase64,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  toggleExplicitHydrogens(
    data: ExplicitHydrogensData,
    options?: StructServiceOptions,
  ): Promise<ExplicitHydrogensResult> {
    const { struct, output_format: outputFormat } = data;
    const format = convertMimeTypeToOutputFormat(outputFormat);
    const mode = 'auto';
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise<ExplicitHydrogensResult>((resolve, reject) => {
      const action = makeMolResultAction(resolve, reject);

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.ExplicitHydrogens,
        action,
        reject,
        timeout,
      );

      const commandData: ExplicitHydrogensCommandData = {
        struct,
        format,
        mode,
        options: this.getStandardServerOptions(options),
      };

      const inputMessage: InputMessage<ExplicitHydrogensCommandData> = {
        type: Command.ExplicitHydrogens,
        data: commandData,
      };

      wrapper.setup();

      this.worker.postMessage(inputMessage);
    });
  }

  calculateMacromoleculeProperties(
    data: CalculateMacromoleculePropertiesData,
    options?: StructServiceOptions,
  ): Promise<CalculateMacromoleculePropertiesResult> {
    const { struct } = data;
    const timeout = options?.['request-timeout'] as number | undefined;

    return new Promise((resolve, reject) => {
      const action = ({ data }: OutputMessageWrapper) => {
        const msg: OutputMessage<string> = data;

        if (msg.hasError) {
          reject(new Error(msg.error));
        } else {
          resolve(JSON.parse(msg.payload));
        }
      };

      const wrapper = createTimeoutWrapper(
        this.EE,
        WorkerEvent.CalculateMacromoleculeProperties,
        action,
        reject,
        timeout,
      );

      const commandData: CalculateMacromoleculePropertiesCommandData = {
        struct,
        options: {
          ...this.getStandardServerOptions(options),
          upc: options?.upc,
          nac: options?.nac,
        },
      };
      const inputMessage: InputMessage<CalculateMacromoleculePropertiesData> = {
        type: Command.CalculateMacromoleculeProperties,
        data: commandData,
      };

      wrapper.setup();
      this.worker.postMessage(inputMessage);
    });
  }

  public destroy() {
    cancelPendingTimeouts(this.EE);
    this.worker.terminate();
    this.worker.onmessage = null;
  }
}

export default IndigoService;
