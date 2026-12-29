## Context

Indigo has settled the KET form (epam/Indigo#3783): `brackets.opening.type` and `brackets.closing.type`, each `square`, `parenthetic` or `curly`. It writes nothing for square brackets and reads two different types as square.

Both renderers build the path of a square bracket from its line and the depth of its arms. The label of the molecules-mode renderer took its place from points of that path.

## Goals / Non-Goals

**Goals:**

- The three types in the dialog, on the canvas in both modes, and in KET.
- Unchanged drawings and files for square brackets.

**Non-Goals:**

- Another place for the brackets, such as on the bonds they cut.
- Different types for the two brackets of one group.

## Decisions

### Decision 1: One path function for both modes

`getBracketPath` takes the line and the arm of the square bracket and gives the path for a type. The arc and the brace have the ends of that line, and stand half inside and half outside it, as in Indigo's pictures, so the canvas and an exported image agree.

### Decision 2: The label is placed by the bracket, not by its path

The points of a curve are not the ends of a bracket. The label now uses the ends of the line, which gives the same place for square brackets.

### Decision 3: Follow Indigo in KET

Square is not written, and a file with two different types is read as square.

## Risks / Trade-offs

- With Indigo before 1.52 the type does not survive Layout, Clean Up or an export other than KET.
