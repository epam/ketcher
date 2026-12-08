# Snake Layout

> How macromolecules and small molecules are arranged in Snake mode.

Snake mode arranges polymer chains and small molecules in rows based on the configured editor line length. `SnakeLayoutModel` packs the nodes into rows, and `DrawingEntitiesManager.applySnakeLayout()` creates a Command of reversible operations to position them.

Small molecules connected to monomers are placed alongside the corresponding chain, while unconnected molecules are appended after the chain nodes and may continue onto additional rows. Molecules in the same row are vertically centered relative to that row's tallest molecule.

For single-nucleotide strands hydrogen-bonded at both the bases and phosphates, `DrawingEntitiesManager.applySnakeLayout()` shifts every antisense component right by 0.7 cell widths. The shared `areSingleNucleotidesPairedAtBaseAndPhosphate()` predicate scopes the offset to this pair; ordinary base-only pairs retain their alignment. Moving through the layout command preserves undo/redo.
