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

import { KetSerializer, type SdfItem, type Struct } from 'ketcher-core';

// One entry of a *.ket.json library: the KET structure and its data fields
export interface KetLibraryItem {
  struct: Record<string, unknown>;
  // undefined for fields that only some entries have
  props: Record<string, string | number | undefined>;
}

// Half-bonds and neighbours are built here, the structure is used without
// being loaded into an editor
export function deserializeKetLibraryStruct(
  ket: Record<string, unknown>,
  ketSerializer = new KetSerializer(),
): Struct {
  const struct = ketSerializer.deserializeMicromolecules(JSON.stringify(ket));
  struct.initHalfBonds();
  struct.initNeighbors();

  return struct;
}

export function deserializeKetLibrary(items: KetLibraryItem[]): SdfItem[] {
  const ketSerializer = new KetSerializer();

  return items.map(({ struct, props }) => ({
    struct: deserializeKetLibraryStruct(struct, ketSerializer),
    props: { ...props } as SdfItem['props'],
  }));
}
