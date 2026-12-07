import { KetMonomerClass } from 'application/formatters/types/ket';

export const UNRESOLVED_MONOMER_COLOR = '#585858';

export const BAD_VALENCE_WARNING_COLOR = '#F00';
export const BAD_VALENCE_LINE_OFFSET = 2;

export const CANVAS_BACKGROUND_COLOR = '#FCFCFC';

export const SELECTION_COLOR = '#57FF8F';
export const SELECTION_HOVERED_COLOR = '#CCFFDD';
// Outline of the selected atom and bond plates (not shared by other selectable
// objects, which keep the flat selection style). It is drawn as a wider shape
// under all the fills, so only the outer half of the stroke (1 px) shows and
// no line crosses the joined highlight.
export const ATOM_BOND_SELECTION_OUTLINE_STYLE = {
  fill: '#2FD06A',
  stroke: '#2FD06A',
  'stroke-width': 2,
};
// Outline of the rectangle/lasso area while a selection is being dragged,
// shared by both modes so the tools look the same everywhere.
export const SELECTION_OUTLINE_COLOR = 'gray';

// Hover outline for the macro-overlay renderers (SGroupRenderer,
// RGroupRenderer, RGroupAttachmentPointRenderer) - shared so restyling the
// hover highlight only needs one edit.
export const HOVER_STROKE = '#0097A8';
export const HOVER_STROKE_WIDTH = 1.2;

export const MONOMER_SYMBOLS_IDS = {
  [KetMonomerClass.AminoAcid]: {
    hover: '#peptide-hover',
    body: '#peptide',
    autochainPreview: '#peptide-autochain-preview',
  },
  [KetMonomerClass.CHEM]: {
    hover: '#chem-selection',
    body: '#chem',
    autochainPreview: '#chem-autochain-preview',
  },
  [KetMonomerClass.Sugar]: {
    hover: '#sugar-selection',
    body: '#sugar',
    variant: '#sugar-variant',
    autochainPreview: '#sugar-autochain-preview',
  },
  [KetMonomerClass.Base]: {
    hover: '#rna-base-selection',
    body: '#rna-base',
    variant: '#rna-base-variant',
    autochainPreview: '#rna-base-autochain-preview',
  },
  [KetMonomerClass.Phosphate]: {
    hover: '#phosphate-selection',
    body: '#phosphate',
    variant: '#phosphate-variant',
    autochainPreview: '#phosphate-autochain-preview',
  },
  [KetMonomerClass.RNA]: {
    hover: '#nucleotide-hover',
    body: '#nucleotide',
    autochainPreview: '#nucleotide-autochain-preview',
  },
};
