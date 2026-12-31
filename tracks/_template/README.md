# Template for a new language or framework track

Copy this folder to `tracks/<name>/` (for example `tracks/rust`, `tracks/java`, `tracks/typescript`, `tracks/fastapi`), edit `track.json`, and add lessons. No code in `tools/` needs to change: `npm run track -- <name> list|check|verify` and `npm run verify` discover the track from its `track.json`.

Step by step guide: [adding a language or framework](../../docs/adding-a-language.md).

| File | Purpose |
|---|---|
| `track.json.example` | the config to copy to `tracks/<name>/track.json` |
| `lesson/README.md` | the lesson README skeleton |
| `lesson/exercise.EXT`, `solution.EXT`, `test.EXT` | what the three code files look like (names are set in `track.json`) |

This folder has no `track.json`, so it is ignored by the runner.
