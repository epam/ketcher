## Context

Rings and branches are what chemists draw most. Each ring takes a trip to the toolbar and a drag, while ChemDraw users press a key over an atom.

## Goals / Non-Goals

**Goals:**

- Rings without choosing the template tool first.

**Non-Goals:**

- Keys for more groups; typing a label can cover those.

## Decisions

### Decision 1: The template tool and the keys share one function

On a bond, a ring from a key lands where a click would put it. On an atom it hangs by a new bond, as when a template is dragged away from an atom: a click makes the atom part of the ring, which is not what a branch needs.

### Decision 2: Two carbons go in the widest gap

The new bonds then stay clear of the ones that are there.

## Risks / Trade-offs

- The digits `5` to `8` had no use before. Without an atom or bond under the pointer they choose the template tool with that ring.
