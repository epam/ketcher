import type { Vec2 } from 'domain/entities/vec2';
import type { HalfEdge } from 'application/render/view-model/HalfEdge';
import { BondType } from 'domain/entities/CoreBond';

export type SVGPathAttributes = {
  d: string;
  attrs: Record<string, string | number>;
};

export type BondVectors = {
  startPosition: Vec2;
  endPosition: Vec2;
  firstHalfEdge: HalfEdge;
  secondHalfEdge: HalfEdge;
};

export const BondWidth = 2;
export const StereoBondWidth = 6;
export const BondSpace = 6;
/**
Molecules mode's `hashSpacing` setting is a multiplier of the bond's line
width, not an absolute pixel gap (`rebond.ts`'s `getBondSingleDownPath`
multiplies the settings-derived value by `options.lineWidth`). `SingleDownBondPathRenderer`
and `SingleUpDownBondPathRenderer` apply the same multiplication to
`geometry.hashSpacing`; this constant is only the no-geometry fallback.
*/
export const HashSpacing = 1.2 * BondWidth;

/**
Settings-derived bond geometry, read once per `BondRenderer.show()` call and
threaded into the path-renderer helpers below instead of each one reading
`SettingsService` itself - keeps the live-settings seam confined to the one
D3 renderer, and keeps these helpers testable without an editor singleton.
Any field left `undefined` falls back to this file's constant.
*/
export interface BondGeometry {
  bondWidth?: number;
  stereoBondWidth?: number;
  bondSpace?: number;
  hashSpacing?: number;
}

export const BondDashArrayMap = {
  [BondType.Aromatic]: '6',
  [BondType.SingleDouble]: '6',
  [BondType.SingleAromatic]: '4 4 1 4',
  [BondType.DoubleAromatic]: '4 4 1 4',
  [BondType.Any]: '6',
  [BondType.Hydrogen]: '3',
};
