import { SGroup } from './sgroup';

// The names are those of the KET format, as Indigo reads and writes them.
export const BRACKET_SHAPES = ['square', 'parenthetic', 'curly'] as const;

export type BracketShape = (typeof BRACKET_SHAPES)[number];

export function isBracketShape(value: unknown): value is BracketShape {
  return BRACKET_SHAPES.some((shape) => shape === value);
}

/** The shape a group is drawn with; data S-groups have no brackets. */
export function getBracketShape(sgroup: SGroup): BracketShape {
  const { brackets } = sgroup.data;
  return sgroup.type !== SGroup.TYPES.DAT && isBracketShape(brackets)
    ? brackets
    : 'square';
}
