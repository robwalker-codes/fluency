# Data model and portable backups

IndexedDB database `fluency-learning`, schema 1, contains `attempts`, `sessions` and `meta`. Each answer adds an immutable attempt keyed by the current question token. The same transaction updates the session and increments a shared revision. The repository rejects a stale revision before writing. BroadcastChannel signals other tabs to reload. The revision check also protects browsers without broadcast support. A storage error aborts the transaction and is surfaced in the interface.

Sessions retain a unique ID, start/end instants, active/paused/finished/abandoned status, target, length, answered count, current question, selection reason and question token. The token makes duplicate writes fail. Timestamps are UTC epoch milliseconds. Each attempt includes module, orientation, operands, expected and submitted integers, correctness, valid duration or null, session ID, category and both algorithm versions. Question timing begins after React commits a displayed problem. Switching screens, losing focus, hiding the document, pausing or restoring a question excludes its timing. Abandonment preserves completed responses.

Preferences are mirrored to localStorage for lightweight access, including initial theme selection. The database copy is authoritative and joins the restore transaction. A localStorage cache failure cannot roll back a committed history. Profiles are derived from canonical records. Per-fact projection caches are reused across other facts' answers and discarded on replacement. Schema 1 is the initial release. Database creation runs inside the IndexedDB upgrade transaction. A future version needs an explicit migration and compatibility tests.

## JSON format 1

| Field              | Meaning                                                                 |
| ------------------ | ----------------------------------------------------------------------- |
| app                | Literal fluency                                                         |
| format, schema     | Backup format 1 and database schema 1                                   |
| version            | Three-part application version                                          |
| scoring, scheduler | Learning algorithm versions, both 1                                     |
| exportedAt         | ISO UTC instant                                                         |
| prefs              | Session length, theme, calibration, feedback, focus and backup metadata |
| sessions           | Full canonical session snapshots                                        |
| attempts           | All completed responses with immutable IDs                              |

The export includes the active question. Review stages and retry priorities are reproducible from raw history. The validator in `src/data/backup.ts` is the executable schema. It rejects unknown fields, unsupported versions, malformed IDs, invalid timestamps, inconsistent multiplication or correctness, unreasonable measurements, missing references, duplicate identifiers, session count mismatches and multiple open sessions. Limits are 100 MiB, 300,000 attempts and 100,000 sessions per import. Response times above 24 hours are unsuitable for timing evidence. Only version 1 has shipped.

Replace imports validated sessions, attempts and preferences. Merge retains local preferences, unions disjoint records and deduplicates identical IDs. A differing field on a matching ID, including a divergent session snapshot, aborts the merge. Two different unfinished sessions also conflict. Finish the local session or export it separately before choosing replacement. Combined references are checked before writing. Validation precedes a single read/write transaction. A failed transaction leaves the preceding snapshot intact.

An export date records a share handoff or download request. The browser cannot guarantee that the user retained an external file. No background synchronisation is performed.
