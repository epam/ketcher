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
  type AromatizeData,
  type AromatizeResult,
  type AutomapData,
  type AutomapResult,
  type CalculateCipData,
  type CalculateCipResult,
  type CalculateData,
  type CalculateMacromoleculePropertiesData,
  type CalculateMacromoleculePropertiesResult,
  type CalculateResult,
  type CheckData,
  type CheckResult,
  type CleanData,
  type CleanResult,
  type ConvertData,
  type ConvertResult,
  type DearomatizeData,
  type DearomatizeResult,
  type ExplicitHydrogensData,
  type ExplicitHydrogensResult,
  type GenerateImageOptions,
  type ImagoStatusResponse,
  type ImagoUploadResponse,
  type IndigoInfoResponse,
  type InfoResult,
  type LayoutData,
  type LayoutResult,
  type OutputFormatType,
  type RecognizeResult,
  type StructService,
  type StructServiceOptions,
  isMonomerLibraryNeeded,
} from 'domain/services';
import { ChemicalMimeType } from 'domain/services/struct/structService.types';
import { KetcherLogger, normalizeError } from 'utilities';
import { getLabelRenderModeForIndigo } from 'infrastructure/services/helpers';
import { ketcherProvider } from 'application/ketcherProvider';
import { provideEditorInstance } from 'application/editor/editorSingleton';

async function pollDeferred<T>(
  process: () => Promise<T>,
  isComplete: (val: T) => boolean,
  timeGap: number,
  startTimeGap?: number,
): Promise<T> {
  await new Promise<void>((resolve) => setTimeout(resolve, startTimeGap ?? 0));

  while (true) {
    let value: T;
    try {
      value = await process();
    } catch (error) {
      throw normalizeError(error);
    }

    try {
      if (isComplete(value)) return value;
    } catch (error) {
      KetcherLogger.error('remoteStructService.ts::pollDeferred', error);
      throw normalizeError(error);
    }

    await new Promise<void>((resolve) => setTimeout(resolve, timeGap));
  }
}

function parametrizeUrl(url: string, params: Record<string, string>) {
  return url
    .split(/(:[A-Za-z_]\w*)/)
    .map((segment, index) => {
      if (index % 2 === 0) {
        return segment;
      }

      const key = segment.slice(1);
      return Object.prototype.hasOwnProperty.call(params, key) &&
        params[key] !== undefined &&
        params[key] !== null
        ? String(params[key])
        : segment;
    })
    .join('');
}

async function request<T = unknown>(
  method: string,
  url: string,
  data?: string | Blob | Record<string, string>,
  headers?: Record<string, string>,
  responseHandler?: (promise: Promise<Response>) => Promise<T>,
): Promise<T> {
  const requestUrl =
    data && method === 'GET'
      ? parametrizeUrl(url, data as Record<string, string>)
      : url;

  const mergedHeaders = {
    Accept: 'application/json',
    ...headers,
  };

  let fetchResponse: Promise<Response>;
  try {
    fetchResponse = fetch(requestUrl, {
      method,
      headers: mergedHeaders,
      body: method === 'GET' ? undefined : (data as string | Blob),
      credentials: 'same-origin',
    });
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    return Promise.reject(
      new Error(
        `Invalid custom headers passed to RemoteStructServiceProvider: ${details}`,
      ),
    );
  }

  if (responseHandler) {
    return responseHandler(fetchResponse);
  }

  const res = await fetchResponse;
  let json: unknown;
  try {
    // Error responses (e.g. a 413 from a reverse proxy rejecting an
    // oversized body) are not guaranteed to have a JSON body, so parsing
    // must not be the thing that decides whether the request succeeded.
    json = await res.json();
  } catch {
    json = null;
  }

  if (res.ok) return json as T;

  const message =
    (json as { error?: string } | null)?.error ||
    res.statusText ||
    `Request failed with status ${res.status}`;
  throw new Error(message);
}

function indigoCall<TData extends object, TResult>(
  method: string,
  url: string,
  baseUrl: string,
  defaultOptions: StructServiceOptions,
  customHeaders?: Record<string, string>,
) {
  return function (
    data: TData,
    options: Record<string, unknown>,
    responseHandler?: (promise: Promise<Response>) => Promise<TResult>,
  ): Promise<TResult> {
    const body: Record<string, unknown> = {
      ...(data as unknown as Record<string, unknown>),
    };
    body.options = {
      ...(body.options as Record<string, unknown>),
      ...defaultOptions,
      ...options,
    };
    return request<TResult>(
      method,
      baseUrl + url,
      JSON.stringify(body),
      {
        'Content-Type': 'application/json',
        ...customHeaders,
      },
      responseHandler,
    );
  };
}

export function pickStandardServerOptions(
  ketcherId: string,
  options?: StructServiceOptions,
) {
  const ketcherInstance = ketcherProvider.getKetcher(ketcherId);

  return {
    'dearomatize-on-load': options?.['dearomatize-on-load'],
    'aromaticity-model': 'generic',
    'smart-layout': options?.['smart-layout'],
    'ignore-stereochemistry-errors': options?.['ignore-stereochemistry-errors'],
    'mass-skip-error-on-pseudoatoms':
      options?.['mass-skip-error-on-pseudoatoms'],
    'gross-formula-add-rsites': options?.['gross-formula-add-rsites'],
    'gross-formula-add-isotopes': options?.['gross-formula-add-isotopes'],
    'smiles-saving-format': options?.['smiles-saving-format'],
    'ignore-no-chiral-flag': ketcherInstance.editor.options().ignoreChiralFlag,
    'aromatize-skip-superatoms': true,
    'valence-mode': options?.['valence-mode'],
  };
}

export class RemoteStructService implements StructService {
  private readonly apiPath: string;
  private readonly defaultOptions: StructServiceOptions;
  private readonly customHeaders?: Record<string, string>;
  private ketcherId: string | undefined;

  constructor(
    apiPath: string,
    defaultOptions: StructServiceOptions,
    customHeaders?: Record<string, string>,
  ) {
    this.apiPath = apiPath;
    this.defaultOptions = defaultOptions;
    this.customHeaders = customHeaders;
    this.ketcherId = undefined;
  }

  private getStandardServerOptions(options?: StructServiceOptions) {
    if (!options) {
      return this.defaultOptions;
    }
    if (!this.ketcherId) {
      throw new Error('ketcherId is missed when options getting');
    }

    return pickStandardServerOptions(this.ketcherId, options);
  }

  addKetcherId(ketcherId: string) {
    this.ketcherId = ketcherId;
  }

  getInChIKey(struct: string): Promise<string> {
    return indigoCall<
      { struct: string; output_format: ChemicalMimeType },
      string
    >(
      'POST',
      'indigo/convert',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(
      {
        struct,
        output_format: ChemicalMimeType.InChIKey,
      },
      {},
    );
  }

  async info(): Promise<InfoResult> {
    let indigoVersion: string;
    let imagoVersions: Array<string>;
    let isAvailable: boolean;

    try {
      const response = await request<IndigoInfoResponse>(
        'GET',
        this.apiPath + 'info',
        undefined,
        this.customHeaders,
      );
      indigoVersion = response.indigo_version;
      imagoVersions = response.imago_versions;
      isAvailable = true;
    } catch (error) {
      KetcherLogger.error(
        'remoteStructService.ts::RemoteStructService::info',
        error,
      );
      indigoVersion = '';
      imagoVersions = [];
      isAvailable = false;
    }

    return {
      indigoVersion,
      imagoVersions,
      isAvailable,
    };
  }

  async convert(
    data: ConvertData,
    options?: StructServiceOptions,
  ): Promise<ConvertResult> {
    const needsMonomerLibrary = isMonomerLibraryNeeded(data);
    if (needsMonomerLibrary) {
      // Without this, the server gets no monomer library if macromolecules mode was never opened.
      await provideEditorInstance()?.ensureDefaultMonomersLibraryLoaded();
    }

    const monomerLibrary = needsMonomerLibrary
      ? JSON.stringify(provideEditorInstance()?.monomersLibraryParsedJson)
      : undefined;
    const expandedOptions = {
      monomerLibrary,
      ...this.getStandardServerOptions(options),
      'bond-length-unit': options?.['bond-length-unit'],
      'bond-length': options?.['bond-length'],
      'reaction-component-margin-size-unit':
        options?.['reaction-component-margin-size-unit'],
      'reaction-component-margin-size':
        options?.['reaction-component-margin-size'],
      'image-resolution': options?.['image-resolution'],
      'molfile-saving-mode': options?.['molfile-saving-mode'],
      'monomer-library-saving-mode': options?.['monomer-library-saving-mode'],
      'molfile-saving-skip-date': options?.['molfile-saving-skip-date'],
      'output-content-type': options?.['output-content-type'],
      'sequence-type': options?.['sequence-type'],
    };

    return indigoCall<ConvertData, ConvertResult>(
      'POST',
      'indigo/convert',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(
      // KET is declared by callers only to decide on the monomer library.
      // Indigo detects KET itself, so the declaration is not sent on.
      data.input_format === ChemicalMimeType.KET
        ? { ...data, input_format: undefined }
        : data,
      expandedOptions,
    );
  }

  layout(
    data: LayoutData,
    options?: StructServiceOptions,
  ): Promise<LayoutResult> {
    const expandedOptions = {
      ...this.getStandardServerOptions(options),

      'render-label-mode': this.ketcherId
        ? getLabelRenderModeForIndigo(this.ketcherId)
        : undefined,
      'render-font-size': options?.['render-font-size'],
      'render-font-size-unit': options?.['render-font-size-unit'],
      'render-font-size-sub': options?.['render-font-size-sub'],
      'render-font-size-sub-unit': options?.['render-font-size-sub-unit'],
      'output-content-type': 'application/json',
      'bond-length-unit': options?.['bond-length-unit'],
      'bond-length': options?.['bond-length'],
      'reaction-component-margin-size-unit':
        options?.['reaction-component-margin-size-unit'],
      'reaction-component-margin-size':
        options?.['reaction-component-margin-size'],
      'image-resolution': options?.['image-resolution'],
    };

    return indigoCall<LayoutData, LayoutResult>(
      'POST',
      'indigo/layout',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, expandedOptions);
  }

  clean(data: CleanData, options?: StructServiceOptions): Promise<CleanResult> {
    return indigoCall<CleanData, CleanResult>(
      'POST',
      'indigo/clean',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  aromatize(
    data: AromatizeData,
    options?: StructServiceOptions,
  ): Promise<AromatizeResult> {
    return indigoCall<AromatizeData, AromatizeResult>(
      'POST',
      'indigo/aromatize',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  dearomatize(
    data: DearomatizeData,
    options?: StructServiceOptions,
  ): Promise<DearomatizeResult> {
    return indigoCall<DearomatizeData, DearomatizeResult>(
      'POST',
      'indigo/dearomatize',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  calculateCip(
    data: CalculateCipData,
    options?: StructServiceOptions,
  ): Promise<CalculateCipResult> {
    return indigoCall<CalculateCipData, CalculateCipResult>(
      'POST',
      'indigo/calculate_cip',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  automap(
    data: AutomapData,
    options?: StructServiceOptions,
  ): Promise<AutomapResult> {
    return indigoCall<AutomapData, AutomapResult>(
      'POST',
      'indigo/automap',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  check(data: CheckData, options?: StructServiceOptions): Promise<CheckResult> {
    return indigoCall<CheckData, CheckResult>(
      'POST',
      'indigo/check',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  calculate(
    data: CalculateData,
    options?: StructServiceOptions,
  ): Promise<CalculateResult> {
    return indigoCall<CalculateData, CalculateResult>(
      'POST',
      'indigo/calculate',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  async recognize(blob: Blob, version: string): Promise<RecognizeResult> {
    const parVersion = version ? `?version=${version}` : '';
    const req = request<ImagoUploadResponse>(
      'POST',
      this.apiPath + `imago/uploads${parVersion}`,
      blob,
      {
        'Content-Type': blob.type ?? 'application/octet-stream',
        ...this.customHeaders,
      },
    );
    const statusUrl = this.apiPath + 'imago/uploads/:id';
    const { customHeaders } = this;
    const status = (data: { id: string }) =>
      request<ImagoStatusResponse>('GET', statusUrl, data, customHeaders);
    const data = await req;
    const response = await pollDeferred(
      status.bind(undefined, { id: data.upload_id }),
      (statusResponse: ImagoStatusResponse) => {
        if (statusResponse.state === 'FAILURE')
          throw new Error(JSON.stringify(statusResponse));
        return statusResponse.state === 'SUCCESS';
      },
      500,
      300,
    );

    if (!response.metadata?.mol_str) {
      throw new Error('Image recognition succeeded but mol_str is missing');
    }
    return {
      struct: response.metadata.mol_str,
      output_format: ChemicalMimeType.Mol,
    };
  }

  generateImageAsBase64(
    data: string,
    options?: GenerateImageOptions,
  ): Promise<string> {
    const outputFormat: OutputFormatType = options?.outputFormat ?? 'png';

    return indigoCall<{ struct: string }, string>(
      'POST',
      'indigo/render',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(
      { struct: data },
      {
        ...this.getStandardServerOptions(options),
        'render-coloring': options?.['render-coloring'],
        'render-font-size': options?.['render-font-size'],
        'render-font-size-unit': options?.['render-font-size-unit'],
        'render-font-size-sub': options?.['render-font-size-sub'],
        'render-font-size-sub-unit': options?.['render-font-size-sub-unit'],
        'image-resolution': options?.['image-resolution'],
        'bond-length-unit': options?.['bond-length-unit'],
        'bond-length': options?.['bond-length'],
        'render-bond-thickness': options?.['render-bond-thickness'],
        'render-bond-thickness-unit': options?.['render-bond-thickness-unit'],
        'render-bond-spacing': options?.['render-bond-spacing'],
        'render-stereo-bond-width': options?.['render-stereo-bond-width'],
        'render-stereo-bond-width-unit':
          options?.['render-stereo-bond-width-unit'],
        'render-stereo-style': options?.['render-stereo-style'],
        'render-hash-spacing': options?.['render-hash-spacing'],
        'render-hash-spacing-unit': options?.['render-hash-spacing-unit'],
        'render-output-sheet-width': options?.['render-output-sheet-width'],
        'render-output-sheet-height': options?.['render-output-sheet-height'],
        'render-output-format': outputFormat,
        'render-label-mode': this.ketcherId
          ? getLabelRenderModeForIndigo(this.ketcherId)
          : undefined,
      },
      async (response) => (await response).text(),
    );
  }

  toggleExplicitHydrogens(
    data: ExplicitHydrogensData,
    options?: StructServiceOptions,
  ): Promise<ExplicitHydrogensResult> {
    return indigoCall<ExplicitHydrogensData, ExplicitHydrogensResult>(
      'POST',
      'indigo/convert_explicit_hydrogens',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, this.getStandardServerOptions(options));
  }

  calculateMacromoleculeProperties(
    data: CalculateMacromoleculePropertiesData,
    options?: StructServiceOptions,
  ): Promise<CalculateMacromoleculePropertiesResult> {
    return indigoCall<
      CalculateMacromoleculePropertiesData,
      CalculateMacromoleculePropertiesResult
    >(
      'POST',
      'indigo/calculateMacroProperties',
      this.apiPath,
      this.defaultOptions,
      this.customHeaders,
    )(data, {
      ...this.getStandardServerOptions(options),
      upc: options?.upc,
      nac: options?.nac,
    });
  }
}
