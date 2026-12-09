## Context

The _Edit All_ menu item comes from the monomer-creation part of the macromolecules context menus (`useMonomerCreationMenu`), shared by the selected-monomers menu (Flex and Snake) and the sequence-item menu. On hover it called `highlightMonomers`, which turned on each monomer's hover state and redrew it, and returned a function that restored it.

_Modify amino acids_ marks its monomers through the transient drawing layer: `transientDrawingView.showModifyAminoAcidsView({ monomersToModify })`, then `update()`, and the matching hide on mouse-out. That view draws a ring of the selection radius around each monomer in Flex and Snake, and a tile behind each symbol in Sequence mode. Nothing in it is specific to peptides, and every monomer of a sequence node shares the node's renderer, so it marks monomers of any class.

## Goals / Non-Goals

**Goals:**

- Mark the monomers _Edit All_ will change with the same indicator as _Modify amino acids_, in Flex, Snake and Sequence modes.
- Keep every existing hide path: pointer leaving the item, menu closing, choosing the item, unmounting the menu.

**Non-Goals:**

- Changing which monomers _Edit All_ targets, or when the item is enabled.
- Changing the indicator itself or how _Modify amino acids_ uses it.

## Decisions

### Decision 1: A separate transient view with shared drawing

_Edit All_ gets its own view, `EditAllMonomersView`, with its own `showEditAllMonomersView({ monomersToEdit })` / `hideEditAllMonomersView()` pair on the manager. The ring and tile drawing moves unchanged from `ModifyAminoAcidsView` into one function, `drawMonomersHighlight`, which both views call, so the two indicators share the styles without duplicated code. `highlightMonomers` takes the editor and shows the new view, returning a function that hides it. The caller keeps the returned clean-up as before, so the hide paths do not change.

**Alternative considered**: reusing `ModifyAminoAcidsView` for _Edit All_. Dropped in review: the two menu items would share one view under one name, so hiding one could clear the other, and the view's name would no longer say what it shows.

## Risks / Trade-offs

- The two views draw the same markup; a change to the indicator's look is made once, in the shared drawing function.
- In Sequence mode the tile covers the symbol, as it already does for _Modify amino acids_.
