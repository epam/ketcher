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
// fragments stays one record
export async function getTemplateLibrarySdf(
  ketcherId: string,
  items: ReadonlyArray<TemplateLibrarySdfItem>,
): Promise<string> {
  if (items.length === 0) {
    return '';
  }

  const { formatterFactory } = ketcherProvider.getKetcher(ketcherId);
  let sdf = '';

  for (const item of items) {
    const molfile = await getStructure(
      ketcherId,
      formatterFactory,
      item.struct,
      SupportedFormat.mol,
    );
    sdf +=
      endWithNewline(withName(molfile, item.struct.name)) +
      getDataFields(item.props);
    sdf += RECORD_SEPARATOR;
  }

  return sdf;
}
