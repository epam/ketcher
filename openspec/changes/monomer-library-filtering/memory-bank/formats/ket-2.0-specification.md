## Monomer Template Properties — add `tags` row

Insert after the `modificationTypes` row:

| Field | Required | Type | Value | Description | Usage | Comments |
|---|---|---|---|---|---|---|
| tags | no | array of string | | Free-form labels a caller can attach to a monomer, surfaced as filter options in the monomer library's filter panel | `"tags": ["My Library", "internal"]` | Not interpreted by Ketcher beyond filtering; purely caller-defined |

## Monomer Group Template Properties — add `tags` row

Insert after the `class` row (same shape and meaning as the monomer-template `tags` field above, applied to a preset/monomer-group template):

| Field | Required | Type | Value | Description | Usage | Comments |
|---|---|---|---|---|---|---|
| tags | no | array of string | | Free-form labels a caller can attach to a preset, surfaced as filter options in the monomer library's filter panel | `"tags": ["My Library"]` | Not interpreted by Ketcher beyond filtering; purely caller-defined |
