import { identifyStructFormat } from 'application/formatters/identifyStructFormat';
import { SupportedFormat } from 'application/formatters/structFormatter.types';

describe('identifyStructFormat', () => {
  describe('CDX format detection', () => {
    it('recognizes base64 with literal escaped and actual line endings', () => {
      const base64 = btoa('VjCD0100payload');

      expect(
        identifyStructFormat(
          `${base64.slice(0, 4)}${String.raw`\r\n`}${base64.slice(4)}`,
        ),
      ).toBe(SupportedFormat.cdx);
      expect(
        identifyStructFormat(`${base64.slice(0, 4)}\r\n${base64.slice(4)}`),
      ).toBe(SupportedFormat.cdx);
    });

    it('does not remove other literal escape sequences', () => {
      const base64 = btoa('VjCD0100payload');

      expect(
        identifyStructFormat(
          `${base64.slice(0, 4)}${String.raw`\t`}${base64.slice(4)}`,
        ),
      ).not.toBe(SupportedFormat.cdx);
    });
  });

  describe('IDT format detection', () => {
    it('recognizes phosphorothioate base sequence', () => {
      expect(
        identifyStructFormat('A*C*G*C*G*C*G*A*C*T*A*T*A*C*G*C*G*C*C*T'),
      ).toBe(SupportedFormat.idt);
    });

    it('recognizes IDT modification token', () => {
      expect(identifyStructFormat('/5FITC/AC')).toBe(SupportedFormat.idt);
      expect(identifyStructFormat('AC/3FAM/')).toBe(SupportedFormat.idt);
      expect(identifyStructFormat('A/iSp3/C')).toBe(SupportedFormat.idt);
    });

    it('does not misidentify plain SMILES as IDT', () => {
      expect(identifyStructFormat('CCO')).toBe(SupportedFormat.smiles);
      expect(identifyStructFormat('C1CCCCC1')).toBe(SupportedFormat.smiles);
    });

    it('does not misidentify single nucleotide as IDT (ambiguous)', () => {
      // Single letter — IDT base sequence requires at least two nucleotides with *
      expect(identifyStructFormat('A')).not.toBe(SupportedFormat.idt);
    });
  });
});
