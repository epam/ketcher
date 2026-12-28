# Feature Specifications

Each file in this directory describes the **current observable behavior** of a product feature. They are the canonical description of product behavior and intentionally avoid implementation details.

## Convention

Every feature file, `.memory-bank/features/<feature>.md`, has:

- **Purpose** — What problem the feature solves.
- **Requirements** — `### Requirement:` blocks with SHALL text, each with `#### Scenario:` **WHEN** / **THEN** blocks.
- **User interaction** and **Guarantees** — what the user does and what the feature guarantees.
- **Limitations** and **Related** — edge cases and links to modules and neighbouring features. Limitations are not requirements.

Update the feature file whenever the product behavior changes. An OpenSpec change under `openspec/changes/` holds its deltas against these files until it is archived.

## Documented Features

The main features, distilled from [documentation/help.md](../../documentation/help.md):

### Molecules mode (small molecules & reactions)

1. [Atom Editing](./atom-editing.md) — placing/replacing atoms, charge, periodic & extended tables, atom properties
2. [Bond Editing](./bond-editing.md) — bond types, chains, cycling, geometry, bond properties
3. [Reactions](./reactions.md) — arrows, pluses, atom mapping, pathway & multi-step reactions
4. [Stereochemistry](./stereochemistry.md) — stereo bonds, CIP labels, enhanced stereochemistry
5. [Templates, Functional Groups & Structural Groups](./templates-and-groups.md) — templates, functional groups, R-Groups, S-Groups

### Macromolecules mode (polymers)

6. [Macromolecules (Polymers)](./macromolecules.md) — monomer library, sequence/snake/flex layouts, antisense strands, polymer properties
7. [Drag-Drop Bond Establishment](./drag-drop-bond-establishment.md) — proximity-triggered AP highlighting and automatic bond creation when dropping a library monomer/preset near a canvas monomer
8. [Monomer Replacement via Drag-Drop](./monomer-replacement-drag-drop.md) — dropping a library monomer/preset onto a canvas monomer or matching preset replaces it in place
9. [Monomer Insertion via Drag-Drop](./monomer-insertion-drag-drop.md) — dropping a library monomer/preset onto a polymer bond inserts it between the bond's two monomers
10. [Monomer Library Filtering](./monomer-library-filtering.md) — unified "Filter library" panel: origin, tags, assigned properties, attachment points, and the presets phosphate filter

### Both modes

11. [Selection & Manipulation](./selection.md) — selection tools, move, rotate, flip, erase, highlight
12. [Clipboard (Copy / Cut / Paste)](./clipboard.md) — copy/cut/paste across chemical formats
13. [Undo / Redo](./undo-redo.md) — bounded 32-step command history
14. [Import, Export & Structure Checking](./import-export.md) — file formats, open/save, structure check, calculated values
15. [Localization (i18n)](./localization.md) — language switcher, persistence, what translates vs. what stays as chemistry data
16. [Settings](./settings.md) — Settings window: rendering, validation, and editor-behavior options, persisted and shared by both editing modes

### Integrator-facing

17. [Ketcher Public API](./ketcher-public-api.md) — the programmatic `ketcher.*` surface host apps embed; defers to [documentation/api.md](../../documentation/api.md) for per-method detail
