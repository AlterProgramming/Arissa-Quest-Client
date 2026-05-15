# Workspace Containment

Arissa workspace commands now canonicalize paths before they touch the filesystem.

## Rules

- The workspace root is resolved to its canonical real path before use.
- Project, directory, and file requests are resolved against that canonical root.
- Symlinks and junctions are followed only if their canonical target stays inside the workspace root.
- Any path that resolves outside the workspace root is rejected.

## What is blocked

- Project directories that point outside the workspace.
- Nested symlinks or junctions that escape the workspace.
- File reads that route through an escape link.
- Directory listings and search results that would expose escape targets.

## Operator effect

- Workspace inspection stays confined to the checked-out tree.
- Commands can still follow safe in-workspace symlinks/junctions.
- Escape links are skipped where possible and rejected where necessary.

## Error shape

Containment failures use a workspace-specific error message such as:

- `Workspace target must stay within ...`
- `Workspace target does not exist: ...`

