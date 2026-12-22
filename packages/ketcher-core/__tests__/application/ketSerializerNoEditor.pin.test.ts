import { vi } from 'vitest';
import type { StructService } from 'domain/services';
import {
  SPACER_TEMPLATE_ID,
  createMacromoleculesKet,
} from '../domain/serializers/ket/fixtures/macromolecules';

// Pins KET reads in a page that never created a CoreEditor. Each test gets a
// fresh module graph, so no editor from another test can leak in.
describe('KET formatter when no editor was ever created', () => {
  const freshKetFormatter = async () => {
    vi.resetModules();
    const [{ KetSerializer }, { monomerFactory }, formatters, entities] =
      await Promise.all([
        import('domain/serializers'),
        import('application/render/renderers/monomerFactory'),
        import('application/formatters'),
        import('domain/entities'),
      ]);

    KetSerializer.setMonomerFactory(monomerFactory);

    return {
      formatter: new formatters.FormatterFactory({} as StructService).create(
        formatters.SupportedFormat.ket,
      ),
      MonomerMicromolecule: entities.MonomerMicromolecule,
    };
  };

  it('reads a valid macromolecules KET with the templates as the KET gives them', async () => {
    const { formatter, MonomerMicromolecule } = await freshKetFormatter();
    const ket = createMacromoleculesKet();

    ket[`monomerTemplate-${SPACER_TEMPLATE_ID}`].aliasBILN = 'fromKet';

    const struct = await formatter.getStructureFromStringAsync(
      JSON.stringify(ket),
    );
    const monomers = [...struct.sgroups.values()]
      .filter((sgroup) => sgroup instanceof MonomerMicromolecule)
      .map((sgroup) => sgroup.monomer);
    const spacer = monomers.find(
      (monomer) => monomer.monomerItem.label === 'Sp',
    );

    expect(monomers).toHaveLength(4);
    expect(spacer?.monomerItem.props.aliasBILN).toBe('fromKet');
    expect(spacer?.monomerItem.props.idtAliases).toBeUndefined();
    expect(spacer?.monomerItem.props.modificationTypes).toBeUndefined();
  });
});
