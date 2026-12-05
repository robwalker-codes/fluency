# Fluency architecture and acceptance criteria

Practice must commit each answer and the next session state together. An interrupted question contributes no automaticity evidence. Replaying canonical attempts must reproduce competency without React, IndexedDB or wall-clock dependencies. A destructive restore must validate before writing and roll back on error. Offline acceptance includes a cold reload and a complete export/reset/restore journey.

## Decisions

1. Use pure TypeScript for modules, profiles and selection. Inject the current UTC instant and random function into scheduling. A module owns its question representation and grading contract.
2. Keep immutable attempts and resumable sessions in IndexedDB. Use one revision across transactions to reject stale writes from another tab. Rebuild reports from attempts. Keep preferences in localStorage with a canonical copy in the database for atomic restoration.
3. Generate a content-versioned precache at build time. An update waits until the user requests activation outside practice. Installation requires HTTPS or localhost.
4. Ship only local assets. Deploy the production directory on any HTTPS static host. Navigation between views uses application state.

## Application boundaries

| Layer                | Source                                     | Responsibility                                                                             |
| -------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Presentation         | src/App.tsx and src/ui                     | Accessible practice, reports, settings and import confirmation                             |
| Application services | src/services                               | Orchestrate session transitions, cache evidence and deliver local files                    |
| Learning module      | src/domain/module.ts and multiplication.ts | Own types for prompts, parsed answers, evidence, profiles, selection context and feedback  |
| Scheduling           | src/domain/scheduler.ts                    | Prioritise and sample an eligible ordered fact using an injected instant and random source |
| Scoring              | src/domain/scoring.ts and config.ts        | Replay evidence under a named numerical calibration                                        |
| Repository           | src/data/store.ts                          | Open schema 1 and atomically check revision, append attempts and update sessions           |
| Backup               | src/data/backup.ts                         | Validate complete input, resolve matching records and check the combined record graph      |
| PWA                  | scripts/cache.mjs and src/pwa              | Enumerate local assets, version caches and coordinate installation and activation          |

A future module can select a generated prompt and grade a structured response through the generic training contract. It can supply its own dimensions, feedback, timing curve and React report. Adding it requires a corresponding persisted-record schema, migration and user interface. Multiplication-specific fields in format 1 remain stable for existing backups.
