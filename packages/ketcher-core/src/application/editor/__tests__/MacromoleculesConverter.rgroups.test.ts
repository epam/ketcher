import { MolSerializer } from 'domain/serializers/mol/molSerializer';
import { rgroups } from 'domain/serializers/mol/__tests__/fixtures';
import { MacromoleculesConverter } from '../MacromoleculesConverter';
import { DrawingEntitiesManager } from 'domain/entities/DrawingEntitiesManager';
import { Struct } from 'domain/entities/struct';

/**
 * These tests exercise MacromoleculesConverter.convertStructToDrawingEntities
 * end to end via a real parsed Struct (an extended-RG molfile fixture already
 * used by the mol serializer tests), rather than hand-building a Struct -
 * fragment/atom/rgroup wiring has enough internal invariants that a
 * hand-built fixture risks testing a struct shape that cannot occur in
 * practice.
 */
describe('MacromoleculesConverter R-group atom conversion', () => {
  it('propagates rglabel onto the converted macro atoms', () => {
    const struct = new MolSerializer().deserialize(rgroups);
    const drawingEntitiesManager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      drawingEntitiesManager,
    );

    const rGroupAtoms = [...drawingEntitiesManager.atoms.values()].filter(
      (atom) => (atom.label as string) === 'R#',
    );

    // The fixture's main CTAB has 4 R# atoms (atoms 1, 8, 11, 14 in the
    // M RGP line), none of which belong to a superatom-without-label, so all
    // 4 are expected to survive conversion as plain, individually-added atoms.
    expect(rGroupAtoms).toHaveLength(4);
    rGroupAtoms.forEach((atom) => {
      expect(atom.properties.rglabel).not.toBeNull();
      expect(atom.properties.rglabel).not.toBe(0);
    });
  });

  it('creates one R-group-definition entity per R-group number, with its member atoms and attributes', () => {
    const struct = new MolSerializer().deserialize(rgroups);
    const drawingEntitiesManager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      drawingEntitiesManager,
    );

    // One macro entity per R-group number (1, 2, 3), matching
    // struct.rgroups - not one per spatially-distinct fragment.
    expect(drawingEntitiesManager.rgroups.size).toBe(3);

    const byNumber = new Map(
      [...drawingEntitiesManager.rgroups.values()].map((entity) => [
        entity.rgroupNumber,
        entity,
      ]),
    );

    // R1: M LOG line sets range="1", resth=false, ifthen=0; its definition
    // fragments ($RGP 1: a 3-atom + a 6-atom structure) total 9 atoms. The
    // R1 placeholder atoms in the main scaffold (atoms 8 and 14) are not
    // counted - the bracket surrounds the *definition* fragments, matching
    // micro mode's ReRGroup, not the placeholder atom's own fragment.
    const r1 = byNumber.get(1);
    expect(r1?.rgroup.range).toBe('1');
    expect(r1?.rgroup.resth).toBe(false);
    expect(r1?.rgroup.ifthen).toBe(0);
    expect(r1?.memberAtoms).toHaveLength(9);

    // R2: range=">0", ifthen=3 (an "IF...THEN R3" logic condition); its
    // definition fragments ($RGP 2: a 4-atom + a 1-atom structure) total 5
    // atoms.
    const r2 = byNumber.get(2);
    expect(r2?.rgroup.range).toBe('>0');
    expect(r2?.rgroup.ifthen).toBe(3);
    expect(r2?.memberAtoms).toHaveLength(5);

    // R3: resth=true; its definition fragments ($RGP 3: a 6-atom + a 5-atom
    // + a 3-atom structure) total 14 atoms.
    const r3 = byNumber.get(3);
    expect(r3?.rgroup.resth).toBe(true);
    expect(r3?.memberAtoms).toHaveLength(14);
  });

  it('merges a pasted R-group definition into the existing same-numbered one instead of duplicating it', () => {
    // Converting the same struct twice into the same DrawingEntitiesManager
    // is the conversion-path equivalent of pasting the fixture's content a
    // second time: each call produces brand-new macro atoms/fragments, so
    // it exercises the same "does a definition for this number already
    // exist on the canvas" merge decision a real cross-mode paste makes
    // (per design.md Decision 5), without needing a separate clipboard
    // fixture.
    const struct = new MolSerializer().deserialize(rgroups);
    const drawingEntitiesManager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      drawingEntitiesManager,
    );
    const r1Before = [...drawingEntitiesManager.rgroups.values()].find(
      (entity) => entity.rgroupNumber === 1,
    );
    const r1MemberCountBefore = r1Before?.memberAtoms.length;

    // Simulate pasting a definition for R1 with different occurrence/RestH
    // values than the one already on the canvas.
    const r1Rgroup = struct.rgroups.get(1);
    expect(r1Rgroup).toBeDefined();
    r1Rgroup!.range = '1,2';
    r1Rgroup!.resth = true;

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      drawingEntitiesManager,
    );

    // Still one entity per R-group number - the second conversion merged
    // into the existing definitions rather than creating duplicates.
    expect(drawingEntitiesManager.rgroups.size).toBe(3);

    const r1After = [...drawingEntitiesManager.rgroups.values()].find(
      (entity) => entity.rgroupNumber === 1,
    );
    expect(r1After).toBe(r1Before);
    expect(r1After?.memberAtoms).toHaveLength(r1MemberCountBefore! * 2);
    // The pasted definition's attributes overwrote the existing ones.
    expect(r1After?.rgroup.range).toBe('1,2');
    expect(r1After?.rgroup.resth).toBe(true);
  });

  it('creates one R-group-attachment-point entity per micro RGroupAttachmentPoint, with primary and secondary types preserved', () => {
    const struct = new MolSerializer().deserialize(rgroups);
    const drawingEntitiesManager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      struct,
      drawingEntitiesManager,
    );

    // The fixture's R1 and R3 definition fragments each have a single `M
    // APO ... 1` (primary-only) atom; R2's two definition fragments each
    // have a single `M APO ... 3` (both primary and secondary) atom, which
    // the mol serializer expands into one primary + one secondary entry
    // sharing that atom's id. Total: 5 primary-only atoms + 2 "both" atoms
    // (2 entries each) = 9 macro entities.
    expect(struct.rgroupAttachmentPoints.size).toBe(9);
    expect(drawingEntitiesManager.rgroupAttachmentPoints.size).toBe(9);

    const entities = [
      ...drawingEntitiesManager.rgroupAttachmentPoints.values(),
    ];
    const primaryEntities = entities.filter(
      (entity) => entity.type === 'primary',
    );
    const secondaryEntities = entities.filter(
      (entity) => entity.type === 'secondary',
    );

    expect(primaryEntities).toHaveLength(7);
    expect(secondaryEntities).toHaveLength(2);

    // Every entity resolves to a real, already-converted macro atom.
    entities.forEach((entity) => {
      expect(entity.atom).toBeDefined();
    });

    // The "both" atoms each produce one primary and one secondary entity
    // tied to the very same macro atom.
    const atomsWithBothTypes = primaryEntities.filter((primaryEntity) =>
      secondaryEntities.some(
        (secondaryEntity) => secondaryEntity.atom === primaryEntity.atom,
      ),
    );
    expect(atomsWithBothTypes).toHaveLength(2);
  });
});

/**
 * Regression test for a real bug reported after shipping R-group
 * visualization: round-tripping through a macro -> micro -> macro mode
 * switch doubled every R-group definition's member atoms and every R-group
 * attachment point. Root cause: `DrawingEntitiesManager.
 * setMicromoleculesHiddenEntities` (called by `convertStructToDrawingEntities`
 * to preserve data with no macro drawing-entity representation across mode
 * switches) merged the *entire* source struct into its hidden-entities
 * snapshot and only zeroed out the pools that already had a macro
 * representation (atoms, bonds, sgroups, ...). `rgroups` and
 * `rgroupAttachmentPoints` now have one too
 * (`RGroupDrawingEntity`/`RGroupAttachmentPointDrawingEntity`), rebuilt by
 * this same converter on the way back to micro mode via each Chem-wrapper
 * monomer's own struct fragment - so leaving them in the hidden-entities
 * snapshot too merged both sources and doubled the totals.
 */
describe('MacromoleculesConverter macro -> micro -> macro round trip', () => {
  it('does not double R-group definitions or attachment points', () => {
    const originalStruct = new MolSerializer().deserialize(rgroups);
    const macroManager = new DrawingEntitiesManager();

    MacromoleculesConverter.convertStructToDrawingEntities(
      originalStruct,
      macroManager,
    );
    expect(macroManager.rgroups.size).toBe(3);
    expect(macroManager.rgroupAttachmentPoints.size).toBe(9);

    const microStruct = new Struct();
    MacromoleculesConverter.convertDrawingEntitiesToStruct(
      macroManager,
      microStruct,
    );

    expect(microStruct.rgroups.size).toBe(3);
    expect(microStruct.rgroupAttachmentPoints.size).toBe(9);

    const roundTrippedMacroManager = new DrawingEntitiesManager();
    MacromoleculesConverter.convertStructToDrawingEntities(
      microStruct,
      roundTrippedMacroManager,
    );

    expect(roundTrippedMacroManager.rgroups.size).toBe(3);
    expect(roundTrippedMacroManager.rgroupAttachmentPoints.size).toBe(9);

    // Not just the entity count - each definition's own member-atom count
    // must not have silently doubled either (addRGroup's merge-by-number
    // guard would otherwise mask a doubled struct by merging the "two"
    // same-numbered definitions back into one entity with 2x the atoms).
    macroManager.rgroups.forEach((originalEntity) => {
      const roundTrippedEntity = [
        ...roundTrippedMacroManager.rgroups.values(),
      ].find((entity) => entity.rgroupNumber === originalEntity.rgroupNumber);

      expect(roundTrippedEntity?.memberAtoms).toHaveLength(
        originalEntity.memberAtoms.length,
      );
    });
  });
});
