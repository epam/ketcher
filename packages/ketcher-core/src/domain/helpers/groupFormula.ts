import { Elements } from 'domain/constants';
import type { SGroup } from 'domain/entities/sgroup';
import type { Struct } from 'domain/entities/struct';
import { Vec2 } from 'domain/entities/vec2';

export interface GroupLabelPart {
  text: string;
  isSubscript: boolean;
}

export interface GroupLabel {
  parts: GroupLabelPart[];
  /** The part that the bond ends at. Without it the label is centered. */
  anchorIndex?: number;
}

/** An element, abbreviation or pair of parentheses with its count. */
interface FormulaUnit {
  parts: GroupLabelPart[];
  element?: string;
}

/** Bonds steeper than this keep the label in its usual order. */
const MIN_HORIZONTAL_DIRECTION = 0.1;

/**
 * Abbreviations inside longer names. They are tried before elements, since
 * Ac is acetyl here and Pr is propyl. Longer ones go first.
 */
const ABBREVIATIONS = [
  'TBDMS',
  'TBDPS',
  'Fmoc',
  'Boc',
  'Cbz',
  'Mes',
  'Piv',
  'TMS',
  'Tos',
  'iBu',
  'iPr',
  'nBu',
  'nPr',
  'sBu',
  'tBu',
  'Ac',
  'Bn',
  'Bu',
  'Bz',
  'Cy',
  'Et',
  'Me',
  'Ms',
  'Ph',
  'Pr',
  'Ts',
];
/** How far subscripts are lowered, as a part of the label's height. */
export const SUBSCRIPT_SHIFT_FACTOR = 0.2;
const IMPLICIT_ELEMENTS = ['H', 'D'];

const toPart = (text: string, isSubscript = false): GroupLabelPart => ({
  text,
  isSubscript,
});

function readElement(text: string): string | undefined {
  const [twoLetters] = /^[A-Z][a-z]/.exec(text) ?? [];
  const [oneLetter] = /^[A-Z]/.exec(text) ?? [];

  return [twoLetters, oneLetter].find(
    (label) => label && (label === 'D' || Elements.get(label)),
  );
}

/**
 * Splits a name such as CO2Et into its units. Returns null for a name that is
 * not a formula of the group: BOC has no boron in it.
 */
function readFormula(
  name: string,
  groupElements: Set<string>,
): FormulaUnit[] | null {
  const units: FormulaUnit[] = [];
  let rest = name;

  while (rest) {
    let unit: FormulaUnit;
    let length: number;

    if (rest.startsWith('(')) {
      const end = rest.indexOf(')');
      const inner =
        end > 0 ? readFormula(rest.slice(1, end), groupElements) : null;

      if (!inner) return null;

      unit = {
        parts: [
          toPart('('),
          ...inner.flatMap(({ parts }) => parts),
          toPart(')'),
        ],
      };
      length = end + 1;
    } else {
      const abbreviation = ABBREVIATIONS.find((item) => rest.startsWith(item));
      const element = abbreviation ? undefined : readElement(rest);
      const text = abbreviation ?? element;

      if (!text) return null;
      if (
        element &&
        !IMPLICIT_ELEMENTS.includes(element) &&
        !groupElements.has(element)
      ) {
        return null;
      }

      unit = { parts: [toPart(text)], element };
      length = text.length;
    }

    rest = rest.slice(length);

    const [count] = /^\d+/.exec(rest) ?? [];

    if (count) {
      unit.parts.push(toPart(count, true));
      rest = rest.slice(count.length);
    }

    units.push(unit);
  }

  return units.length > 0 ? units : null;
}

/** The only bond that leaves the group, seen from the group. */
function getOnlyOuterBond(struct: Struct, sgroup: SGroup) {
  const outerBonds = sgroup.atoms.flatMap((atomId) =>
    (struct.atoms.get(atomId)?.neighbors ?? []).flatMap((halfBondId) => {
      const halfBond = struct.halfBonds.get(halfBondId);

      return halfBond && !sgroup.atoms.includes(halfBond.end) ? [halfBond] : [];
    }),
  );

  return outerBonds.length === 1 ? outerBonds[0] : undefined;
}

/** Where an atom is drawn: a contracted group has one place for all of its atoms. */
function getDrawnPosition(struct: Struct, atomId: number): Vec2 | undefined {
  const sgroup = struct.getGroupFromAtomId(atomId);

  return sgroup?.isContracted()
    ? sgroup.getContractedPosition(struct).position
    : struct.atoms.get(atomId)?.pp;
}

function isBondFromRight(struct: Struct, sgroup: SGroup, outerAtomId: number) {
  const outerPosition = getDrawnPosition(struct, outerAtomId);

  if (!outerPosition) return false;

  const { position } = sgroup.getContractedPosition(struct);
  const direction = Vec2.diff(outerPosition, position).normalized();

  return direction.x > MIN_HORIZONTAL_DIRECTION;
}

/**
 * How to draw the name of a contracted group. Counts in a formula are
 * subscripts. With a single bond, the first unit is at the end of that bond, and
 * the formula is turned around when the bond comes from the right: O2N.
 */
export function getContractedGroupLabel(
  struct: Struct,
  sgroup: SGroup,
): GroupLabel {
  const name = sgroup.superatomLabel;
  const groupElements = new Set(
    sgroup.atoms.flatMap((atomId) => struct.atoms.get(atomId)?.label ?? []),
  );
  const units = sgroup.isMonomer ? null : readFormula(name, groupElements);

  if (!units) {
    return { parts: [toPart(name)] };
  }

  const bond = getOnlyOuterBond(struct, sgroup);
  const bondedElement = bond && struct.atoms.get(bond.begin)?.label;
  const [firstUnit, ...otherUnits] = units;
  const startsAtBond =
    bond && (!firstUnit.element || firstUnit.element === bondedElement);

  if (!startsAtBond) {
    return { parts: units.flatMap(({ parts }) => parts) };
  }

  const isTurned = isBondFromRight(struct, sgroup, bond.end);

  return {
    parts: (isTurned ? [...units].reverse() : units).flatMap(
      ({ parts }) => parts,
    ),
    anchorIndex: isTurned
      ? otherUnits.reduce((count, { parts }) => count + parts.length, 0)
      : 0,
  };
}

/** Horizontal shift of each part's center from the position of the group. */
export function getGroupLabelShifts(
  widths: number[],
  anchorIndex?: number,
): number[] {
  const sum = (values: number[]) =>
    values.reduce((total, value) => total + value, 0);
  const origin =
    anchorIndex === undefined
      ? sum(widths) / 2
      : sum(widths.slice(0, anchorIndex)) + widths[anchorIndex] / 2;

  return widths.map(
    (width, index) => sum(widths.slice(0, index)) + width / 2 - origin,
  );
}
