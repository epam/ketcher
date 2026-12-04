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
import type { Struct } from 'domain/entities/struct';
import type { Vec2 } from 'domain/entities/vec2';

export interface Serializer<T> {
  deserialize: (content: string) => T;
  serialize: (struct: T) => string;
}

export interface KetFileNode<T = unknown> {
  type: string;
  fragment?: Struct;
  sourceAtomIdMap?: Map<number, number>;
  center: Vec2;
  data?: T;
  selected?: boolean;
}

export interface KetFileRoot {
  nodes: KetFileNode[];
}

export interface KetFileRootContent {
  root: KetFileRoot;
}

export type MolfileFormat = 'v2000' | 'v3000';

export interface StructAssociatedData {
  [key: string]: string | number;
}

// One record of a structure library: the structure and its data fields
export interface SdfItem {
  struct: Struct;
  props: StructAssociatedData;
}
