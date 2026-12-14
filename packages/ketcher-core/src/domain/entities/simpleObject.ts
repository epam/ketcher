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

import { type Point, Vec2 } from './vec2';
import {
  type initiallySelectedType,
  BaseMicromoleculeEntity,
} from 'domain/entities/BaseMicromoleculeEntity';
import { toFixed } from 'utilities';

export enum SimpleObjectMode {
  ellipse = 'ellipse',
  rectangle = 'rectangle',
  line = 'line',
}

function resizeBoxByAnchor(pos: Vec2[], anchor: Vec2, current: Vec2) {
  const previousPos0 = pos[0].get_xy0();
  const previousPos1 = pos[1].get_xy0();

  if (toFixed(anchor.x) === toFixed(pos[1].x)) {
    pos[1].x = anchor.x = current.x;
    current.x = previousPos1.x;
  }
  if (toFixed(anchor.y) === toFixed(pos[1].y)) {
    pos[1].y = anchor.y = current.y;
    current.y = previousPos1.y;
  }
  if (toFixed(anchor.x) === toFixed(pos[0].x)) {
    pos[0].x = anchor.x = current.x;
    current.x = previousPos0.x;
  }
  if (toFixed(anchor.y) !== toFixed(pos[0].y)) {
    return;
  }

  pos[0].y = anchor.y = current.y;
  current.y = previousPos0.y;
}

function resizeLineByAnchor(pos: Vec2[], anchor: Vec2, current: Vec2) {
  const previousPos0 = pos[0].get_xy0();
  const previousPos1 = pos[1].get_xy0();

  if (
    toFixed(anchor.x) === toFixed(pos[1].x) &&
    toFixed(anchor.y) === toFixed(pos[1].y)
  ) {
    pos[1].x = anchor.x = current.x;
    current.x = previousPos1.x;
    pos[1].y = anchor.y = current.y;
    current.y = previousPos1.y;
  }

  if (
    toFixed(anchor.x) === toFixed(pos[0].x) &&
    toFixed(anchor.y) === toFixed(pos[0].y)
  ) {
    pos[0].x = anchor.x = current.x;
    current.x = previousPos0.x;
    pos[0].y = anchor.y = current.y;
    current.y = previousPos0.y;
  }
}

export function resizeSimpleObjectByAnchor(
  mode: SimpleObjectMode,
  pos: Vec2[],
  anchor: Vec2,
  current: Vec2,
) {
  if (mode === SimpleObjectMode.line) {
    resizeLineByAnchor(pos, anchor, current);
  } else {
    resizeBoxByAnchor(pos, anchor, current);
  }
}

export interface SimpleObjectAttributes {
  mode: SimpleObjectMode;
  pos?: Array<Point>;
  initiallySelected?: initiallySelectedType;
}

export class SimpleObject extends BaseMicromoleculeEntity {
  pos: Array<Vec2>;
  mode: SimpleObjectMode;

  constructor(attributes?: SimpleObjectAttributes) {
    super(attributes?.initiallySelected);
    this.pos = [];

    if (attributes?.pos) {
      for (let i = 0; i < attributes.pos.length; i++) {
        const currentP = attributes.pos[i];
        this.pos[i] = currentP ? new Vec2(attributes.pos[i]) : new Vec2();
      }
    }

    this.mode = attributes?.mode ?? SimpleObjectMode.line;
  }

  clone(): SimpleObject {
    return new SimpleObject(this);
  }

  center(): Vec2 {
    return this.mode === SimpleObjectMode.rectangle
      ? Vec2.centre(this.pos[0], this.pos[1])
      : this.pos[0];
  }
}
