## Context

Schemes and figures need molecules in line and evenly spaced. In Ketcher that is done by eye, dragging one after the other.

## Goals / Non-Goals

**Goals:**

- Alignment as a single undoable step that never changes the geometry of a molecule.

**Non-Goals:**

- Guides that appear while dragging, and alignment in Macromolecules mode.

## Decisions

### Decision 1: Molecules are the units

Aligning atoms would bend bonds. A molecule, arrow, plus, text, shape or image is one object. Molecules that share an S-group are one object too, because moving a part of an S-group moves all of it.

### Decision 2: In the context menu

It needs a selection, and the toolbar has no room to spare. What is selected decides which context menu opens, so the submenu is in those for atoms, bonds, functional groups, monomers and mixed selections.

## Risks / Trade-offs

- The context menu gets one more entry when more than one object is selected.
