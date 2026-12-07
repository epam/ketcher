import {
  ChemicalMimeType,
  isMonomerLibraryNeeded,
} from 'domain/services/struct';

const ket = '{"root":{"nodes":[]}}';
const molfile =
  '\n  Ketcher\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END\n';

describe('isMonomerLibraryNeeded', () => {
  it.each([
    ChemicalMimeType.Mol,
    ChemicalMimeType.Rxn,
    ChemicalMimeType.DaylightSmiles,
    ChemicalMimeType.CDXML,
    ChemicalMimeType.SDF,
    ChemicalMimeType.KET,
  ])('is false for declared KET to %s', (outputFormat) => {
    expect(
      isMonomerLibraryNeeded({
        struct: ket,
        input_format: ChemicalMimeType.KET,
        output_format: outputFormat,
      }),
    ).toBe(false);
  });

  // The content is not inspected: only a declared KET input skips the library
  it.each([undefined, ChemicalMimeType.UNKNOWN])(
    'is true for KET content with input format %s',
    (inputFormat) => {
      expect(
        isMonomerLibraryNeeded({
          struct: ket,
          input_format: inputFormat,
          output_format: ChemicalMimeType.Mol,
        }),
      ).toBe(true);
    },
  );

  it.each([
    ChemicalMimeType.FASTA,
    ChemicalMimeType.SEQUENCE,
    ChemicalMimeType.PeptideSequenceThreeLetter,
    ChemicalMimeType.RNA,
    ChemicalMimeType.DNA,
    ChemicalMimeType.PEPTIDE,
    ChemicalMimeType.IDT,
    ChemicalMimeType.AXOLABS,
    ChemicalMimeType.HELM,
    ChemicalMimeType.BILN,
    ChemicalMimeType.MonomerLibrary,
  ])('is true for declared KET to %s', (outputFormat) => {
    expect(
      isMonomerLibraryNeeded({
        struct: ket,
        input_format: ChemicalMimeType.KET,
        output_format: outputFormat,
      }),
    ).toBe(true);
  });

  // A molfile with monomers is matched against the library
  it.each([undefined, ChemicalMimeType.UNKNOWN, ChemicalMimeType.Mol])(
    'is true when a molfile is read with input format %s',
    (inputFormat) => {
      expect(
        isMonomerLibraryNeeded({
          struct: molfile,
          input_format: inputFormat,
          output_format: ChemicalMimeType.KET,
        }),
      ).toBe(true);
    },
  );

  it.each([ChemicalMimeType.RNA, ChemicalMimeType.HELM])(
    'is true when reading %s',
    (inputFormat) => {
      expect(
        isMonomerLibraryNeeded({
          struct: 'ACGU',
          input_format: inputFormat,
          output_format: ChemicalMimeType.KET,
        }),
      ).toBe(true);
    },
  );
});
