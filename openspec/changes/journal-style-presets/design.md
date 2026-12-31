## Context

Journals ask for drawings in their own style: bond length, line widths, font and label size. Ketcher has a preset for the ACS style only, so authors for other publishers type a dozen values by hand.

## Goals / Non-Goals

**Goals:**

- One click for each style, in both modes.

**Non-Goals:**

- Presets that users define; saving and loading settings files does that.

## Decisions

### Decision 1: The values come from what the publishers and ChemDraw state

Bond length, line widths and spacing are those that the ChemDraw 17.1 user guide lists for these styles. The label size of RSC follows the guidelines of RSC.

### Decision 2: One table instead of a function for each style

A preset is a name and the few values in which it differs, and the menu follows from the table.

## Risks / Trade-offs

- Publishers may change their guidelines; the table is the only place to change.
