# Monomer Library

> The catalog of polymer building blocks (peptides, RNA/DNA, CHEM) used by the macromolecules editor.

Deep-dive complementing the entities in [../domain.md](../domain.md) and the UI in [ketcher-macromolecules](./ketcher-macromolecules.md).

## Responsibility

Load, cache, validate, merge, and serve monomer templates and RNA presets so users can browse and place polymer building blocks on the macro canvas.

## Loading, caching & merging

- **Default data as a lazily loaded chunk:** A large KET-format JSON contains all default monomer templates, ambiguous templates, and RNA preset (monomer-group) templates. It is loaded through a dynamic import, so the bundler splits it into its own code-split chunk rather than inlining it into the main bundle. It is not loaded in the editor's constructor. `ketcher-react`'s `Editor.tsx` starts the load once the browser is idle after the macromolecules editor is created (on the next task where `requestIdleCallback` is unavailable), so the chunk stays off the initial page load and is usually ready before the first switch to macromolecules mode. Any reader that runs earlier awaits the load itself: entering macromolecules mode, or any path that reads the library while still in molecules mode (KET serialization through the public API, a struct-service conversion that needs the library, the monomer-edit dialogs, or the Monomer Creation Wizard, which opens only once the library load has settled). With `disableMacromoleculesEditor`, no macromolecules editor exists, so no preload runs. `ensureDefaultMonomersLibraryLoaded` is idempotent, so the load happens at most once per editor, and the module cache keeps it to one fetch per page.
- **Sent to Indigo only when needed:** Indigo parses the library on every conversion, so the standalone and remote struct services leave it out, and do not wait for it, when a conversion declares KET as its input format and writes a small-molecule format (MOL, RXN, SMILES, SMARTS, InChI, CDX, CDXML, CML, KET, SDF, RDF). KET carries its own monomer templates. The content is not inspected, so a caller that sends KET sets `input_format` to KET; without it the library is sent. Every other conversion sends it, including every read: a molfile with monomers is matched against the library to keep the library template IDs. The decision is `isMonomerLibraryNeeded`.
- **Parse pipeline:** The raw KET library is parsed by the KET serializer, which iterates the template list and converts each entry into its runtime form — plain monomer templates become monomer items, and ambiguous templates become ambiguous monomer definitions.
- **Persistent cache (survives editor re-instantiation):** The parsed library and its source JSON are cached at module scope so the (large) default library is parsed only once per page rather than once per editor instance. When the cache is present it is reused directly ("load once" behavior); otherwise the library is parsed, any stored user updates are replayed on top, and the cache is populated.
- **Custom libraries:**
  - **Merge/upsert path** — validates disallowed modification types and HELM/BILN/IDT alias rules, detects alias collisions, then upserts (matching monomers are replaced in place preserving their id, new ones are appended) and merges RNA preset group templates. An update event is dispatched, and an error is raised if any items had to be skipped. A monomer or RNA preset (monomer-group) template may also carry an optional `tags: string[]`, free-form labels a caller attaches when loading/updating the library; the merge/upsert path preserves them like any other template field (e.g. `modificationTypes`). They are not interpreted by the load pipeline itself — only surfaced as filter options in the library UI panel (see below).
  - **Initialize from Ketcher** — an optional `replace` mode clears the existing library first, then converts the incoming data to KET and merges it.
  - Updates can be persisted to localStorage (replayed on next load) when the corresponding setting is enabled.
- **Reverting an edited default monomer:** The first full parse of the bundled default library, before any stored edits are replayed, is also kept as a pristine snapshot alongside the persistent cache, never mutated afterward. A monomer is "edited" when its current parsed content differs from its snapshot entry — derived by comparison on demand rather than tracked separately, so a monomer with no snapshot entry (one with no bundled counterpart) is never considered edited. Reverting overwrites just that one entry in the live library and parsed-JSON structures with a clone of the snapshot, then removes the monomer's persisted edit(s) from localStorage — nothing else in the library is touched, and no new storage entry is written for the revert itself.
- **Into the UI:** Because the default library now arrives asynchronously, the UI can render before it is present. It subscribes to library-update events and is seeded with the current library and default presets once the load resolves.

## Data model

- **Monomer item** — the template form of a monomer: a label, a `Struct`, optional attachment points, and a props bag (monomer name, monomer class, natural-analogue code, HELM/BILN/IDT aliases, modification types, and flags such as `isMicromoleculeFragment` and `hidden`).
- **Ambiguous monomer** — an id plus a set of member monomers, a subtype, options, and an `isAmbiguous` flag.
- **Attachment points** — named `R1`–`R8`. Each name maps to either a polymer bond, a monomer-to-atom bond, or nothing.

**Monomer entity classes:** An abstract base monomer holds the monomer item, the attachment-point-to-bond map, and hydrogen bonds. Concrete subclasses exist for peptide, sugar, phosphate, RNA base, and CHEM. The ambiguous monomer resolves its class from its components (falling back to CHEM when mixed) and derives its attachment points from the intersection of its components. A factory maps a monomer to its entity class, renderer class, and monomer class.

## RNA builder & presets

A preset bundles a **Sugar + Base + Phosphate** with a phosphate position ('left'/'right') and the connections between them.

- **Default presets** are monomer-group templates of class RNA from monomer library, exposed by the editor and resolved into preset objects by the macromolecules helpers.
- **Placement:** The drawing-entities manager positions the three monomers, determines the 5′/3′ phosphate from attachment points, and creates the monomer-add operations plus inter-monomer bonds. A dedicated preset tool drives placement on the canvas, while sequence mode has its own path for inserting a preset from the library.
- **State:** The RNA-builder store slice tracks the active preset, default and custom presets, group validations, and a phosphate filter (5′/3′/no-phosphate, persisted). Custom presets are cached in localStorage, and a hook seeds default + custom presets on mount.

## Library UI panel

The panel lives in the macromolecules package and is composed of:

- A search input, a hide toggle, and a set of tabs.
- **Four tabs:** Favorites, Peptides, RNA (which hosts the RNA builder), and CHEM. RNA is the default tab.
- A monomer list that renders a group per natural-analogue code, ambiguous groups, and preset favorites.
- The RNA builder: a preset editor (collapsed/expanded), element views (tabs/accordion), and a phosphate-filter popup.

**State:** A library store slice holds the monomers, default RNA presets, favorites, the search filter, and the selected tab. The filtering logic matches on name, full name, IDT/HELM/BILN/AxoLabs aliases, modification types, and 3-letter amino-acid codes; it excludes `hidden` monomers (preset components). Favorites are keyed by a unique monomer key and persisted to localStorage.

- **Filter library panel**: opened from a filter icon next to the search input, alongside the existing search/hide-toggle/tabs row. Offers three origin checkboxes (Default library, Natural monomers — enabled only while Default library is checked, Recently created — enabled only while Default library is unchecked), a tag multi-select (populated from the distinct `tags` present across the currently loaded library), a properties-assigned multi-select (HELM/BILN/IDT/AxoLabs alias presence, modification-type presence), an attachment-points multi-select offering fixed R1 (terminal)/R2 (terminal) options (exactly one attachment point, R1 or R2) plus the plain Rn names actually present in the loaded library (up to its highest Rn — not a fixed R1-R8), a plain Rn selection always matching by contains (superset), and the RNA tab's 5′/3′/no-phosphate preset filter (moved here from its own popup). Every dimension combines with AND, including the three origin checkboxes among themselves; changes apply only on "Apply filters," and "Reset to Default" immediately clears every control and any applied filter.

## Assumptions & constraints

- The persistent cache means the (large) default library is parsed once per page, not per editor instance.
- The pristine default-library snapshot used for reverting shares the persistent cache's lifetime (captured once per page); it does not refresh if a host app replaces the library after startup.
- Custom-library upserts have **no rollback**: valid items commit even if others are skipped.
- Preset components created in monomer creation wizard are marked `hidden` so they don't appear as standalone monomers in search.
