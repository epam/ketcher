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
  ])('is false for KET to %s', (outputFormat) => {
    expect(
      isMonomerLibraryNeeded({ struct: ket, output_format: outputFormat }),
    ).toBe(false);
  });

  it.each([ChemicalMimeType.KET, ChemicalMimeType.UNKNOWN])(
    'is false for KET with input format %s',
    (inputFormat) => {
      expect(
        isMonomerLibraryNeeded({
          struct: ket,
          input_format: inputFormat,
          output_format: ChemicalMimeType.Mol,
        }),
      ).toBe(false);
    },
  );

  it('is false for KET with leading whitespace', () => {
    expect(
      isMonomerLibraryNeeded({
        struct: `  \n${ket}`,
        output_format: ChemicalMimeType.Mol,
      }),
    ).toBe(false);
  });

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
  ])('is true for KET to %s', (outputFormat) => {
    expect(
      isMonomerLibraryNeeded({ struct: ket, output_format: outputFormat }),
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
