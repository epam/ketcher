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

import { Atom } from 'domain/entities/atom';
import { Bond } from 'domain/entities/bond';
import type { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';
import { AtomAdd, BondAdd, BondAttribute, CalcImplicitH } from '../operations';
import { atomForNewBond, atomGetAttribute } from './utilities';
import { fromAtomsAttributes, mergeSgroups } from './atom';
import { fromBondsAttributes, fromBondAddition } from './bond';
import { fromBondStereoUpdate } from './bondStereo';

import { Action } from './action';
import closest from '../shared/closest';
import { fromAromaticTemplateOnBond } from './aromaticFusing';
import { fromPaste, type CreatedItems } from './paste';
import utils from '../shared/utils';
import { fromSgroupAddition } from './sgroup';
import type { ReStruct } from 'application/render';
import { KetcherLogger } from 'utilities';
import { isNumber } from 'lodash';
import type { EditorTemplate, PasteItems } from './template.types';

export type { EditorTemplate, PasteItems } from './template.types';

const benzeneMoleculeName = 'Benzene';
const cyclopentadieneMoleculeName = 'Cyclopentadiene';
const benzeneDoubleBondIndexes = new Set([2, 4]);
const ringTemplateNames = new Set([
  benzeneMoleculeName,
  cyclopentadieneMoleculeName,
  'Cyclopropane',
  'Cyclobutane',
  'Cyclopentane',
  'Cyclohexane',
  'Cycloheptane',
  'Cyclooctane',
]);

export function fromTemplateOnCanvas(
  restruct: ReStruct,
  template: EditorTemplate,
  pos: Vec2,
  angle = 0,
  isPreview = true,
): [Action, { atoms: number[]; bonds: number[] }, CreatedItems] {
  const [action, pasteItems, items] = fromPaste(
    restruct,
    template.molecule,
    pos,
    angle,
    isPreview,
  );

  action.addOp(new CalcImplicitH(pasteItems.atoms).perform(restruct));

  return [action, pasteItems, items];
}

function extraBondAction(
  restruct: ReStruct,
  aid: number,
  angle: number | null,
) {
  let action = new Action();
  const frid = atomGetAttribute(restruct, aid, 'fragment') as number;
  let additionalAtom: number | null;

  if (angle === null) {
    const middleAtom = atomForNewBond(restruct, aid);
    const actionResult = fromBondAddition(
      restruct,
      { type: 1 },
      aid,
      middleAtom.atom,
      undefined,
      middleAtom.pos.get_xy0(),
    );
    action = actionResult[0];
    action.operations.reverse();
    additionalAtom = actionResult[2];
  } else {
    const pivotAtom = restruct.molecule.atoms.get(aid);
    if (!pivotAtom) {
      KetcherLogger.error(
        `template.ts::extraBondAction: atom ${aid} not found`,
      );
      return { action, aid1: aid };
    }

    const operation = new AtomAdd(
      { label: 'C', fragment: frid },
      new Vec2(1, 0).rotate(angle).add(pivotAtom.pp).get_xy0(),
    );
    action.addOp(operation.perform(restruct));
    const newAtomId = operation.data.aid;
    if (!isNumber(newAtomId)) {
      KetcherLogger.error(
        'template.ts::extraBondAction: atom id was not assigned after AtomAdd',
      );
      return { action, aid1: aid };
    }

    action.addOp(new BondAdd(aid, newAtomId, { type: 1 }).perform(restruct));

    additionalAtom = newAtomId;
  }

  return { action, aid1: additionalAtom };
}

export function fromTemplateOnAtom(
  restruct: ReStruct,
  template: EditorTemplate,
  aid: number,
  angle: number | null,
  hasExtraBond: boolean,
  isPreview = false,
): [Action, { atoms: number[]; bonds: number[] }] {
  let action = new Action();

  const tmpl = template.molecule;
  const struct = restruct.molecule;

  const isTmplSingleGroup = template.molecule.isSingleGroup();

  let atom = struct.atoms.get(aid); // aid - the atom that was clicked on
  if (!atom) {
    KetcherLogger.error(
      `template.ts::fromTemplateOnAtom: atom ${aid} not found`,
    );
    return [action, { atoms: [], bonds: [] }];
  }
  const clickedAtom = atom;
  let aid1 = aid; // aid1 - the atom on the other end of the extra bond || aid

  let delta: number;

  if (hasExtraBond) {
    // create extra bond after click on atom
    const extraResult = extraBondAction(restruct, aid, angle);
    action = extraResult.action;
    aid1 = extraResult.aid1;

    const atom1 = struct.atoms.get(aid1);
    if (!atom1) {
      KetcherLogger.error(
        `template.ts::fromTemplateOnAtom: extra bond atom ${aid1} not found`,
      );
      return [action, { atoms: [], bonds: [] }];
    }
    atom = atom1;
    delta = utils.calcAngle(clickedAtom.pp, atom.pp) - template.angle0;
  } else {
    delta =
      (angle ?? utils.calcAngle(atom.pp, atomForNewBond(restruct, aid).pos)) -
      template.angle0;
  }

  const map = new Map<number, number>();
  const tmplAttachAtom = tmpl.atoms.get(template.aid);
  if (!tmplAttachAtom) {
    KetcherLogger.error(
      `template.ts::fromTemplateOnAtom: template attachment atom ${template.aid} not found`,
    );
    return [action, { atoms: [], bonds: [] }];
  }
  const xy0 = tmplAttachAtom.pp;
  const frid = atomGetAttribute(restruct, aid, 'fragment');

  /*
  For merge
  */
  const pasteItems: { atoms: number[]; bonds: number[] } = {
    // only atoms and bonds now
    atoms: [],
    bonds: [],
  };
  /*
  -----
  */

  tmpl.atoms.forEach((a, id) => {
    const attributes = Atom.getAttrHash(a) as Record<string, unknown>;
    attributes.fragment = frid;

    if (id === template.aid) {
      action.mergeWith(fromAtomsAttributes(restruct, aid1, attributes, true));
      map.set(id, aid1);
      pasteItems.atoms.push(aid1);
    } else {
      const v = Vec2.diff(a.pp, xy0).rotate(delta).add(atom.pp);

      const operation = new AtomAdd(attributes, v.get_xy0()).perform(
        restruct,
      ) as AtomAdd;
      action.addOp(operation);
      map.set(id, operation.data.aid as number);
      pasteItems.atoms.push(operation.data.aid as number);
    }
  });

  if (!isTmplSingleGroup) mergeSgroups(action, restruct, pasteItems.atoms, aid);

  tmpl.bonds.forEach((bond) => {
    const operation = new BondAdd(
      map.get(bond.begin) as number,
      map.get(bond.end) as number,
      bond,
    ).perform(restruct) as BondAdd;
    action.addOp(operation);
    new BondAttribute(
      operation.data.bid as number,
      'isPreview',
      isPreview,
    ).perform(restruct);

    pasteItems.bonds.push(operation.data.bid as number);
  });

  tmpl.sgroups.forEach((sg: SGroup) => {
    const newsgid = restruct.molecule.sgroups.newId();
    const sgAtoms = sg.atoms.map((aid) => map.get(aid) as number);
    const attachmentPoints = sg.cloneAttachmentPoints(map);
    const sgAction = fromSgroupAddition(
      restruct,
      sg.type,
      sgAtoms,
      {
        ...sg.data,
        expanded: isPreview ? true : sg.data.expanded,
      },
      newsgid,
      attachmentPoints,
      atom.pp,
      sg.type === 'SUP' ? sg.isExpanded() : null,
      sg.data.name,
    );
    sgAction.operations.reverse();
    sgAction.operations.forEach((oper) => {
      action.addOp(oper);
    });
  });

  action.operations.reverse();

  action.addOp(new CalcImplicitH([...pasteItems.atoms, aid]).perform(restruct));
  if (pasteItems.bonds.length > 0) {
    const firstPastedBond = restruct.molecule.bonds.get(pasteItems.bonds[0]);
    if (!firstPastedBond) {
      KetcherLogger.error(
        `template.ts::fromTemplateOnAtom: pasted bond ${pasteItems.bonds[0]} not found`,
      );
      return [action, pasteItems];
    }
    action.mergeWith(fromBondStereoUpdate(restruct, firstPastedBond));
  }

  return [action, pasteItems];
}

type FromTemplateOnBondResult = [Action, { atoms: number[]; bonds: number[] }];

export function fromTemplateOnBondAction(
  restruct: ReStruct,
  template: EditorTemplate,
  bid: number,
  events: unknown,
  shouldFlip: boolean,
  shouldForce: boolean,
  isPreview = false,
): FromTemplateOnBondResult {
  if (!shouldForce) {
    return fromTemplateOnBond(restruct, template, bid, shouldFlip);
  }

  const simpleFusing = (
    restruct: ReStruct,
    template: EditorTemplate,
    bid: number,
  ) => fromTemplateOnBond(restruct, template, bid, shouldFlip, isPreview);
  return fromAromaticTemplateOnBond(
    restruct,
    template,
    bid,
    events,
    simpleFusing,
  );
}

function getConnectingBond(
  template: Struct,
  struct: Struct,
  bondId: number,
  bond: Bond,
) {
  const isBenzeneTemplate = template.name === benzeneMoleculeName;
  const isCyclopentadieneTemplate =
    template.name === cyclopentadieneMoleculeName;
  if (
    template.bonds.size > 0 &&
    (isBenzeneTemplate || isCyclopentadieneTemplate)
  ) {
    const { beginBondIds, endBondIds } = Bond.getBondNeighbourIds(
      struct,
      bondId,
    );
    const isOnlyTwoConnectingBonds =
      beginBondIds.length === 1 && endBondIds.length === 1;

    if (!isOnlyTwoConnectingBonds) {
      return null;
    }
    const beginBond = struct.bonds.get(beginBondIds[0]);
    const endBond = struct.bonds.get(endBondIds[0]);

    if (!beginBond || !endBond) {
      throw new Error('Incorrect bond id was provided');
    }

    if (isBenzeneTemplate) {
      return Bond.getBenzeneConnectingBondType(bond, beginBond, endBond);
    }

    if (isCyclopentadieneTemplate) {
      return Bond.getCyclopentadieneFusingBondType(bond, beginBond, endBond);
    }
  }
  return null;
}

function placeTemplateAtoms(
  restruct: ReStruct,
  tmpl: Struct,
  struct: Struct,
  tmplBond: Bond,
  tmplBegin: Atom,
  bond: Bond,
  atomsMap: Map<number, number>,
  frid: number | undefined,
  angle: number,
  scale: number,
  action: Action,
  pasteItems: PasteItems,
) {
  const bondBeginAtom = struct.atoms.get(bond.begin);
  if (!bondBeginAtom) {
    KetcherLogger.error(
      `template.ts::placeTemplateAtoms: bond begin atom ${bond.begin} not found`,
    );
    return;
  }

  tmpl.atoms.forEach((atom, id) => {
    const attributes = Atom.getAttrHash(atom) as Record<string, unknown>;
    attributes.fragment = frid;
    if (id === tmplBond.begin || id === tmplBond.end) {
      const mappedAtomId = atomsMap.get(id);
      if (mappedAtomId === undefined) {
        KetcherLogger.error(
          `template.ts::placeTemplateAtoms: mapped atom for template atom ${id} not found`,
        );
        return;
      }
      action.mergeWith(
        fromAtomsAttributes(restruct, mappedAtomId, attributes, true),
      );
      return;
    }

    const v = Vec2.diff(atom.pp, tmplBegin.pp)
      .rotate(angle)
      .scaled(scale)
      .add(bondBeginAtom.pp);
    const mergeA = closest.atom(restruct, v, null, 0.1);

    if (mergeA === null) {
      const operation = new AtomAdd(attributes, v).perform(restruct) as AtomAdd;
      action.addOp(operation);
      atomsMap.set(id, operation.data.aid as number);
      pasteItems.atoms.push(operation.data.aid as number);
    } else {
      atomsMap.set(id, mergeA.id);
      const mappedAtomId = atomsMap.get(id);
      if (mappedAtomId === undefined) {
        KetcherLogger.error(
          `template.ts::placeTemplateAtoms: mapped atom for template atom ${id} not found after merge`,
        );
        return;
      }

      action.mergeWith(
        fromAtomsAttributes(restruct, mappedAtomId, attributes, true),
      );
      // TODO [RB] need to merge fragments?
    }
  });
  mergeSgroups(action, restruct, pasteItems.atoms, bond.begin);
}

function placeTemplateBonds(
  restruct: ReStruct,
  tmpl: Struct,
  struct: Struct,
  tmplBond: Bond,
  bond: Bond,
  bid: number,
  atomsMap: Map<number, number>,
  fusingBondType: number | null,
  isPreview: boolean,
  action: Action,
  pasteItems: PasteItems,
) {
  const isFusingBenzeneBySpecialRules = fusingBondType !== null;

  tmpl.bonds.forEach((tBond, tBondIndex) => {
    const beginAtomId = atomsMap.get(tBond.begin);
    const endAtomId = atomsMap.get(tBond.end);
    if (beginAtomId === undefined || endAtomId === undefined) {
      KetcherLogger.error(
        `template.ts::placeTemplateBonds: mapped atoms for template bond (${tBond.begin}, ${tBond.end}) not found`,
      );
      return;
    }

    const existId = struct.findBondId(beginAtomId, endAtomId);
    let previewBondId: number | null;
    if (existId === null) {
      const operation = new BondAdd(beginAtomId, endAtomId, tBond).perform(
        restruct,
      ) as BondAdd;
      action.addOp(operation);
      const newBondId = operation.data.bid as number;
      previewBondId = newBondId;

      if (isFusingBenzeneBySpecialRules) {
        const isBenzeneTemplate = tmpl.name === benzeneMoleculeName;
        const isCyclopentadieneTemplate =
          tmpl.name === cyclopentadieneMoleculeName;
        if (isBenzeneTemplate) {
          const newBondType = benzeneDoubleBondIndexes.has(tBondIndex)
            ? Bond.PATTERN.TYPE.DOUBLE
            : Bond.PATTERN.TYPE.SINGLE;
          action.addOp(
            new BondAttribute(newBondId, 'type', newBondType).perform(restruct),
          );
        }
        if (isCyclopentadieneTemplate) {
          const { beginBondIds, endBondIds } = Bond.getBondNeighbourIds(
            struct,
            bid,
          );
          const bondBegin = struct.bonds.get(beginBondIds[0]) as Bond;
          const bondEnd = struct.bonds.get(endBondIds[0]) as Bond;
          const cyclopentadieneDoubleBondIndexes = new Set(
            Bond.getCyclopentadieneDoubleBondIndexes(bond, bondBegin, bondEnd),
          );
          const newBondType = cyclopentadieneDoubleBondIndexes.has(tBondIndex)
            ? Bond.PATTERN.TYPE.DOUBLE
            : Bond.PATTERN.TYPE.SINGLE;
          action.addOp(
            new BondAttribute(newBondId, 'type', newBondType).perform(restruct),
          );
        }
      }

      pasteItems.bonds.push(newBondId);
    } else {
      const commonBond = bond.type > tmplBond.type ? bond : tmplBond;
      action.mergeWith(
        fromBondsAttributes(restruct, existId, commonBond, true),
      );

      if (isFusingBenzeneBySpecialRules && fusingBondType) {
        action.addOp(
          new BondAttribute(bid, 'type', fusingBondType).perform(restruct),
        );
      }
      previewBondId = bid;
    }
    action.addOp(
      new BondAttribute(previewBondId, 'isPreview', isPreview).perform(
        restruct,
      ),
    );
  });
}

function applyTemplatePostProcessing(
  restruct: ReStruct,
  bond: Bond,
  pasteItems: PasteItems,
  action: Action,
) {
  if (pasteItems.atoms.length > 0) {
    action.addOp(
      new CalcImplicitH([bond.begin, bond.end, ...pasteItems.atoms]).perform(
        restruct,
      ),
    );
  }

  if (pasteItems.bonds.length === 0) {
    return;
  }

  const firstPastedBond = restruct.molecule.bonds.get(pasteItems.bonds[0]);
  if (!firstPastedBond) {
    KetcherLogger.error(
      `template.ts::applyTemplatePostProcessing: pasted bond ${pasteItems.bonds[0]} not found`,
    );
    return;
  }
  action.mergeWith(fromBondStereoUpdate(restruct, firstPastedBond));
}

function fromTemplateOnBond(
  restruct: ReStruct,
  template: EditorTemplate,
  bid: number,
  shouldFlip: boolean,
  isPreview = false,
): [Action, PasteItems] {
  const action = new Action();

  const tmpl = template.molecule;
  const struct = restruct.molecule;

  const bond = struct.bonds.get(bid);
  const tmplBond = tmpl.bonds.get(template.bid);

  if (!bond || !tmplBond) {
    KetcherLogger.error(
      `template.ts::fromTemplateOnBond: bond ${bid} or template bond ${template.bid} not found`,
    );
    return [action, { atoms: [], bonds: [] }];
  }

  const tmplBegin = tmpl.atoms.get(shouldFlip ? tmplBond.end : tmplBond.begin);
  if (!tmplBegin) {
    KetcherLogger.error(
      `template.ts::fromTemplateOnBond: template begin atom not found`,
    );
    return [action, { atoms: [], bonds: [] }];
  }

  const atomsMap = new Map<number, number>([
    [tmplBond.begin, shouldFlip ? bond.end : bond.begin],
    [tmplBond.end, shouldFlip ? bond.begin : bond.end],
  ]);

  const bondAtoms = {
    begin: shouldFlip ? tmplBond.end : tmplBond.begin,
    end: shouldFlip ? tmplBond.begin : tmplBond.end,
  };
  const mergeParams = utils.mergeBondsParams(struct, bond, tmpl, bondAtoms);
  if (!mergeParams) return [action, { atoms: [], bonds: [] }];
  let { angle, scale } = mergeParams;
  if (ringTemplateNames.has(tmpl.name)) {
    angle = utils.fracAngle(angle, null);
    scale = 1;
  }

  const frid = struct.getBondFragment(bid);

  const pasteItems: { atoms: number[]; bonds: number[] } = {
    atoms: [],
    bonds: [],
  };

  placeTemplateAtoms(
    restruct,
    tmpl,
    struct,
    tmplBond,
    tmplBegin,
    bond,
    atomsMap,
    frid,
    angle,
    scale,
    action,
    pasteItems,
  );

  // When a template of "Benzene" molecule is attached it
  // uses specific fusing rules when attaching to a bond
  // that is connected exactly to one bond on each side.
  // For more info please refer to: https://github.com/epam/ketcher/issues/1855
  const fusingBondType = getConnectingBond(tmpl, struct, bid, bond);

  placeTemplateBonds(
    restruct,
    tmpl,
    struct,
    tmplBond,
    bond,
    bid,
    atomsMap,
    fusingBondType,
    isPreview,
    action,
    pasteItems,
  );

  applyTemplatePostProcessing(restruct, bond, pasteItems, action);

  action.operations.reverse();

  return [action, pasteItems];
}
