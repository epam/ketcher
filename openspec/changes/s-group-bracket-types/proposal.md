## Why

Chemists draw S-groups with square, round or curly brackets; a repeating unit of a polymer usually gets round ones. Ketcher draws every S-group with square brackets, and drops the type that a KET file carries (#10469).

## What Changes

- The S-Group Properties dialog has a **Bracket type** picker with `[ ]`, `( )` and `{ }` for every type except Data. New S-groups start with square brackets, and an existing one shows its own.
- The canvas draws round and curly brackets in both modes. Their place, size and labels are those of the square ones.
- KET keeps the type under `brackets`, in the form Indigo reads and writes since 1.52. Square brackets are not written, so existing files stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `templates-and-groups`: the bracket type of an S-group in the dialog, on the canvas and in KET.

## Impact

- **`ketcher-core`**: S-group data, both S-group renderers, KET reader, writer and schema.
- **`ketcher-react`**: the S-group schema and dialog, and the `en`, `es` and `zh-CN` locale files.
- **E2E**: screenshots that show the S-Group Properties dialog change.
- **Indigo**: versions before 1.52 drop the type, so it is lost in MOL, CDX, CDXML and images, and after Layout or Clean Up, until Ketcher uses 1.52 (epam/Indigo#3783).
