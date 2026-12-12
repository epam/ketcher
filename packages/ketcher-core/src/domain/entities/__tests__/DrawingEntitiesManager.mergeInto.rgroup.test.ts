import { type Mock } from 'vitest';
import { KetSerializer } from 'domain/serializers/ket/ketSerializer';
import { rgroups } from 'domain/serializers/ket/__tests__/fixtures/rgroups';
import { MacromoleculesConverter } from 'application/editor/MacromoleculesConverter';
import { DrawingEntitiesManager } from '../DrawingEntitiesManager';
import { provideEditorInstance } from 'application/editor/editorSingleton';

// mergeInto() reads provideEditorInstance().viewModel only to call
// .initialize() on it once a target-side bond list exists; it needs no live
// canvas (same constraint AtomRenderer.test.ts notes for its own
// provideEditorInstance usage).
vi.mock('application/editor/editorSingleton', () => ({
  provideEditorInstance: vi.fn(),
}));

/**
 * Regression test for a real bug found while verifying this change in the
 * app (task 5.3): pasting - and the "open a file into macro mode" path,
 * which also goes through DrawingEntitiesManager.mergeInto() - silently
 * dropped every R-group definition and attachment point, because
 * mergeInto() iterated every other entity collection (monomers, atoms,
 * bonds, sgroups, stereoFlags, ...) but never `this.rgroups` or
 * `this.rgroupAttachmentPoints`. Converting a struct directly (as
 * MacromoleculesConverter.rgroups.test.ts does) never exercises this second
 * manager-to-manager merge step, so it did not catch the gap.
 */
describe('DrawingEntitiesManager.mergeInto carries over R-groups', () => {
  beforeEach(() => {
    (provideEditorInstance as Mock).mockReturnValue({
      viewModel: { initialize: () => {} },
    });
  });

  it('merges R-group-definition and R-group-attachment-point entities into the target manager, remapped to the target-side atoms', () => {
    const struct = new KetSerializer().deserialize(rgroups);
    const sourceManager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      sourceManager,
    );
    expect(sourceManager.rgroups.size).toBe(3);
    expect(sourceManager.rgroupAttachmentPoints.size).toBe(9);

    const targetManager = new DrawingEntitiesManager();

    const { mergedDrawingEntities } = sourceManager.mergeInto(targetManager);

    expect(targetManager.rgroups.size).toBe(3);
    expect(targetManager.rgroupAttachmentPoints.size).toBe(9);
    expect(mergedDrawingEntities.rgroups.size).toBe(3);
    expect(mergedDrawingEntities.rgroupAttachmentPoints.size).toBe(9);

    // The merged entities' member/attached atoms are target-side atoms, not
    // the source manager's (now-discarded) ones.
    const targetAtoms = new Set(targetManager.atoms.values());
    targetManager.rgroups.forEach((rgroupDrawingEntity) => {
      rgroupDrawingEntity.memberAtoms.forEach((atom) => {
        expect(targetAtoms.has(atom)).toBe(true);
      });
    });
    targetManager.rgroupAttachmentPoints.forEach((entity) => {
      expect(targetAtoms.has(entity.atom)).toBe(true);
    });
  });

  it('merges a pasted R-group definition into an existing same-numbered one on the target, rather than duplicating it', () => {
    const struct = new KetSerializer().deserialize(rgroups);

    const targetManager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      targetManager,
    );
    expect(targetManager.rgroups.size).toBe(3);
    const r1Before = [...targetManager.rgroups.values()].find(
      (entity) => entity.rgroupNumber === 1,
    );
    const r1MemberCountBefore = r1Before?.memberAtoms.length;

    // A second, independent conversion of the same fixture simulates a
    // "paste the same clipboard content again" source manager.
    const pastedManager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      pastedManager,
    );

    pastedManager.mergeInto(targetManager);

    // Still one entity per R-group number on the target.
    expect(targetManager.rgroups.size).toBe(3);

    const r1After = [...targetManager.rgroups.values()].find(
      (entity) => entity.rgroupNumber === 1,
    );
    expect(r1After).toBe(r1Before);
    expect(r1After?.memberAtoms).toHaveLength(r1MemberCountBefore! * 2);
  });
});
