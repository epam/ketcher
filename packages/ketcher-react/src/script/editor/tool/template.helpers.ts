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
  type Action,
  type Bond,
  type ReStruct,
  type Struct,
  fromItemsFuse,
  fromTemplateOnBondAction,
  getItemsToFuse,
  Vec2,
  vectorUtils,
} from 'ketcher-core';
import type Editor from '../Editor';
import type { ClosestItemWithMap } from '../shared/closest.types';
import type {
  InternalTemplate,
  Sign,
  TemplateToolInput,
} from './template.types';

export function getSign(molecule: Struct, bond: Bond, v: Vec2): Sign {
  const begin = molecule.atoms.get(bond.begin)?.pp;
  const end = molecule.atoms.get(bond.end)?.pp;

  if (!begin || !end) {
    return 0;
  }

  const sign = Vec2.cross(Vec2.diff(begin, end), Vec2.diff(v, end));

  if (sign > 0) {
    return 1;
  }

  if (sign < 0) {
    return -1;
  }

  return 0;
}

export function getBondFlipSign(struct: Struct, bond: Bond): 1 | -1 {
  const xy0 = new Vec2();
  const frid = struct.atoms.get(bond.begin)?.fragment;
  const frIds = struct.getFragmentIds(frid as number);
  let count = 0;

  let loop = struct.halfBonds.get(bond?.hb1 as number)?.loop;

  if (loop && loop < 0) {
    loop = struct.halfBonds.get(bond?.hb2 as number)?.loop;
  }

  if (loop && loop >= 0) {
    const loopHbs = struct.loops.get(loop)?.hbs;
    loopHbs?.forEach((hb) => {
      const halfBondBegin = struct.halfBonds.get(hb)?.begin;

      if (!halfBondBegin) {
        return;
      }

      const hbbAtom = struct.atoms.get(halfBondBegin);
      if (!hbbAtom) {
        return;
      }

      xy0.add_(hbbAtom.pp);
      count++;
    });
  } else {
    frIds.forEach((id) => {
      const atomById = struct.atoms.get(id);

      if (!atomById) {
        return;
      }

      xy0.add_(atomById.pp);
      count++;
    });
  }

  const v0 = xy0.scaled(1 / count);
  return getSign(struct, bond, v0) || 1;
}

/** Works out where and how a template is joined to what is drawn. */
export function createInternalTemplate(
  tmpl: TemplateToolInput,
): InternalTemplate {
  const sGroup = tmpl.struct.sgroups.values().next().value;

  const frag = tmpl.struct;
  frag.rescale();

  const xy0 = new Vec2();
  frag.atoms.forEach((atom) => {
    xy0.add_(atom.pp);
  });

  const xy0Center = xy0.scaled(1 / (frag.atoms.size || 1));
  // Number() is used instead of parseInt() because tmpl.aid/bid are typed
  // as string | number | undefined, and TypeScript's parseInt() only accepts
  // string. Number() coerces all three variants: Number(undefined) → NaN,
  // Number(n: number) → n, Number(s: string) → parsed value or NaN.
  // NaN is falsy so the || operator falls through to the fallback, giving
  // identical runtime behaviour to the original parseInt() call.
  // Note: Number("") returns 0, but aid/bid values come from numeric SDF
  // fields and will never be an empty string in practice.
  const aid = (Number(tmpl.aid) || sGroup?.getAttachmentAtomId()) ?? 0;
  const bid = Number(tmpl.bid) || 0;
  const templateAtom = frag.atoms.get(aid);
  const bond = frag.bonds.get(bid);

  return {
    aid,
    bid,
    // template location sign against attachment bond
    sign: bond ? getSign(frag, bond, xy0Center) : 0,
    molecule: frag,
    xy0: xy0Center,
    angle0: templateAtom
      ? vectorUtils.calcAngle(templateAtom.pp, xy0Center)
      : 0,
  };
}

/** Fuses a ring to a bond, and to what it then lies on. */
export function fromTemplateFusedToBond(
  editor: Editor,
  template: InternalTemplate,
  bondId: number,
  shouldFlip: boolean,
): Action {
  const restruct = editor.render.ctab;
  const [action, pasteItems] = fromTemplateOnBondAction(
    restruct,
    template,
    bondId,
    editor.event,
    shouldFlip,
    true,
  );
  const mergeItems = getItemsToFuse(editor, pasteItems);
  return fromItemsFuse(restruct, mergeItems).mergeWith(action);
}

export function getAngleFromEvent(
  event: MouseEvent | PointerEvent | undefined,
  ci: Pick<ClosestItemWithMap, 'id'>,
  restruct: ReStruct,
) {
  const degree = restruct.atoms.get(ci.id)?.a.neighbors.length;
  let angle;
  if (degree && degree > 1) {
    // common case
    angle = null;
  } else if (degree === 1) {
    // on chain end
    const atom = restruct.molecule.atoms.get(ci.id);
    const neiId = atom
      ? restruct.molecule.halfBonds.get(atom.neighbors[0])?.end
      : undefined;
    const nei =
      neiId === undefined ? undefined : restruct.molecule.atoms.get(neiId);

    if (atom && nei) {
      angle = event?.ctrlKey
        ? vectorUtils.calcAngle(nei.pp, atom.pp)
        : vectorUtils.fracAngle(vectorUtils.calcAngle(nei.pp, atom.pp), null);
    } else {
      angle = 0;
    }
  } else {
    // on single atom
    angle = 0;
  }
  return angle;
}
