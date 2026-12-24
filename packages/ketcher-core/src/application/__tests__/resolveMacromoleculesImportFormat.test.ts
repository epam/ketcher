import { SequenceType } from 'domain/entities/monomer-chains/types';
import { resolveMacromoleculesImportFormat } from '../utils';

describe('resolveMacromoleculesImportFormat', () => {
  it('returns undefined when no hint is given', () => {
    expect(resolveMacromoleculesImportFormat()).toBeUndefined();
    expect(resolveMacromoleculesImportFormat({})).toBeUndefined();
  });

  it.each([
    ['Sequence', 'RNA', undefined, SequenceType.RNA],
    ['Sequence', 'DNA', undefined, SequenceType.DNA],
    ['Sequence', 'Peptide', '1-letter', SequenceType.PEPTIDE],
    ['Sequence', 'Peptide', undefined, SequenceType.PEPTIDE],
    ['Sequence', 'Peptide', '3-letter', SequenceType.PEPTIDE],
    ['FASTA', 'RNA', undefined, SequenceType.RNA],
    ['FASTA', 'DNA', undefined, SequenceType.DNA],
    ['FASTA', 'Peptide', undefined, SequenceType.PEPTIDE],
  ] as const)(
    'resolves %s + %s + %s to %s',
    (format, polymerType, letterCode, sequenceType) => {
      expect(
        resolveMacromoleculesImportFormat({ format, polymerType, letterCode }),
      ).toEqual({ sequenceType });
    },
  );

  it.each(['HELM', 'KET', 'MOLV3000'] as const)(
    'resolves %s on its own, with no sequenceType',
    (format) => {
      expect(resolveMacromoleculesImportFormat({ format })).toEqual({});
    },
  );

  it.each(['HELM', 'KET', 'MOLV3000'] as const)(
    'rejects %s combined with a polymerType',
    (format) => {
      expect(() =>
        resolveMacromoleculesImportFormat({ format, polymerType: 'RNA' }),
      ).toThrow();
    },
  );

  it.each(['HELM', 'KET', 'MOLV3000'] as const)(
    'rejects %s combined with a letterCode',
    (format) => {
      expect(() =>
        resolveMacromoleculesImportFormat({ format, letterCode: '1-letter' }),
      ).toThrow();
    },
  );

  it('rejects a 3-letter code combined with a non-Peptide polymer type', () => {
    expect(() =>
      resolveMacromoleculesImportFormat({
        format: 'Sequence',
        polymerType: 'RNA',
        letterCode: '3-letter',
      }),
    ).toThrow();
  });

  it('rejects a letter code combined with FASTA', () => {
    expect(() =>
      resolveMacromoleculesImportFormat({
        format: 'FASTA',
        polymerType: 'Peptide',
        letterCode: '3-letter',
      }),
    ).toThrow();
  });

  it('rejects format without polymerType', () => {
    expect(() =>
      resolveMacromoleculesImportFormat({ format: 'Sequence' }),
    ).toThrow();
  });

  it('rejects polymerType without format', () => {
    expect(() =>
      resolveMacromoleculesImportFormat({ polymerType: 'RNA' }),
    ).toThrow();
  });

  it('rejects letterCode given alone', () => {
    expect(() =>
      resolveMacromoleculesImportFormat({ letterCode: '3-letter' }),
    ).toThrow();
  });
});
