## Why

Papers, theses and posters need vector drawings, and many programs take PDF where they do not take SVG. Indigo can already make a PDF, but Ketcher does not offer it.

## What Changes

- The _Save_ dialog has **PDF Document**, with the same preview as SVG.
- `ketcher.generateImage` accepts `outputFormat: 'pdf'`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `import-export`: PDF among the formats of the Save dialog.

## Impact

- **`ketcher-core`**: format properties and `generateImage`.
- **`ketcher-react`**: the Save dialog.
