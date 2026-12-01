import { vi } from 'vitest';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';

const dispatchError = vi.fn();

vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: () => ({
    events: { error: { dispatch: dispatchError } },
  }),
}));

// A CHEM monomer whose single carbon carries one hydrogen leaving group per
// attachment point
const monomerTemplate = (id: string, attachmentPointsCount: number) => ({
  type: 'monomerTemplate',
  id,
  class: 'CHEM',
  classHELM: 'CHEM',
  alias: id,
  fullName: id,
  atoms: [
    { label: 'C', location: [0, 0, 0] },
    ...Array.from({ length: attachmentPointsCount }, (_, index) => ({
      label: 'H',
      location: [Math.cos(index), Math.sin(index), 0],
    })),
  ],
  bonds: Array.from({ length: attachmentPointsCount }, (_, index) => ({
    type: 1,
    atoms: [0, index + 1],
  })),
  attachmentPoints: Array.from(
    { length: attachmentPointsCount },
    (_, index) => ({
      attachmentAtom: 0,
      leavingGroup: { atoms: [index + 1] },
      label: `R${index + 1}`,
    }),
  ),
});

const ketWithMonomers = (...templates: ReturnType<typeof monomerTemplate>[]) =>
  JSON.stringify({
    root: {
      nodes: templates.map((_, index) => ({ $ref: `monomer${index}` })),
      connections: [],
      templates: templates.map(({ id }) => ({
        $ref: `monomerTemplate-${id}`,
      })),
    },
    ...Object.fromEntries(
      templates.flatMap((template, index) => [
        [
          `monomer${index}`,
          {
            type: 'monomer',
            id: String(index),
            position: { x: index * 2, y: 0 },
            alias: template.id,
            templateId: template.id,
          },
        ],
        [`monomerTemplate-${template.id}`, template],
      ]),
    ),
  });

describe('KetSerializer.parseAndValidateMacromolecules: attachment points limit (#3741)', () => {
  beforeEach(() => {
    dispatchError.mockClear();
  });

  it('rejects a monomer with more than 8 attachment points', () => {
    const result = new KetSerializer().parseAndValidateMacromolecules(
      ketWithMonomers(monomerTemplate('NineAP', 9)),
    );

    expect(result.error).toBe(true);
    expect(dispatchError).toHaveBeenCalledWith(
      'Monomers with more than 8 attachment points are not supported.',
    );
  });

  it('accepts a monomer with 8 attachment points', () => {
    const result = new KetSerializer().parseAndValidateMacromolecules(
      ketWithMonomers(monomerTemplate('EightAP', 8)),
    );

    expect(result.error).toBe(false);
    expect(dispatchError).not.toHaveBeenCalled();
  });

  it('rejects the file even when a valid monomer follows the invalid one', () => {
    const result = new KetSerializer().parseAndValidateMacromolecules(
      ketWithMonomers(
        monomerTemplate('NineAP', 9),
        monomerTemplate('OneAP', 1),
      ),
    );

    expect(result.error).toBe(true);
    expect(dispatchError).toHaveBeenCalledTimes(1);
  });
});
