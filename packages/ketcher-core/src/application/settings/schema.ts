/**
Settings schema with defaults, validation schema, and presets
Migrated from ketcher-react options-schema.ts
*/

import type { Settings } from './types';

/**
Complete default settings in flat format
*/
export const DEFAULT_SETTINGS: Settings = {
  // Editor settings
  resetToSelect: 'paste', // true, 'paste', or false
  rotationStep: 15, // degrees

  // General render settings
  showValenceWarnings: true,
  atomColoring: true,
  font: '30px Arial',
  fontsz: 13,
  fontszUnit: 'px',
  fontszsub: 13,
  fontszsubUnit: 'px',

  // Stereochemistry
  showStereoFlags: true,
  stereoLabelStyle: 'IUPAC', // 'IUPAC', 'classic', 'On-Atoms'
  colorOfAbsoluteCenters: '#ff0000',
  colorOfAndCenters: '#0000cd',
  colorOfOrCenters: '#228b22',
  colorStereogenicCenters: 'LabelsOnly', // 'LabelsOnly', 'BondsOnly', 'LabelsAndBonds', 'Off'
  autoFadeOfStereoLabels: true,
  absFlagLabel: 'ABS',
  andFlagLabel: 'AND Enantiomer',
  orFlagLabel: 'OR Enantiomer',
  mixedFlagLabel: 'Mixed',
  ignoreChiralFlag: false,

  // Atoms
  carbonExplicitly: false,
  showCharge: true,
  showValence: true,
  showHydrogenLabels: 'Terminal and Hetero', // 'off', 'Hetero', 'Terminal', 'Terminal and Hetero', 'On'

  // Bonds
  aromaticCircle: true,
  bondSpacing: 15,
  bondLength: 40,
  bondLengthUnit: 'px',
  bondThickness: 2,
  bondThicknessUnit: 'px',
  stereoBondWidth: 6,
  stereoBondWidthUnit: 'px',
  hashSpacing: 1.2,
  hashSpacingUnit: 'px',

  // Image resolution
  imageResolution: 72, // 72 or 600

  // Reaction
  reactionComponentMarginSize: 20,
  reactionComponentMarginSizeUnit: 'px',

  // Server settings
  'smart-layout': true,
  'ignore-stereochemistry-errors': true,
  'mass-skip-error-on-pseudoatoms': false,
  'gross-formula-add-rsites': true,
  'aromatize-skip-superatoms': true,
  'dearomatize-on-load': false,
  'gross-formula-add-isotopes': true,
  'valence-mode': 'default',

  // Debug settings
  showAtomIds: false,
  showBondIds: false,
  showHalfBondIds: false,
  showLoopIds: false,

  // Miew 3D viewer settings
  miewMode: 'LN', // 'LN', 'BS', 'LC'
  miewTheme: 'light', // 'light', 'dark'
  miewAtomLabel: 'bright', // 'no', 'bright', 'blackAndWhite', 'black'

  // Macromolecules editor settings
  selectionTool: 'lasso',
  editorLineLength: {
    'sequence-layout-mode': 30,
    'snake-layout-mode': 0,
  },
  disableCustomQuery: false,
  monomerLibraryUpdates: [],

  // Color picker
  colorPickerCustomColors: [],
};

/**
Get default settings
*/
export function getDefaultSettings(): Settings {
  return { ...DEFAULT_SETTINGS };
}

interface JournalMeasures {
  labelSize: number;
  marginWidth: number;
  bondLength: number;
  // Percentage of the bond length
  bondSpacing: number;
  lineWidth: number;
  boldWidth: number;
  hashSpacing: number;
}

// Lengths are in points
const createJournalPreset = (measures: JournalMeasures): Partial<Settings> => ({
  atomColoring: false,
  font: '30px Arial',
  fontsz: measures.labelSize,
  fontszUnit: 'pt',
  fontszsub: measures.labelSize,
  fontszsubUnit: 'pt',
  bondLength: measures.bondLength,
  bondLengthUnit: 'pt',
  bondSpacing: measures.bondSpacing,
  bondThickness: measures.lineWidth,
  bondThicknessUnit: 'pt',
  stereoBondWidth: measures.boldWidth,
  stereoBondWidthUnit: 'pt',
  hashSpacing: measures.hashSpacing,
  hashSpacingUnit: 'pt',
  reactionComponentMarginSize: measures.marginWidth,
  reactionComponentMarginSizeUnit: 'pt',
  imageResolution: 600,
});

/**
Settings presets: the drawing styles of journals.
RSC, Wiley and Thieme follow the document settings listed in the ChemDraw 17.1
user guide. The RSC label size is that of the RSC author guidelines.
*/
export const PRESETS = {
  /**
  American Chemical Society (ACS) style preset
  Based on ACS guidelines for chemical structure drawings
  */
  acs: createJournalPreset({
    labelSize: 10,
    marginWidth: 1.6,
    bondLength: 14.4,
    bondSpacing: 18,
    lineWidth: 0.6,
    boldWidth: 2,
    hashSpacing: 2.5,
  }),
  rsc: createJournalPreset({
    labelSize: 7,
    marginWidth: 1.25,
    bondLength: 12.2,
    bondSpacing: 20,
    lineWidth: 0.5,
    boldWidth: 1.6,
    hashSpacing: 1.76,
  }),
  wiley: createJournalPreset({
    labelSize: 12,
    marginWidth: 2,
    bondLength: 17,
    bondSpacing: 18,
    lineWidth: 0.75,
    boldWidth: 2.6,
    hashSpacing: 2.6,
  }),
  thieme: createJournalPreset({
    labelSize: 10,
    marginWidth: 1.3,
    bondLength: 17,
    bondSpacing: 18,
    lineWidth: 0.8,
    boldWidth: 2,
    hashSpacing: 2.5,
  }),
} satisfies Record<string, Partial<Settings>>;

export type PresetName = keyof typeof PRESETS;

export const isPresetName = (name: string): name is PresetName =>
  Object.hasOwn(PRESETS, name);

/**
JSON Schema for settings validation
This is used by SchemaValidator
*/
export const SCHEMA = {
  title: 'Settings',
  type: 'object',
  properties: {
    // Editor settings
    resetToSelect: {
      enum: [true, 'paste', false],
    },
    rotationStep: {
      type: 'integer',
      minimum: 1,
      maximum: 90,
    },

    // Render settings
    showValenceWarnings: { type: 'boolean' },
    atomColoring: { type: 'boolean' },
    font: { type: 'string' },
    fontsz: { type: 'number', minimum: 0.1, maximum: 96 },
    fontszUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    fontszsub: { type: 'number', minimum: 0.1, maximum: 96 },
    fontszsubUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    showStereoFlags: { type: 'boolean' },
    stereoLabelStyle: { enum: ['IUPAC', 'classic', 'On-Atoms', 'off'] },
    colorOfAbsoluteCenters: { type: 'string' },
    colorOfAndCenters: { type: 'string' },
    colorOfOrCenters: { type: 'string' },
    colorStereogenicCenters: {
      enum: ['LabelsOnly', 'BondsOnly', 'LabelsAndBonds', 'Off'],
    },
    autoFadeOfStereoLabels: { type: 'boolean' },
    absFlagLabel: { type: 'string' },
    andFlagLabel: { type: 'string' },
    orFlagLabel: { type: 'string' },
    mixedFlagLabel: { type: 'string' },
    ignoreChiralFlag: { type: 'boolean' },
    carbonExplicitly: { type: 'boolean' },
    showCharge: { type: 'boolean' },
    showValence: { type: 'boolean' },
    showHydrogenLabels: {
      enum: ['off', 'Hetero', 'Terminal', 'Terminal and Hetero', 'On'],
    },
    aromaticCircle: { type: 'boolean' },
    bondSpacing: { type: 'integer', minimum: 1, maximum: 100 },
    bondLength: { type: 'number', minimum: 0.1, maximum: 1000 },
    bondLengthUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    bondThickness: { type: 'number', minimum: 0.1, maximum: 96 },
    bondThicknessUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    stereoBondWidth: { type: 'number', minimum: 0.1, maximum: 96 },
    stereoBondWidthUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    hashSpacing: { type: 'number', minimum: 0.1, maximum: 1000 },
    hashSpacingUnit: { enum: ['px', 'pt', 'cm', 'inch'] },
    imageResolution: { type: 'number' },
    reactionComponentMarginSize: {
      type: 'number',
      minimum: 0.1,
      maximum: 1000,
    },
    reactionComponentMarginSizeUnit: { enum: ['px', 'pt', 'cm', 'inch'] },

    // Server settings
    'smart-layout': { type: 'boolean' },
    'ignore-stereochemistry-errors': { type: 'boolean' },
    'mass-skip-error-on-pseudoatoms': { type: 'boolean' },
    'gross-formula-add-rsites': { type: 'boolean' },
    'aromatize-skip-superatoms': { type: 'boolean' },
    'dearomatize-on-load': { type: 'boolean' },
    'gross-formula-add-isotopes': { type: 'boolean' },
    'valence-mode': { enum: ['biovia-2009', 'biovia-2017', 'default'] },

    // Debug settings
    showAtomIds: { type: 'boolean' },
    showBondIds: { type: 'boolean' },
    showHalfBondIds: { type: 'boolean' },
    showLoopIds: { type: 'boolean' },

    // Miew settings
    miewMode: { enum: ['LN', 'BS', 'LC'] },
    miewTheme: { enum: ['light', 'dark'] },
    miewAtomLabel: { enum: ['no', 'bright', 'blackAndWhite', 'black'] },

    // Macromolecules settings
    selectionTool: { type: 'string' },
    editorLineLength: { type: 'object' },
    disableCustomQuery: { type: 'boolean' },
    monomerLibraryUpdates: { type: 'array', items: { type: 'string' } },

    // Color picker
    colorPickerCustomColors: { type: 'array', items: { type: 'string' } },
  },
};
