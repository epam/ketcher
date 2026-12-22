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
  getStructure,
  ketcherProvider,
  SupportedFormat,
  type Struct,
} from 'ketcher-core';

const RECORD_SEPARATOR = '$$$$\n';

export interface TemplateLibrarySdfItem {
  struct: Struct;
  props: object;
}

export interface SkippedTemplate {
  name: string;
  reason: string;
}

export interface TemplateLibrarySdf {
  // Records of the items that converted, empty when none did
  sdf: string;
  skipped: SkippedTemplate[];
}

type Translate = (key: string, values?: Record<string, unknown>) => string;

const MAX_LISTED_SKIPPED_TEMPLATES = 3;

// The server formatter prefixes Indigo's message with "Convert error!",
// only the last line says why the item failed
const getFailureReason = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  const lines = message
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.at(-1) ?? message;
};

const getDataFields = (props: object): string =>
  Object.keys(props)
    .map((field) => `> <${field}>\n${props[field]}\n\n`)
    .join('');

const endWithNewline = (text: string): string =>
  text.endsWith('\n') ? text : `${text}\n`;

// Indigo leaves the name line empty, put the template name there
const withName = (molfile: string, name: string): string => {
  const firstLineEnd = molfile.indexOf('\n');
  const isFirstLineEmpty =
    firstLineEnd !== -1 && molfile.slice(0, firstLineEnd).trim() === '';

  return name && isFirstLineEmpty
    ? name + molfile.slice(firstLineEnd)
    : molfile;
};

// One record per item, converted one by one so a template with several
// fragments stays one record. An item Indigo cannot convert is skipped,
// so it does not cost the user the rest of the library.
export async function getTemplateLibrarySdf(
  ketcherId: string,
  items: ReadonlyArray<TemplateLibrarySdfItem>,
): Promise<TemplateLibrarySdf> {
  const result: TemplateLibrarySdf = { sdf: '', skipped: [] };

  if (items.length === 0) {
    return result;
  }

  const { formatterFactory } = ketcherProvider.getKetcher(ketcherId);

  for (const [index, item] of items.entries()) {
    try {
      const molfile = await getStructure(
        ketcherId,
        formatterFactory,
        item.struct,
        SupportedFormat.mol,
      );
      result.sdf +=
        endWithNewline(withName(molfile, item.struct.name)) +
        getDataFields(item.props) +
        RECORD_SEPARATOR;
    } catch (error) {
      result.skipped.push({
        name: item.struct.name || `#${index + 1}`,
        reason: getFailureReason(error),
      });
    }
  }

  return result;
}

export function getSkippedTemplatesWarning(
  t: Translate,
  skipped: ReadonlyArray<SkippedTemplate>,
  total: number,
): string {
  const listed = skipped
    .slice(0, MAX_LISTED_SKIPPED_TEMPLATES)
    .map(({ name, reason }) => `${name} (${reason})`)
    .join('; ');
  const notListedCount = skipped.length - MAX_LISTED_SKIPPED_TEMPLATES;
  const items =
    notListedCount > 0
      ? t('toolbox.templateLibrary.exportSkippedMore', {
          items: listed,
          count: notListedCount,
        })
      : listed;

  return skipped.length === total
    ? t('toolbox.templateLibrary.exportFailedAll', { items })
    : t('toolbox.templateLibrary.exportSkipped', { items });
}
